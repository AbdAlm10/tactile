// A small, tolerant parser for HTML-like templates: plain .html, Vue <template>,
// Svelte and Astro markup. It keeps exact source offsets for every element and
// attribute so edits can be spliced in without reformatting the file.
import MagicString from 'magic-string';
import { ATTR, toRel, isGenerated } from './transform.js';

export const MARKUP_RE = /\.(vue|svelte|astro|html)$/;

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style']);
// Not real DOM elements, or not worth tagging.
const SKIP = new Set(['html', 'head', 'script', 'style', 'meta', 'link', 'title', 'base', 'noscript', 'template', 'slot', 'component', 'transition', 'teleport', 'suspense']);

export function isMarkupFile(file) {
  return MARKUP_RE.test(file.split('?')[0]);
}

export const isTaggable = (tag) => /^[a-z][a-z0-9]*$/.test(tag) && !SKIP.has(tag);

/** The part of the file that holds markup. */
export function markupRange(code, file) {
  if (file.endsWith('.vue')) {
    const m = /<template(\s[^>]*)?>/.exec(code);
    if (!m || /lang=["'](pug|jade)/.test(m[0])) return null;
    const end = code.lastIndexOf('</template>');
    return end > m.index ? { start: m.index + m[0].length, end } : null;
  }
  if (file.endsWith('.astro')) {
    const fm = /^\s*---[\s\S]*?\n---/.exec(code);
    return { start: fm ? fm[0].length : 0, end: code.length };
  }
  return { start: 0, end: code.length };
}

function skipBraces(code, i) {
  // code[i] === '{' ; returns index after the matching '}'
  let depth = 0;
  for (; i < code.length; i++) {
    const c = code[i];
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i + 1;
    else if (c === '"' || c === "'" || c === '`') {
      const q = c;
      for (i++; i < code.length && code[i] !== q; i++) if (code[i] === '\\') i++;
    }
  }
  return code.length;
}

/**
 * @returns {{ children: any[] }} root; elements: { type:'el', tag, start, openEnd, closeStart, end, attrs, children, parent }
 */
export function parseMarkup(code, range) {
  const root = { type: 'root', children: [], start: range.start, end: range.end };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  let i = range.start;
  const end = range.end;
  let textStart = -1;
  const flushText = (to) => {
    if (textStart >= 0 && to > textStart) top().children.push({ type: 'text', start: textStart, end: to, value: code.slice(textStart, to), parent: top() });
    textStart = -1;
  };

  while (i < end) {
    const c = code[i];
    if (c === '<' && code.startsWith('<!--', i)) {
      flushText(i);
      const e = code.indexOf('-->', i + 4);
      i = e < 0 ? end : e + 3;
      continue;
    }
    if (c === '<' && (code[i + 1] === '!' || code[i + 1] === '?')) {
      flushText(i);
      const e = code.indexOf('>', i);
      i = e < 0 ? end : e + 1;
      continue;
    }
    if (c === '<' && code[i + 1] === '/') {
      const m = /^<\/([\w:.-]+)\s*>/.exec(code.slice(i, i + 200));
      if (m) {
        flushText(i);
        const idx = stack.map((n) => n.tag).lastIndexOf(m[1]);
        if (idx > 0) {
          while (stack.length > idx + 1) {
            const n = stack.pop();
            n.closeStart = n.end = i; // unclosed: ends where its parent closes
          }
          const n = stack.pop();
          n.closeStart = i;
          n.end = i + m[0].length;
        }
        i += m[0].length;
        continue;
      }
    }
    if (c === '<' && /[A-Za-z]/.test(code[i + 1] || '')) {
      flushText(i);
      const el = parseOpenTag(code, i, end);
      if (!el) {
        i++;
        continue;
      }
      el.parent = top();
      top().children.push(el);
      i = el.openEnd;
      const lower = el.tag.toLowerCase();
      if (el.selfClosing || VOID.has(lower)) {
        el.closeStart = el.end = el.openEnd;
      } else if (RAW.has(lower)) {
        const close = code.toLowerCase().indexOf(`</${lower}`, i);
        const stop = close < 0 ? end : close;
        el.closeStart = stop;
        const gt = close < 0 ? end : code.indexOf('>', close);
        el.end = gt < 0 ? end : gt + 1;
        i = el.end;
      } else {
        stack.push(el);
      }
      continue;
    }
    if (c === '{') {
      if (textStart < 0) textStart = i;
      i = skipBraces(code, i);
      continue;
    }
    if (textStart < 0) textStart = i;
    i++;
  }
  flushText(end);
  while (stack.length > 1) {
    const n = stack.pop();
    n.closeStart = n.end = end;
  }
  return root;
}

function parseOpenTag(code, start, limit) {
  const m = /^<([A-Za-z][\w:.-]*)/.exec(code.slice(start, start + 100));
  if (!m) return null;
  const el = { type: 'el', tag: m[1], start, attrs: [], children: [] };
  let i = start + m[0].length;
  while (i < limit) {
    while (i < limit && /\s/.test(code[i])) i++;
    if (code[i] === '>') {
      el.openEnd = i + 1;
      return el;
    }
    if (code[i] === '/' && code[i + 1] === '>') {
      el.selfClosing = true;
      el.openEnd = i + 2;
      return el;
    }
    const aStart = i;
    if (code[i] === '{') {
      // Svelte/Astro shorthand {name} or spread {...props}
      i = skipBraces(code, i);
      el.attrs.push({ name: code.slice(aStart, i), start: aStart, end: i, dynamic: true });
      continue;
    }
    while (i < limit && !/[\s=>]/.test(code[i]) && !(code[i] === '/' && code[i + 1] === '>')) i++;
    const name = code.slice(aStart, i);
    if (!name) {
      i++;
      continue;
    }
    const attr = { name, start: aStart, end: i };
    let j = i;
    while (j < limit && /\s/.test(code[j])) j++;
    if (code[j] === '=') {
      j++;
      while (j < limit && /\s/.test(code[j])) j++;
      const q = code[j];
      if (q === '"' || q === "'") {
        const e = code.indexOf(q, j + 1);
        attr.quote = q;
        attr.valueStart = j + 1;
        attr.valueEnd = e < 0 ? limit : e;
        attr.end = attr.valueEnd + 1;
      } else if (q === '{') {
        attr.valueStart = j;
        attr.end = attr.valueEnd = skipBraces(code, j);
        attr.dynamic = true;
      } else {
        attr.valueStart = j;
        while (j < limit && !/[\s>]/.test(code[j])) j++;
        attr.end = attr.valueEnd = j;
      }
      attr.value = code.slice(attr.valueStart, attr.valueEnd);
      if (/\{/.test(attr.value) && attr.quote) attr.dynamic = true; // "a {b}" in Svelte/Astro
      i = attr.end;
    }
    el.attrs.push(attr);
  }
  return null;
}

export function lineColAt(code, offset) {
  let line = 1;
  let last = -1;
  for (let k = 0; k < offset; k++) if (code.charCodeAt(k) === 10) { line++; last = k; }
  return { line, col: offset - last - 1 };
}

export function walkMarkup(node, fn) {
  for (const c of node.children || []) {
    if (c.type === 'el') {
      fn(c);
      walkMarkup(c, fn);
    }
  }
}

/** Build-time tagging for markup files. */
export function transformMarkup(code, id, root) {
  const file = id.split('?')[0];
  if (!isMarkupFile(file) || id.includes('?') || isGenerated(file)) return null;
  const range = markupRange(code, file);
  if (!range) return null;
  const tree = parseMarkup(code, range);
  const rel = toRel(root, file);
  const s = new MagicString(code);
  let changed = false;
  // Precompute line starts for speed on large files.
  const lineStarts = [0];
  for (let k = 0; k < code.length; k++) if (code.charCodeAt(k) === 10) lineStarts.push(k + 1);
  const lc = (off) => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= off) lo = mid;
      else hi = mid - 1;
    }
    return { line: lo + 1, col: off - lineStarts[lo] };
  };
  walkMarkup(tree, (el) => {
    if (!isTaggable(el.tag) || el.attrs.some((a) => a.name === ATTR)) return;
    const { line, col } = lc(el.start);
    s.appendLeft(el.start + 1 + el.tag.length, ` ${ATTR}="${rel}:${line}:${col}"`);
    changed = true;
  });
  if (!changed) return null;
  return { code: s.toString(), map: s.generateMap({ source: file, includeContent: true, hires: true }) };
}
