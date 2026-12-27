// Source-code editing engine. Every operation re-reads the file, re-parses it,
// finds the JSX element by its opening-tag position and splices the change in,
// leaving the rest of the file byte-for-byte untouched.
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { parseCode, walk, ATTR, isReactNativeCode } from './transform.js';
import { applyTailwind, canHandle, isVariant, keepAt, otherVariants } from './tailwind.js';
import { loadTokens } from './tokens.js';

import { UserError } from './errors.js';
import { MarkupOps } from './markup-editor.js';
import { isMarkupFile } from './markup.js';
import { findTextEdit, isTextFile } from './text-search.js';

export { UserError };

const IGNORE_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build', 'out', '.turbo', '.vercel', 'coverage', '.cache', '.svelte-kit', '.nuxt', '.output', '.astro', '.expo']);
const SOURCE_RE = /\.(jsx|tsx|js|ts|mjs|vue|svelte|astro|html)$/;

const SNAPSHOT_RE = /\.([mc]?[jt]sx?|vue|svelte|astro|html|css|scss|sass|less|json|mdx?)$/;

// A file that does not exist is `null` in undo history.
const readOrNull = (abs) => fs.readFile(abs, 'utf8').catch(() => null);
const writeOrRemove = (abs, code) => (code === null ? fs.rm(abs, { force: true }) : fs.mkdir(path.dirname(abs), { recursive: true }).then(() => fs.writeFile(abs, code)));

const LONGHANDS = {
  padding: ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'],
  margin: ['marginTop', 'marginRight', 'marginBottom', 'marginLeft'],
  borderWidth: ['borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth'],
  borderRadius: ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'],
};
const camel = (k) => k.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

function escapeJsxText(s) {
  return s.replace(/\r?\n/g, ' ').replace(/[{}<>]/g, (c) => `{'${c}'}`);
}

function lineCol(code, offset) {
  let line = 1;
  let last = -1;
  for (let i = 0; i < offset; i++) if (code.charCodeAt(i) === 10) { line++; last = i; }
  return { line, col: offset - last - 1 };
}

function splice(code, start, end, text) {
  return code.slice(0, start) + text + code.slice(end);
}

const isJsxParent = (p) => p && (p.type === 'JSXElement' || p.type === 'JSXFragment');
const normalize = (s) => s.replace(/\s+/g, ' ').trim();

function hasTailwind(root) {
  try {
    const pkg = JSON.parse(fsSync.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    return Boolean(deps.tailwindcss || deps['@tailwindcss/vite'] || deps['@tailwindcss/postcss']);
  } catch {
    return false;
  }
}

export class Editor {
  constructor(root) {
    this.root = path.resolve(root);
    this.tailwind = hasTailwind(this.root);
    this.undoStack = [];
    this.redoStack = [];
    this.markup = new MarkupOps(this);
  }

  resolve(loc) {
    const m = /^(.+):(\d+):(\d+)$/.exec(String(loc || ''));
    if (!m) throw new UserError('Invalid element location');
    let abs = path.resolve(this.root, m[1]);
    if (!abs.startsWith(this.root + path.sep)) throw new UserError('Location is outside the project');
    if (!fsSync.existsSync(abs)) abs = this.findBySuffix(m[1]) || abs;
    if (!fsSync.existsSync(abs)) throw new UserError(`Can't find ${m[1]} in the project. Restart the dev server from the project folder.`);
    return { abs, rel: m[1], line: Number(m[2]), col: Number(m[3]) };
  }

  /** Bundlers sometimes report paths relative to a different folder; match on the tail. */
  findBySuffix(rel) {
    const want = rel.replace(/\\/g, '/').replace(/^(\.\.\/)+/, '').toLowerCase();
    for (const f of this.sourceFiles()) {
      if (f.split(path.sep).join('/').toLowerCase().endsWith('/' + want)) return f;
    }
    return null;
  }

  locate(code, abs, line, col) {
    const ast = parseCode(code, abs);
    let el = null;
    let parent = null;
    const parents = new Map();
    walk(ast.program, (n, p) => {
      if (el) return false;
      parents.set(n, p);
      if (n.type === 'JSXElement' && n.openingElement.loc.start.line === line && n.openingElement.loc.start.column === col) {
        el = n;
        parent = p;
        return false;
      }
    });
    if (!el) throw new UserError('Could not find this element in the source. Was the file changed? Try again in a second.');
    return { ast, el, parent, parents };
  }

  async commit(abs, before, after, label) {
    if (before === after) return false;
    await fs.writeFile(abs, after);
    this.record({ abs, before, after, label });
    return true;
  }

  /** While `this.trial` is set (by the page check), the edit can be taken back with undo({ discard: trial }). */
  record(step) {
    if (this.trial) step.trial = { id: this.trial, redo: this.redoStack };
    this.undoStack.push(step);
    if (this.undoStack.length > 300) this.undoStack.shift();
    this.redoStack = [];
  }

  /** Runs edits as a trial: see record(). */
  async asTrial(id, fn) {
    this.trial = typeof id === 'string' && id ? id : null;
    try {
      return await fn();
    } finally {
      this.trial = null;
    }
  }

  /** One undo step covering several files (AI edits that touch more than one file). */
  async commitMany(changes, label) {
    const real = changes.filter((c) => c.before !== c.after);
    if (!real.length) return false;
    for (const c of real) await fs.writeFile(c.abs, c.after);
    this.record({ files: real, label });
    return true;
  }

  /** Every source, style and text file of the project, so edits made by an outside agent can be undone. */
  async snapshot() {
    const files = new Map();
    const visit = async (dir, depth) => {
      if (depth > 12) return;
      for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) {
          if (!e.name.startsWith('.') && !IGNORE_DIRS.has(e.name)) await visit(p, depth + 1);
        } else if (e.isFile() && SNAPSHOT_RE.test(e.name)) {
          const st = await fs.stat(p).catch(() => null);
          if (st && st.size < 2e6) files.set(p, await fs.readFile(p, 'utf8'));
        }
      }
    };
    await visit(this.root, 0);
    return files;
  }

  /** Records everything that changed since `before` (a snapshot) as one undo step. Returns the changed paths. */
  async recordSince(before, label) {
    const now = await this.snapshot();
    const files = [];
    for (const [abs, after] of now) if (before.get(abs) !== after) files.push({ abs, before: before.get(abs) ?? null, after });
    for (const [abs, code] of before) if (!now.has(abs)) files.push({ abs, before: code, after: null });
    if (files.length) {
      this.record({ files, label });
    }
    return files.map((f) => f.abs);
  }

  /** `discard`: the id of a trial edit to take back without offering it for redo. */
  async undo({ discard } = {}) {
    if (discard && this.undoStack.at(-1)?.trial?.id !== discard) throw new UserError('Another edit was made during the check, so the check stopped. Your edit was kept.');
    const h = this.undoStack.pop();
    if (!h) throw new UserError('Nothing to undo');
    const files = h.files || [h];
    for (const f of files) {
      if ((await readOrNull(f.abs)) !== f.after) {
        this.undoStack = [];
        this.redoStack = [];
        throw new UserError(`${path.relative(this.root, f.abs)} changed outside Tactile, so undo history was cleared.`);
      }
    }
    for (const f of files) await writeOrRemove(f.abs, f.before);
    if (discard) this.redoStack = h.trial.redo;
    else this.redoStack.push(h);
    return { message: `Undid: ${h.label}` };
  }

  async redo() {
    const h = this.redoStack.pop();
    if (!h) throw new UserError('Nothing to redo');
    const files = h.files || [h];
    for (const f of files) {
      if ((await readOrNull(f.abs)) !== f.before) {
        this.redoStack = [];
        throw new UserError('File changed outside Tactile, so redo history was cleared.');
      }
    }
    for (const f of files) await writeOrRemove(f.abs, f.after);
    this.undoStack.push(h);
    return { message: `Redid: ${h.label}` };
  }

  /** Main entry point. */
  async apply(req) {
    const { op, loc } = req;
    const { abs, line, col } = this.resolve(loc);
    const before = await fs.readFile(abs, 'utf8');
    let after;
    let extra = {};
    const impl = isMarkupFile(abs) ? this.markup : this;
    switch (op) {
      case 'text': {
        const r = impl.opText(before, abs, line, col, String(req.value ?? ''));
        if (r === null) return this.textFallback(req, abs, line, col);
        after = r;
        break;
      }
      case 'style': {
        const opts = this.styleOptions(req);
        // `also`: more elements of this file that get the same style, as one edit. The last one in the file
        // goes first, because an edit moves everything behind it on the same line.
        const places = [{ line, col }, ...(req.also || []).slice(0, 50).map((l) => this.resolve(l))];
        if (places.some((p) => p.abs && p.abs !== abs)) throw new UserError('Invalid element location');
        places.sort((x, y) => y.line - x.line || y.col - x.col);
        let r = { code: before };
        for (const p of places) r = impl.opStyle(r.code, abs, p.line, p.col, req.props || {}, opts);
        after = r.code;
        extra.strategy = r.strategy;
        // md:/hover: classes that also set these properties and may win over this edit.
        if (r.overrides?.length) extra.overrides = r.overrides;
        break;
      }
      case 'delete':
        after = impl.opDelete(before, abs, line, col);
        break;
      case 'duplicate':
        after = impl.opDuplicate(before, abs, line, col);
        break;
      case 'move': {
        const r = impl.opMove(before, abs, line, col, req.dir === 'up' ? -1 : 1);
        after = r.code;
        extra.newLoc = r.newLoc;
        break;
      }
      case 'attr':
        after = impl.opAttr(before, abs, line, col, String(req.name || ''), req.value);
        break;
      default:
        throw new UserError(`Unknown operation: ${op}`);
    }
    const changed = await this.commit(abs, before, after, `${op} in ${path.relative(this.root, abs)}`);
    if (this.trial && !changed) throw new UserError('No style changes');
    return { changed, ...extra };
  }

  // ---------- text ----------

  opText(code, abs, line, col, value) {
    const { el } = this.locate(code, abs, line, col);
    if (el.openingElement.selfClosing) return null;
    const kids = el.children;
    const a = el.openingElement.end;
    const b = el.closingElement.start;
    if (kids.every((k) => k.type === 'JSXText')) {
      const inner = code.slice(a, b);
      const lead = inner.match(/^\s*/)[0];
      const trail = inner.slice(lead.length).match(/\s*$/)[0];
      return splice(code, a, b, lead + escapeJsxText(value) + trail);
    }
    // <p>{"Hello"}</p> or <p>{`Hello`}</p>
    const meaningful = kids.filter((k) => !(k.type === 'JSXText' && !k.value.trim()));
    if (meaningful.length === 1 && meaningful[0].type === 'JSXExpressionContainer') {
      const e = meaningful[0].expression;
      if (e.type === 'StringLiteral' || (e.type === 'TemplateLiteral' && e.expressions.length === 0)) {
        return splice(code, e.start, e.end, JSON.stringify(value));
      }
    }
    return null;
  }

  /** Text that is not written directly inside the element: props, arrays, variables, i18n JSON… */
  async textFallback(req, abs, line, col) {
    const oldText = normalize(String(req.oldText || ''));
    if (!oldText) throw new UserError('This text is computed in code, so it cannot be edited directly. Ask AI instead.');
    const code = fsSync.readFileSync(abs, 'utf8');
    let target = { abs, code };
    try {
      const { el } = (isMarkupFile(abs) ? this.markup : this).locate(code, abs, line, col);
      target = { abs, code, start: el.start, end: el.end };
    } catch {}
    const found = findTextEdit(this.searchFiles(), oldText, String(req.value ?? ''), target);
    if (!found) throw new UserError('This text is not in your code. It probably comes from a database or an API, so change it there.');
    if (found.ambiguous) {
      const where = [...new Set(found.ambiguous.map((h) => path.relative(this.root, h.abs)))].join(', ');
      throw new UserError(`This text appears in ${found.ambiguous.length} places (${where}). Ask AI to pick the right one.`);
    }
    const h = found.best;
    const changed = await this.commit(h.abs, h.code, splice(h.code, h.start, h.end, h.replacement), `text in ${path.relative(this.root, h.abs)}`);
    return { changed, file: path.relative(this.root, h.abs) };
  }

  /** Source and JSON files of the project, and of its monorepo workspace if it is in one. */
  *searchFiles() {
    const seen = new Set();
    for (const dir of [this.root, this.workspaceRoot()].filter(Boolean)) {
      for (const f of this.sourceFiles(dir, 0, true)) {
        if (!seen.has(f)) {
          seen.add(f);
          yield f;
        }
      }
    }
  }

  workspaceRoot() {
    if (this._ws !== undefined) return this._ws;
    this._ws = null;
    let dir = path.dirname(this.root);
    for (let i = 0; i < 3 && dir !== path.dirname(dir); i++, dir = path.dirname(dir)) {
      const has = (f) => fsSync.existsSync(path.join(dir, f));
      let pkg = {};
      try { pkg = JSON.parse(fsSync.readFileSync(path.join(dir, 'package.json'), 'utf8')); } catch {}
      if (pkg.workspaces || has('pnpm-workspace.yaml') || has('turbo.json') || has('nx.json') || has('lerna.json')) {
        this._ws = dir;
        break;
      }
    }
    return this._ws;
  }

  *sourceFiles(dir = this.root, depth = 0, withJson = false) {
    if (depth > 12) return;
    let entries;
    try { entries = fsSync.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.name.startsWith('.') && e.isDirectory()) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!IGNORE_DIRS.has(e.name)) yield* this.sourceFiles(p, depth + 1, withJson);
      } else if ((SOURCE_RE.test(e.name) && !e.name.endsWith('.d.ts') && !/\.config\.[mc]?[jt]s$/.test(e.name)) || (withJson && isTextFile(e.name))) {
        yield p;
      }
    }
  }

  // ---------- style ----------

  get tokens() {
    return this.tailwind ? loadTokens(this.root) : null;
  }

  /** `variant`: "" for the base style, or a Tailwind variant such as "md", "hover" or "md:hover". */
  styleOptions(req) {
    const variant = String(req.variant || '');
    if (!isVariant(variant)) throw new UserError('Unknown screen size or state.');
    if (variant && !this.tailwind) throw new UserError('Screen-size and hover styles need Tailwind CSS in this project. Ask AI instead.');
    const keepFrom = String(req.keepFrom || '');
    if (keepFrom && !this.tokens?.breakpoints[keepFrom]) throw new UserError('Unknown screen size or state.');
    return { variant, keepFrom, inPlace: Boolean(this.trial), tokens: this.tokens, rem: Number(req.rem) || undefined };
  }

  /** An inline value beats every class, so before adding md:p-6 the inline padding becomes a normal class. */
  inlineToClass(code, abs, line, col, props, opts) {
    const { el } = this.locate(code, abs, line, col);
    const attr = el.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === 'style');
    const obj = attr?.value?.type === 'JSXExpressionContainer' && attr.value.expression.type === 'ObjectExpression' ? attr.value.expression : null;
    const moved = {};
    for (const p of obj?.properties || []) {
      const key = p.type === 'ObjectProperty' && !p.computed ? p.key.name || p.key.value : null;
      if (!(key in props)) continue;
      if (p.value.type !== 'NumericLiteral' && p.value.type !== 'StringLiteral') throw new UserError('This style is computed in code. Ask AI to change it for one screen size.');
      moved[key] = p.value.type === 'NumericLiteral' && !/^(opacity|fontWeight|lineHeight)$/.test(key) ? `${p.value.value}px` : String(p.value.value);
    }
    return Object.keys(moved).length ? this.opStyle(code, abs, line, col, moved, { ...opts, variant: '' }).code : code;
  }

  opStyle(code, abs, line, col, props, opts = {}) {
    const { variant = '' } = opts;
    if (variant) {
      const bad = Object.keys(props).find((k) => !canHandle(camel(k)));
      if (bad) throw new UserError('This property can only be changed for all screen sizes.');
      if (this.classTarget(this.locate(code, abs, line, col).el).unsupported) throw new UserError('The classes of this element are computed in code. Ask AI to change it.');
      code = this.inlineToClass(code, abs, line, col, props, opts);
    }
    if (opts.keepFrom) {
      const { lit, unsupported } = this.classTarget(this.locate(code, abs, line, col).el);
      const kept = !unsupported && lit ? keepAt(code.slice(lit.start + 1, lit.end - 1), Object.keys(props).map(camel), opts.keepFrom, opts.tokens.breakpoints) : null;
      if (kept === null) throw new UserError('The classes of this element are computed in code. Ask AI to change it.');
      code = splice(code, lit.start + 1, lit.end - 1, kept);
    }
    let overrides = [];
    let entries = Object.entries(props).map(([k, v]) => [camel(k), v === undefined ? null : v]);
    if (!entries.length) throw new UserError('No style changes');
    // Icon components (lucide, react-icons, heroicons…) take a size prop: change that.
    const w = props.width;
    if (w && w === props.height && !variant && !isMarkupFile(abs)) {
      const { el } = this.locate(code, abs, line, col);
      const attr = el.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === 'size');
      const v = attr && (attr.value?.type === 'JSXExpressionContainer' ? attr.value.expression : attr.value);
      if (v && (v.type === 'NumericLiteral' || (v.type === 'StringLiteral' && /^\d+(\.\d+)?(px)?$/.test(v.value)))) {
        code = splice(code, attr.value.start, attr.value.end, `{${parseFloat(w)}}`);
        entries = entries.filter(([k]) => k !== 'width' && k !== 'height');
        if (!entries.length) return { code, strategy: 'size-prop' };
      }
    }
    const twProps = {};
    const styleProps = {};
    let strategy = 'style';
    if (this.tailwind) {
      const { el } = this.locate(code, abs, line, col);
      const cls = this.classTarget(el);
      // In React Native only NativeWind elements (that already use className) take classes.
      if (!cls.unsupported && !(isReactNativeCode(code) && !cls.lit)) {
        for (const [k, v] of entries) (canHandle(k) ? twProps : styleProps)[k] = v;
        if (Object.keys(twProps).length) strategy = 'tailwind';
      } else Object.assign(styleProps, Object.fromEntries(entries));
    } else Object.assign(styleProps, Object.fromEntries(entries));

    if (Object.keys(twProps).length) {
      const { el } = this.locate(code, abs, line, col);
      const cls = this.classTarget(el);
      if (cls.lit) {
        const a = cls.lit.start + 1;
        const b = cls.lit.end - 1;
        overrides = otherVariants(code.slice(a, b), Object.keys(twProps), variant);
        code = splice(code, a, b, applyTailwind(code.slice(a, b), twProps, opts));
      } else {
        const next = applyTailwind('', twProps, opts);
        if (next) code = splice(code, el.openingElement.name.end, el.openingElement.name.end, ` className="${next}"`);
      }
      // An inline style would override the class, so drop the same keys there.
      for (const k of Object.keys(twProps)) code = this.setStyleProp(code, abs, line, col, k, null, true);
    }
    // Setting a shorthand (padding: 8) clears per-side values that would override it.
    for (const [k, v] of Object.entries({ ...styleProps })) {
      if (v === null || !LONGHANDS[k]) continue;
      for (const l of LONGHANDS[k]) if (!(l in styleProps)) styleProps[l] = null;
    }
    for (const [k, v] of Object.entries(styleProps)) code = this.setStyleProp(code, abs, line, col, k, v, false);
    return { code, strategy, overrides };
  }

  classTarget(el) {
    const attr = el.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && (a.name.name === 'className' || a.name.name === 'class'));
    if (!attr) return {};
    const okLit = (e) => e && (e.type === 'StringLiteral' || (e.type === 'TemplateLiteral' && e.expressions.length === 0));
    const v = attr.value;
    if (okLit(v)) return { lit: v };
    if (v && v.type === 'JSXExpressionContainer') {
      const e = v.expression;
      if (okLit(e)) return { lit: e };
      // className={cn("a b", cond && "c")} / clsx(...) / twMerge(...)
      if (e.type === 'CallExpression' && okLit(e.arguments[0])) return { lit: e.arguments[0] };
    }
    return { unsupported: true };
  }

  setStyleProp(code, abs, line, col, key, value, onlyIfPresent) {
    const { el } = this.locate(code, abs, line, col);
    const attr = el.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === 'style');
    const remove = value === null || value === '';
    const rn = isReactNativeCode(code);
    // React Native takes unitless numbers: "20px" -> 20.
    const numeric = typeof value === 'string' && (/^-?[\d.]+px$/.test(value) || (rn && key !== 'fontWeight' && /^-?[\d.]+$/.test(value)));
    const val = typeof value === 'number' ? String(value) : rn && numeric ? String(parseFloat(value)) : JSON.stringify(value);
    if (!attr) {
      if (remove || onlyIfPresent) return code;
      const at = el.openingElement.name.end;
      return splice(code, at, at, ` style={{ ${key}: ${val} }}`);
    }
    const expr = attr.value && attr.value.type === 'JSXExpressionContainer' ? attr.value.expression : null;
    if (!expr) return code;

    let obj = null;
    let arr = null;
    if (expr.type === 'ObjectExpression') obj = expr;
    else if (expr.type === 'ArrayExpression') {
      arr = expr;
      const last = expr.elements[expr.elements.length - 1];
      if (last && last.type === 'ObjectExpression') obj = last;
    }
    if (!obj) {
      if (remove || onlyIfPresent) return code;
      if (arr) {
        const last = arr.elements[arr.elements.length - 1];
        return last ? splice(code, last.end, last.end, `, { ${key}: ${val} }`) : splice(code, arr.start, arr.end, `[{ ${key}: ${val} }]`);
      }
      const src = code.slice(expr.start, expr.end);
      // style={styles.title} -> RN: [styles.title, {...}]  web: {...styles.title, ...}
      return splice(code, expr.start, expr.end, rn ? `[${src}, { ${key}: ${val} }]` : `{ ...(${src}), ${key}: ${val} }`);
    }

    const props = obj.properties;
    const idx = props.findIndex((p) => p.type === 'ObjectProperty' && !p.computed && (p.key.name === key || p.key.value === key));
    if (idx >= 0) {
      const p = props[idx];
      if (!remove) {
        // Keep the file's style: fontSize: 40 stays a number when the new value is in px.
        const keepNumber = p.value.type === 'NumericLiteral' && numeric;
        return splice(code, p.value.start, p.value.end, keepNumber ? String(parseFloat(value)) : val);
      }
      if (props.length === 1) {
        if (arr) {
          // [styles.a, { k: v }] -> [styles.a]
          const i = arr.elements.indexOf(obj);
          return i > 0 ? splice(code, arr.elements[i - 1].end, obj.end, '') : splice(code, obj.start, obj.end, '{}');
        }
        // style={{ a: 1 }} -> drop the whole attribute
        let s = attr.start;
        while (s > 0 && /[ \t]/.test(code[s - 1])) s--;
        return splice(code, s, attr.end, '');
      }
      if (idx < props.length - 1) return splice(code, p.start, props[idx + 1].start, '');
      return splice(code, props[idx - 1].end, p.end, '');
    }
    if (remove || onlyIfPresent) return code;
    if (props.length) {
      const last = props[props.length - 1];
      return splice(code, last.end, last.end, `, ${key}: ${val}`);
    }
    return splice(code, obj.start, obj.end, `{ ${key}: ${val} }`);
  }

  // ---------- structure ----------

  opDelete(code, abs, line, col) {
    const { el, parent } = this.locate(code, abs, line, col);
    // Component root or inside an expression (cond && <x/>, map(), ternary): render nothing instead.
    if (!isJsxParent(parent)) return splice(code, el.start, el.end, 'null');
    let s = el.start;
    let e = el.end;
    let ls = s;
    while (ls > 0 && /[ \t]/.test(code[ls - 1])) ls--;
    let le = e;
    while (le < code.length && /[ \t]/.test(code[le])) le++;
    if ((ls === 0 || code[ls - 1] === '\n') && code[le] === '\n') {
      s = ls;
      e = le + 1;
    }
    return splice(code, s, e, '');
  }

  opDuplicate(code, abs, line, col) {
    const { el, parent } = this.locate(code, abs, line, col);
    const text = code.slice(el.start, el.end);
    // Component root or inside an expression: wrap both copies in a fragment.
    if (!isJsxParent(parent)) return splice(code, el.start, el.end, `<>${text}${text}</>`);
    let ls = el.start;
    while (ls > 0 && /[ \t]/.test(code[ls - 1])) ls--;
    const ownLine = ls === 0 || code[ls - 1] === '\n';
    const indent = code.slice(ls, el.start);
    return splice(code, el.end, el.end, ownLine ? `\n${indent}${text}` : text);
  }

  opMove(code, abs, line, col, dir) {
    const { el: target, parent: directParent, parents } = this.locate(code, abs, line, col);
    // Inside an expression ({open && <x/>}, map, ternary): move the whole {…} block among its siblings.
    let el = target;
    let parent = directParent;
    while (parent && !isJsxParent(parent)) {
      el = parent;
      parent = parents.get(parent);
    }
    if (!parent) throw new UserError('This element is the root of its component, so it has no siblings to move between. Select its parent.');
    const sibs = parent.children.filter((c) => c.type === 'JSXElement' || c.type === 'JSXFragment' || (c.type === 'JSXExpressionContainer' && c.expression.type !== 'JSXEmptyExpression'));
    const i = sibs.indexOf(el);
    const j = i + dir;
    if (j < 0 || j >= sibs.length) throw new UserError(dir < 0 ? 'Already the first element' : 'Already the last element');
    const [first, second] = dir < 0 ? [sibs[j], el] : [el, sibs[j]];
    const t1 = code.slice(first.start, first.end);
    const t2 = code.slice(second.start, second.end);
    const out = code.slice(0, first.start) + t2 + code.slice(first.end, second.start) + t1 + code.slice(second.end);
    const newStart = (dir < 0 ? first.start : first.start + t2.length + (second.start - first.end)) + (target.start - el.start);
    const lc = lineCol(out, newStart);
    return { code: out, newLoc: `${this.resolveRel(abs)}:${lc.line}:${lc.col}` };
  }

  resolveRel(abs) {
    return path.relative(this.root, abs).split(path.sep).join('/');
  }

  opAttr(code, abs, line, col, name, value) {
    if (!/^[a-zA-Z_][\w-]*$/.test(name) || name === ATTR) throw new UserError('Invalid attribute name');
    const { el } = this.locate(code, abs, line, col);
    const attr = el.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === name);
    const remove = value === null || value === undefined;
    const text = remove ? '' : String(value).includes('"') || String(value).includes('\n') ? `${name}={${JSON.stringify(String(value))}}` : `${name}="${value}"`;
    if (attr) {
      if (!remove) return splice(code, attr.start, attr.end, text);
      let s = attr.start;
      while (s > 0 && /[ \t]/.test(code[s - 1])) s--;
      return splice(code, s, attr.end, '');
    }
    if (remove) return code;
    const at = el.openingElement.name.end;
    return splice(code, at, at, ` ${text}`);
  }

  /** Read the element's source text and some context for AI requests. */
  async context(loc) {
    const { abs, rel, line, col } = this.resolve(loc);
    const code = await fs.readFile(abs, 'utf8');
    const { el } = (isMarkupFile(abs) ? this.markup : this).locate(code, abs, line, col);
    return { abs, rel, line, col, code, snippet: code.slice(el.start, el.end) };
  }
}
