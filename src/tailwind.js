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
  borderRadius: { match: (c) => /^rounded(-|$)/.test(c), make: (v) => `rounded-[${px(v)}]` },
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
    tokens = tokens.filter((t) => t.includes(':') || !g.match(t.replace(/^!/, '')));
    if (value !== null && value !== '' && value !== undefined) tokens.push(g.make(value));
  }
  return tokens.join(' ');
}
