import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Editor } from '../src/editor.js';
import { candidates, chooseModel } from '../src/providers.js';

function setup(code) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tactile-'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{}');
  fs.writeFileSync(path.join(dir, 'App.jsx'), code);
  return { editor: new Editor(dir), read: () => fs.readFileSync(path.join(dir, 'App.jsx'), 'utf8') };
}
const at = (code, needle) => {
  const i = code.indexOf(needle);
  const before = code.slice(0, i);
  return `App.jsx:${before.split('\n').length}:${i - before.lastIndexOf('\n') - 1}`;
};

test('delete works on component roots and elements inside expressions', async () => {
  const code = `export function Card() {\n  return (\n    <div className="card">hi</div>\n  );\n}\nexport const List = ({ items, open }) => (\n  <ul>\n    {open && <b>x</b>}\n    {items.map((i) => <li key={i}>{i}</li>)}\n    {open ? <i>a</i> : <em>b</em>}\n  </ul>\n);\n`;
  const { editor, read } = setup(code);
  await editor.apply({ op: 'delete', loc: at(code, '<div') });
  assert.match(read(), /return \(\n\s+null\n\s+\);/);
  for (const tag of ['<b>', '<li', '<i>']) {
    const cur = read();
    await editor.apply({ op: 'delete', loc: at(cur, tag) });
  }
  const out = read();
  assert.match(out, /\{open && null\}/);
  assert.match(out, /items\.map\(\(i\) => null\)/);
  assert.match(out, /open \? null : <em>b<\/em>/);
});

test('providers are detected from the key and the newest model is picked', () => {
  assert.deepEqual(candidates('sk-ant-api03-x'), ['anthropic']);
  assert.deepEqual(candidates('AIzaSyX'), ['gemini']);
  assert.deepEqual(candidates('sk-proj-abc'), ['openai']);
  assert.deepEqual(candidates('gsk_abc'), ['groq']);
  assert.equal(chooseModel('openai', ['gpt-4o', 'gpt-5', 'gpt-5.2', 'gpt-5.2-mini', 'dall-e-3']), 'gpt-5.2');
  assert.equal(chooseModel('gemini', ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-3-pro']), 'gemini-3-pro');
  assert.equal(chooseModel('anthropic', ['claude-sonnet-5-5', 'claude-opus-5-5']), 'claude-opus-5-5');
  assert.equal(chooseModel('xai', ['grok-3', 'grok-4', 'grok-2-image']), 'grok-4');
});

test('duplicate and move work on roots and inside expressions', async () => {
  const code = `export const A = ({ open }) => (\n  <section>\n    <h1>t</h1>\n    {open && <b>x</b>}\n  </section>\n);\nexport const B = () => <p>root</p>;\n`;
  const { editor, read } = setup(code);
  const r = await editor.apply({ op: 'move', loc: at(code, '<b>'), dir: 'up' });
  assert.match(read(), /<section>\n\s+\{open && <b>x<\/b>\}\n\s+<h1>t<\/h1>/);
  assert.equal(r.newLoc, at(read(), '<b>'));
  await editor.apply({ op: 'duplicate', loc: at(read(), '<p>') });
  assert.match(read(), /=> <><p>root<\/p><p>root<\/p><\/>;/);
  await editor.apply({ op: 'duplicate', loc: at(read(), '<b>') });
  assert.match(read(), /open && <><b>x<\/b><b>x<\/b><\/>/);
});

test('overlay version matches package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const overlay = fs.readFileSync(new URL('../overlay/overlay.js', import.meta.url), 'utf8');
  assert.equal(/const VERSION = '([^']+)'/.exec(overlay)[1], pkg.version);
});

test('icons: size prop and size-* classes', async () => {
  const code = `import { Bell } from 'lucide-react';\nexport const A = () => <div><Bell size={16} /><Bell className="size-4 text-red-500" /></div>;\n`;
  const { editor, read } = setup(code);
  fs.writeFileSync(path.join(path.dirname(editor.root + '/x'), 'package.json'), JSON.stringify({ dependencies: { tailwindcss: '4' } }));
  const ed = new Editor(editor.root);
  await ed.apply({ op: 'style', loc: at(code, '<Bell size'), props: { width: '24px', height: '24px' } });
  assert.match(read(), /<Bell size=\{24\} \/>/);
  await ed.apply({ op: 'style', loc: at(read(), '<Bell className'), props: { width: '20px', height: '20px' } });
  assert.match(read(), /className="text-red-500 w-\[20px\] h-\[20px\]"/);
});
