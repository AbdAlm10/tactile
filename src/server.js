// Local Tactile server: serves the in-page editor (overlay.js) and the edit API.
// Security: binds to 127.0.0.1, checks the Host header (DNS rebinding), only
// allows localhost origins (CORS) and requires a per-project secret token that
// is only ever written into your own dev pages.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Editor, UserError } from './editor.js';
import { runAi, runAiNotes, detectAiMode, verifyKey, aiLabel, activeCredentials } from './ai.js';
import { PROVIDERS } from './providers.js';
import { loadConfig, saveConfig, keyHint } from './config.js';
import { getToken, overlayUrl, DEFAULT_PORT } from './token.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const OVERLAY = path.join(here, '..', 'overlay', 'overlay.js');
const AUDIT = path.join(here, '..', 'overlay', 'audit.js');
const VERSION = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8')).version;

export { getToken, overlayUrl, DEFAULT_PORT };

// Pages on this machine or your local network (e.g. Next's "Network" URL). The token still guards every write.
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0|[\w.-]+\.localhost|[\w-]+\.local|10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2})(:\d+)?$/;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

let running = null;

export function startServer({ root, port = DEFAULT_PORT, quiet = false } = {}) {
  if (running) return running;
  root = path.resolve(root || process.cwd());
  const token = getToken(root);
  const editor = new Editor(root);
  // Serialize edits so two quick clicks never race on the same file.
  let queue = Promise.resolve();
  const serial = (fn) => (queue = queue.then(fn, fn));

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (!LOCAL_HOST.test(req.headers.host || '')) {
      res.writeHead(403).end();
      return;
    }
    if (origin && LOCAL_ORIGIN.test(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'content-type, x-tactile-token');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    const url = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && (url.pathname === '/overlay.js' || url.pathname === '/audit.js')) {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
      res.end(fs.readFileSync(url.pathname === '/audit.js' ? AUDIT : OVERLAY, 'utf8'));
      return;
    }

    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };

    if (url.pathname === '/health') return send(200, { tactile: true, version: VERSION, root });
    if (!url.pathname.startsWith('/api/')) return send(404, { error: 'Not found' });
    const given = req.headers['x-tactile-token'];
    if (given !== token && given !== getToken(root)) return send(401, { error: 'Tactile token mismatch. Stop the dev server, start it again and reload the page.' });

    try {
      if (req.method === 'GET' && url.pathname === '/api/info') {
        const T = editor.tokens;
        const theme = T && { breakpoints: T.breakpoints, colors: T.colors.filter((c) => c.project).slice(0, 24).map(({ name, hex }) => ({ name, hex })) };
        return send(200, { version: VERSION, root, tailwind: editor.tailwind, theme, ai: detectAiMode(), aiLabel: aiLabel(), canUndo: editor.undoStack.length > 0, canRedo: editor.redoStack.length > 0 });
      }
      if (req.method === 'GET' && url.pathname === '/api/theme') {
        // Everything the page check may choose from when it looks for a fix.
        const T = editor.tokens;
        return send(200, { theme: T && { breakpoints: T.breakpoints, spacing: T.spacing.step || 4, palette: T.colors.map(({ name, hex, project }) => ({ name, hex, project })) } });
      }
      if (req.method === 'GET' && url.pathname === '/api/check') {
        // Dry run used by `tactile doctor`: can this element be found in the source?
        const { abs, line, col } = editor.resolve(url.searchParams.get('loc'));
        const code = fs.readFileSync(abs, 'utf8');
        const { isMarkupFile } = await import('./markup.js');
        (isMarkupFile(abs) ? editor.markup : editor).locate(code, abs, line, col);
        return send(200, { ok: true, file: abs });
      }
      if (req.method === 'GET' && url.pathname === '/api/settings') {
        return send(200, settingsView());
      }
      if (req.method !== 'POST') return send(405, { error: 'Method not allowed' });
      const body = await readJson(req);
      if (url.pathname === '/api/shutdown') {
        // A newer Tactile for the same project is taking over this port.
        send(200, { ok: true });
        setImmediate(() => {
          server.close();
          server.closeAllConnections?.();
          running = null;
        });
        return;
      }
      let result;
      switch (url.pathname) {
        case '/api/edit':
          result = await serial(() => editor.asTrial(body.trial, () => editor.apply(body)));
          break;
        case '/api/ai':
          result = await serial(() => editor.asTrial(body.trial, () => runAi(editor, body)));
          break;
        case '/api/ai-notes':
          result = await serial(() => runAiNotes(editor, body));
          break;
        case '/api/settings': {
          const next = {};
          if (body.clearKey) Object.assign(next, { apiKey: null, provider: null, model: null, baseURL: null });
          const key = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
          const baseURL = typeof body.baseURL === 'string' ? body.baseURL.trim() : '';
          if (key || baseURL) {
            if (key && !/^[\x21-\x7e]{1,500}$/.test(key)) throw new UserError('That does not look like an API key.');
            const found = await verifyKey(key, baseURL);
            Object.assign(next, { apiKey: key || null, provider: found.provider, model: found.model, baseURL: found.baseURL || null });
          }
          saveConfig(next);
          result = { ...settingsView(), message: next.provider ? `Connected to ${PROVIDERS[next.provider].name} · ${next.model}` : 'Settings saved' };
          break;
        }
        case '/api/undo':
          result = await serial(() => editor.undo({ discard: body.discard }));
          break;
        case '/api/redo':
          result = await serial(() => editor.redo());
          break;
        default:
          return send(404, { error: 'Not found' });
      }
      send(200, { ok: true, canUndo: editor.undoStack.length > 0, canRedo: editor.redoStack.length > 0, ...result });
    } catch (err) {
      if (err instanceof UserError) return send(400, { error: err.message });
      console.error('[tactile]', err);
      send(500, { error: err?.message || 'Internal error' });
    }
  });

  const listen = () =>
    new Promise((resolve) => {
      server.once('error', (err) => resolve(err));
      server.listen(port, '127.0.0.1', () => resolve(null));
    });

  running = (async () => {
    for (let attempt = 0; ; attempt++) {
      const err = await listen();
      if (!err) break;
      if (err.code !== 'EADDRINUSE') {
        console.error('[tactile] server error:', err.message);
        return { port, token, root, error: err };
      }
      // Another process already serves this port. Share it when it is the same Tactile
      // (e.g. Next.js workers); replace it when it is an older copy left running for this project.
      const other = await health(port);
      const stale = other && other.version !== VERSION && path.resolve(other.root) === root;
      if (stale && attempt >= 10) {
        console.warn(`\x1b[33m  ⚠ Tactile:\x1b[0m an older copy (v${other.version}) is still running on port ${port} and edits go to it.\n    Stop all Node processes (Windows: taskkill /F /IM node.exe) and start the dev server again.`);
      }
      if (!stale || attempt >= 10) return { port, token, root, shared: true };
      if (attempt === 0) {
        await fetch(`http://127.0.0.1:${port}/api/shutdown`, { method: 'POST', headers: { 'x-tactile-token': token, host: `localhost:${port}` } }).catch(() => {});
        if (!quiet) console.log(`\x1b[35m  ✦ Tactile\x1b[0m replacing an older copy (v${other.version}) still running on port ${port}`);
      }
      await new Promise((r) => setTimeout(r, 300));
    }
    server.unref();
    if (!quiet) console.log(`\x1b[35m  ✦ Tactile\x1b[0m v${VERSION} ready — open your app and press \x1b[1mAlt+T\x1b[0m (or click the Tactile pill) to start editing`);
    return { port, token, root, server };
  })();
  return running;
}

function settingsView() {
  const cfg = loadConfig();
  const cred = activeCredentials();
  return {
    hasKey: Boolean(cfg.apiKey || cfg.baseURL),
    baseURL: cfg.baseURL || '',
    keyHint: keyHint(cfg.apiKey),
    provider: cred ? PROVIDERS[cred.provider].name : null,
    model: cred?.model || null,
    fromEnv: Boolean(cred && !cfg.apiKey && !cfg.baseURL),
    ai: detectAiMode(),
    aiLabel: aiLabel(),
  };
}

async function health(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, { headers: { host: `localhost:${port}` }, signal: AbortSignal.timeout(1500) });
    const json = await res.json();
    return json.tactile ? json : null;
  } catch {
    return null;
  }
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 25e6) reject(new UserError('Request too large'));
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new UserError('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}
