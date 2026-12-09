// Finds where a piece of rendered text lives in the source, without AI.
//
// Every string-like thing in the project is a "segment": JSX text, string literals, the
// static parts of template literals, JSON values (i18n files), and markup text nodes.
// The edit is reduced to the part of the text that changed; a segment qualifies when
// it appears inside the rendered text and covers that whole change. This handles
// text mixed with variables ("Hello {name}"), translation files, props passed from a
// parent component, and data arrays. Matches are ranked by how close they are to the
// selected element.
import fs from 'node:fs';
import path from 'node:path';
import { parseExpression } from '@babel/parser';
import { parseCode, walk, ATTR } from './transform.js';
import { isMarkupFile, markupRange, parseMarkup } from './markup.js';

const collapse = (s) => s.replace(/\s+/g, ' ');
const SKIP_JSON = /^(package(-lock)?|tsconfig.*|jsconfig.*|components|composer|\.?eslintrc.*|turbo|vercel|app|eas|firebase|manifest)\.json$/;

export const escapeJsxText = (s) => s.replace(/\r?\n/g, ' ').replace(/[{}<>]/g, (c) => `{'${c}'}`);
const escMarkup = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\{/g, '&#123;').replace(/\}/g, '&#125;').replace(/\r?\n/g, ' ');
const quote = (q, s) => q + s.replace(/\\/g, '\\\\').replace(new RegExp(q, 'g'), '\\' + q).replace(/\n/g, '\\n') + q;

/** All text segments of one file: { start, end, text, encode(newText) => source }. */
export function segments(abs, code) {
  const out = [];
  if (abs.endsWith('.json')) {
    let ast;
    try {
      ast = parseExpression(code);
    } catch {
      return out;
    }
    walk(ast, (n, p) => {
      if (n.type === 'StringLiteral' && !(p && p.type === 'ObjectProperty' && p.key === n)) {
        out.push({ start: n.start, end: n.end, text: n.value, encode: (v) => JSON.stringify(v) });
      }
    });
    return out;
  }
  if (isMarkupFile(abs)) {
    const range = markupRange(code, abs);
    if (range) {
      const visit = (node) => {
        for (const c of node.children || []) {
          if (c.type === 'text') {
            // Split around {{ expr }} / { expr } so the static parts can be edited.
            const re = /\{\{[\s\S]*?\}\}|\{[^}]*\}/g;
            let last = 0;
            for (const m of [...c.value.matchAll(re), { index: c.value.length, 0: '' }]) {
              const part = c.value.slice(last, m.index);
              if (part.trim()) out.push({ start: c.start + last, end: c.start + m.index, text: part, encode: escMarkup });
              last = m.index + m[0].length;
            }
          } else if (c.type === 'el') visit(c);
        }
      };
      visit(parseMarkup(code, range));
    }
    for (const m of code.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) {
      if (range && m.index >= range.start && m.index < range.end && !abs.endsWith('.astro')) continue;
      if (m[1] === '`' && m[2].includes('${')) continue;
      out.push({ start: m.index, end: m.index + m[0].length, text: m[2].replace(/\\(.)/g, '$1'), encode: (v) => quote(m[1], v) });
    }
    return out;
  }
  let ast;
  try {
    ast = parseCode(code, abs);
  } catch {
    return out;
  }
  walk(ast.program, (n, p) => {
    if (p && /^(Import|Export\w*)Declaration$/.test(p.type) && p.source === n) return;
    if (n.type === 'JSXText') {
      if (n.value.trim()) out.push({ start: n.start, end: n.end, text: n.value, encode: escapeJsxText });
    } else if (n.type === 'StringLiteral') {
      if (p && p.type === 'ObjectProperty' && p.key === n && !p.computed) return;
      if (p && p.type === 'JSXAttribute' && p.name.name === ATTR) return;
      if (p && p.type === 'CallExpression' && (p.callee.name === 'require' || p.callee.type === 'Import')) return;
      if (p && p.type === 'ImportExpression') return;
      const q = code[n.start];
      const inAttr = p && p.type === 'JSXAttribute';
      out.push({ start: n.start, end: n.end, text: n.value, encode: (v) => (inAttr ? JSON.stringify(v) : quote(q === "'" ? "'" : '"', v)) });
    } else if (n.type === 'TemplateLiteral') {
      for (const q of n.quasis) {
        const text = q.value.cooked ?? q.value.raw;
        if (text.trim()) out.push({ start: q.start, end: q.end, text, encode: (v) => v.replace(/[`\\]|\$\{/g, (c) => '\\' + c) });
      }
    }
  });
  return out;
}

/** The changed span between two strings: old[p, oldEnd) becomes mid. */
function diff(a, b) {
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  let s = 0;
  while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  return { p, oldEnd: a.length - s, mid: b.slice(p, b.length - s) };
}

/**
 * Candidate edits for one segment: the segment's text (whitespace collapsed) must occur in
 * the rendered text and cover the changed span.
 */
function matchSegment(seg, shown, change) {
  const lead = seg.text.match(/^\s*/)[0];
  const trail = seg.text.slice(lead.length).match(/\s*$/)[0];
  const core = collapse(seg.text.slice(lead.length, seg.text.length - trail.length));
  if (!core) return null;
  const exact = core === shown;
  // Short fragments only count when they are the whole text.
  if (!exact && core.length < 3) return null;
  for (let o = shown.indexOf(core); o >= 0; o = shown.indexOf(core, o + 1)) {
    if (o <= change.p && o + core.length >= change.oldEnd) {
      const next = core.slice(0, change.p - o) + change.mid + core.slice(change.oldEnd - o);
      return { exact, size: core.length, replacement: seg.encode(lead + next + trail) };
    }
  }
  return null;
}

const baseName = (f) => path.basename(f).replace(/\.[^.]+$/, '');

/** 0 inside the element, 1 same file, 2 a file it imports or that imports it, 3 elsewhere. */
function rank(hit, target) {
  if (hit.abs === target.abs) return hit.start >= target.start && hit.end <= target.end ? 0 : 1;
  const imports = (code, file) => {
    const name = baseName(file) === 'index' ? path.basename(path.dirname(file)) : baseName(file);
    return new RegExp(`from\\s+['"][^'"]*\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\.\\w+)?['"]`).test(code);
  };
  if (imports(hit.code, target.abs) || imports(target.code, hit.abs)) return 2;
  return 3;
}

/**
 * Finds the best place to change `oldText` into `newText`.
 * `target`: { abs, code, start, end } of the selected element (start/end optional).
 * Returns { best, ambiguous: [hits] } or null when the text is not in the code.
 */
export function findTextEdit(files, oldText, newText, target) {
  const shown = collapse(oldText).trim();
  const wanted = collapse(newText).trim();
  const change = diff(shown, wanted);
  const hits = [];
  for (const abs of files) {
    let code;
    try {
      if (fs.statSync(abs).size > 2e6) continue;
      code = fs.readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    // Cheap pre-filter: some word of the visible text must be in the file.
    const words = shown.split(' ').filter((w) => w.length > 1);
    if (words.length && !words.some((w) => code.includes(w))) continue;
    for (const seg of segments(abs, code)) {
      const m = matchSegment(seg, shown, change);
      if (m) hits.push({ abs, code, start: seg.start, end: seg.end, ...m });
    }
  }
  if (!hits.length) return null;
  for (const h of hits) h.rank = rank(h, target);
  // Closest first, then a segment holding the whole text, then the most specific one.
  const score = (h) => [h.rank, h.exact ? 0 : 1, -h.size];
  const cmp = (a, b) => {
    const x = score(a);
    const y = score(b);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
    return 0;
  };
  hits.sort(cmp);
  const best = hits[0];
  const tied = hits.filter((h) => cmp(h, best) === 0);
  return { best, ambiguous: tied.length > 1 && best.rank === 3 ? tied : null };
}

export function isTextFile(name) {
  return name.endsWith('.json') && !SKIP_JSON.test(name);
}
