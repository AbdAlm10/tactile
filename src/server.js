// Local Tactile server: serves the in-page editor (overlay.js) and the edit API.
// Security: binds to 127.0.0.1, checks the Host header (DNS rebinding), only
// allows localhost origins (CORS) and requires a per-project secret token that
// is only ever written into your own dev pages.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Editor, UserError } from './editor.js';
import { runAi, detectAiMode } from './ai.js';
import { getToken, overlayUrl, DEFAULT_PORT } from './token.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const OVERLAY = path.join(here, '..', 'overlay', 'overlay.js');
const VERSION = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8')).version;

export { getToken, overlayUrl, DEFAULT_PORT };

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0|[\w-]+\.localhost)(:\d+)?$/;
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

    if (req.method === 'GET' && url.pathname === '/overlay.js') {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
      res.end(fs.readFileSync(OVERLAY, 'utf8'));
      return;
    }

    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };

    if (!url.pathname.startsWith('/api/')) return send(404, { error: 'Not found' });
    if (req.headers['x-tactile-token'] !== token) return send(401, { error: 'Bad Tactile token. Reload the page.' });

    try {
      if (req.method === 'GET' && url.pathname === '/api/info') {
        return send(200, { version: VERSION, root, tailwind: editor.tailwind, ai: detectAiMode(), canUndo: editor.undoStack.length > 0, canRedo: editor.redoStack.length > 0 });
      }
      if (req.method !== 'POST') return send(405, { error: 'Method not allowed' });
      const body = await readJson(req);
      let result;
      switch (url.pathname) {
        case '/api/edit':
          result = await serial(() => editor.apply(body));
          break;
        case '/api/ai':
          result = await serial(() => runAi(editor, body));
          break;
        case '/api/undo':
          result = await serial(() => editor.undo());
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

  running = new Promise((resolve) => {
    server.once('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        // Another dev-server process (e.g. Next.js workers) already runs it.
        resolve({ port, token, root, shared: true });
      } else {
        console.error('[tactile] server error:', err.message);
        resolve({ port, token, root, error: err });
      }
    });
    server.listen(port, '127.0.0.1', () => {
      server.unref();
      if (!quiet) console.log(`\x1b[35m  ✦ Tactile\x1b[0m ready — open your app and press \x1b[1mAlt+T\x1b[0m (or click the Tactile pill) to start editing`);
      resolve({ port, token, root, server });
    });
  });
  return running;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 2e6) reject(new UserError('Request too large'));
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
