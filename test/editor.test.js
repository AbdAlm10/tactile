import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Editor } from '../src/editor.js';
import { transform } from '../src/transform.js';
import { applyTailwind } from '../src/tailwind.js';

function project(files, { tailwind = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tactile-'));
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ devDependencies: tailwind ? { tailwindcss: '4' } : {} }));
  for (const [name, code] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), code);
  }
  const editor = new Editor(dir);
  const read = (name = 'App.jsx') => fs.readFileSync(path.join(dir, name), 'utf8');
  return { dir, editor, read };
}

/** Location of the Nth occurrence of `<tag` in the file, as data-tactile would encode it. */
function loc(code, tag, nth = 0, file = 'App.jsx') {
  let idx = -1;
  for (let i = 0; i <= nth; i++) idx = code.indexOf(`<${tag}`, idx + 1);
  const before = code.slice(0, idx);
  const line = before.split('\n').length;
  const col = idx - before.lastIndexOf('\n') - 1;
  return `${file}:${line}:${col}`;
}

const APP = `export default function App() {
  return (
    <main className="p-4">
      <h1 className="text-xl font-bold text-slate-900">Hello</h1>
      <p style={{ color: 'red', fontSize: 14 }}>First</p>
      <p>Second</p>
      <a href="/x">Link</a>
    </main>
  )
}
`;

test('transform tags host elements and components, not fragments', () => {
  const out = transform('const A = () => <div><Foo/><span>x</span><motion.p/><Fragment/><Ctx.Provider/></div>', '/p/src/A.jsx', '/p');
  assert.match(out.code, /<div data-tactile="src\/A.jsx:1:16">/);
  assert.match(out.code, /<span data-tactile="src\/A.jsx:1:27">/);
  assert.match(out.code, /<Foo data-tactile="src\/A.jsx:1:21"\/>/);
  assert.match(out.code, /<motion.p data-tactile=/);
  assert.doesNotMatch(out.code, /<Fragment data-tactile|Provider data-tactile/);
});

test('tailwind: replaces size/color classes, keeps variants', () => {
  assert.equal(applyTailwind('text-xl md:text-3xl text-slate-900 font-bold', { fontSize: '24px', color: '#ff0000' }), 'md:text-3xl font-bold text-2xl text-[#ff0000]');
  assert.equal(applyTailwind('bg-white bg-cover p-4 px-2', { backgroundColor: '#000000', padding: '8px' }), 'bg-cover bg-[#000000] p-[8px]');
});

test('text edit', async () => {
  const { editor, read } = project({ 'App.jsx': APP });
  await editor.apply({ op: 'text', loc: loc(APP, 'h1'), value: 'Hi {there} <you>' });
  assert.match(read(), /<h1 className="text-xl font-bold text-slate-900">Hi \{'\{'\}there\{'\}'\} \{'<'\}you\{'>'\}<\/h1>/);
});

test('text from a data array (fallback search)', async () => {
  const code = `const items = [{ label: 'Alpha' }]\nexport default () => <ul>{items.map((i) => <li>{i.label}</li>)}</ul>\n`;
  const { editor, read } = project({ 'App.jsx': code });
  await editor.apply({ op: 'text', loc: loc(code, 'li'), value: 'Beta', oldText: 'Alpha' });
  assert.match(read(), /label: 'Beta'/);
});

test('style via tailwind classes', async () => {
  const { editor, read } = project({ 'App.jsx': APP }, { tailwind: true });
  const r = await editor.apply({ op: 'style', loc: loc(APP, 'h1'), props: { fontSize: '30px', color: '#123456' } });
  assert.equal(r.strategy, 'tailwind');
  assert.match(read(), /<h1 className="font-bold text-3xl text-\[#123456\]">/);
});

test('style via tailwind inside cn()', async () => {
  const code = `export default () => <div className={cn("p-2 rounded", x && "y")}>a</div>\n`;
  const { editor, read } = project({ 'App.jsx': code }, { tailwind: true });
  await editor.apply({ op: 'style', loc: loc(code, 'div'), props: { borderRadius: '12px' } });
  assert.match(read(), /cn\("p-2 rounded-\[12px\]", x && "y"\)/);
});

test('style via inline style object', async () => {
  const { editor, read } = project({ 'App.jsx': APP });
  await editor.apply({ op: 'style', loc: loc(APP, 'p'), props: { fontSize: '20px', color: null, fontWeight: '700' } });
  assert.match(read(), /<p style=\{\{ fontSize: 20, fontWeight: "700" \}\}>First<\/p>/);
  await editor.apply({ op: 'style', loc: loc(APP, 'p', 1), props: { margin: '4px' } });
  assert.match(read(), /<p style=\{\{ margin: "4px" \}\}>Second<\/p>/);
});

test('delete, duplicate, move, attr, undo/redo', async () => {
  const { editor, read } = project({ 'App.jsx': APP });
  await editor.apply({ op: 'duplicate', loc: loc(APP, 'a') });
  assert.equal(read().match(/<a href/g).length, 2);
  await editor.undo();
  assert.equal(read(), APP);
  await editor.redo();
  assert.equal(read().match(/<a href/g).length, 2);
  await editor.undo();

  const moved = await editor.apply({ op: 'move', loc: loc(APP, 'h1'), dir: 'down' });
  assert.ok(read().indexOf('First') < read().indexOf('Hello'));
  assert.equal(moved.newLoc, loc(read(), 'h1'));
  await editor.undo();

  await editor.apply({ op: 'attr', loc: loc(APP, 'a'), name: 'href', value: 'https://example.com' });
  assert.match(read(), /<a href="https:\/\/example.com">/);
  await editor.undo();

  await editor.apply({ op: 'delete', loc: loc(APP, 'p', 1) });
  assert.doesNotMatch(read(), /Second/);
  assert.match(read(), /First<\/p>\n      <a href/);
});

test('refuses to move a component root', async () => {
  const { editor } = project({ 'App.jsx': APP });
  await assert.rejects(editor.apply({ op: 'move', loc: loc(APP, 'main'), dir: -1 }), /root of its component/);
});

test('rejects paths outside the project', async () => {
  const { editor } = project({ 'App.jsx': APP });
  await assert.rejects(editor.apply({ op: 'delete', loc: '../../etc/passwd:1:0' }), /outside the project/);
});
