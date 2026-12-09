// Build-time transform: tags every host JSX element (<div>, <h1>, <button>…)
// with data-tactile="relative/path.tsx:line:col" so a click in the browser can
// be mapped back to the exact spot in the source.
import { parse } from '@babel/parser';
import MagicString from 'magic-string';
import path from 'node:path';

export const ATTR = 'data-tactile';

const SKIP_TAGS = new Set(['html', 'head', 'script', 'style', 'meta', 'link', 'title', 'base', 'noscript', 'template', 'slot']);
const SOURCE_RE = /\.(jsx|tsx|js|mjs)$/;

export function parseCode(code, filename) {
  const ts = /\.(tsx|ts|mts|cts)$/.test(filename);
  return parse(code, {
    sourceType: 'module',
    allowReturnOutsideFunction: true,
    errorRecovery: true,
    plugins: ['jsx', ...(ts ? ['typescript'] : []), 'decorators-legacy'],
  });
}

const SKIP_KEYS = new Set(['loc', 'leadingComments', 'trailingComments', 'innerComments', 'extra', 'comments', 'tokens']);

/** Depth-first walk. Return false from `enter` to skip a subtree. */
export function walk(node, enter, parent = null) {
  if (!node || typeof node.type !== 'string') return;
  if (enter(node, parent) === false) return;
  for (const key in node) {
    if (SKIP_KEYS.has(key)) continue;
    const v = node[key];
    if (Array.isArray(v)) {
      for (const c of v) if (c && typeof c.type === 'string') walk(c, enter, node);
    } else if (v && typeof v.type === 'string') {
      walk(v, enter, node);
    }
  }
}

export function toRel(root, file) {
  const norm = (p) => p.replace(/\\/g, '/');
  const r = norm(root).replace(/\/$/, '');
  const f = norm(file);
  // Case-insensitive prefix match keeps Windows drive letters ("d:" vs "D:") from breaking paths.
  if (f.toLowerCase().startsWith(r.toLowerCase() + '/')) return f.slice(r.length + 1);
  return norm(path.relative(root, file));
}

export function isSourceFile(id) {
  const file = id.split('?')[0];
  return SOURCE_RE.test(file) && !/[\\/](node_modules|\.next|dist)[\\/]/.test(file);
}

/**
 * @param {string} code
 * @param {string} id absolute file path (may carry a ?query)
 * @param {string} root project root
 * @param {{src: string, token: string}} [inject] when set, an overlay <script>
 *        is injected right after the opening <body> tag (Next.js layouts).
 */
export function transform(code, id, root, inject) {
  const file = id.split('?')[0];
  if (!isSourceFile(file) || !code.includes('<')) return null;
  let ast;
  try {
    ast = parseCode(code, file);
  } catch {
    return null;
  }
  const rel = toRel(root, file);
  const s = new MagicString(code);
  let changed = false;

  walk(ast.program, (n) => {
    if (n.type === 'JSXOpeningElement' && n.name.type === 'JSXIdentifier') {
      const tag = n.name.name;
      if (!/^[a-z]/.test(tag) || SKIP_TAGS.has(tag)) return;
      if (n.attributes.some((a) => a.type === 'JSXAttribute' && a.name.name === ATTR)) return;
      s.appendLeft(n.name.end, ` ${ATTR}="${rel}:${n.loc.start.line}:${n.loc.start.column}"`);
      changed = true;
    }
    if (inject && n.type === 'JSXElement' && n.openingElement.name.name === 'body' && !n.openingElement.selfClosing) {
      s.appendLeft(
        n.openingElement.end,
        `<script src="${inject.src}" data-tactile-token="${inject.token}" async></script>`,
      );
      changed = true;
    }
  });

  if (!changed) return null;
  return { code: s.toString(), map: s.generateMap({ source: file, includeContent: true, hires: true }) };
}
