// Rewrites Tailwind class lists: removes the classes that control a property
// and adds the one for the new value. Only base classes (no `md:`/`hover:`
// variants) are touched, so responsive and state styles stay intact.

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

// paddingTop etc. Setting one side first splits p-4 / py-4 into per-side classes.
function sideGroups(k, name) {
  const out = {};
  for (const [Side, t] of Object.entries(SIDES)) {
    out[name + Side] = {
      match: (c) => new RegExp(`^-?${k}${t}-`).test(c),
      make: (v) => (String(v).startsWith('-') ? `-${k}${t}-[${px(String(v).slice(1))}]` : `${k}${t}-[${px(v)}]`),
      expand: (c) => {
        const m = new RegExp(`^(-?)${k}([xy]?)-(.+)$`).exec(c);
        return m ? AXIS[m[2]].map((s) => `${m[1]}${k}${s}-${m[3]}`) : [c];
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
      make: (v) => `border-${t}-[${px(v)}]`,
      expand: (c) => {
        const m = /^border(?:-([xy]))?(-.+)?$/.exec(c);
        return m && isBorderWidth(c) ? AXIS[m[1] || ''].map((s) => `border-${s}${m[2] || ''}`) : [c];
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
      make: (v) => `rounded-${t}-[${px(v)}]`,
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
    make: (v) => {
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
    make: (v) => `text-[${px(v)}]`,
  },
  backgroundColor: {
    match: (c) => c.startsWith('bg-') && !BG_NOT_COLOR.test(c),
    make: (v) => `bg-[${px(v)}]`,
  },
  padding: { match: (c) => /^p[xytrblse]?-/.test(c), make: (v) => `p-[${px(v)}]` },
  margin: { match: (c) => /^-?m[xytrblse]?-/.test(c), make: (v) => `m-[${px(v)}]` },
  ...sideGroups('p', 'padding'),
  ...sideGroups('m', 'margin'),
  borderRadius: { match: (c) => /^rounded(-|$)/.test(c), make: (v) => `rounded-[${px(v)}]` },
  ...cornerGroups(),
  borderWidth: { match: (c) => isBorderWidth(c), make: (v) => `border-[${px(v)}]` },
  ...borderSideGroups(),
  borderStyle: { match: (c) => BORDER_STYLE.test(c), make: (v) => `border-${v}` },
  borderColor: {
    match: (c) => c.startsWith('border-') && !isBorderWidth(c) && !BORDER_STYLE.test(c) && !/^border-([xytrblse]-|collapse$|separate$|spacing)/.test(c),
    make: (v) => `border-[${px(v)}]`.replace(/^border-\[(?!#|rgb|hsl|oklch|color:)/, 'border-[color:'),
  },
  lineHeight: { match: (c) => /^leading-/.test(c), make: (v) => `leading-[${px(v)}]` },
  letterSpacing: { match: (c) => /^tracking-/.test(c), make: (v) => `tracking-[${px(v)}]` },
  boxShadow: {
    match: (c) => /^shadow(-(2xs|xs|sm|md|lg|xl|2xl|none|inner)|-\[.+\])?$/.test(c),
    make: (v) => (v === 'none' ? 'shadow-none' : `shadow-[${px(v)}]`),
  },
  opacity: { match: (c) => /^opacity-/.test(c), make: (v) => `opacity-[${v}]` },
  width: { match: (c) => /^w-/.test(c), make: (v) => `w-[${px(v)}]` },
  height: { match: (c) => /^h-/.test(c), make: (v) => `h-[${px(v)}]` },
};

export function canHandle(prop) {
  return prop in GROUPS;
}

/**
 * @param {string} classList
 * @param {Record<string, string|null>} props  null/'' removes the property
 */
export function applyTailwind(classList, props) {
  let tokens = classList.split(/\s+/).filter(Boolean);
  // size-4 sets width and height; split it so one of them can change on its own.
  if ('width' in props || 'height' in props) {
    tokens = tokens.flatMap((t) => {
      const m = /^(!?)size-(.+)$/.exec(t);
      return m ? [`${m[1]}w-${m[2]}`, `${m[1]}h-${m[2]}`] : [t];
    });
  }
  for (const [prop, value] of Object.entries(props)) {
    const g = GROUPS[prop];
    if (!g) continue;
    if (g.expand) tokens = tokens.flatMap((t) => (t.includes(':') ? [t] : (() => {
      const bang = t.startsWith('!') ? '!' : '';
      return g.expand(t.slice(bang.length)).map((x) => bang + x);
    })()));
    tokens = tokens.filter((t) => t.includes(':') || !g.match(t.replace(/^!/, '')));
    if (value !== null && value !== '' && value !== undefined) tokens.push(g.make(value));
  }
  return tokens.join(' ');
}
