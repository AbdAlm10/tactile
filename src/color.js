// CSS color parsing for matching a picked color with the project's design tokens.
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const hex2 = (v) => clamp(v).toString(16).padStart(2, '0');
const num = (s, scale = 1) => (s === 'none' ? 0 : String(s).endsWith('%') ? (parseFloat(s) / 100) * scale : parseFloat(s));
const gamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);

function oklabToRgb(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => gamma(v) * 255);
}

function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const f = (n) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map((v) => v * 255);
}

/** "#rgb", rgb(), hsl(), oklch(), oklab(), white, black -> "#rrggbb"; null for anything else or when translucent. */
export function toHex(input) {
  const s = String(input || '').trim().toLowerCase();
  if (s === 'white') return '#ffffff';
  if (s === 'black') return '#000000';
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s);
  if (m) return m[1].length === 3 ? '#' + [...m[1]].map((c) => c + c).join('') : s;
  m = /^(rgb|hsl|oklch|oklab)a?\(([^()]+)\)$/.exec(s);
  if (!m) return null;
  const [body, alpha] = m[2].split('/');
  const p = body.split(/[\s,]+/).filter(Boolean);
  const a = alpha ?? p[3];
  if (p.length < 3 || (a !== undefined && num(a.trim(), 1) < 1)) return null;
  let rgb;
  if (m[1] === 'rgb') rgb = p.slice(0, 3).map((v) => num(v, 255));
  else if (m[1] === 'hsl') rgb = hslToRgb(((num(p[0]) % 360) + 360) % 360, num(p[1], 1), num(p[2], 1));
  else if (m[1] === 'oklab') rgb = oklabToRgb(num(p[0], 1), num(p[1], 0.4), num(p[2], 0.4));
  else {
    const h = (num(p[2]) * Math.PI) / 180;
    const c = num(p[1], 0.4);
    rgb = oklabToRgb(num(p[0], 1), c * Math.cos(h), c * Math.sin(h));
  }
  return rgb.some(Number.isNaN) ? null : '#' + rgb.map(hex2).join('');
}

/** Largest channel difference between two #rrggbb colors. */
export function hexDistance(a, b) {
  const v = (h, i) => parseInt(h.slice(i, i + 2), 16);
  return Math.max(...[1, 3, 5].map((i) => Math.abs(v(a, i) - v(b, i))));
}
