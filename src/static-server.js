// `npx tactile serve [folder]` — for plain HTML/CSS/JS sites with no bundler.
// Serves the folder, tags HTML elements, adds the editor and reloads the page
// whenever a file changes.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { transformMarkup } from './markup.js';
import { startServer, getToken, overlayUrl, DEFAULT_PORT } from './server.js';
import { injectScript, scriptTag } from './inject-html.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8',
};

const RELOAD = `<script>(() => { const es = new EventSource('/__tactile_reload'); es.onmessage = () => location.reload(); })();</script>`;

export async function serveStatic({ dir = '.', port = 5500, tactilePort = DEFAULT_PORT } = {}) {
  const root = path.resolve(dir);
  if (!fs.existsSync(root)) throw new Error(`Folder not found: ${root}`);
  await startServer({ root, port: tactilePort, quiet: true });
  const clients = new Set();

  let timer = null;
  try {
    fs.watch(root, { recursive: true }, (_, file) => {
      if (file && /(^|[\\/])(node_modules|\.git)([\\/]|$)/.test(file)) return;
      clearTimeout(timer);
      timer = setTimeout(() => clients.forEach((res) => res.write('data: reload\n\n')), 120);
    });
  } catch {
    console.warn('  Live reload is not available on this system; refresh the page after edits.');
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/__tactile_reload') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(': ok\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    let file = path.join(root, decodeURIComponent(url.pathname));
    if (!file.startsWith(root)) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';
    if (!fs.existsSync(file)) return res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    const ext = path.extname(file).toLowerCase();
    res.setHeader('cache-control', 'no-store');
    if (ext === '.html' || ext === '.htm') {
      let html = fs.readFileSync(file, 'utf8');
      const tagged = transformMarkup(html, file.replace(/\.htm$/, '.html'), root);
      if (tagged) html = tagged.code;
      html = injectScript(html, scriptTag(overlayUrl(tactilePort), getToken(root)) + RELOAD);
      res.writeHead(200, { 'content-type': TYPES['.html'] });
      return res.end(html);
    }
    res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  console.log(`\n  \x1b[35m✦ Tactile\x1b[0m serving ${root}\n\n  Open \x1b[1mhttp://localhost:${port}\x1b[0m and press \x1b[1mAlt+T\x1b[0m\n`);
  return server;
}
