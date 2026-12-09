// `npx tactile doctor` — run it while your dev server is running. Checks each
// link in the chain and prints a report you can paste into an issue.
import fs from 'node:fs';
import path from 'node:path';
import { getToken, DEFAULT_PORT } from './token.js';

const ok = (s) => console.log(`  \x1b[32m✓\x1b[0m ${s}`);
const bad = (s, hint) => console.log(`  \x1b[31m✗\x1b[0m ${s}${hint ? `\n      → ${hint}` : ''}`);
const info = (s) => console.log(`  \x1b[2m·\x1b[0m ${s}`);

async function get(url, headers = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(url, { headers, signal: ctl.signal });
    return { status: r.status, text: await r.text() };
  } catch (e) {
    return { error: e.cause?.code || e.name || e.message };
  } finally {
    clearTimeout(t);
  }
}

export async function doctor({ cwd = process.cwd(), url, port = DEFAULT_PORT } = {}) {
  const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  const version = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8')).version;
  console.log(`\n  \x1b[35m✦ Tactile doctor\x1b[0m v${version}\n`);
  info(`Node ${process.version} on ${process.platform}, folder ${cwd}`);
  let problems = 0;
  const fail = (s, h) => (problems++, bad(s, h));

  // 1. Project setup
  let pkg = null;
  try { pkg = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8')); } catch {}
  const deps = pkg ? { ...pkg.dependencies, ...pkg.devDependencies } : {};
  const configs = ['next.config.ts', 'next.config.mjs', 'next.config.js', 'next.config.mts', 'next.config.cjs', 'vite.config.ts', 'vite.config.js', 'vite.config.mts', 'vite.config.mjs', 'metro.config.js', 'metro.config.cjs']
    .filter((f) => fs.existsSync(path.join(cwd, f)));
  if (deps.next) {
    let v = deps.next;
    try { v = JSON.parse(fs.readFileSync(path.join(cwd, 'node_modules', 'next', 'package.json'), 'utf8')).version; } catch {}
    info(`Next.js ${v}${pkg.scripts?.dev ? `, dev script: "${pkg.scripts.dev}"` : ''}`);
  }
  if (!configs.length) {
    fail('No next/vite/metro config file in this folder');
    const { suggestProjects } = await import('./find-projects.js');
    if (suggestProjects(cwd, (l) => info(l))) {
      console.log('\n  Run install, `npx tactile init --no-install` and doctor from that folder.\n');
      return;
    }
  }
  for (const f of configs) {
    const src = fs.readFileSync(path.join(cwd, f), 'utf8');
    if (/tactile-dev/.test(src)) ok(`${f} uses Tactile`);
    else fail(`${f} does not use Tactile`, 'Run `npx tactile init --no-install`.');
  }
  if (pkg && !fs.existsSync(path.join(cwd, 'node_modules', 'tactile-dev'))) fail('tactile-dev is not installed in node_modules', 'Install it again, then restart the dev server.');

  // 2. Tactile server
  const token = getToken(cwd);
  const health = await get(`http://127.0.0.1:${port}/health`, { host: `localhost:${port}` });
  let serverRoot = null;
  if (health.error || health.status !== 200) {
    fail(`Tactile server is not running on port ${port} (${health.error || health.status})`, 'Start your dev server first (npm run dev), then run doctor in a second terminal.');
  } else {
    serverRoot = JSON.parse(health.text).root;
    const same = path.resolve(serverRoot).toLowerCase() === path.resolve(cwd).toLowerCase();
    if (same) ok(`Tactile server running on port ${port}`);
    else fail(`Port ${port} is used by Tactile for ANOTHER folder: ${serverRoot}`, 'Stop the other dev server, or set TACTILE_PORT=7332 for this project.');
    const api = await get(`http://127.0.0.1:${port}/api/info`, { host: `localhost:${port}`, 'x-tactile-token': token });
    if (api.status === 200) ok('Token matches');
    else fail(`Server rejected this project's token (${api.status})`, 'Stop the dev server, delete node_modules/.cache/tactile, start it again and reload the page.');
  }

  // 3. The page
  const devPort = (pkg?.scripts?.dev || '').match(/(?:-p|--port)[ =](\d+)/)?.[1];
  const candidates = url ? [url] : [...(devPort ? [`http://localhost:${devPort}`] : []), 'http://localhost:3000', 'http://localhost:5173', 'http://localhost:8081', 'http://localhost:4321', 'http://localhost:5500'];
  let page = null;
  for (const u of candidates) {
    const r = await get(u, { accept: 'text/html' });
    if (r.status && r.text && /<html|<body|<div/i.test(r.text)) {
      page = { url: u, ...r };
      break;
    }
  }
  if (!page) {
    fail('Could not load your app page', `Pass its address: npx tactile doctor --url=http://localhost:3000`);
  } else {
    info(`Page ${page.url} (HTTP ${page.status})`);
    const m = page.text.match(/data-tactile-token="([a-f0-9]+)"/);
    if (!m) fail('The editor <script> is not in the page', 'Next.js: the root layout must contain a <body> tag. Restart the dev server after installing.');
    else if (m[1] !== token) fail('The page has an old token', 'Restart the dev server and hard-reload the page (Ctrl+Shift+R).');
    else ok('Editor script is in the page');
    const locs = [...new Set([...page.text.matchAll(/data-tactile="([^"]+)"/g)].map((x) => x[1]))];
    if (!locs.length) {
      fail('No elements are tagged in the HTML', 'Your components may be in files Tactile does not process. Send this report.');
    } else {
      ok(`${locs.length} tagged elements, e.g. ${locs.slice(0, 3).join(', ')}`);
      if (serverRoot) {
        let good = 0;
        const errors = [];
        for (const l of locs.slice(0, 15)) {
          const r = await get(`http://127.0.0.1:${port}/api/check?loc=${encodeURIComponent(l)}`, { host: `localhost:${port}`, 'x-tactile-token': token });
          if (r.status === 200) good++;
          else errors.push(`${l}: ${(() => { try { return JSON.parse(r.text).error; } catch { return r.status; } })()}`);
        }
        if (!errors.length) ok(`Source lookup works (${good} checked)`);
        else {
          fail(`Source lookup failed for ${errors.length} of ${good + errors.length} elements`);
          errors.slice(0, 5).forEach((e) => info(e));
        }
      }
    }
  }

  console.log(problems ? `\n  ${problems} problem(s) found. Copy this whole report and send it.\n` : `\n  Everything looks fine. If edits still fail, copy the red message shown in the page.\n`);
}
