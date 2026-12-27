/* Tactile page check: measures a page at several widths, tries fixes, and keeps only the ones that
   measurably work. Plain JS, no dependencies. Used by the in-page editor, the CLI and the MCP server.

   How a fix is made:
     1. candidates come from the project's own tokens and neighbours, not from a fixed style;
     2. each one is tried on the live page first (nothing is written);
     3. the first that clears the problem at every width, and makes nothing else worse, is written to source;
     4. the real result is measured again; if it does not hold, the edit is taken back. */
(() => {
  if (window.__tactileAudit) return;

  const WIDTHS = [375, 768, 1440];
  const ATTR = 'data-tactile';
  const PENDING = 'tactile:trial';
  const ARABIC = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufefc]/g;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

  /** level "error": people cannot read or use something. "warn": looks unintended. "advice": a matter of taste, never fixed alone. */
  const RULES = {
    'page-overflow': { level: 'error', order: 1, title: 'The page scrolls sideways' },
    'text-overflow': { level: 'error', order: 2, title: 'Text sticks out of its box' },
    'text-clipped': { level: 'error', order: 2, title: 'Text is cut off' },
    'text-cramped': { level: 'warn', order: 3, title: 'Text is squeezed into a narrow column' },
    'image-broken': { level: 'error', order: 9, title: 'Image does not load' },
    'image-distorted': { level: 'warn', order: 4, title: 'Image is stretched' },
    'touch-target': { level: 'warn', order: 5, title: 'Too small to tap' },
    'text-tiny': { level: 'warn', order: 5, title: 'Text is too small' },
    'line-height': { level: 'warn', order: 5, title: 'Lines are too close together' },
    'line-length': { level: 'warn', order: 5, title: 'Lines are too long to read comfortably' },
    'text-misaligned': { level: 'warn', order: 6, title: 'Texts in one row do not line up' },
    contrast: { level: 'error', order: 6, title: 'Text is hard to read on its background' },
    'arabic-spacing': { level: 'error', order: 7, title: 'Letter spacing breaks joined Arabic letters' },
    'arabic-direction': { level: 'error', order: 7, title: 'Arabic text runs left to right' },
    'sibling-mismatch': { level: 'warn', order: 8, title: 'One item differs from its neighbours' },
    'spacing-scale': { level: 'warn', order: 8, title: 'Spacing is off the scale' },
    'look-purple-gradient': { level: 'advice', title: 'Purple-blue gradient, a very common template look' },
    'look-gradient-text': { level: 'advice', title: 'Gradient text, a very common template look' },
    'look-emoji-icons': { level: 'advice', title: 'Emoji used as icons' },
    'look-same-cards': { level: 'advice', title: 'Row of identical icon + title + text cards' },
  };

  // ---------------- color ----------------
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ink = canvas.getContext('2d', { willReadFrequently: true });
  const colors = new Map();
  /** Any CSS color -> [r, g, b, alpha 0..1]. The browser does the parsing, so oklch() etc. work. */
  function rgba(css) {
    if (!colors.has(css)) {
      const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(css);
      if (m) colors.set(css, [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]]);
      else {
        ink.clearRect(0, 0, 1, 1);
        ink.fillStyle = '#000';
        ink.fillStyle = css;
        ink.fillRect(0, 0, 1, 1);
        const d = ink.getImageData(0, 0, 1, 1).data;
        colors.set(css, [d[0], d[1], d[2], d[3] / 255]);
      }
    }
    return colors.get(css);
  }
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  function contrast(a, b) {
    const [x, y] = [luminance(a), luminance(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  function oklab(c) {
    const [r, g, b] = [lin(c[0]), lin(c[1]), lin(c[2])];
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }
  const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

  // ---------------- reading the page ----------------
  const SKIP = 'script, style, noscript, template, svg *, tactile-overlay, [data-tactile-audit], nextjs-portal, vite-error-overlay';
  const INTERACTIVE = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=checkbox], [role=switch]';

  function pathOf(el) {
    const parts = [];
    for (let e = el; e?.parentElement; e = e.parentElement) parts.unshift(`${e.localName}:${[...e.parentElement.children].indexOf(e)}`);
    return parts.join('>');
  }
  function selectorOf(el) {
    if (el.id) return `#${el.id}`;
    const p = el.parentElement;
    const nth = p ? `:nth-child(${[...p.children].indexOf(el) + 1})` : '';
    return (p && p !== el.ownerDocument.body ? selectorOf(p) + ' > ' : '') + el.localName + nth;
  }
  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
  const tagged = (el) => el?.closest?.(`[${ATTR}]`) || null;

  /** Measures one document at its current width. Returns findings: { rule, path, loc, severity, … }. */
  function scan(win = window, { spacing = 0 } = {}) {
    const doc = win.document;
    const width = win.innerWidth;
    const out = [];
    const css = new Map();
    const cs = (el) => css.get(el) || css.set(el, win.getComputedStyle(el)).get(el);
    const add = (rule, el, severity, detail = {}) =>
      out.push({ rule, width, path: pathOf(el), loc: tagged(el)?.getAttribute(ATTR) || null, selector: selectorOf(el), tag: el.localName, text: (el.textContent || el.alt || '').replace(/\s+/g, ' ').trim().slice(0, 80), severity: round(severity, 2), ...detail });

    const visible = (el) => {
      const s = cs(el);
      if (s.visibility !== 'visible' || s.display === 'none') return false;
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) return false; // includes sr-only text
      for (let e = el; e; e = e.parentElement) if (parseFloat(cs(e).opacity) < 0.05) return false;
      return !el.closest('[aria-hidden=true][hidden]');
    };
    /** The color behind an element, or null when a picture or gradient makes it unknowable. */
    const backdrop = (el) => {
      const layers = [];
      for (let e = el; e; e = e.parentElement) {
        const s = cs(e);
        if (s.backgroundImage !== 'none' || s.backdropFilter?.includes('blur')) return null;
        const c = rgba(s.backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] === 1) break;
        if (s.position === 'absolute' || s.position === 'fixed') return null; // may sit on something that is not its parent
      }
      return layers.reverse().reduce((under, c) => over(c, under), [255, 255, 255]);
    };
    const clips = (el) => {
      for (let e = el.parentElement; e && e !== doc.body && e !== doc.documentElement; e = e.parentElement) if (/auto|scroll|hidden|clip/.test(cs(e).overflowX)) return true;
      return false;
    };

    /** Disabled controls are exempt from contrast rules, also the ones that are disabled by class only. */
    const switchedOff = (el) => {
      if (el.closest(':disabled, [aria-disabled=true], .disabled')) return true;
      const control = el.closest(INTERACTIVE);
      return Boolean(control) && cs(control).pointerEvents === 'none' && parseFloat(cs(control).opacity) < 1;
    };
    const measure = doc.createRange();
    /** Lines of the element's own text. Its height would also count padding and icons. */
    const linesOf = (el) => {
      const tops = [];
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        measure.selectNodeContents(n);
        for (const q of measure.getClientRects()) if (q.width > 0 && !tops.some((t) => Math.abs(t - q.top) < q.height / 2)) tops.push(q.top);
      }
      return Math.max(1, tops.length);
    };

    const all = [...doc.body.querySelectorAll('*')].filter((el) => !el.matches(SKIP) && !el.closest('tactile-overlay, [data-tactile-audit]') && visible(el));

    // --- page overflow: the outermost element that goes past the edge although its parent does not
    const extra = doc.documentElement.scrollWidth - width;
    if (extra > 1 && !/hidden|clip/.test(cs(doc.documentElement).overflowX + cs(doc.body).overflowX)) {
      const past = all.filter((el) => el.getBoundingClientRect().right > width + 1 && !clips(el) && cs(el).position !== 'fixed');
      const culprits = past.filter((el) => !past.includes(el.parentElement));
      for (const el of culprits.slice(0, 5)) add('page-overflow', el, el.getBoundingClientRect().right - width, { value: `${Math.round(el.getBoundingClientRect().right - width)}px` });
    }

    for (const el of all) {
      const s = cs(el);
      const r = el.getBoundingClientRect();
      const text = ownText(el);
      const size = parseFloat(s.fontSize);

      if (text) {
        const letters = text.replace(/[\s\d\p{P}]/gu, '');
        const arabic = letters.length > 1 && (letters.match(ARABIC) || []).length / letters.length > 0.5;
        const disabled = switchedOff(el);

        // --- contrast (WCAG 2.2, 1.4.3)
        const behind = !disabled && s.webkitTextFillColor === s.color && /\p{L}|\p{N}/u.test(text) ? backdrop(el) : null;
        if (behind) {
          let ink = rgba(s.color);
          for (let e = el; e; e = e.parentElement) ink = [...ink.slice(0, 3), ink[3] * parseFloat(cs(e).opacity)];
          const ratio = contrast(over(ink, behind), behind);
          const need = size >= 24 || (size >= 18.66 && s.fontWeight >= 700) ? 3 : 4.5;
          if (ratio < need - 0.02) add('contrast', el, need - ratio, { value: `${round(ratio, 2)}:1`, need: `${need}:1`, needRatio: need, color: hex(over(ink, behind)), background: hex(behind) });
        }

        // --- text that does not fit
        const block = s.display !== 'inline' && s.display !== 'contents';
        const wide = block ? el.scrollWidth - el.clientWidth : 0;
        const hidesX = /hidden|clip/.test(s.overflowX);
        const lines = linesOf(el);
        if (wide > 1 && s.overflowX === 'visible') add('text-overflow', el, wide, { value: `${wide}px` });
        else if ((wide > 1 && hidesX && s.textOverflow !== 'ellipsis') || (block && /hidden|clip/.test(s.overflowY) && s.webkitLineClamp === 'none' && s.textOverflow !== 'ellipsis' && el.scrollHeight - el.clientHeight > size * 0.4)) {
          const cut = Math.max(wide, el.scrollHeight - el.clientHeight);
          add('text-clipped', el, cut, { value: `${cut}px` });
        }
        if (block && text.length > 40 && r.width < size * 7.5 && lines > 4) add('text-cramped', el, size * 7.5 - r.width, { value: `${Math.round(r.width)}px` });

        if (size < 12 && text.length > 1) add('text-tiny', el, 12 - size, { value: `${round(size)}px` });
        const leading = parseFloat(s.lineHeight) / size;
        const least = arabic ? 1.4 : 1.3;
        if (block && lines >= 3 && size < 24 && leading < least - 0.01) add('line-height', el, least - leading, { value: String(round(leading, 2)), arabic });
        const perLine = text.length / lines;
        if (block && lines >= 2 && text.length > 200 && perLine > 100) add('line-length', el, perLine - 100, { value: `${Math.round(perLine)} characters` });

        // --- Arabic
        if (arabic && Math.abs(parseFloat(s.letterSpacing) || 0) > 0.01) add('arabic-spacing', el, Math.abs(parseFloat(s.letterSpacing)), { value: s.letterSpacing });
        if (arabic && letters.length > 12 && s.direction === 'ltr') add('arabic-direction', el, 1, { value: 'ltr' });

        if (/^\p{Extended_Pictographic}\ufe0f?$/u.test(text) && size >= 18) add('look-emoji-icons', el, 1, { value: text });
      }

      // --- images
      if (el.localName === 'img' && el.complete && (el.currentSrc || el.src)) {
        if (!el.naturalWidth) add('image-broken', el, 1, { value: el.getAttribute('src')?.slice(0, 80) });
        else if (s.objectFit === 'fill' && !/\.svg/.test(el.currentSrc)) {
          const off = Math.abs(r.width / r.height / (el.naturalWidth / el.naturalHeight) - 1);
          if (off > 0.04) add('image-distorted', el, off, { value: `${Math.round(off * 100)}%` });
        }
      }

      // --- touch targets (WCAG 2.2, 2.5.8): links inside a sentence are exempt
      if (width <= 768 && el.matches(INTERACTIVE)) {
        const label = el.closest('label');
        const box = label ? label.getBoundingClientRect() : r;
        const inSentence = s.display === 'inline' && el.parentElement && ownText(el.parentElement).length > 0;
        const least = Math.min(box.width, box.height);
        if (!inSentence && least < 23.5) add('touch-target', el, 24 - least, { value: `${Math.round(box.width)}×${Math.round(box.height)}px`, height: box.height, boxWidth: box.width });
      }

      // --- spacing that is on nobody's scale (whole pixels only: percentages and clamp() are left alone)
      // Only where the project has a scale: other sites compute values like 6rem + 74px on purpose.
      if (spacing && tagged(el) === el) {
        for (const prop of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'rowGap', 'columnGap']) {
          const v = parseFloat(s[prop]);
          if (!(v > 4) || !Number.isInteger(v) || v % spacing === 0 || (v < 16 && v % 2 === 0)) continue;
          add('spacing-scale', el, Math.min(v % spacing, spacing - (v % spacing)), { value: `${v}px`, prop, px: v });
        }
      }

      if (/gradient/.test(s.backgroundImage)) {
        const hues = (s.backgroundImage.match(/(rgba?|oklch|oklab|color|hsla?|lab|lch)\([^()]*\)|#[0-9a-f]{3,8}/gi) || []).map(rgba).filter((c) => c[3] > 0.3).map(hueOf).filter((h) => h !== null);
        if (s.webkitBackgroundClip === 'text' || s.backgroundClip === 'text') add('look-gradient-text', el, 1);
        else if (hues.length > 1 && hues.every((h) => h > 215 && h < 325) && hues.some((h) => h > 250)) add('look-purple-gradient', el, 1);
      }
    }

    // --- one-line texts next to each other that sit a few pixels apart
    const range = doc.createRange();
    for (const parent of new Set(all.map((el) => el.parentElement))) {
      if (!/flex/.test(cs(parent).display) || !cs(parent).flexDirection.startsWith('row')) continue;
      const kids = [...parent.children].filter((k) => all.includes(k) && ownText(k) && !k.children.length);
      if (kids.length < 2 || kids.length !== parent.children.length) continue;
      const rows = kids.map((k) => (range.selectNodeContents(k), range.getClientRects()));
      if (rows.some((q) => q.length !== 1) || new Set(kids.map((k) => cs(k).fontSize)).size > 1) continue;
      const tops = rows.map((q) => q[0].top);
      const off = Math.max(...tops) - Math.min(...tops);
      if (off > 1 && off <= 10) add('text-misaligned', parent, off, { value: `${round(off)}px` });
    }

    // --- neighbours that should match
    for (const parent of new Set(all.map((el) => el.parentElement))) {
      const kids = [...parent.children].filter((k) => all.includes(k));
      if (kids.length < 3) continue;
      const same = kids.filter((k) => k.localName === kids[0].localName && k.children.length === kids[0].children.length);
      if (same.length !== kids.length) continue;
      if (kids.length >= 3 && kids.every((k) => k.children.length >= 3 && k.children.length <= 4 && k.querySelector('h2, h3, h4') && k.querySelector('p') && (k.querySelector('svg, img') || /\p{Extended_Pictographic}/u.test(k.textContent)))) add('look-same-cards', parent, 1, { value: `${kids.length}` });
      if (new Set(kids.map((k) => k.getAttribute(ATTR))).size < 2) continue; // one line of code draws them all
      for (const prop of ['paddingTop', 'paddingLeft', 'borderTopLeftRadius', 'fontSize']) {
        const count = new Map();
        for (const k of kids) count.set(cs(k)[prop], (count.get(cs(k)[prop]) || 0) + 1);
        const [usual, n] = [...count].sort((a, b) => b[1] - a[1])[0];
        const odd = kids.filter((k) => cs(k)[prop] !== usual);
        // Several values, or first/last items that differ on purpose (pl-0, rounded ends), are not a mistake.
        if (odd.length !== 1 || n < 2 || !/^[\d.]+px$/.test(usual) || !/^[\d.]+px$/.test(cs(odd[0])[prop]) || parseFloat(cs(odd[0])[prop]) === 0 || parseFloat(usual) === 0) continue;
        const diff = Math.abs(parseFloat(cs(odd[0])[prop]) - parseFloat(usual));
        if (diff > 0.5 && diff <= Math.max(8, parseFloat(usual) / 2)) add('sibling-mismatch', odd[0], diff, { value: `${cs(odd[0])[prop]}, others ${usual}`, prop, usual });
      }
    }
    return out;
  }

  function hueOf([r, g, b]) {
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d < 40) return null;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  }

  /** Findings at all widths -> issues: one per rule and line of code. */
  function group(findings) {
    const issues = new Map();
    for (const f of findings) {
      const id = `${f.rule}@${f.loc || f.selector}${f.prop ? '@' + f.prop.replace(/(Top|Right|Bottom|Left)$/, '') : ''}`;
      const it = issues.get(id) || issues.set(id, { id, rule: f.rule, ...RULES[f.rule], loc: f.loc, selector: f.selector, tag: f.tag, text: f.text, widths: [], severity: 0, findings: [] }).get(id);
      if (!it.widths.includes(f.width)) it.widths.push(f.width);
      if (f.severity >= it.severity) Object.assign(it, { severity: f.severity, value: f.value, need: f.need });
      it.findings.push(f);
    }
    const rank = { error: 0, warn: 1, advice: 2 };
    return [...issues.values()].map((i) => ({ ...i, count: new Set(i.findings.map((f) => f.path)).size })).sort((a, b) => rank[a.level] - rank[b.level] || (a.order || 0) - (b.order || 0) || b.severity - a.severity);
  }

  // ---------------- the page at several widths ----------------
  /** Hidden copies of the page, one per width. The editor does not start inside them (see overlay.js). */
  class Views {
    constructor(url, widths) {
      this.box = document.createElement('div');
      this.box.setAttribute('data-tactile-audit', '');
      this.box.setAttribute('aria-hidden', 'true');
      this.box.inert = true;
      this.box.style.cssText = 'position:fixed;inset:0;opacity:0;pointer-events:none;z-index:-1;overflow:hidden';
      document.documentElement.append(this.box);
      this.url = url;
      this.frames = widths.map((width) => {
        const f = document.createElement('iframe');
        f.name = 'tactile-audit';
        f.tabIndex = -1;
        f.style.cssText = `position:absolute;left:0;top:0;border:0;width:${width}px;height:900px`;
        this.box.append(f);
        return { width, el: f };
      });
    }
    async load() {
      await Promise.all(this.frames.map(async ({ el }) => {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('The page took too long to load for checking.')), 30_000);
          el.onload = () => (clearTimeout(timer), resolve());
          el.src = this.url;
        });
        let doc = null;
        try { doc = el.contentDocument; } catch {}
        if (!doc?.body || doc.URL === 'about:blank') throw new Error('This page does not allow being shown in a frame, so it cannot be checked here. Try "npx tactile audit".');
        await settle(el.contentWindow);
      }));
      this.docs = this.frames.map((f) => f.el.contentDocument);
      return this;
    }
    /** Dev servers without hot reload load the page again by themselves: wait until those copies are ready. */
    async ready() {
      await Promise.all(this.frames.map(async ({ el }, i) => {
        if (el.contentDocument === this.docs[i]) return;
        for (const end = Date.now() + 10_000; Date.now() < end && (el.contentDocument?.readyState !== 'complete' || !el.contentDocument.body); ) await sleep(30);
        await settle(el.contentWindow);
        this.docs[i] = el.contentDocument;
      }));
    }
    windows() {
      return this.frames.map((f) => f.el.contentWindow);
    }
    destroy() {
      this.box.remove();
    }
  }

  /** Waits until a page has stopped changing, scrolls through it once (lazy content), and freezes animations. */
  async function settle(win) {
    const doc = win.document;
    if (!doc.getElementById('tactile-still')) {
      const style = doc.createElement('style');
      style.id = 'tactile-still';
      style.textContent = '*,*::before,*::after{transition:none!important;animation-duration:.001s!important;animation-delay:0s!important;animation-iteration-count:1!important;scroll-behavior:auto!important;caret-color:transparent!important}';
      doc.head.append(style);
    }
    let last = Date.now();
    const seen = new win.MutationObserver(() => (last = Date.now()));
    seen.observe(doc, { childList: true, subtree: true, attributes: true, characterData: true });
    for (let y = 0, n = 0; y < doc.documentElement.scrollHeight && n < 40; y += 800, n++) {
      win.scrollTo(0, y);
      await sleep(16);
    }
    win.scrollTo(0, 0);
    const end = Date.now() + 5000;
    while (Date.now() < end && (Date.now() - last < 250 || !doc.body.querySelector('*'))) await sleep(50);
    seen.disconnect();
    await Promise.race([doc.fonts?.ready, sleep(1500)]);
    await Promise.race([Promise.all([...doc.images].filter((i) => !i.complete).map((i) => new Promise((r) => (i.onload = i.onerror = r)))), sleep(2000)]);
  }

  // ---------------- candidates ----------------
  const byLoc = (win, loc) => [...win.document.querySelectorAll(`[${ATTR}="${CSS.escape(loc)}"]`)];

  /** Edits to try, best first. An edit is { loc, props, keepFrom?, attr? }: with keepFrom "md", md and up stay as they are. */
  function candidates(issue, views, theme, issues = []) {
    const out = [];
    const worst = issue.findings.reduce((a, b) => (b.severity > a.severity ? b : a));
    const win = views.windows().find((w) => w.innerWidth === worst.width);
    const el = elementAt(win, worst.path);
    if (!el || !issue.loc) return out;
    const css = (e) => win.getComputedStyle(e);
    const breaks = Object.entries(theme?.breakpoints || {}).sort((a, b) => a[1] - b[1]);
    const failing = Math.max(...issue.widths);
    // Only when the problem exists on small screens alone does it make sense to leave larger ones untouched.
    // They start at a width that was really measured as good, never at one in between that nobody looked at.
    const widths = views.frames.map((f) => f.width);
    const good = Math.min(...widths.filter((w) => w > failing));
    const keepFrom = breaks.filter(([, px]) => px > failing && px <= good).pop()?.[0];
    const small = (loc, props) => (keepFrom ? out.push({ loc, props, keepFrom }) : failing === Math.max(...widths) && out.push({ loc, props }));
    // Neighbours written on their own lines with the very same problem are fixed together: changing one alone
    // would make it the odd one out.
    const file = (loc) => (loc || '').replace(/:\d+:\d+$/, '');
    const near = (f) => f.path.replace(/>[^>]*$/, '');
    const peers = issues.filter((i) => i !== issue && i.rule === issue.rule && i.value === issue.value && i.tag === issue.tag && i.loc && file(i.loc) === file(issue.loc) && near(i.findings[0]) === near(issue.findings[0])).map((i) => i.loc);
    const also = [...new Set(peers)].filter((loc) => loc !== issue.loc).slice(0, 40);
    const own = (props) => {
      if (also.length) out.push({ loc: issue.loc, also, props });
      out.push({ loc: issue.loc, props });
    };

    const layout = () => {
      for (let p = el, i = 0; p && i < 6; p = p.parentElement, i++) {
        const loc = p.getAttribute(ATTR);
        if (!loc) continue;
        const s = css(p);
        if (/grid/.test(s.display) && s.gridTemplateColumns.split(' ').length > 1) {
          const n = s.gridTemplateColumns.split(' ').length;
          if (n > 2) small(loc, { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' });
          small(loc, { gridTemplateColumns: 'repeat(1, minmax(0, 1fr))' });
        }
        if (/flex/.test(s.display) && s.flexDirection.startsWith('row') && p.children.length > 1) {
          if (s.flexWrap === 'nowrap') out.push({ loc, props: { flexWrap: 'wrap' } });
          small(loc, { flexDirection: 'column' });
        }
      }
    };
    const smallerText = () => {
      const now = parseFloat(css(el).fontSize);
      for (const px of [60, 48, 36, 30, 24, 20, 18, 16].filter((v) => v < now && v >= Math.max(16, now / 2)).slice(0, 3)) small(issue.loc, { fontSize: `${px}px` });
    };

    switch (issue.rule) {
      case 'page-overflow':
        own({ maxWidth: '100%' });
        layout();
        for (const kid of el.querySelectorAll(`[${ATTR}]`)) {
          const s = css(kid);
          if (/flex/.test(s.display) && s.flexWrap === 'nowrap' && s.flexDirection.startsWith('row') && kid.scrollWidth > kid.clientWidth) out.push({ loc: kid.getAttribute(ATTR), props: { flexWrap: 'wrap' } });
        }
        break;
      case 'text-overflow':
      case 'text-clipped':
        if (issue.rule === 'text-clipped') own({ height: 'auto' });
        layout();
        if (parseFloat(css(el).fontSize) > 20) smallerText();
        own({ overflowWrap: 'anywhere' });
        break;
      case 'text-cramped':
        layout();
        break;
      case 'image-distorted':
        own({ objectFit: 'cover' });
        break;
      case 'touch-target': {
        const s = css(el);
        const props = {};
        // Grow the padding on both sides, to the next step of 4.
        const grow = (size, A, B) => {
          if (size >= 24) return;
          const pad = Math.max(parseFloat(s[A]), parseFloat(s[B]));
          props[A] = props[B] = `${Math.ceil((pad + (24 - size) / 2) / 4) * 4}px`;
        };
        grow(worst.height, 'paddingTop', 'paddingBottom');
        grow(worst.boxWidth, 'paddingLeft', 'paddingRight');
        // Neighbours with the same problem get the same fix, or they would no longer line up.
        const row = [...el.parentElement.children].filter((k) => k !== el && k.localName === el.localName && k.matches(INTERACTIVE) && k.getAttribute(ATTR) && file(k.getAttribute(ATTR)) === file(issue.loc)).map((k) => k.getAttribute(ATTR)).filter((loc, i, a) => loc !== issue.loc && a.indexOf(loc) === i);
        if (row.length && row.length < 12) out.push({ loc: issue.loc, also: row, props });
        own(props);
        own({ minHeight: '24px', minWidth: '24px' });
        break;
      }
      case 'text-misaligned':
        own({ alignItems: 'center' });
        break;
      case 'text-tiny':
        own({ fontSize: '12px' });
        break;
      case 'line-height':
        own({ lineHeight: '1.5' });
        own({ lineHeight: '1.625' });
        break;
      case 'line-length':
        own({ maxWidth: '65ch' });
        break;
      case 'arabic-spacing':
        own({ letterSpacing: '0px' });
        break;
      case 'arabic-direction':
        out.push({ loc: issue.loc, attr: { name: 'dir', value: 'rtl' } });
        break;
      case 'sibling-mismatch':
        own({ [{ paddingTop: 'padding', paddingLeft: 'padding', borderTopLeftRadius: 'borderRadius' }[worst.prop] || worst.prop]: worst.usual });
        if (/^padding/.test(worst.prop)) own(worst.prop === 'paddingTop' ? { paddingTop: worst.usual, paddingBottom: worst.usual } : { paddingLeft: worst.usual, paddingRight: worst.usual });
        break;
      case 'spacing-scale': {
        const step = theme?.spacing || 4;
        const low = Math.floor(worst.px / step) * step;
        const near = worst.px - low <= step / 2 ? [low, low + step] : [low + step, low];
        const s = css(el);
        const gap = /Gap$/.test(worst.prop);
        const sides = gap ? ['rowGap', 'columnGap'] : ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'];
        const affected = sides.filter((k) => parseFloat(s[k]) === worst.px);
        for (const v of near) own(affected.length === sides.length ? { [gap ? 'gap' : 'padding']: `${v}px` } : Object.fromEntries(affected.map((k) => [k, `${v}px`])));
        break;
      }
      case 'contrast': {
        // The element that sets the color may be further up; try there first so one edit fixes all of it.
        let top = el;
        while (top.parentElement?.getAttribute(ATTR) && css(top.parentElement).color === css(el).color) top = top.parentElement;
        const locs = [...new Set([top.getAttribute(ATTR), issue.loc].filter(Boolean))];
        const palette = theme?.palette || [];
        const family = (name) => name.replace(/-?\d+$/, '');
        /** Palette colors that pass, nearest to the current one first. gray-400 becomes a darker gray, not a similar tone of another family. */
        const nearest = (now, passes) => {
          const from = oklab(rgba(now));
          const plain = Math.hypot(from[1], from[2]) < 0.03; // white, gray, black: do not turn them into a color
          const mine = palette.filter((p) => p.hex === now).map((p) => family(p.name));
          const found = palette.map((p) => {
            const to = oklab(rgba(p.hex));
            const far = Math.hypot(...to.map((v, i) => v - from[i])) + (plain ? 3 * Math.hypot(to[1], to[2]) : 0);
            return { css: p.hex, rgb: rgba(p.hex), far, score: far * (p.project ? 0.8 : 1) * (mine.includes(family(p.name)) ? 0.3 : 1) };
          }).filter((p) => passes(p.rgb)).sort((x, y) => x.score - y.score).slice(0, 3);
          if (found.length) return found;
          // No palette: the same color, only as much darker or lighter as needed.
          for (let k = 0.05; k <= 1; k += 0.05) {
            for (const goal of [0, 255]) {
              const c = rgba(now).slice(0, 3).map((v) => Math.round(v + (goal - v) * k));
              if (passes(c)) return [{ css: hex(c), far: Math.hypot(...oklab(c).map((v, i) => v - from[i])) }];
            }
          }
          return [];
        };
        const enough = (c, other, need) => contrast(c, rgba(other)) >= need + 0.05;
        // Light text stays light and dark text stays dark. Turning it around passes every measurement, but it is a
        // new design, and the headings and icons around it would no longer match.
        const side = (c, f) => luminance(c) > luminance(rgba(f.background)) === luminance(rgba(f.color)) > luminance(rgba(f.background));
        const ink = nearest(worst.color, (c) => issue.findings.every((f) => side(c, f) && enough(c, f.background, f.needRatio))).map((p) => ({ ...p, make: () => { for (const loc of locs) loc === issue.loc ? own({ color: p.css }) : out.push({ loc, props: { color: p.css } }); } }));
        // White on a light orange button: a darker orange is a smaller change than dark text.
        let box = el;
        for (let i = 0; i < 2 && box.parentElement && rgba(css(box).backgroundColor)[3] === 0; i++) box = box.parentElement;
        const area = box.getBoundingClientRect();
        const loc = box.getAttribute(ATTR);
        const surfaces = nearest(worst.background, (c) => issue.findings.every((f) => luminance(c) < luminance(rgba(f.color)) === luminance(rgba(f.background)) < luminance(rgba(f.color)) && enough(c, f.color, f.needRatio)));
        const surface = loc && rgba(css(box).backgroundColor)[3] === 1 && area.height < 160 ? surfaces.map((p) => ({ ...p, make: () => out.push({ loc, props: { backgroundColor: p.css } }) })) : [];
        // Only the color of a whole section would help. That is the owner's call, so say which color would do.
        if (!ink.length && !surface.length && surfaces.length) out.hint = `${worst.color} text needs a background like ${surfaces[0].css} instead of ${worst.background}`;
        for (const p of [...ink, ...surface].sort((x, y) => x.far - y.far)) p.make();
        break;
      }
      default:
    }
    return Object.assign(out.filter((c) => c.loc && (c.attr || Object.keys(c.props).length)), { hint: out.hint });
  }

  function elementAt(win, path) {
    let el = win.document.documentElement;
    for (const part of path.split('>').filter(Boolean)) {
      const [tag, i] = part.split(':');
      el = el.children[i];
      if (!el || el.localName !== tag) return null;
    }
    return el;
  }

  // ---------------- judging ----------------
  const keyOf = (f) => `${f.rule}|${f.width}|${f.path}|${f.prop || ''}`;
  const judged = (list) => list.filter((f) => RULES[f.rule].level !== 'advice');

  /** Is the issue gone, and is everything else at least as good as before? Compares how bad, not only how many. */
  function compare(issue, before, after) {
    const was = new Map(judged(before).map((f) => [keyOf(f), f]));
    const now = new Map(judged(after).map((f) => [keyOf(f), f]));
    const targets = new Set(issue.findings.map(keyOf));
    const left = [...targets].filter((k) => now.has(k));
    const worse = [...now].filter(([k, f]) => f.severity > (was.get(k)?.severity || 0) * 1.02 + 0.05).map(([, f]) => ({ rule: f.rule, width: f.width, selector: f.selector, value: f.value, was: was.get(keyOf(f))?.value || null }));
    return { ok: !left.length && !worse.length, left: left.length, worse };
  }

  // ---------------- session ----------------
  class Session {
    /** @param {{ api: (path: string, body?: object) => Promise<any>, url?: string, widths?: number[], onProgress?: Function }} o */
    constructor({ api, url = location.href, widths = WIDTHS, onProgress = () => {} }) {
      Object.assign(this, { api, url, widths, onProgress, findings: [], issues: [], theme: null });
    }
    measure() {
      return this.views.windows().flatMap((w) => scan(w, { spacing: this.theme?.spacing || 0 }));
    }
    async open() {
      if (this.views) return;
      this.theme = (await this.api('/api/theme').catch(() => null))?.theme || null;
      const views = new Views(this.url, this.widths);
      try {
        await views.load();
      } catch (e) {
        views.destroy();
        throw e;
      }
      this.views = views;
      // A dev server that reloads the page after every edit would end the check half way. Hold such reloads
      // back until close(); a reload the person asks for still goes through.
      this.hold = (e) => {
        if (e.navigationType !== 'reload' || e.userInitiated || !e.cancelable) return;
        e.preventDefault();
        this.held = true;
      };
      window.navigation?.addEventListener('navigate', this.hold);
    }
    async run() {
      await this.open();
      this.findings = this.measure();
      this.issues = group(this.findings);
      return this.issues;
    }
    /** Opens fresh copies of the page, for when the source changed outside this session. */
    async refresh() {
      await this.open();
      await this.views.load();
      return this.run();
    }
    close() {
      this.views?.destroy();
      this.views = null;
      if (this.hold) window.navigation?.removeEventListener('navigate', this.hold);
      if (this.held) location.reload();
      this.held = false;
    }

    /** Elements an edit touches, in the widths where it applies. */
    targets(edit) {
      const from = edit.keepFrom ? this.theme.breakpoints[edit.keepFrom] : Infinity;
      return this.views.windows().filter((w) => w.innerWidth < from).flatMap((w) => [edit.loc, ...(edit.also || [])].flatMap((loc) => byLoc(w, loc)).map((el) => ({ win: w, el, path: pathOf(el) })));
    }

    /** Applies an edit to the hidden pages only, measures, and puts everything back. */
    simulate(edit) {
      const undo = [];
      const expected = [];
      for (const { win, el, path } of this.targets(edit)) {
        const style = el.getAttribute('style');
        const attr = edit.attr && el.getAttribute(edit.attr.name);
        if (edit.attr) el.setAttribute(edit.attr.name, edit.attr.value);
        for (const [k, v] of Object.entries(edit.props || {})) el.style.setProperty(k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), v, 'important');
        expected.push({ width: win.innerWidth, path, look: this.look(win, el, edit), source: `${style}|${el.getAttribute('class')}` });
        undo.push(() => {
          style === null ? el.removeAttribute('style') : el.setAttribute('style', style);
          if (edit.attr) attr === null ? el.removeAttribute(edit.attr.name) : el.setAttribute(edit.attr.name, attr);
        });
      }
      const findings = expected.length ? this.measure() : null;
      undo.forEach((f) => f());
      return { findings, expected };
    }
    look(win, el, edit) {
      if (edit.attr) return el.getAttribute(edit.attr.name);
      const s = win.getComputedStyle(el);
      return Object.keys(edit.props).map((k) => (k === 'padding' ? s.paddingTop + s.paddingLeft : k === 'color' || k === 'backgroundColor' ? hex(rgba(s[k])) : k === 'gap' ? s.rowGap : k === 'borderRadius' ? s.borderTopLeftRadius : s[k])).join('|');
    }

    /** Waits until the written edit is what the page really shows. Reloads once if hot reload does not bring it. */
    async arrived(expected, edit) {
      const there = () => expected.every(({ width, path, look }) => {
        const win = this.views.windows().find((w) => w.innerWidth === width);
        const el = win?.document?.body && elementAt(win, path);
        return el && this.look(win, el, edit) === look;
      });
      // The new code is on the page, but a stronger rule (an !important class) wins: more waiting will not help.
      const written = () => !edit.attr && expected.every(({ width, path, source }) => {
        const doc = this.views.windows().find((w) => w.innerWidth === width)?.document;
        const el = doc?.readyState === 'complete' && doc.body && elementAt(doc.defaultView, path);
        return el && `${el.getAttribute('style')}|${el.getAttribute('class')}` !== source;
      });
      for (const reload of [false, true]) {
        if (reload) await this.views.load();
        let since = 0;
        for (const end = Date.now() + 3000; Date.now() < end; await sleep(60)) {
          if (there()) {
            await this.views.ready();
            if (there()) return true;
          }
          since = written() ? since || Date.now() : 0;
          if (since && Date.now() - since > 1500) return false;
        }
      }
      return false;
    }

    /** Fixes one issue. Returns { status: 'fixed' | 'open', edit, before, after, tried }. */
    async fix(issue, { ai = false } = {}) {
      const tried = [];
      const before = this.findings;
      const options = candidates(issue, this.views, this.theme, this.issues);
      for (const edit of options) {
        const sim = this.simulate(edit);
        if (!sim.findings) continue;
        const guess = compare(issue, before, sim.findings);
        if (!guess.ok) {
          tried.push({ edit, stage: 'tried on the page', left: guess.left, worse: guess.worse });
          continue;
        }
        this.onProgress({ issue, edit });
        try {
          await this.write(edit);
        } catch (e) {
          sessionStorage.removeItem(PENDING);
          tried.push({ edit, stage: 'write', error: e.message });
          continue;
        }
        const shown = await this.arrived(sim.expected, edit);
        const after = this.measure();
        const real = compare(issue, before, after);
        if (shown && real.ok) {
          sessionStorage.removeItem(PENDING);
          this.findings = after;
          this.issues = group(after);
          return { status: 'fixed', id: issue.id, rule: issue.rule, loc: issue.loc, edit, tried, before: evidence(issue.findings), after: 'gone at ' + this.widths.join(', ') + 'px' };
        }
        tried.push({ edit, stage: shown ? 'measured after writing' : 'did not show up on the page', left: real.left, worse: real.worse });
        await this.takeBack();
      }
      if (ai && issue.loc) return this.fixWithAi(issue, tried);
      return { status: 'open', id: issue.id, rule: issue.rule, loc: issue.loc, tried, hint: options.hint, before: evidence(issue.findings) };
    }

    /** A trial edit: can be taken back exactly, as long as nobody edited anything after it. */
    trial(route, body) {
      // If the page goes away before the verdict, the editor takes the edit back on its next start.
      this.trialId = `check-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      sessionStorage.setItem(PENDING, this.trialId);
      return this.api(route, { ...body, trial: this.trialId });
    }
    write(edit) {
      if (edit.attr) return this.trial('/api/edit', { op: 'attr', loc: edit.loc, name: edit.attr.name, value: edit.attr.value });
      const rem = parseFloat(getComputedStyle(this.views.windows()[0].document.documentElement).fontSize);
      return this.trial('/api/edit', { op: 'style', loc: edit.loc, also: edit.also, props: edit.props, keepFrom: edit.keepFrom, rem });
    }
    async takeBack() {
      await this.api('/api/undo', { discard: this.trialId });
      sessionStorage.removeItem(PENDING);
      await sleep(300);
      await this.views.load();
      this.findings = this.measure();
      this.issues = group(this.findings);
    }

    async fixWithAi(issue, tried) {
      const f = issue.findings[0];
      const seen = [...new Set(issue.findings.map((x) => `${x.value ?? ''} at ${x.width}px`))].join(', ');
      const prompt = `Fix this measured layout problem and change nothing else. Problem: ${RULES[issue.rule].title} (${seen}${issue.need ? `, needed ${issue.need}` : ''}). Element text: "${f.text}". Keep the look at the widths where there is no problem. Keep the wording. Use the classes and design tokens the project already uses.`;
      const before = this.findings;
      try {
        await this.trial('/api/ai', { loc: issue.loc, prompt });
      } catch (e) {
        // A run that failed half way may have changed files. Without such changes there is nothing to take back.
        await this.api('/api/undo', { discard: this.trialId }).catch(() => {});
        sessionStorage.removeItem(PENDING);
        return { status: 'open', id: issue.id, rule: issue.rule, loc: issue.loc, tried: [...tried, { stage: 'ai', error: e.message }], before: evidence(issue.findings) };
      }
      await sleep(600);
      await this.views.load();
      const after = this.measure();
      // The AI may restructure the element, so positions are not comparable: compare totals instead.
      const total = (list) => { const t = {}; for (const x of judged(list)) t[x.rule] = (t[x.rule] || 0) + x.severity; return t; };
      const [was, now] = [total(before), total(after)];
      const goal = (was[issue.rule] || 0) - issue.findings.reduce((n, x) => n + x.severity, 0);
      const ok = (now[issue.rule] || 0) <= goal + 0.1 && Object.keys(now).every((r) => r === issue.rule || now[r] <= (was[r] || 0) * 1.02 + 0.05);
      if (ok) {
        sessionStorage.removeItem(PENDING);
        this.findings = after;
        this.issues = group(after);
        return { status: 'fixed', by: 'ai', id: issue.id, rule: issue.rule, loc: issue.loc, tried, before: evidence(issue.findings), after: 'gone at ' + this.widths.join(', ') + 'px' };
      }
      await this.takeBack();
      return { status: 'open', id: issue.id, rule: issue.rule, loc: issue.loc, tried: [...tried, { stage: 'ai', error: 'The AI edit did not pass the check, so it was taken back.' }], before: evidence(issue.findings) };
    }

    /** Fixes everything it can, layout first: it changes what the other rules measure. */
    async fixAll({ ai = false, only } = {}) {
      const results = [];
      const done = new Set();
      for (;;) {
        const signature = (i) => `${i.rule}|${i.findings[0].path}|${i.findings[0].prop || ''}`;
        const next = this.issues.filter((i) => i.level !== 'advice' && i.loc && !done.has(signature(i)) && (!only || only.includes(i.id) || only.includes(i.rule))).sort((a, b) => a.order - b.order)[0];
        if (!next) return results;
        done.add(signature(next));
        results.push(await this.fix(next, { ai }));
      }
    }
  }
  const evidence = (findings) => findings.map(({ width, value, need, selector, text }) => ({ width, value, need, selector, text }));

  /** For checks from outside the editor: talks to Tactile on this computer, or null when the page is not served with it. */
  function connect(doc = document) {
    const script = doc.querySelector('script[data-tactile-token]');
    const base = script && new URL(script.src);
    if (!base || !/^(localhost|127\.0\.0\.1)$/.test(base.hostname)) return null; // the token never leaves this computer
    return async (route, body) => {
      const res = await fetch(base.origin + route, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-tactile-token': script.getAttribute('data-tactile-token') }, body: body && JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || `Tactile server error (${res.status})`);
      return json;
    };
  }

  window.__tactileAudit = { connect, Session, scan, group, settle, contrast, rgba, RULES, WIDTHS };
})();
