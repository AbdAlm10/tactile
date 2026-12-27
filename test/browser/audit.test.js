// The page check end to end: a page with known defects is measured, fixed in the source and measured again.
// Same needs as overlay.test.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PageChecker, toMarkdown } from '../../src/headless.js';
import { McpServer } from '../../src/mcp.js';

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const example = path.join(repo, 'examples', 'vite-react');
const bin = path.join(repo, 'bin', 'tactile.js');
const checker = new PageChecker({ root: example });
const cleanup = [];

const BAD = `export default function App() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <nav className="flex gap-6 p-4 text-sm"><a href="#a">Features</a><a href="#b">Pricing</a></nav>
      <p className="px-4 text-lg text-slate-300">Every change you make here is written straight back into the source code.</p>
      <section className="grid grid-cols-3 gap-6 p-4">
        <div className="rounded-xl bg-white p-[23px]"><h3>Click to select</h3><p>Hover anything on the page, click it, and its properties show up in the panel.</p></div>
        <div className="rounded-xl bg-white p-[23px]"><h3>Edit in place</h3><p>Double-click any text to rewrite it. Press Enter and it is saved to your code.</p></div>
        <div className="rounded-xl bg-white p-[23px]"><h3>Ask the AI</h3><p>Describe bigger changes in plain words and the assistant edits the component.</p></div>
      </section>
      <p lang="ar" className="p-4 tracking-wide">هذا نص عربي للتجربة، ويجب أن يظهر من اليمين إلى اليسار</p>
    </main>
  )
}
`;
const HTML = `<!doctype html>
<html><head><meta name="viewport" content="width=device-width"><style>.row{display:flex;gap:16px}.row div{width:250px;flex:none}</style></head>
<body>
<p style="color: #bbbbbb">This text is too light to read on a white page.</p>
<div class="row"><div>One</div><div>Two</div><div>Three</div></div>
</body></html>
`;

// Stands in for the `claude` CLI: runs whatever the test puts in ai.sh.
const fake = fs.mkdtempSync(path.join(os.tmpdir(), 'tactile-claude-'));
fs.writeFileSync(path.join(fake, 'claude'), `#!/bin/sh\ncat > /dev/null\n. ${fake}/ai.sh\n`, { mode: 0o755 });

async function start(name, args, cwd, port) {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, TACTILE_PORT: String(port + 2000), TACTILE_AI: 'claude-code', PATH: fake + path.delimiter + process.env.PATH }, stdio: 'ignore' });
  cleanup.push(() => child.kill());
  for (const end = Date.now() + 20_000; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (await fetch(`http://localhost:${port}`).then((r) => r.ok, () => false)) return `http://localhost:${port}`;
  throw new Error(`${name} did not start`);
}

let app, site, appFile, siteFile;
before(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tactile-audit-'));
  fs.cpSync(example, dir, { recursive: true, filter: (f) => !f.includes('node_modules') });
  fs.mkdirSync(path.join(dir, 'node_modules'));
  for (const n of fs.readdirSync(path.join(example, 'node_modules'))) if (n !== '.cache' && n !== '.vite') fs.symlinkSync(path.join(example, 'node_modules', n), path.join(dir, 'node_modules', n), 'junction');
  appFile = path.join(dir, 'src/App.jsx');
  fs.writeFileSync(appFile, BAD);
  const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'tactile-site-'));
  siteFile = path.join(plain, 'index.html');
  fs.writeFileSync(siteFile, HTML);
  [app, site] = await Promise.all([
    start('vite', [path.join(example, 'node_modules/vite/bin/vite.js'), '--port', '5393', '--strictPort'], dir, 5393),
    start('serve', [bin, 'serve', plain, '--port=5394'], plain, 5394),
  ]);
});
after(async () => {
  await checker.close();
  cleanup.forEach((f) => f());
});

const rules = (r) => [...new Set(r.issues.filter((i) => i.level !== 'advice').map((i) => i.rule))].sort();

test('finds the known defects and names their source lines', async () => {
  const report = await checker.check(app);
  assert.deepEqual(rules(report), ['arabic-direction', 'arabic-spacing', 'contrast', 'spacing-scale', 'text-cramped', 'text-overflow', 'touch-target']);
  const c = report.issues.find((i) => i.rule === 'contrast');
  assert.match(c.loc, /^src\/App\.jsx:5:/);
  assert.deepEqual([c.value, c.need, c.widths], ['1.42:1', '4.5:1', [375, 768, 1440]]);
  assert.match(toMarkdown(report), /\| 🔴 \| Text is hard to read/);
});

test('MCP: check, fix one rule, verify own edits, locate', async () => {
  const mcp = new McpServer({ checker });
  const call = async (name, args) => {
    const { result } = await mcp.handle({ id: 1, method: 'tools/call', params: { name, arguments: { url: app, ...args } } });
    assert.ok(!result.isError, result.content[0].text);
    return JSON.parse(result.content[0].text);
  };
  await call('check_page');
  const { fixed, left } = await call('fix_issues', { ids: ['contrast'] });
  assert.deepEqual(fixed.map((f) => f.source.slice(0, 13)), ['src/App.jsx:5']);
  assert.ok(left.length && !left.some((i) => i.id.startsWith('contrast')));
  assert.match(fs.readFileSync(appFile, 'utf8'), /px-4 text-lg text-slate-500/);
  // An agent now breaks something else.
  fs.writeFileSync(appFile, fs.readFileSync(appFile, 'utf8').replace('text-slate-500', 'text-slate-200'));
  await new Promise((r) => setTimeout(r, 300));
  const v = await call('verify');
  assert.equal(v.ok, false);
  assert.deepEqual(v.new.map((i) => i.id.split('@')[0]), ['contrast']);
  assert.match((await call('locate', { text: 'Ask the AI' })).elements[0].loc, /^src\/App\.jsx:9:/);
  const { result } = await mcp.handle({ id: 2, method: 'tools/call', params: { name: 'check_page', arguments: { url: 'http://localhost:5399' } } });
  assert.match(result.content[0].text, /Nothing is running/);
});

test('fixes everything in the source, with project tokens and only below the width that already worked', async () => {
  const run = spawnSync(process.execPath, [bin, 'audit', app, '--fix', '--json'], { encoding: 'utf8', timeout: 60_000, cwd: example });
  assert.equal(run.status, 0, run.stderr + run.stdout);
  const report = JSON.parse(run.stdout);
  assert.deepEqual(rules(report), []);
  const code = fs.readFileSync(appFile, 'utf8');
  assert.match(code, /text-lg text-slate-500/);
  assert.match(code, /grid grid-cols-1 md:grid-cols-3 gap-6/);
  assert.equal(code.match(/bg-white p-6"/g).length, 3);
  assert.match(code, /<a className="py-1" href="#a">Features<\/a><a className="py-1" href="#b">/);
  assert.match(code, /dir="rtl" lang="ar"/);
  assert.doesNotMatch(code, /tracking-wide/);
});

test('plain HTML without Tailwind: inline fixes, and a fix that fails is taken back', async () => {
  const before = await checker.check(site);
  assert.deepEqual(rules(before), ['contrast', 'page-overflow']);
  const { results } = await checker.fix(site);
  const code = fs.readFileSync(siteFile, 'utf8');
  assert.match(code, /<div style="flex-wrap: wrap" class="row">/);
  assert.match(code, /<p style="color: #[0-9a-f]{6}">/);
  assert.ok(results.every((r) => r.status === 'fixed'), JSON.stringify(results));
  assert.deepEqual(rules(await checker.check(site)), []);
});

test('an unsolvable problem changes nothing and leaves undo and redo alone', async () => {
  // The image does not exist: no formatting change can fix that.
  fs.writeFileSync(siteFile, HTML.replace('</body>', '<img src="/missing.png" alt="Team photo" width="200" height="100">\n</body>').replace('#bbbbbb', '#333333').replace('flex:none', ''));
  const was = fs.readFileSync(siteFile, 'utf8');
  await new Promise((r) => setTimeout(r, 300));
  const { results } = await checker.fix(site);
  assert.deepEqual(results.map((r) => [r.rule, r.status]), [['image-broken', 'open']]);
  assert.equal(fs.readFileSync(siteFile, 'utf8'), was);
});

test('in the editor: check, fix all, and the page itself updates (also without hot reload)', async () => {
  fs.writeFileSync(siteFile, HTML);
  await new Promise((r) => setTimeout(r, 300));
  const { page, close } = await (await checker.browser()).page(1200, 800);
  try {
    await page.goto(site);
    await page.keyboard.press('Alt+t');
    await page.click('[data-a=check]');
    await page.click('.checks [data-c=all]');
    await page.waitForSelector('.checks[aria-busy=false] li i.fixed');
    assert.equal(await page.locator('.checks li i.fixed').count(), 2);
    assert.equal(await page.locator('.checks li i.error').count(), 0);
    await Promise.all([page.waitForEvent('load'), page.click('.checks [data-c=close]')]);
    assert.equal(await page.$eval('.row', (e) => getComputedStyle(e).flexWrap), 'wrap');
    assert.equal(page.frames().length, 1);
  } finally {
    await close();
  }
});

test('a fix whose measurement was interrupted is taken back on the next start', async () => {
  fs.writeFileSync(siteFile, HTML);
  await new Promise((r) => setTimeout(r, 300));
  const { page, close } = await (await checker.browser()).page(1200, 800);
  try {
    const trial = (id) => page.evaluate(async (id) => {
      const s = document.querySelector('script[data-tactile-token]');
      sessionStorage.setItem('tactile:trial', id);
      const post = (body) => fetch(new URL('/api/edit', s.src), { method: 'POST', headers: { 'content-type': 'application/json', 'x-tactile-token': s.getAttribute('data-tactile-token') }, body: JSON.stringify(body) }).then((r) => r.json());
      const loc = document.querySelector('p').dataset.tactile;
      await post({ op: 'style', loc, props: { fontSize: '40px' }, trial: id });
    }, id);
    await page.goto(site);
    await trial('one').catch(() => {}); // the page may already be reloading
    await page.goto(site);
    for (const end = Date.now() + 4000; Date.now() < end && fs.readFileSync(siteFile, 'utf8').includes('40px'); ) await new Promise((r) => setTimeout(r, 50));
    assert.equal(fs.readFileSync(siteFile, 'utf8'), HTML);
  } finally {
    await close();
  }
});

test('AI fixes go through the same check: good ones stay, bad and failed ones are taken back', { skip: process.platform === 'win32' }, async () => {
  const broken = HTML.replace('</body>', '<img src="/missing.png" alt="Team photo" width="100" height="100">\n</body>').replace('#bbbbbb', '#333333').replace('flex:none', '');
  const attempt = async (script) => {
    fs.writeFileSync(siteFile, broken);
    fs.writeFileSync(path.join(fake, 'ai.sh'), script);
    await new Promise((r) => setTimeout(r, 300));
    const { results } = await checker.fix(site, { ai: true });
    return [results[0].status, results[0].by, fs.readFileSync(siteFile, 'utf8') === broken];
  };
  const edit = (a, b) => `sed "s#${a}#${b}#" index.html > .t && cat .t > index.html && rm .t; echo Done`;
  const pixel = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  assert.deepEqual(await attempt(edit('/missing.png', pixel)), ['fixed', 'ai', false]);
  assert.deepEqual(await attempt(edit('/missing.png', '/other.png')), ['open', undefined, true], 'does not solve it');
  assert.deepEqual(await attempt(edit('/missing.png', pixel).replace('echo Done', edit('333333', 'eeeeee'))), ['open', undefined, true], 'breaks the contrast');
  assert.deepEqual(await attempt(edit('/missing.png', '/half.png').replace('echo Done', 'exit 1')), ['open', undefined, true], 'fails half way');
});

test('no alarm for disabled controls or for the height around a single line; same colors are one line in the report', async () => {
  const off = (attrs) => `<button ${attrs} style="background:#ffc800;color:#fff;opacity:.65;padding:12px 24px;border:0">Send</button>`;
  const page = (body) => fs.writeFileSync(siteFile, `<!doctype html>\n<html><head><meta name="viewport" content="width=device-width"></head>\n<body>\n${body}\n</body></html>\n`);
  page([off('class="disabled"'), off('style-off'), '<div style="font-size:16px;line-height:1;padding:32px">Menu</div>', '<p style="color:#bbbbbb">First light text</p>', '<p style="color:#bbbbbb">Second light text</p>'].join('\n').replace('style-off style="', 'style="pointer-events:none;'));
  await new Promise((r) => setTimeout(r, 300));
  const report = await checker.check(site, {});
  assert.deepEqual(report.issues.map((i) => [i.rule, i.text]), [['contrast', 'First light text'], ['contrast', 'Second light text']]);
  const rows = toMarkdown(report).split('\n').filter((l) => l.includes('hard to read'));
  assert.equal(rows.length, 1);
  assert.match(rows[0], /#bbbbbb on #ffffff.*and 1 more place/);
});

test('white text on a section color is not turned dark: the check says what would help and leaves the design alone', async () => {
  const html = '<!doctype html>\n<html><head><meta name="viewport" content="width=device-width"></head>\n<body>\n<section style="background-color:#1abc9c;color:#ffffff;padding:171px 20px"><h2>About</h2><p>White text on the brand color.</p></section>\n</body></html>\n';
  fs.writeFileSync(siteFile, html);
  await new Promise((r) => setTimeout(r, 300));
  const { results } = await checker.fix(site, {});
  assert.deepEqual(results.map((r) => [r.rule, r.status]), [['contrast', 'open'], ['contrast', 'open']]);
  assert.match(results[0].hint, /^#ffffff text needs a background like #[0-9a-f]{6} instead of #1abc9c$/);
  assert.equal(fs.readFileSync(siteFile, 'utf8'), html);
});
