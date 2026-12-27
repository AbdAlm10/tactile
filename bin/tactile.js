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

function patchMetro(file) {
  if (!file) {
    fs.writeFileSync(path.join(cwd, 'metro.config.js'), `const { getDefaultConfig } = require('expo/metro-config');\nconst { withTactile } = require('tactile-dev/metro');\n\nmodule.exports = withTactile(getDefaultConfig(__dirname));\n`);
    return 'created';
  }
  let src = fs.readFileSync(file, 'utf8');
  if (src.includes('tactile-dev/metro')) return 'already set up';
  const m = /module\.exports\s*=\s*([\s\S]*?);?\s*$/.exec(src);
  if (!m) throw new Error('Could not find "module.exports" in metro config');
  src = src.slice(0, m.index) + `module.exports = withTactile(${m[1].trim().replace(/;$/, '')});\n`;
  fs.writeFileSync(file, `const { withTactile } = require('tactile-dev/metro');\n` + src);
  return 'patched';
}

function readPkg() {
  try {
    return JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8'));
  } catch {
    return null;
  }
}

async function init() {
  console.log(`\n  ${c.p('✦ Tactile')} ${c.d('v' + pkg.version)} — design your app by clicking it\n`);
  const pkgJson = readPkg();
  if (!pkgJson) {
    if (fs.existsSync(path.join(cwd, 'index.html'))) {
      console.log(`  This looks like a plain HTML site. No setup needed, just run:\n\n    ${c.b('npx tactile serve')}\n`);
      return;
    }
    const { suggestProjects } = await import('../src/find-projects.js');
    if (!suggestProjects(cwd, (l) => console.log('  ' + l))) console.error('  No package.json here. Run this inside your project folder.');
    process.exit(1);
  }
  const deps = { ...pkgJson.dependencies, ...pkgJson.devDependencies };
  const vite = find(['vite.config.ts', 'vite.config.js', 'vite.config.mts', 'vite.config.mjs']);
  let next = find(['next.config.ts', 'next.config.mjs', 'next.config.js', 'next.config.mts', 'next.config.cjs']);
  if (!next && deps.next) {
    // Next works without a config file; create one.
    next = path.join(cwd, 'next.config.mjs');
    fs.writeFileSync(next, `/** @type {import('next').NextConfig} */\nconst nextConfig = {};\n\nexport default nextConfig;\n`);
  }
  const metro = find(['metro.config.js', 'metro.config.cjs']);
  const expo = Boolean(deps.expo || deps['react-native'] || metro);
  if (!vite && !next && !expo) {
    if (fs.existsSync(path.join(cwd, 'index.html'))) {
      console.log(`  No bundler found. For a plain HTML site run:\n\n    ${c.b('npx tactile serve')}\n`);
      return;
    }
    const { suggestProjects } = await import('../src/find-projects.js');
    if (!suggestProjects(cwd, (l) => console.log('  ' + l))) console.error('  Could not find a Vite, Next.js or Expo/React Native setup here.');
    else console.log('  Then run this command again.');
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

  const file = next || vite || metro;
  try {
    const res = next ? patchNext(next) : vite ? patchVite(vite) : patchMetro(metro);
    console.log(`  ${c.g('✓')} ${path.basename(file || 'metro.config.js')} ${res}`);
  } catch (e) {
    console.error(`  ${c.y('!')} ${e.message}`);
    console.log(expo && !vite && !next ? `    Add it yourself:\n      const { withTactile } = require('tactile-dev/metro')\n      module.exports = withTactile(config)` : vite ? `    Add it yourself:\n      import tactile from 'tactile-dev/vite'\n      plugins: [tactile(), ...]` : `    Add it yourself:\n      import { withTactile } from 'tactile-dev/next'\n      export default withTactile(nextConfig)`);
  }
  addGitignore();
  console.log(`
  ${c.b('Next:')} ${expo && !vite && !next ? `run ${c.b('npx expo start')}, press ${c.b('w')} to open the web version` : `start your dev server as usual (e.g. ${c.b('npm run dev')}), open the app`} and press ${c.b('Alt+T')}.
  ${c.d('For AI edits click ⚙ in the Tactile bar and paste your Claude API key.')}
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
    await init();
    break;
  case 'doctor': {
    const urlArg = args.find((a) => a.startsWith('--url='));
    const { doctor } = await import('../src/doctor.js');
    await doctor({ url: urlArg ? urlArg.slice(6) : undefined });
    break;
  }
  case 'serve': {
    const dir = args.find((a) => !a.startsWith('-')) || '.';
    const portArg = args.find((a) => a.startsWith('--port='));
    const { serveStatic } = await import('../src/static-server.js');
    await serveStatic({ dir, port: portArg ? Number(portArg.split('=')[1]) : 5500 }).catch((e) => {
      console.error(`  ${e.code === 'EADDRINUSE' ? 'Port is busy. Try --port=5501' : e.message}`);
      process.exit(1);
    });
    break;
  }
  case 'audit': {
    const { auditCommand } = await import('../src/audit-cli.js');
    process.exitCode = await auditCommand(args);
    break;
  }
  case 'mcp': {
    const { mcpCommand } = await import('../src/mcp.js');
    await mcpCommand({ version: pkg.version });
    break;
  }
  case '-v':
  case '--version':
    console.log(pkg.version);
    break;
  default:
    console.log(`
  ${c.p('✦ Tactile')} — design your React app by clicking it; edits go straight into your code.

  ${c.b('Usage')}
    npx tactile init            set up Tactile (Vite, Next.js, Expo / React Native)
    npx tactile init --no-install
    npx tactile serve [folder]  plain HTML/CSS sites: serve with the editor + live reload
    npx tactile audit <url>     measure a page at 3 widths and list formatting problems
    npx tactile audit <url> --fix   fix them in your code, each fix measured again
    npx tactile mcp             the same for coding agents (MCP server)
    npx tactile doctor          something not working? run while the dev server runs

  ${c.b('Then')}
    run your dev server and press Alt+T in the browser.
`);
}
