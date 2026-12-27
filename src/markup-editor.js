// Edit operations for HTML-like files (.html, .vue, .svelte, .astro).
// Same contract as the JSX operations in editor.js.
import { UserError } from './errors.js';
import { parseMarkup, markupRange, walkMarkup, lineColAt } from './markup.js';
import { applyTailwind, canHandle, keepAt, otherVariants } from './tailwind.js';
import { ATTR } from './transform.js';

const kebab = (k) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
const splice = (code, a, b, t) => code.slice(0, a) + t + code.slice(b);
const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\{/g, '&#123;').replace(/\}/g, '&#125;').replace(/\r?\n/g, ' ');
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');

export class MarkupOps {
  constructor(editor) {
    this.editor = editor;
  }

  locate(code, abs, line, col) {
    const range = markupRange(code, abs);
    if (!range) throw new UserError('This file has no editable template.');
    const tree = parseMarkup(code, range);
    let found = null;
    walkMarkup(tree, (el) => {
      if (found) return;
      const lc = lineColAt(code, el.start);
      if (lc.line === line && lc.col === col) found = el;
    });
    if (!found) throw new UserError('Could not find this element in the source. Was the file changed? Try again in a second.');
    return { el: found, parent: found.parent };
  }

  attr(el, name) {
    return el.attrs.find((a) => a.name === name);
  }

  insertAttr(code, el, text) {
    const at = el.start + 1 + el.tag.length;
    return splice(code, at, at, ` ${text}`);
  }

  opText(code, abs, line, col, value) {
    const { el } = this.locate(code, abs, line, col);
    if (el.openEnd === el.end) return null;
    const kids = el.children;
    if (!kids.every((k) => k.type === 'text' && !/\{/.test(k.value))) return null;
    const a = el.openEnd;
    const b = el.closeStart;
    const inner = code.slice(a, b);
    const lead = inner.match(/^\s*/)[0];
    const trail = inner.slice(lead.length).match(/\s*$/)[0];
    return splice(code, a, b, lead + escText(value) + trail);
  }

  opStyle(code, abs, line, col, props, opts = {}) {
    let overrides = [];
    const entries = Object.entries(props);
    let strategy = 'style';
    const tw = {};
    const css = {};
    const { el } = this.locate(code, abs, line, col);
    const cls = this.attr(el, 'class') || this.attr(el, 'className');
    const clsOk = !cls || (!cls.dynamic && cls.valueStart !== undefined);
    for (const [k, v] of entries) (this.editor.tailwind && clsOk && canHandle(k) ? tw : css)[k] = v;

    if (opts.keepFrom) {
      const kept = cls && clsOk ? keepAt(cls.value, Object.keys(props), opts.keepFrom, opts.tokens.breakpoints) : null;
      if (kept === null) throw new UserError('The classes of this element are computed in code. Ask AI to change it.');
      code = splice(code, cls.valueStart, cls.valueEnd, kept);
    }
    if (opts.variant) {
      if (!clsOk) throw new UserError('The classes of this element are computed in code. Ask AI to change it.');
      if (Object.keys(css).length) throw new UserError('This property can only be changed for all screen sizes.');
      // An inline value beats every class, so it becomes a normal class before md:… is added.
      const st = this.attr(el, 'style');
      const moved = {};
      for (const part of st && !st.dynamic && st.value ? st.value.split(';') : []) {
        const i = part.indexOf(':');
        const key = part.slice(0, i).trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        if (i > 0 && key in props) moved[key] = part.slice(i + 1).trim();
      }
      if (Object.keys(moved).length) code = this.opStyle(code, abs, line, col, moved, { ...opts, variant: '' }).code;
    }

    if (Object.keys(tw).length) {
      strategy = 'tailwind';
      const { el } = this.locate(code, abs, line, col);
      const c = this.attr(el, 'class') || this.attr(el, 'className');
      if (c) {
        overrides = otherVariants(c.value, Object.keys(tw), opts.variant);
        code = splice(code, c.valueStart, c.valueEnd, applyTailwind(c.value, tw, opts));
      } else {
        const next = applyTailwind('', tw, opts);
        if (next) code = this.insertAttr(code, el, `class="${next}"`);
      }
      // Inline style would win over the class, so drop the same properties there.
      code = this.setStyle(code, abs, line, col, Object.fromEntries(Object.keys(tw).map((k) => [k, null])), true);
    }
    if (Object.keys(css).length) code = this.setStyle(code, abs, line, col, css, false);
    return { code, strategy, overrides };
  }

  setStyle(code, abs, line, col, props, onlyIfPresent) {
    const { el } = this.locate(code, abs, line, col);
    const st = this.attr(el, 'style');
    if (st && st.dynamic) {
      if (onlyIfPresent) return code;
      throw new UserError('This element has a dynamic style binding. Ask AI to change it.');
    }
    const decls = [];
    if (st && st.value) {
      for (const part of st.value.split(';')) {
        const i = part.indexOf(':');
        if (i > 0) decls.push([part.slice(0, i).trim(), part.slice(i + 1).trim()]);
      }
    }
    let touched = false;
    for (const [k, v] of Object.entries(props)) {
      const key = kebab(k);
      const idx = decls.findIndex(([n]) => n === key);
      if (v === null || v === '') {
        if (idx >= 0) {
          decls.splice(idx, 1);
          touched = true;
        }
      } else if (!onlyIfPresent) {
        if (idx >= 0) decls[idx][1] = String(v);
        else decls.push([key, String(v)]);
        touched = true;
      }
    }
    if (!touched) return code;
    const text = decls.map(([n, v]) => `${n}: ${v}`).join('; ');
    if (st) {
      if (!text) {
        let s = st.start;
        while (s > 0 && /[ \t]/.test(code[s - 1])) s--;
        return splice(code, s, st.end, '');
      }
      if (st.valueStart === undefined) return splice(code, st.start, st.end, `style="${escAttr(text)}"`);
      return splice(code, st.valueStart, st.valueEnd, st.quote === "'" ? text.replace(/'/g, '"') : escAttr(text));
    }
    return text ? this.insertAttr(code, el, `style="${escAttr(text)}"`) : code;
  }

  siblings(parent) {
    return parent.children.filter((c) => c.type === 'el');
  }

  opDelete(code, abs, line, col) {
    const { el } = this.locate(code, abs, line, col);
    let s = el.start;
    let e = el.end;
    let ls = s;
    while (ls > 0 && /[ \t]/.test(code[ls - 1])) ls--;
    let le = e;
    while (le < code.length && /[ \t\r]/.test(code[le])) le++;
    if ((ls === 0 || code[ls - 1] === '\n') && code[le] === '\n') {
      s = ls;
      e = le + 1;
    }
    return splice(code, s, e, '');
  }

  opDuplicate(code, abs, line, col) {
    const { el } = this.locate(code, abs, line, col);
    const text = code.slice(el.start, el.end);
    let ls = el.start;
    while (ls > 0 && /[ \t]/.test(code[ls - 1])) ls--;
    const ownLine = ls === 0 || code[ls - 1] === '\n';
    const nl = code.includes('\r\n') ? '\r\n' : '\n';
    return splice(code, el.end, el.end, ownLine ? `${nl}${code.slice(ls, el.start)}${text}` : text);
  }

  opMove(code, abs, line, col, dir) {
    const { el, parent } = this.locate(code, abs, line, col);
    if (!parent) throw new UserError('This element is the root of its component, so it has no siblings to move between. Select its parent.');
    const sibs = this.siblings(parent);
    const i = sibs.indexOf(el);
    const j = i + dir;
    if (j < 0 || j >= sibs.length) throw new UserError(dir < 0 ? 'Already the first element' : 'Already the last element');
    const [first, second] = dir < 0 ? [sibs[j], el] : [el, sibs[j]];
    const t1 = code.slice(first.start, first.end);
    const t2 = code.slice(second.start, second.end);
    const out = code.slice(0, first.start) + t2 + code.slice(first.end, second.start) + t1 + code.slice(second.end);
    const newStart = dir < 0 ? first.start : first.start + t2.length + (second.start - first.end);
    const lc = lineColAt(out, newStart);
    return { code: out, newLoc: `${this.editor.resolveRel(abs)}:${lc.line}:${lc.col}` };
  }

  opAttr(code, abs, line, col, name, value) {
    if (name === 'htmlFor') name = 'for';
    if (!/^[a-zA-Z_][\w-]*$/.test(name) || name === ATTR) throw new UserError('Invalid attribute name');
    const { el } = this.locate(code, abs, line, col);
    const a = this.attr(el, name);
    const remove = value === null || value === undefined;
    const text = `${name}="${escAttr(value ?? '')}"`;
    if (a) {
      if (!remove) return splice(code, a.start, a.end, text);
      let s = a.start;
      while (s > 0 && /[ \t]/.test(code[s - 1])) s--;
      return splice(code, s, a.end, '');
    }
    return remove ? code : this.insertAttr(code, el, text);
  }

  /** Text nodes in markup files that equal `oldText`, for the project-wide fallback. */
  findText(code, abs, oldText, value, normalize) {
    const hits = [];
    const range = markupRange(code, abs);
    if (range) {
      const visit = (node) => {
        for (const c of node.children || []) {
          if (c.type === 'text' && !/\{/.test(c.value) && normalize(c.value) === oldText) {
            const lead = c.value.match(/^\s*/)[0];
            const trail = c.value.slice(lead.length).match(/\s*$/)[0];
            hits.push({ start: c.start, end: c.end, text: lead + escText(value) + trail });
          } else if (c.type === 'el') visit(c);
        }
      };
      visit(parseMarkup(code, range));
    }
    // String literals inside <script> / frontmatter: 'text' or "text"
    const esc = oldText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const m of code.matchAll(new RegExp(`(["'])${esc}\\1`, 'g'))) {
      if (range && m.index >= range.start && m.index < range.end && !abs.endsWith('.astro')) continue;
      const q = m[1];
      hits.push({ start: m.index, end: m.index + m[0].length, text: q + value.replace(/\\/g, '\\\\').replace(new RegExp(q, 'g'), '\\' + q) + q });
    }
    return hits;
  }
}
