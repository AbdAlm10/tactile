import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Editor } from '../src/editor.js';
import { applyTailwind, parseClass } from '../src/tailwind.js';
import { toHex } from '../src/color.js';
import { loadTokens } from '../src/tokens.js';

const THEME = `@theme default {
  --color-slate-600: oklch(44.6% 0.043 257.281); --color-white: #fff;
  --breakpoint-md: 48rem; --breakpoint-lg: 64rem;
  --spacing: 0.25rem;
  --text-xl: 1.25rem; --text-xl--line-height: calc(1.75 / 1.25);
  --radius-lg: 0.5rem; --leading-tight: 1.25;
}`;

function project(code, { css = '', name = 'App.jsx' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tactile-tok-'));
  const put = (f, s) => {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), s);
  };
  put('package.json', '{"devDependencies":{"tailwindcss":"4"}}');
  put('node_modules/tailwindcss/package.json', '{"name":"tailwindcss","version":"4.1.0"}');
  put('node_modules/tailwindcss/theme.css', THEME);
  put('src/index.css', css);
  put(name, code);
  return { dir, editor: new Editor(dir), read: () => fs.readFileSync(path.join(dir, name), 'utf8') };
}
const at = (code, needle, name = 'App.jsx') => {
  const i = code.indexOf(needle);
  const before = code.slice(0, i);
  return `${name}:${before.split('\n').length}:${i - before.lastIndexOf('\n') - 1}`;
};

test('colors: every CSS notation becomes the same hex', () => {
  assert.equal(toHex('oklch(44.6% 0.043 257.281)'), '#45556c'); // slate-600, as browsers paint it
  assert.equal(toHex('hsl(222 47% 11%)'), '#0f1729');
  assert.equal(toHex('rgb(255, 0, 0)'), '#ff0000');
  assert.equal(toHex('rgb(255 0 0 / 50%)'), null);
  assert.equal(toHex('var(--x)'), null);
});

test('class parsing: variants, important marks, colons inside brackets', () => {
  assert.deepEqual(parseClass('md:hover:!p-4'), { variant: 'md:hover', important: 'before', base: 'p-4' });
  assert.deepEqual(parseClass('p-4!'), { variant: '', important: 'after', base: 'p-4' });
  assert.deepEqual(parseClass('text-[color:var(--x)]'), { variant: '', important: '', base: 'text-[color:var(--x)]' });
  assert.deepEqual(parseClass('[&:hover]:p-2'), { variant: '[&:hover]', important: '', base: 'p-2' });
});

test('variants: only the edited screen size or state changes', () => {
  const cls = 'p-4 md:p-6 hover:p-2 md:hover:p-1';
  assert.equal(applyTailwind(cls, { padding: '40px' }, { variant: 'md' }), 'p-4 hover:p-2 md:hover:p-1 md:p-[40px]');
  assert.equal(applyTailwind(cls, { padding: null }, { variant: 'hover' }), 'p-4 md:p-6 md:hover:p-1');
  assert.equal(applyTailwind('md:p-6', { paddingTop: '1px' }, { variant: 'md' }), 'md:pr-6 md:pb-6 md:pl-6 md:pt-[1px]');
  assert.equal(applyTailwind('text-[color:var(--x)]', { color: '#111111' }), 'text-[#111111]');
});

test('edits use the project design tokens when the value is one', async () => {
  const code = `export default () => <h1 className="p-1">Hi</h1>\n`;
  const { editor, read } = project(code, { css: '@import "tailwindcss";\n@theme { --color-brand: #5b21b6; --spacing-gutter: 18px; --breakpoint-lg: initial; }\n:root { --ink: #101820; }\n@theme inline { --color-ink: var(--ink); }' });
  const loc = at(code, '<h1');
  await editor.apply({ op: 'style', loc, props: { padding: '24px', color: '#45556c', backgroundColor: '#5b21b6', fontSize: '20px', borderRadius: '8px', borderWidth: '1px', borderColor: '#101820', opacity: '0.5', marginTop: '-8px' } });
  assert.match(read(), /className="p-6 text-slate-600 bg-brand text-xl rounded-lg border border-ink opacity-50 -mt-2"/);
  await editor.apply({ op: 'style', loc, props: { padding: '18px', marginTop: '23px' } });
  assert.match(read(), /p-gutter mt-\[23px\]/);
  assert.deepEqual(editor.tokens.breakpoints, { md: 768 });
});

test('a page with a different root font size gets the token that really has that size', async () => {
  const code = `export default () => <h1 className="p-1">Hi</h1>\n`;
  const { editor, read } = project(code);
  await editor.apply({ op: 'style', loc: at(code, '<h1'), props: { padding: '15px' }, rem: 10 });
  assert.match(read(), /className="p-6"/);
});

test('screen-size edits move a conflicting inline style into classes', async () => {
  const code = `export default () => <h1 style={{ padding: 12, color: 'red' }}>Hi</h1>\n`;
  const { editor, read } = project(code);
  await editor.apply({ op: 'style', loc: at(code, '<h1'), props: { padding: '24px' }, variant: 'md' });
  assert.match(read(), /<h1 className="p-3 md:p-6" style=\{\{ color: 'red' \}\}>/);
  const r = await editor.apply({ op: 'style', loc: at(code, '<h1'), props: { padding: '8px' } });
  assert.deepEqual(r.overrides, ['md']);
  await assert.rejects(editor.apply({ op: 'style', loc: at(code, '<h1'), props: { padding: '8px' }, variant: 'md" onclick="x' }), /Unknown screen size/);
});

test('screen-size edits work in Vue templates', async () => {
  const code = `<template>\n  <h1 class="p-1" style="padding: 12px">Hi</h1>\n</template>\n`;
  const { editor, read } = project(code, { name: 'App.vue' });
  await editor.apply({ op: 'style', loc: at(code, '<h1', 'App.vue'), props: { padding: '24px' }, variant: 'md' });
  assert.match(read(), /<h1 class="p-3 md:p-6">/);
});

test('screen-size edits without Tailwind explain why they cannot be done', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tactile-tok-'));
  fs.writeFileSync(path.join(dir, 'App.jsx'), 'export default () => <p>x</p>\n');
  await assert.rejects(new Editor(dir).apply({ op: 'style', loc: 'App.jsx:1:21', props: { padding: '8px' }, variant: 'md' }), /need Tailwind/);
  assert.equal(loadTokens(dir), null);
});

test('editing the top padding leaves px-4 in one piece', () => {
  assert.equal(applyTailwind('px-4 py-2', { paddingTop: '4px' }), 'px-4 pb-2 pt-[4px]');
});
