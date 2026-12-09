// Finds framework projects in subfolders (monorepos, or running from the parent folder).
import fs from 'node:fs';
import path from 'node:path';

const CONFIG = /^(next|vite|metro)\.config\.(ts|js|mjs|cjs|mts)$/;
const SKIP = new Set(['node_modules', '.git', '.next', 'dist', 'build', '.expo', '.svelte-kit', '.turbo', '.vercel']);

export function findProjects(dir, depth = 3) {
  const out = [];
  const walk = (d, level) => {
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.isFile() && CONFIG.test(e.name) && level > 0) out.push({ dir: d, config: e.name });
      else if (e.isDirectory() && !SKIP.has(e.name) && !e.name.startsWith('.') && level < depth) walk(path.join(d, e.name), level + 1);
    }
  };
  walk(dir, 0);
  return [...new Map(out.map((p) => [p.dir, p])).values()];
}

export function suggestProjects(cwd, print) {
  const found = findProjects(cwd);
  if (!found.length) return false;
  print(`Found ${found.length === 1 ? 'a project' : 'projects'} in a subfolder. Go there first:`);
  for (const p of found) print(`  cd "${path.relative(cwd, p.dir)}"   (${p.config})`);
  return true;
}
