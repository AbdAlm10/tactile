import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Editor } from '../src/editor.js';

function setup(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tactile-'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{}');
  for (const [n, c] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, n)), { recursive: true });
    fs.writeFileSync(path.join(dir, n), c);
  }
  return { editor: new Editor(dir), read: (n) => fs.readFileSync(path.join(dir, n), 'utf8') };
}
const at = (code, needle, file) => {
  const i = code.indexOf(needle);
  const before = code.slice(0, i);
  return `${file}:${before.split('\n').length}:${i - before.lastIndexOf('\n') - 1}`;
};

test('text mixed with variables', async () => {
  const code = `export const A = ({ name }) => <p className="x">مرحبا {name}، أهلاً بك</p>;\n`;
  const { editor, read } = setup({ 'A.jsx': code });
  await editor.apply({ op: 'text', loc: at(code, '<p', 'A.jsx'), oldText: 'مرحبا أحمد، أهلاً بك', value: 'مرحبا أحمد، أهلاً وسهلاً بك' });
  assert.match(read('A.jsx'), /، أهلاً وسهلاً بك<\/p>/);
});

test('text from an i18n JSON file', async () => {
  const code = `import t from './t';\nexport const A = () => <h1>{t('home.title')}</h1>;\n`;
  const { editor, read } = setup({ 'A.jsx': code, 'messages/ar.json': '{\n  "home": { "title": "لوحة التحكم" }\n}\n', 'messages/en.json': '{ "home": { "title": "Dashboard" } }' });
  await editor.apply({ op: 'text', loc: at(code, '<h1', 'A.jsx'), oldText: 'لوحة التحكم', value: 'الرئيسية' });
  assert.match(read('messages/ar.json'), /"title": "الرئيسية"/);
});

test('text passed as a prop from the parent, preferring the importing file', async () => {
  const card = `export const Card = ({ title }) => <h2>{title}</h2>;\n`;
  const page = `import { Card } from './Card';\nexport default () => <Card title="Fast delivery" />;\n`;
  const other = `export const x = "Fast delivery";\n`;
  const { editor, read } = setup({ 'Card.jsx': card, 'page.jsx': page, 'other.js': other });
  await editor.apply({ op: 'text', loc: at(card, '<h2', 'Card.jsx'), oldText: 'Fast delivery', value: 'Faster delivery' });
  assert.match(read('page.jsx'), /title="Faster delivery"/);
  assert.match(read('other.js'), /"Fast delivery"/);
});

test('template literal with expressions', async () => {
  const code = 'export const A = ({ n }) => <span>{`You have ${n} new messages`}</span>;\n';
  const { editor, read } = setup({ 'A.jsx': code });
  await editor.apply({ op: 'text', loc: at(code, '<span', 'A.jsx'), oldText: 'You have 3 new messages', value: 'You have 3 unread messages' });
  assert.match(read('A.jsx'), /`You have \$\{n\} unread messages`/);
});
