// Rewrites Tailwind class lists: removes the classes that control a property
// and adds the one for the new value. Only classes of the variant being edited
// (none, `md`, `hover`, `md:hover`…) are touched; all others stay intact.
// `make(value, T, rem)` uses the project's design tokens (tokens.js) when T is given.

const SIZES = { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 30, '4xl': 36, '5xl': 48, '6xl': 60, '7xl': 72, '8xl': 96, '9xl': 128 };
const SIZE_BY_PX = Object.fromEntries(Object.entries(SIZES).map(([k, v]) => [v, k]));
const WEIGHTS = { thin: 100, extralight: 200, light: 300, normal: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800, black: 900 };
const WEIGHT_BY_NUM = Object.fromEntries(Object.entries(WEIGHTS).map(([k, v]) => [v, k]));
const ALIGN = ['left', 'center', 'right', 'justify', 'start', 'end'];
const TEXT_NOT_COLOR = new Set([...Object.keys(SIZES), ...ALIGN, 'ellipsis', 'clip', 'wrap', 'nowrap', 'balance', 'pretty']);
const BG_NOT_COLOR = /^bg-(none|fixed|local|scroll|clip-.*|origin-.*|no-repeat|repeat.*|auto|cover|contain|center|top|bottom|left|right|left-.*|right-.*|gradient-.*|linear-.*|radial-.*|conic-.*|blend-.*|size-.*|position-.*|\[url.*)$/;

const isSize = (c) => {
  if (!c.startsWith('text-')) return false;
  const v = c.slice(5).split('/')[0];
  return v in SIZES || /^\[\d[\d.]*(px|rem|em)\]$/.test(v);
};

const px = (v) => (typeof v === 'number' ? `${v}px` : String(v)).replace(/\s+/g, '_');

const SIDES = { Top: 't', Right: 'r', Bottom: 'b', Left: 'l' };
const AXIS = { '': ['t', 'r', 'b', 'l'], x: ['r', 'l'], y: ['t', 'b'] };
const BORDER_STYLE = /^border-(solid|dashed|dotted|double|hidden|none)$/;
const isBorderWidth = (c) => /^border(-[xytrbl])?(-(\d+|\[[\d.]+(px|rem|em)?\]))?$/.test(c);

// p-6 when the value is on the project's spacing scale, p-[23px] otherwise. Negative values: -m-6.
function space(prefix, v, T, rem) {
  const neg = /^-[\d.]*[1-9]/.test(String(v));
  const abs = neg ? String(v).slice(1) : v;
  return `${neg ? '-' : ''}${prefix}-${T?.space(abs, rem) ?? `[${px(abs)}]`}`;
}
const named = (prefix, name, v) => (name === null || name === undefined ? `${prefix}-[${px(v)}]` : name === '' ? prefix : `${prefix}-${name}`);
const rounded = (prefix, v, T, rem) => {
  const n = T?.radiusName(v, rem);
  return named(prefix, n === 'DEFAULT' ? '' : n, v);
};

// paddingTop etc. Setting one side first splits p-4 / py-4 into per-side classes.
function sideGroups(k, name) {
  const out = {};
  for (const [Side, t] of Object.entries(SIDES)) {
    out[name + Side] = {
      match: (c) => new RegExp(`^-?${k}${t}-`).test(c),
      make: (v, T, rem) => space(`${k}${t}`, v, T, rem),
      expand: (c) => {
        const m = new RegExp(`^(-?)${k}([xy]?)-(.+)$`).exec(c);
        return m && AXIS[m[2]].includes(t) ? AXIS[m[2]].map((s) => `${m[1]}${k}${s}-${m[3]}`) : [c];
      },
    };
  }
  return out;
}

function borderSideGroups() {
  const out = {};
  for (const [Side, t] of Object.entries(SIDES)) {
    out[`border${Side}Width`] = {
      match: (c) => isBorderWidth(c) && new RegExp(`^border-${t}(-|$)`).test(c),
      make: (v, T) => named(`border-${t}`, T?.borderWidthName(v), v),
      expand: (c) => {
        const m = /^border(?:-([xy]))?(-.+)?$/.exec(c);
        return m && isBorderWidth(c) && AXIS[m[1] || ''].includes(t) ? AXIS[m[1] || ''].map((s) => `border-${s}${m[2] || ''}`) : [c];
      },
    };
  }
  return out;
}

const CORNERS = { TopLeft: 'tl', TopRight: 'tr', BottomRight: 'br', BottomLeft: 'bl' };
const CORNER_SIDES = { '': ['tl', 'tr', 'br', 'bl'], t: ['tl', 'tr'], r: ['tr', 'br'], b: ['br', 'bl'], l: ['tl', 'bl'] };
function cornerGroups() {
  const out = {};
  for (const [C, t] of Object.entries(CORNERS)) {
    out[`border${C}Radius`] = {
      match: (c) => new RegExp(`^rounded-${t}(-|$)`).test(c),
      make: (v, T, rem) => rounded(`rounded-${t}`, v, T, rem),
      expand: (c) => {
        if (/^rounded-(tl|tr|br|bl|ss|se|es|ee|s|e)(-|$)/.test(c)) return [c];
        const m = /^rounded(?:-([trbl])(?=-|$))?(.*)$/.exec(c);
        return m ? CORNER_SIDES[m[1] || ''].map((x) => `rounded-${x}${m[2]}`) : [c];
      },
    };
  }
  return out;
}

export const GROUPS = {
  fontSize: {
    match: isSize,
    make: (v, T, rem) => {
      if (T) return named('text', T.fontSizeName(v, rem), v);
      const n = parseFloat(v);
      return String(v).endsWith('px') && SIZE_BY_PX[n] ? `text-${SIZE_BY_PX[n]}` : `text-[${px(v)}]`;
    },
  },
  fontWeight: {
    match: (c) => /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\[\d+\])$/.test(c),
    make: (v) => (WEIGHT_BY_NUM[v] ? `font-${WEIGHT_BY_NUM[v]}` : `font-[${v}]`),
  },
  textAlign: {
    match: (c) => ALIGN.some((a) => c === `text-${a}`),
    make: (v) => `text-${v}`,
  },
  color: {
    match: (c) => c.startsWith('text-') && !isSize(c) && !TEXT_NOT_COLOR.has(c.slice(5)),
    make: (v, T) => named('text', T?.colorName(v), v),
  },
  backgroundColor: {
    match: (c) => c.startsWith('bg-') && !BG_NOT_COLOR.test(c),
    make: (v, T) => named('bg', T?.colorName(v), v),
  },
  padding: { match: (c) => /^p[xytrblse]?-/.test(c), make: (v, T, rem) => space('p', v, T, rem) },
  margin: { match: (c) => /^-?m[xytrblse]?-/.test(c), make: (v, T, rem) => space('m', v, T, rem) },
  ...sideGroups('p', 'padding'),
  ...sideGroups('m', 'margin'),
  borderRadius: { match: (c) => /^rounded(-|$)/.test(c), make: (v, T, rem) => rounded('rounded', v, T, rem) },
  ...cornerGroups(),
  borderWidth: { match: (c) => isBorderWidth(c), make: (v, T) => named('border', T?.borderWidthName(v), v) },
  ...borderSideGroups(),
  borderStyle: { match: (c) => BORDER_STYLE.test(c), make: (v) => `border-${v}` },
  borderColor: {
    match: (c) => c.startsWith('border-') && !isBorderWidth(c) && !BORDER_STYLE.test(c) && !/^border-([xytrblse]-|collapse$|separate$|spacing)/.test(c),
    make: (v, T) => (T?.colorName(v) ? `border-${T.colorName(v)}` : `border-[${px(v)}]`).replace(/^border-\[(?!#|rgb|hsl|oklch|color:)/, 'border-[color:'),
  },
  lineHeight: { match: (c) => /^leading-/.test(c), make: (v, T, rem) => named('leading', T?.leadingName(v, rem), v) },
  letterSpacing: { match: (c) => /^tracking-/.test(c), make: (v, T) => (T && parseFloat(v) === 0 ? 'tracking-normal' : `tracking-[${px(v)}]`) },
  boxShadow: {
    match: (c) => /^shadow(-(2xs|xs|sm|md|lg|xl|2xl|none|inner)|-\[.+\])?$/.test(c),
    make: (v) => (v === 'none' ? 'shadow-none' : `shadow-[${px(v)}]`),
  },
  opacity: { match: (c) => /^opacity-/.test(c), make: (v, T) => named('opacity', T?.opacityName(v), v) },
  width: { match: (c) => /^w-/.test(c), make: (v, T, rem) => space('w', v, T, rem) },
  height: { match: (c) => /^h-/.test(c), make: (v, T, rem) => space('h', v, T, rem) },
  gap: { match: (c) => /^gap-/.test(c), make: (v, T, rem) => space('gap', v, T, rem) },
  rowGap: { match: (c) => /^gap-y-/.test(c), make: (v, T, rem) => space('gap-y', v, T, rem), expand: splitGap },
  columnGap: { match: (c) => /^gap-x-/.test(c), make: (v, T, rem) => space('gap-x', v, T, rem), expand: splitGap },
  minWidth: { match: (c) => /^min-w-/.test(c), make: (v, T, rem) => space('min-w', v, T, rem) },
  minHeight: { match: (c) => /^min-h-/.test(c), make: (v, T, rem) => space('min-h', v, T, rem) },
  maxWidth: { match: (c) => /^max-w-/.test(c), make: (v, T, rem) => ({ '100%': 'max-w-full', '65ch': 'max-w-prose', none: 'max-w-none' })[v] || space('max-w', v, T, rem) },
  gridTemplateColumns: {
    match: (c) => /^grid-cols-/.test(c),
    make: (v) => {
      const m = /^repeat\((\d+), ?minmax\(0(?:px)?, ?1fr\)\)$/.exec(v);
      return m ? `grid-cols-${m[1]}` : `grid-cols-[${px(v)}]`;
    },
  },
  flexWrap: { match: (c) => /^flex-(wrap|nowrap|wrap-reverse)$/.test(c), make: (v) => `flex-${v}` },
  flexDirection: { match: (c) => /^flex-(row|col)(-reverse)?$/.test(c), make: (v) => `flex-${v.replace('column', 'col')}` },
  alignItems: { match: (c) => /^items-(start|end|center|baseline|stretch)$/.test(c), make: (v) => `items-${v.replace('flex-', '')}` },
  objectFit: { match: (c) => /^object-(contain|cover|fill|none|scale-down)$/.test(c), make: (v) => `object-${v}` },
  // Written as an arbitrary property: Tailwind has a named class for it only since 4.1.
  overflowWrap: { match: (c) => /^(break-(normal|words)|wrap-(anywhere|break-word|normal)|\[overflow-wrap:.+\])$/.test(c), make: (v) => `[overflow-wrap:${v}]` },
};
function splitGap(c) {
  const m = /^gap-(?![xy]-)(.+)$/.exec(c);
  return m ? [`gap-x-${m[1]}`, `gap-y-${m[1]}`] : [c];
}

export function canHandle(prop) {
  return prop in GROUPS;
}

/** "md:hover:!p-4" -> { variant: "md:hover", bang: "!", base: "p-4" }. Colons inside […] and (…) are not separators. */
export function parseClass(token) {
  let depth = 0;
  let cut = 0;
  for (let i = 0; i < token.length; i++) {
    const c = token[i];
    if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (c === ':' && !depth) cut = i + 1;
  }
  const rest = token.slice(cut);
  const important = rest.startsWith('!') ? 'before' : rest.endsWith('!') ? 'after' : '';
  const base = important === 'before' ? rest.slice(1) : important === 'after' ? rest.slice(0, -1) : rest;
  return { variant: cut ? token.slice(0, cut - 1) : '', important, base };
}
const join = ({ variant, important }, base) => `${variant ? variant + ':' : ''}${important === 'before' ? '!' : ''}${base}${important === 'after' ? '!' : ''}`;

export const isVariant = (v) => v === '' || /^[\w@*>[\]().,%=&/-]+(:[\w@*>[\]().,%=&/-]+)*$/.test(v);

/**
 * @param {string} classList
 * @param {Record<string, string|null>} props  null/'' removes the property
 * @param {{ tokens?: object|null, variant?: string, rem?: number, inPlace?: boolean }} [options]
 *   inPlace: put a new class where the old one was (small diffs) instead of at the end
 */
export function applyTailwind(classList, props, { tokens = null, variant = '', rem, inPlace = false } = {}) {
  let list = classList.split(/\s+/).filter(Boolean);
  // Rewrites the classes of the edited variant only: fn(base) returns the classes to put in its place.
  const map = (fn) => {
    list = list.flatMap((t) => {
      const c = parseClass(t);
      return c.variant === variant ? fn(c.base).map((b) => (b === c.base ? t : join(c, b))) : [t];
    });
  };
  // size-4 sets width and height; split it so one of them can change on its own.
  if ('width' in props || 'height' in props) {
    map((b) => {
      const m = /^size-(.+)$/.exec(b);
      return m ? [`w-${m[1]}`, `h-${m[1]}`] : [b];
    });
  }
  for (const [prop, value] of Object.entries(props)) {
    const g = GROUPS[prop];
    if (!g) continue;
    if (g.expand) map((b) => g.expand(b));
    const at = !inPlace ? -1 : list.findIndex((t) => {
      const c = parseClass(t);
      return c.variant === variant && g.match(c.base);
    });
    map((b) => (g.match(b) ? [] : [b]));
    if (value !== null && value !== '' && value !== undefined) list.splice(at < 0 ? list.length : at, 0, (variant ? variant + ':' : '') + g.make(value, tokens, rem));
  }
  // pt-1 pb-1 -> py-1 when both were set together.
  for (const [name, k] of [['padding', 'p'], ['margin', 'm']]) {
    for (const [A, B, a, b, xy] of [['Top', 'Bottom', 't', 'b', 'y'], ['Left', 'Right', 'l', 'r', 'x']]) {
      if (!props[name + A] || props[name + A] !== props[name + B]) continue;
      const pre = variant ? variant + ':' : '';
      const cls = (GROUPS[name + A].make(props[name + A], tokens, rem));
      const [i, j] = [list.indexOf(pre + cls), list.indexOf(pre + cls.replace(`${k}${a}-`, `${k}${b}-`))];
      if (i < 0 || j < 0) continue;
      list[i] = pre + cls.replace(`${k}${a}-`, `${k}${xy}-`);
      list.splice(j, 1);
    }
  }
  return list.join(' ');
}

/**
 * Before a base style changes for small screens only: gives the breakpoint `name` the classes the element
 * has today, so it and everything wider stay as they are. Breakpoints that already set the property win.
 */
export function keepAt(classList, props, name, breakpoints) {
  const list = classList.split(/\s+/).filter(Boolean);
  const parsed = list.map(parseClass);
  const DEFAULTS = { flexDirection: 'flex-row', gridTemplateColumns: 'grid-cols-none', flexWrap: 'flex-nowrap' };
  for (const prop of props) {
    const sets = (c) => GROUPS[prop]?.match(c.base);
    if (parsed.some((c) => breakpoints[c.variant] <= breakpoints[name] && sets(c))) continue;
    const today = parsed.filter((c) => !c.variant && sets(c));
    if (today.length) list.splice(list.indexOf(join(today.at(-1), today.at(-1).base)) + 1, 0, ...today.map((c) => join({ ...c, variant: name }, c.base)));
    else if (DEFAULTS[prop]) list.push(`${name}:${DEFAULTS[prop]}`);
    else return null;
  }
  return list.join(' ');
}

/** Other variants in the class list that set any of these properties, e.g. ["md"] for md:p-8 when padding changes. */
export function otherVariants(classList, props, variant = '') {
  const out = new Set();
  for (const t of classList.split(/\s+/).filter(Boolean)) {
    const c = parseClass(t);
    if (c.variant && c.variant !== variant && props.some((p) => GROUPS[p]?.match(c.base))) out.add(c.variant);
  }
  return [...out];
}
