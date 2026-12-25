// The project's own design tokens (Tailwind theme): colors, spacing, sizes, radii and breakpoints.
// Edits use them, so 24px is written as p-6 and your brand color as bg-brand instead of raw values.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { toHex, hexDistance } from './color.js';

const IGNORE = new Set(['node_modules', 'dist', 'build', 'out', 'coverage']);
const REM = 16;

function tailwindDir(root) {
  for (let dir = path.resolve(root); ; dir = path.dirname(dir)) {
    const d = path.join(dir, 'node_modules', 'tailwindcss');
    if (fs.existsSync(path.join(d, 'package.json'))) return d;
    if (dir === path.dirname(dir)) return null;
  }
}

function cssFiles(dir, depth = 0, out = []) {
  if (depth > 8 || out.length > 200) return out;
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch {}
  for (const e of entries) {
    if (e.name.startsWith('.') || IGNORE.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) cssFiles(p, depth + 1, out);
    else if (e.name.endsWith('.css')) out.push(p);
  }
  return out;
}

/** The custom properties declared directly in every `<head> { … }` block. */
function blockVars(css, head) {
  const vars = [];
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(head)) {
    let depth = 1;
    let i = m.index + m[0].length;
    const from = i;
    while (i < css.length && depth) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') depth--;
      i++;
    }
    for (const d of css.slice(from, i - 1).matchAll(/--([\w-]+\*?)\s*:\s*([^;{}]+)(?:;|$)/g)) vars.push([d[1], d[2].trim()]);
  }
  return vars;
}

function toPx(v) {
  const m = /^(-?[\d.]+)(px|rem|em)?$/.exec(String(v).trim());
  if (!m || (!m[2] && Number(m[1]) !== 0)) return null;
  return parseFloat(m[1]) * (m[2] === 'px' || !m[2] ? 1 : REM);
}

function resolveVars(value, vars, depth = 0) {
  if (depth > 8 || !value.includes('var(')) return value;
  const next = value.replace(/var\(\s*--([\w-]+)\s*(?:,\s*([^()]*))?\)/g, (all, n, fb) => vars.get(n) ?? fb ?? all);
  return next === value ? value : resolveVars(next, vars, depth + 1);
}

const empty = (version) => ({ version, spacing: { step: null, names: [] }, colors: [], fontSize: [], radius: [], leading: [], ratios: [], opacity: null, borderWidth: null, breakpoints: {} });

function loadV4(root, dir) {
  const theme = new Map(); // name -> { value, project }
  const add = (list, project) => {
    for (const [k, value] of list) {
      if (k.endsWith('*')) {
        // --color-*: initial drops the whole group
        for (const name of [...theme.keys()]) if (name.startsWith(k.slice(0, -1))) theme.delete(name);
      } else if (value === 'initial') theme.delete(k);
      else theme.set(k, { value, project });
    }
  };
  const THEME = /@theme[^{;]*\{/g;
  add(blockVars(fs.readFileSync(path.join(dir, 'theme.css'), 'utf8'), THEME), false);
  const vars = new Map();
  for (const f of cssFiles(root)) {
    const css = fs.readFileSync(f, 'utf8');
    for (const [k, v] of blockVars(css, /:root\s*\{/g)) if (!vars.has(k)) vars.set(k, v);
    if (css.includes('@theme')) add(blockVars(css, THEME), true);
  }
  for (const [k, t] of theme) if (!vars.has(k)) vars.set(k, t.value);

  const T = empty(4);
  for (const [k, { value, project }] of theme) {
    const v = resolveVars(value, vars);
    let m;
    if (k === 'spacing') T.spacing.step = toPx(v);
    else if ((m = /^color-(.+)$/.exec(k))) {
      const hex = toHex(v);
      if (hex) T.colors.push({ name: m[1], hex, project, semantic: value.includes('var(') });
    } else if (/--/.test(k)) continue; // --text-xl--line-height
    else if ((m = /^leading-(.+)$/.exec(k)) && /^\d*\.?\d+$/.test(v)) T.ratios.push({ name: m[1], n: Number(v) });
    else if ((m = /^(spacing|text|radius|leading|breakpoint)-(.+)$/.exec(k))) {
      const px = toPx(v);
      if (px === null) continue;
      if (m[1] === 'breakpoint') T.breakpoints[m[2]] = px;
      else ({ spacing: T.spacing.names, text: T.fontSize, radius: T.radius, leading: T.leading })[m[1]].push({ name: m[2], px });
    }
  }
  return T;
}

function loadV3(root, dir) {
  const req = createRequire(path.join(dir, 'package.json'));
  const file = ['js', 'cjs', 'mjs', 'ts', 'cts', 'mts'].map((e) => path.join(root, `tailwind.config.${e}`)).find((f) => fs.existsSync(f));
  let config = {};
  if (file) {
    // The same loader Tailwind itself uses (handles TypeScript and ESM configs).
    try { config = req('tailwindcss/loadConfig')(file); } catch {
      try { config = req('./loadConfig.js')(file); } catch {}
    }
  }
  let resolve;
  try { resolve = req('./resolveConfig.js'); } catch { return null; }
  const theme = (resolve.default || resolve)({ content: [], ...config }).theme;
  const base = (resolve.default || resolve)({ content: [] }).theme;
  const vars = new Map();
  for (const f of cssFiles(root)) for (const [k, v] of blockVars(fs.readFileSync(f, 'utf8'), /:root\s*\{/g)) if (!vars.has(k)) vars.set(k, v);

  const T = empty(3);
  const flat = (obj, prefix, out) => {
    for (const [k, v] of Object.entries(obj || {})) {
      const name = k === 'DEFAULT' ? prefix : prefix ? `${prefix}-${k}` : k;
      if (v && typeof v === 'object') flat(v, name, out);
      else out.push([name, v]);
    }
    return out;
  };
  const known = new Map(flat(base.colors, '', []));
  for (const [name, raw] of flat(theme.colors, '', [])) {
    if (typeof raw !== 'string') continue;
    const hex = toHex(resolveVars(raw.replace(/\s*\/\s*<alpha-value>/, ''), vars));
    if (hex) T.colors.push({ name, hex, project: known.get(name) !== raw, semantic: raw.includes('var(') });
  }
  const list = (obj) => Object.entries(obj || {}).map(([name, v]) => ({ name, px: toPx(Array.isArray(v) ? v[0] : v) })).filter((x) => x.px !== null);
  T.spacing.names = list(theme.spacing);
  T.fontSize = list(theme.fontSize);
  T.radius = list(theme.borderRadius);
  T.ratios = Object.entries(theme.lineHeight || {}).filter(([, v]) => /^\d*\.?\d+$/.test(v)).map(([name, v]) => ({ name, n: Number(v) }));
  T.leading = list(theme.lineHeight).filter((x) => x.px > 0);
  T.opacity = new Set(Object.keys(theme.opacity || {}));
  T.borderWidth = new Set(Object.keys(theme.borderWidth || {}));
  for (const { name, px } of list(theme.screens)) T.breakpoints[name] = px;
  return T;
}

/** Turns a theme into lookups from CSS values to class suffixes. `rem` is the page's root font size. */
function lookups(T) {
  const near = (a, b) => Math.abs(a - b) < 0.05;
  const parse = (v) => {
    const m = /^(-?[\d.]+)(px)?$/.exec(String(v).trim());
    return m && (m[2] || Number(m[1]) === 0) ? parseFloat(m[1]) : null;
  };
  // Theme lengths are stored for a 16px root; scale them to the page's real root size.
  const byPx = (list, v, rem) => {
    const n = parse(v);
    return n === null ? null : list.find((x) => near((x.px * rem) / REM, n))?.name ?? null;
  };
  return {
    ...T,
    space(v, rem = REM) {
      const n = parse(v);
      if (n === null) return null;
      if (n === 0) return '0';
      const named = byPx(T.spacing.names, v, rem);
      if (named !== null) return named;
      if (!T.spacing.step) return null;
      const steps = n / ((T.spacing.step * rem) / REM);
      return Math.abs(steps * 2 - Math.round(steps * 2)) < 0.01 ? String(Math.round(steps * 2) / 2) : null;
    },
    fontSizeName: (v, rem = REM) => byPx(T.fontSize, v, rem),
    leadingName(v, rem = REM) {
      if (/^\d*\.?\d+$/.test(String(v))) return T.ratios.find((r) => r.n === Number(v))?.name ?? null; // 1.5 -> normal
      const named = byPx(T.leading, v, rem);
      return named ?? (T.version === 4 && parse(v) > 0 ? this.space(v, rem) : null);
    },
    radiusName(v, rem = REM) {
      const n = parse(v);
      if (n === 0) return 'none';
      return n >= 9999 ? 'full' : byPx(T.radius, v, rem);
    },
    borderWidthName(v) {
      const n = parse(v);
      if (n === null || n !== Math.round(n)) return null;
      return n === 1 ? '' : T.version === 4 || T.borderWidth.has(String(n)) ? String(n) : null;
    },
    opacityName(v) {
      const n = Math.round(Number(v) * 1000) / 10;
      return Number.isInteger(n) && (T.version === 4 || T.opacity.has(String(n))) ? String(n) : null;
    },
    /** Token name of a color. Literal project colors win over the default palette, which wins over themed (var) colors. */
    colorName(v) {
      const hex = toHex(v);
      if (!hex) return null;
      const rank = (c) => (c.semantic ? 2 : c.project ? 0 : 1);
      const hits = T.colors.map((c) => ({ ...c, d: hexDistance(c.hex, hex) })).filter((c) => c.d <= 2);
      return hits.sort((a, b) => rank(a) - rank(b) || a.d - b.d)[0]?.name ?? null;
    },
  };
}

const cache = new Map();

/** Tokens of the project at `root`, or null when Tailwind is not installed there. Re-read every few seconds. */
export function loadTokens(root) {
  const hit = cache.get(root);
  if (hit && Date.now() - hit.at < 3000) return hit.tokens;
  let tokens = null;
  try {
    const dir = tailwindDir(root);
    if (dir) {
      const major = parseInt(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version, 10);
      const T = major >= 4 ? loadV4(root, dir) : major === 3 ? loadV3(root, dir) : null;
      tokens = T && lookups(T);
    }
  } catch (e) {
    if (process.env.TACTILE_DEBUG) console.warn('[tactile] could not read the Tailwind theme:', e.message);
  }
  cache.set(root, { at: Date.now(), tokens });
  return tokens;
}
