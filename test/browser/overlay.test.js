// Drives the real editor in a browser against a copy of examples/vite-react.
// Needs Playwright and the example's dependencies:
//   npm i --no-save playwright && npx playwright install chromium && npm ci --prefix examples/vite-react
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const example = path.join(repo, 'examples', 'vite-react');
const PORT = 5391;
let dir, server, browser, page;
const source = () => fs.readFileSync(path.join(dir, 'src/App.jsx'), 'utf8');

async function until(fn, what, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 80))) if (await fn()) return;
  assert.fail(`Timed out: ${what}\n${source()}`);
}

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tactile-e2e-'));
  fs.cpSync(example, dir, { recursive: true, filter: (f) => !f.includes('node_modules') });
  fs.mkdirSync(path.join(dir, 'node_modules'));
  for (const n of fs.readdirSync(path.join(example, 'node_modules'))) {
    if (n !== '.cache' && n !== '.vite') fs.symlinkSync(path.join(example, 'node_modules', n), path.join(dir, 'node_modules', n), 'junction');
  }
  fs.writeFileSync(path.join(dir, 'src/index.css'), '@import "tailwindcss";\n@theme { --color-brand: #5b21b6; }\n');
  server = spawn(process.execPath, [path.join(example, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { cwd: dir, env: { ...process.env, TACTILE_PORT: '7391' }, stdio: 'inherit' });
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1200, height: 900 }, locale: 'en-US' });
  await until(() => fetch(`http://localhost:${PORT}`).then((r) => r.ok, () => false), 'dev server');
  await page.goto(`http://localhost:${PORT}`);
  await page.waitForSelector('h1');
  await page.keyboard.press('Alt+t');
});
after(async () => {
  await browser?.close();
  server?.kill();
});

test('padding is written with the project spacing scale', async () => {
  await page.click('h1');
  const field = page.locator('.num input[data-k=padding]');
  await field.fill('24');
  await until(() => /<h1 className="[^"]*\bp-6\b/.test(source()), 'p-6 in the source');
  await until(() => page.$eval('h1', (e) => getComputedStyle(e).paddingTop === '24px' && !e.style.padding), 'the real style replaces the preview');
});

test('editing one screen size adds md: and leaves the rest alone', async () => {
  await page.selectOption('[data-scope=screen]', 'md');
  await page.locator('.num input[data-k=padding]').fill('40');
  await until(() => /\bp-6\b[^"]*md:p-10/.test(source()), 'md:p-10 next to p-6');
  await until(() => page.$eval('h1', (e) => getComputedStyle(e).paddingTop === '40px' && !e.style.padding), 'md style applied');
  await page.setViewportSize({ width: 500, height: 900 });
  await until(() => page.$eval('h1', (e) => getComputedStyle(e).paddingTop === '24px'), 'small screens keep 24px');
  await page.setViewportSize({ width: 1200, height: 900 });
});

test('editing the base style explains that md: wins', async () => {
  await page.selectOption('[data-scope=screen]', '');
  await page.locator('.num input[data-k=padding]').fill('8');
  await page.locator('.toast.err', { hasText: 'md: sets this' }).waitFor();
});

test('hover style and project color', async () => {
  await page.selectOption('[data-scope=pseudo]', 'hover');
  await page.click('[data-token=color][data-hex="#5b21b6"]');
  await until(() => /hover:text-brand/.test(source()), 'hover:text-brand');
  await page.selectOption('[data-scope=pseudo]', '');
});

test('undo restores the file', async () => {
  await page.click('[data-a=undo]');
  await until(() => !/hover:text-brand/.test(source()), 'undo');
});

test('every control of the editor has an accessible name', async () => {
  const unnamed = await page.evaluate(() => {
    const root = document.querySelector('tactile-overlay').shadowRoot;
    return [...root.querySelectorAll('button, input, select, textarea, a')]
      .filter((n) => n.offsetParent && !n.getAttribute('aria-label') && !n.title && !n.placeholder && !n.textContent.trim() && !n.closest('label'))
      .map((n) => n.outerHTML.slice(0, 120));
  });
  assert.deepEqual(unnamed, []);
});
