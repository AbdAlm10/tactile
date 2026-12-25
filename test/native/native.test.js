// The in-app editor on Android and iOS: real Metro bundles of examples/rn, touched and edited.
// The native side (views, touches) is simulated in Node, so this is not a run on a real emulator.
// Needs: npm ci --prefix examples/rn
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const example = path.join(here, '..', '..', 'examples', 'rn');
const { fromThisComputer } = createRequire(import.meta.url)('../../src/metro-proxy.cjs');
const apps = [];

/** Each platform gets its own copy of the app and its own dev server, so both can be edited at once. */
async function startApp(os, port) {
  const dir = fs.mkdtempSync(path.join(example, '..', '.rn-test-'));
  for (const f of ['App.js', 'index.js', 'app.json', 'package.json', 'metro.config.js']) if (fs.existsSync(path.join(example, f))) fs.copyFileSync(path.join(example, f), path.join(dir, f));
  fs.symlinkSync(path.join(example, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
  fs.appendFileSync(path.join(dir, 'metro.config.js'), `\nmodule.exports.watchFolders = [...(module.exports.watchFolders || []), ${JSON.stringify(path.join(example, 'node_modules'))}];\n`);
  const child = spawn(process.execPath, [path.join(example, 'node_modules/expo/bin/cli'), 'start', '--port', String(port)], { cwd: dir, env: { ...process.env, CI: '1', EXPO_OFFLINE: '1', EXPO_NO_TELEMETRY: '1', TACTILE_PORT: String(port + 100) }, stdio: ['ignore', 'pipe', 'pipe'] });
  const app = { os, dir, child, log: '', base: `http://localhost:${port}`, file: path.join(dir, 'App.js') };
  child.stdout.on('data', (d) => (app.log += d));
  child.stderr.on('data', (d) => (app.log += d));
  apps.push(app);
  for (const end = Date.now() + 60_000; ; await new Promise((r) => setTimeout(r, 200))) {
    if (await fetch(app.base + '/status').then((r) => r.ok, () => false)) return app;
    if (Date.now() > end || child.exitCode !== null) throw new Error('Metro did not start:\n' + app.log);
  }
}

before(() => Promise.all([startApp('android', 8291), startApp('ios', 8292)]));
after(() => {
  for (const { child, dir } of apps) {
    child.kill();
    fs.unlinkSync(path.join(dir, 'node_modules'));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

for (const os of ['android', 'ios']) {
  test(`${os}: tap an element, edit it, undo`, { concurrency: true }, async () => {
    const app = apps.find((a) => a.os === os);
    const out = await new Promise((resolve, reject) => execFile(process.execPath, [path.join(here, 'drive.cjs'), os, app.base, app.file], { timeout: 120_000, maxBuffer: 1e7 }, (e, stdout, stderr) => (stdout ? resolve(stdout) : reject(new Error(stderr || e?.message)))));
    const seen = JSON.parse(out);
    assert.equal(seen.failed, undefined, out + app.log);
    assert.deepEqual([seen.panel, seen.size, seen.text, seen.undo], ['App.js:9', true, true, true]);
    assert.deepEqual(seen.errors.filter((e) => !/feature flag/.test(e)), []);
  });
}

test('the dev server only passes on requests that may edit code', async () => {
  const { base } = apps[0];
  const status = (headers) => fetch(base + '/__tactile/api/info', { headers }).then((r) => r.status);
  assert.equal(await status({ 'x-tactile-token': 'wrong' }), 401);
  const withOrigin = await new Promise((resolve) => http.get(base + '/__tactile/api/info', { headers: { origin: 'http://localhost:3000' } }, (r) => resolve(r.statusCode)));
  assert.equal(withOrigin, 403);
  const from = (remoteAddress, host, extra) => fromThisComputer({ socket: { remoteAddress, localAddress: '192.168.1.5' }, headers: { host, ...extra } });
  assert.equal(from('192.168.1.9', '192.168.1.5:8081'), false, 'another device on the network');
  assert.equal(from('127.0.0.1', 'abc.exp.direct'), false, 'a tunnel');
  assert.equal(from('127.0.0.1', 'localhost:8081', { 'x-forwarded-for': '8.8.8.8' }), false, 'a proxy');
  assert.equal(from('127.0.0.1', '10.0.2.2:8081'), true, 'the Android emulator');
  assert.equal(from('::ffff:192.168.1.5', '192.168.1.5:8081'), true, 'the iOS simulator by address');
});

test('release bundles contain nothing of Tactile', async () => {
  const code = await (await fetch(`${apps[0].base}/index.bundle?platform=android&dev=false&minify=false`)).text();
  assert.ok(code.length > 1e5);
  assert.doesNotMatch(code, /TactileRoot|tactile: "App\.js/);
});
