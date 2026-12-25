import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Editor } from '../src/editor.js';
import { runAi } from '../src/ai.js';

// A stand-in for the `claude` CLI: runs the shell script in $FAKE_CLAUDE.
function setup(script) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tactile-ai-'));
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'tactile-bin-'));
  fs.writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\ncat > /dev/null\n${script}\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(dir, 'App.jsx'), 'export default () => <p>x</p>\n');
  fs.writeFileSync(path.join(dir, 'app.css'), 'p { color: red }\n');
  process.env.PATH = bin + path.delimiter + process.env.PATH;
  process.env.TACTILE_AI = 'claude-code';
  return { editor: new Editor(dir), has: (f) => fs.existsSync(path.join(dir, f)), read: (f) => fs.readFileSync(path.join(dir, f), 'utf8') };
}
const req = { loc: 'App.jsx:1:21', prompt: 'make it blue' };
const posix = { skip: process.platform === 'win32' };

test('undo covers every file Claude Code touched, including new ones', posix, async () => {
  const { editor, has, read } = setup(`echo 'p { color: blue }' > app.css; mkdir -p ui; echo 'export {}' > ui/New.jsx; echo Done`);
  const r = await runAi(editor, req);
  assert.equal(r.message, 'Done');
  assert.match(read('app.css'), /blue/);
  await editor.undo();
  assert.match(read('app.css'), /red/);
  assert.equal(has('ui/New.jsx'), false);
  await editor.redo();
  assert.equal(has('ui/New.jsx'), true);
});

test('no change is reported as no change, and a failed run can still be undone', posix, async () => {
  const a = setup('echo "Nothing to do"');
  await assert.rejects(runAi(a.editor, req), /Nothing to do/);
  assert.equal(a.editor.undoStack.length, 0);
  const b = setup(`echo 'p { color: blue }' > app.css; echo boom >&2; exit 1`);
  await assert.rejects(runAi(b.editor, req), /boom/);
  await b.editor.undo();
  assert.match(b.read('app.css'), /red/);
});
