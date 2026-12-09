#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8'));
const cwd = process.cwd();
const [cmd = 'help', ...args] = process.argv.slice(2);
const c = { p: (s) => `\x1b[35m${s}\x1b[0m`, g: (s) => `\x1b[32m${s}\x1b[0m`, y: (s) => `\x1b[33m${s}\x1b[0m`, b: (s) => `\x1b[1m${s}\x1b[0m`, d: (s) => `\x1b[2m${s}\x1b[0m` };

const find = (names) => names.map((n) => path.join(cwd, n)).find((f) => fs.existsSync(f));

function packageManager() {
  if (fs.existsSync(path.join(cwd, 'pnpm-lock.yaml'))) return ['pnpm', ['add', '-D']];
  if (fs.existsSync(path.join(cwd, 'yarn.lock'))) return ['yarn', ['add', '-D']];
  if (fs.existsSync(path.join(cwd, 'bun.lockb')) || fs.existsSync(path.join(cwd, 'bun.lock'))) return ['bun', ['add', '-d']];
  return ['npm', ['install', '-D']];
}

function patchVite(file) {
  let src = fs.readFileSync(file, 'utf8');
  if (src.includes('tactile-dev/vite')) return 'already set up';
  if (!/plugins\s*:\s*\[/.test(src)) throw new Error(`Could not find "plugins: [" in ${path.basename(file)}`);
  src = src.replace(/plugins\s*:\s*\[/, (m) => `${m}tactile(), `);
  const importLine = `import tactile from 'tactile-dev/vite'\n`;
  const lastImport = [...src.matchAll(/^import .*$/gm)].pop();
  src = lastImport ? src.slice(0, lastImport.index + lastImport[0].length) + '\n' + importLine.trimEnd() + src.slice(lastImport.index + lastImport[0].length) : importLine + src;
  fs.writeFileSync(file, src);
  return 'patched';
}

function patchNext(file) {
  let src = fs.readFileSync(file, 'utf8');
  if (src.includes('tactile-dev/next')) return 'already set up';
  const esm = /\bexport\s+default\b/.test(src);
  if (esm) {
    const m = /export\s+default\s+([\s\S]*?);?\s*$/.exec(src);
    if (!m) throw new Error('Could not find "export default" in next config');
    src = src.slice(0, m.index) + `export default withTactile(${m[1].trim().replace(/;$/, '')});\n`;
    src = `import { withTactile } from 'tactile-dev/next';\n` + src;
  } else {
    const m = /module\.exports\s*=\s*([\s\S]*?);?\s*$/.exec(src);
    if (!m) throw new Error('Could not find "module.exports" in next config');
    src = src.slice(0, m.index) + `module.exports = withTactile(${m[1].trim().replace(/;$/, '')});\n`;
    src = `const { withTactile } = require('tactile-dev/next');\n` + src;
  }
  fs.writeFileSync(file, src);
  return 'patched';
}

function init() {
  console.log(`\n  ${c.p('✦ Tactile')} ${c.d('v' + pkg.version)} — design your app by clicking it\n`);
  if (!fs.existsSync(path.join(cwd, 'package.json'))) {
    console.error('  No package.json here. Run this inside your project folder.');
    process.exit(1);
  }
  const vite = find(['vite.config.ts', 'vite.config.js', 'vite.config.mts', 'vite.config.mjs']);
  const next = find(['next.config.ts', 'next.config.mjs', 'next.config.js', 'next.config.mts', 'next.config.cjs']);
  if (!vite && !next) {
    console.error('  Could not find a vite.config or next.config file. Tactile supports Vite and Next.js projects.');
    process.exit(1);
  }

  if (!args.includes('--no-install')) {
    const [pm, pmArgs] = packageManager();
    console.log(`  ${c.d('→')} Installing tactile-dev with ${pm}…`);
    const r = spawnSync(pm, [...pmArgs, 'tactile-dev'], { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
    if (r.status !== 0) {
      console.error(`  Install failed. Run "${pm} ${pmArgs.join(' ')} tactile-dev" yourself, then "npx tactile init --no-install".`);
      process.exit(1);
    }
  }

  const file = vite || next;
  try {
    const res = vite ? patchVite(file) : patchNext(file);
    console.log(`  ${c.g('✓')} ${path.basename(file)} ${res}`);
  } catch (e) {
    console.error(`  ${c.y('!')} ${e.message}`);
    console.log(vite ? `    Add it yourself:\n      import tactile from 'tactile-dev/vite'\n      plugins: [tactile(), ...]` : `    Add it yourself:\n      import { withTactile } from 'tactile-dev/next'\n      export default withTactile(nextConfig)`);
  }
  addGitignore();
  console.log(`
  ${c.b('Next:')} start your dev server as usual (e.g. ${c.b('npm run dev')}), open the app and press ${c.b('Alt+T')}.
  ${c.d('AI edits use Claude: run `ant auth login` or set ANTHROPIC_API_KEY, or just have Claude Code installed.')}
`);
}

function addGitignore() {
  const gi = path.join(cwd, '.gitignore');
  if (!fs.existsSync(gi)) return;
  // The token lives in node_modules/.cache, which is already ignored in most projects.
  const s = fs.readFileSync(gi, 'utf8');
  if (!/node_modules/.test(s)) fs.appendFileSync(gi, '\nnode_modules\n');
}

switch (cmd) {
  case 'init':
    init();
    break;
  case '-v':
  case '--version':
    console.log(pkg.version);
    break;
  default:
    console.log(`
  ${c.p('✦ Tactile')} — design your React app by clicking it; edits go straight into your code.

  ${c.b('Usage')}
    npx tactile init            install + add Tactile to vite.config / next.config
    npx tactile init --no-install

  ${c.b('Then')}
    run your dev server and press Alt+T in the browser.
`);
}
