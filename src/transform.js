// Build-time transform: tags every host JSX element (<div>, <h1>, <button>…)
// with data-tactile="relative/path.tsx:line:col" so a click in the browser can
// be mapped back to the exact spot in the source.
import { parse } from '@babel/parser';
import MagicString from 'magic-string';
import path from 'node:path';

export const ATTR = 'data-tactile';

// React Native core components that react-native-web renders to a DOM node and
// that forward `dataSet` to data-* attributes.
export const RN_HOSTS = new Set(['View', 'Text', 'Image', 'ImageBackground', 'ScrollView', 'Pressable', 'TouchableOpacity', 'TouchableHighlight', 'TextInput', 'SafeAreaView', 'KeyboardAvoidingView', 'ActivityIndicator']);

/** Local names of React Native host components imported in this file. */
export function rnHostNames(ast) {
  const names = new Set();
  for (const node of ast.program.body) {
    if (node.type !== 'ImportDeclaration' || node.source.value !== 'react-native') continue;
    for (const sp of node.specifiers) {
      if (sp.type === 'ImportSpecifier' && RN_HOSTS.has(sp.imported.name || sp.imported.value)) names.add(sp.local.name);
    }
  }
  return names;
}

export const isReactNativeCode = (code) => /from\s+['"]react-native['"]/.test(code);

// Components get the attribute too (as a prop): most pass unknown props to their DOM element
// (Link, Image, icons, UI kits), so what you click is what you edit. These render no DOM of their own.
const SKIP_COMPONENTS = /^(Fragment|Suspense|StrictMode|Profiler|Head|Html|Main|NextScript|Script|Trans|FormattedMessage|Translation|Show|For|Switch|Match|Route|Routes|Outlet|Redirect|Navigate|Await|Slot|Portal|Analytics|SpeedInsights|GoogleAnalytics|Toaster|ThemeProvider)$|(Provider|Consumer|Context|Boundary)$/;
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

/** Dependencies and framework build output: never tagged or edited. */
export const isGenerated = (file) => /[\\/](node_modules|\.next|dist|build|\.svelte-kit|\.nuxt|\.output|\.astro|\.expo|\.vercel)[\\/]/.test(file);

export function isSourceFile(id) {
  const file = id.split('?')[0];
  return SOURCE_RE.test(file) && !isGenerated(file);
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
  const rnHosts = rnHostNames(ast);

  walk(ast.program, (n) => {
    if (n.type === 'JSXOpeningElement' && n.name.type === 'JSXMemberExpression' && !rnHosts.size) {
      // motion.div, Card.Header…: tag them like components.
      const last = n.name.property.name;
      if (SKIP_COMPONENTS.test(last) || n.attributes.some((a) => a.type === 'JSXAttribute' && a.name.name === ATTR)) return;
      s.appendLeft(n.name.end, ` ${ATTR}="${rel}:${n.loc.start.line}:${n.loc.start.column}"`);
      changed = true;
      return;
    }
    if (n.type === 'JSXOpeningElement' && n.name.type === 'JSXIdentifier') {
      const tag = n.name.name;
      const loc = `${rel}:${n.loc.start.line}:${n.loc.start.column}`;
      if (rnHosts.has(tag)) {
        if (n.attributes.some((a) => a.type === 'JSXAttribute' && a.name.name === 'dataSet')) return;
        s.appendLeft(n.name.end, ` dataSet={{ tactile: "${loc}" }}`);
        changed = true;
        return;
      }
      if (/^[a-z]/.test(tag) ? SKIP_TAGS.has(tag) : rnHosts.size > 0 || SKIP_COMPONENTS.test(tag)) return;
      if (n.attributes.some((a) => a.type === 'JSXAttribute' && a.name.name === ATTR)) return;
      s.appendLeft(n.name.end, ` ${ATTR}="${loc}"`);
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
