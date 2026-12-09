import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Editor } from '../src/editor.js';
import { transform } from '../src/transform.js';
import { transformMarkup, parseMarkup, markupRange } from '../src/markup.js';
import { injectScript } from '../src/inject-html.js';

function project(files, deps = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tactile-fw-'));
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ devDependencies: deps }));
  for (const [name, code] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), code);
  return { editor: new Editor(dir), read: (n) => fs.readFileSync(path.join(dir, n), 'utf8') };
}

// Location of the Nth `<tag` in a file.
function loc(code, tag, file, nth = 0) {
  let idx = -1;
  for (let i = 0; i <= nth; i++) idx = code.indexOf(`<${tag}`, idx + 1);
  const before = code.slice(0, idx);
  return `${file}:${before.split('\n').length}:${idx - before.lastIndexOf('\n') - 1}`;
}

const VUE = `<script setup>
const items = ['Alpha', 'Beta']
</script>

<template>
  <main style="padding: 8px">
    <h1 class="title">Hello</h1>
    <p>Count {{ n < 2 ? 'a' : 'b' }}</p>
    <router-link to="/x">Go</router-link>
    <li v-for="i in items">{{ i }}</li>
  </main>
</template>
`;

test('vue: tags only real HTML elements inside <template>', () => {
  const out = transformMarkup(VUE, '/p/src/App.vue', '/p').code;
  assert.match(out, /<main data-tactile="src\/App.vue:6:2"/);
  assert.match(out, /<h1 data-tactile="src\/App.vue:7:4" class="title">/);
  assert.doesNotMatch(out, /<router-link data-tactile/);
  assert.doesNotMatch(out, /<script setup data-tactile/);
});

test('svelte: blocks with "<" inside braces do not break parsing', () => {
  const code = `<main>\n  {#if a < b}\n    <p class="x">Hi</p>\n  {/if}\n</main>\n`;
  const tree = parseMarkup(code, markupRange(code, 'A.svelte'));
  assert.equal(tree.children[0].tag, 'main');
  assert.equal(tree.children[0].children.find((c) => c.type === 'el').tag, 'p');
});

test('vue: text, style, attr, move, delete', async () => {
  const { editor, read } = project({ 'App.vue': VUE });
  await editor.apply({ op: 'text', loc: loc(VUE, 'h1', 'App.vue'), value: 'Hi <there>' });
  assert.match(read('App.vue'), /<h1 class="title">Hi &lt;there&gt;<\/h1>/);
  await editor.apply({ op: 'style', loc: loc(VUE, 'main', 'App.vue'), props: { padding: '16px', color: '#ff0000' } });
  assert.match(read('App.vue'), /<main style="padding: 16px; color: #ff0000">/);
  await editor.apply({ op: 'attr', loc: loc(VUE, 'h1', 'App.vue'), name: 'id', value: 'top' });
  assert.match(read('App.vue'), /<h1 id="top" class="title">/);
  await editor.apply({ op: 'text', loc: loc(VUE, 'li', 'App.vue'), value: 'Gamma', oldText: 'Beta' });
  assert.match(read('App.vue'), /\['Alpha', 'Gamma'\]/);
  const cur = read('App.vue');
  await editor.apply({ op: 'move', loc: loc(cur, 'h1', 'App.vue'), dir: 'down' });
  assert.ok(read('App.vue').indexOf('<p>') < read('App.vue').indexOf('<h1'));
  await editor.undo();
  await editor.apply({ op: 'delete', loc: loc(cur, 'p', 'App.vue') });
  assert.doesNotMatch(read('App.vue'), /<p>/);
});

test('svelte + tailwind: class edits', async () => {
  const code = `<h1 class="text-xl font-bold">T</h1>\n`;
  const { editor, read } = project({ 'A.svelte': code }, { tailwindcss: '4' });
  await editor.apply({ op: 'style', loc: 'A.svelte:1:0', props: { fontSize: '36px' } });
  assert.equal(read('A.svelte'), `<h1 class="font-bold text-4xl">T</h1>\n`);
});

const RN = `import { StyleSheet, Text, View } from 'react-native';
export default function App() {
  return (
    <View style={styles.box}>
      <Text style={[styles.t, { margin: 4 }]}>Hi</Text>
      <Text>Plain</Text>
    </View>
  );
}
const styles = StyleSheet.create({ box: { flex: 1 }, t: { fontSize: 12 } });
`;

test('react native: tags host components with dataSet', () => {
  const out = transform(RN, '/p/App.js', '/p').code;
  assert.match(out, /<View dataSet=\{\{ tactile: "App.js:4:4" \}\} style/);
  assert.match(out, /<Text dataSet=\{\{ tactile: "App.js:6:6" \}\}>Plain/);
});

test('react native: style edits use arrays and unitless numbers', async () => {
  const { editor, read } = project({ 'App.js': RN });
  await editor.apply({ op: 'style', loc: loc(RN, 'View', 'App.js'), props: { padding: '20px' } });
  assert.match(read('App.js'), /<View style=\{\[styles.box, \{ padding: 20 \}\]\}>/);
  await editor.apply({ op: 'style', loc: loc(RN, 'Text', 'App.js'), props: { fontSize: '18px', opacity: '0.5' } });
  assert.match(read('App.js'), /<Text style=\{\[styles.t, \{ margin: 4, fontSize: 18, opacity: 0.5 \}\]\}>Hi/);
  await editor.apply({ op: 'style', loc: loc(RN, 'Text', 'App.js', 1), props: { color: '#111111' } });
  assert.match(read('App.js'), /<Text style=\{\{ color: "#111111" \}\}>Plain/);
});

test('html injection for server-rendered pages', () => {
  assert.equal(injectScript('<html><body><p>x</p></body></html>', '<s/>'), '<html><body><p>x</p><s/></body></html>');
  assert.equal(injectScript('<p data-tactile-token="1">', '<s/>'), '<p data-tactile-token="1">');
});
