// Child process of native.test.js: one platform's bundle, driven by touches. Prints what it saw as JSON.
const { argv, exit, stdout } = process;
const [, , os, base, file] = argv;
const fs = require('node:fs');
const run = require('./run-bundle.cjs');

const seen = { errors: [] };
console.error = (...a) => seen.errors.push(a.map((x) => String(x?.stack || x)).join(' ').slice(0, 400));
console.log = console.warn = () => {};
const source = () => fs.readFileSync(file, 'utf8');
const until = async (fn, what) => {
  for (const end = Date.now() + 5000; Date.now() < end; await new Promise((r) => setTimeout(r, 40))) {
    const v = fn();
    if (v) return v;
  }
  throw new Error('Timed out: ' + what);
};

(async () => {
  const url = `${base}/index.bundle?platform=${os}&dev=true&minify=false`;
  const app = run(await (await fetch(url)).text(), { bundleUrl: url, os });
  app.start('main');
  const named = (label) => app.all().find((n) => n.props.accessibilityLabel === label);
  const press = async (label) => app.touch(await until(() => named(label), label));
  const tap = async (match) => {
    app.ui.under = match;
    await app.touch(await until(() => app.all().find((n) => n.props.testID === 'tactile-touch'), 'touch layer'));
  };
  const title = (n) => n.viewName === 'RCTText' && app.text(n) === 'Hello from React Native';

  await press('✦ Edit');
  await tap(title);
  await until(() => named('Increase Size'), 'panel');
  seen.panel = app.all().filter((n) => n.viewName === 'RCTText').map(app.text).find((s) => /^App\.js:\d+$/.test(s));
  await until(() => app.all().some((n) => n.props.testID === 'tactile-outline'), 'outline around the element');
  await press('Increase Size');
  await until(() => /fontSize: 29/.test(source()), 'font size in the source');
  seen.size = true;
  const field = named('Text');
  app.event(field, 'topChange', { text: 'Edited on ' + os, eventCount: 1 });
  await new Promise((r) => setTimeout(r, 80));
  app.event(named('Text'), 'topSubmitEditing', { text: 'Edited on ' + os });
  await until(() => source().includes('Edited on ' + os), 'text in the source');
  seen.text = true;
  await press('Close');
  await press('Undo');
  await until(() => !source().includes('Edited on ' + os), 'undo');
  seen.undo = true;
})()
  .catch((e) => (seen.failed = e.message))
  .finally(() => stdout.write(JSON.stringify(seen), () => exit()));
