// Source edits made by the page check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Editor } from '../src/editor.js';
import { applyTailwind, keepAt } from '../src/tailwind.js';

const BP = { sm: 640, md: 768, lg: 1024 };

test('keepAt: wider screens keep what they have', () => {
  assert.equal(keepAt('grid grid-cols-3 gap-6', ['gridTemplateColumns'], 'md', BP), 'grid grid-cols-3 md:grid-cols-3 gap-6');
  assert.equal(keepAt('grid grid-cols-3 sm:grid-cols-4', ['gridTemplateColumns'], 'md', BP), 'grid grid-cols-3 sm:grid-cols-4', 'sm already decides at md');
  assert.equal(keepAt('grid grid-cols-3 lg:grid-cols-4', ['gridTemplateColumns'], 'md', BP), 'grid grid-cols-3 md:grid-cols-3 lg:grid-cols-4');
  assert.equal(keepAt('flex gap-4', ['flexDirection'], 'md', BP), 'flex gap-4 md:flex-row');
  assert.equal(keepAt('text-red-500', ['fontSize'], 'md', BP), null, 'the size comes from somewhere else');
});

test('layout classes', () => {
  const tw = (list, props) => applyTailwind(list, props, { inPlace: true });
  assert.equal(tw('grid grid-cols-3 md:grid-cols-3 gap-6', { gridTemplateColumns: 'repeat(1, minmax(0, 1fr))' }), 'grid grid-cols-1 md:grid-cols-3 gap-6');
  assert.equal(tw('flex flex-row flex-1', { flexDirection: 'column', flexWrap: 'wrap' }), 'flex flex-col flex-1 flex-wrap');
  assert.equal(tw('px-4 py-2', { paddingTop: '4px', paddingBottom: '4px' }), 'px-4 py-[4px]');
  assert.equal(tw('gap-3', { rowGap: '16px' }), 'gap-x-3 gap-y-[16px]');
  assert.equal(tw('object-top object-fill', { objectFit: 'cover' }), 'object-top object-cover');
});

test('a trial edit is taken back exactly, and never someone else\'s edit', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tactile-trial-'));
  const file = path.join(root, 'A.jsx');
  const src = 'export default () => <div><a>One</a><a>Two</a></div>\n';
  fs.writeFileSync(file, src);
  const ed = new Editor(root);
  const at = (s) => `A.jsx:1:${src.indexOf(s)}`;
  await ed.apply({ op: 'text', loc: at('<a>One'), value: 'Uno' });
  await ed.undo();
  // One edit for both links, although the first moves the second.
  await ed.asTrial('t1', () => ed.apply({ op: 'style', loc: at('<a>One'), also: [at('<a>Two')], props: { color: '#111' } }));
  assert.equal(fs.readFileSync(file, 'utf8').match(/#111/g).length, 2);
  await ed.undo({ discard: 't1' });
  assert.equal(fs.readFileSync(file, 'utf8'), src);
  assert.equal(ed.redoStack.length, 1, 'the earlier redo step is still there');

  await ed.asTrial('t2', () => ed.apply({ op: 'style', loc: at('<a>Two'), props: { color: '#222' } }));
  await ed.apply({ op: 'text', loc: at('<a>One'), value: 'Mine' });
  await assert.rejects(ed.undo({ discard: 't2' }), /Another edit was made/);
  assert.match(fs.readFileSync(file, 'utf8'), /Mine/);
  await assert.rejects(ed.apply({ op: 'style', loc: at('<a>One'), also: ['../x.jsx:1:0'], props: { color: '#333' } }));
});
