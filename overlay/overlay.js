/* Tactile in-page editor. Plain JS, no dependencies, isolated in a shadow root. */
(() => {
  if (window.__tactileLoaded) return;
  window.__tactileLoaded = true;

  const script = document.querySelector('script[data-tactile-token]');
  if (!script) return console.warn('[tactile] overlay script tag not found');
  const TOKEN = script.getAttribute('data-tactile-token');
  const API = new URL(script.src).origin;
  const ATTR = 'data-tactile';
  const LS_KEY = 'tactile:on';

  // ---------------- state ----------------
  const state = {
    on: localStorage.getItem(LS_KEY) === '1',
    hover: null,
    sel: null, // { loc, index, el }
    editingText: null,
    busy: false,
    info: null,
    canUndo: false,
    canRedo: false,
  };

  // ---------------- api ----------------
  async function api(path, body) {
    const res = await fetch(API + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', 'x-tactile-token': TOKEN },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({ error: `Tactile server error (${res.status})` }));
    if (!res.ok || json.error) throw new Error(json.error || res.statusText);
    if ('canUndo' in json) {
      state.canUndo = json.canUndo;
      state.canRedo = json.canRedo;
      renderDock();
    }
    return json;
  }

  // ---------------- dom helpers ----------------
  const host = document.createElement('tactile-overlay');
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'open' });
  const isOurs = (node) => node === host || (node instanceof Node && host.contains(node));

  const locOf = (el) => el && el.getAttribute && el.getAttribute(ATTR);
  const findTagged = (node) => {
    while (node && node.nodeType === 1) {
      if (node.hasAttribute(ATTR)) return node;
      node = node.parentElement;
    }
    return null;
  };
  const instances = (loc) => [...document.querySelectorAll(`[${ATTR}="${CSS.escape(loc)}"]`)];
  const parseLoc = (loc) => {
    const m = /^(.+):(\d+):(\d+)$/.exec(loc || '');
    return m ? { file: m[1], line: +m[2], col: +m[3] } : null;
  };
  const shortFile = (f) => f.split('/').slice(-2).join('/');
  const tagName = (el) => el.tagName.toLowerCase();
  const isTextOnly = (el) => el.childNodes.length > 0 && [...el.childNodes].every((n) => n.nodeType === 3) && el.textContent.trim().length > 0;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  const cvs = document.createElement('canvas');
  cvs.width = cvs.height = 1;
  const ctx2d = cvs.getContext('2d', { willReadFrequently: true });
  function toHex(color) {
    if (!color || color === 'transparent') return '';
    ctx2d.clearRect(0, 0, 1, 1);
    ctx2d.fillStyle = '#000';
    ctx2d.fillStyle = color;
    ctx2d.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx2d.getImageData(0, 0, 1, 1).data;
    if (a === 0) return '';
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  // ---------------- styles ----------------
  const css = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .box { position: fixed; pointer-events: none; border-radius: 2px; transition: all .06s ease-out; }
  .hover { outline: 1.5px dashed #a78bfa; background: rgba(167,139,250,.08); }
  .sel { outline: 2px solid #8b5cf6; }
  .sel.dim { outline-color: rgba(139,92,246,.45); outline-style: dashed; }
  .tag { position: absolute; left: -2px; top: -22px; white-space: nowrap; font-size: 11px; line-height: 18px; padding: 0 6px;
         background: #8b5cf6; color: #fff; border-radius: 4px; font-weight: 600; }
  .tag i { font-style: normal; opacity: .75; font-weight: 400; }
  .hover .tag { background: #a78bfa; }
  .dock { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); pointer-events: auto; display: flex; align-items: center; gap: 4px;
          background: #17151f; color: #eee; border: 1px solid #2f2b3d; border-radius: 999px; padding: 5px; box-shadow: 0 10px 30px rgba(0,0,0,.35); font-size: 12px; }
  .dock button { all: unset; cursor: pointer; padding: 6px 10px; border-radius: 999px; color: #cfcbe0; display: inline-flex; align-items: center; gap: 6px; }
  .dock button:hover:not([disabled]) { background: #2a2639; color: #fff; }
  .dock button[disabled] { opacity: .35; cursor: default; }
  .dock .main { font-weight: 700; color: #fff; }
  .dock .main.on { background: #8b5cf6; }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: #6b6680; }
  .on .dot { background: #fff; box-shadow: 0 0 0 3px rgba(255,255,255,.25); }
  .sep { width: 1px; height: 18px; background: #2f2b3d; }
  kbd { font-size: 10px; opacity: .6; }
  .panel { position: fixed; top: 12px; right: 12px; width: 288px; max-height: calc(100vh - 24px); overflow: auto; pointer-events: auto;
           background: #17151f; color: #e8e6f0; border: 1px solid #2f2b3d; border-radius: 14px; box-shadow: 0 20px 50px rgba(0,0,0,.4); font-size: 12px; }
  .panel::-webkit-scrollbar { width: 8px; } .panel::-webkit-scrollbar-thumb { background: #2f2b3d; border-radius: 8px; }
  .head { cursor: grab; user-select: none; padding: 12px 14px 10px; border-bottom: 1px solid #2a2639; position: sticky; top: 0; background: #17151f; z-index: 1; }
  .head .t { font-size: 13px; font-weight: 700; color: #fff; display: flex; align-items: center; gap: 6px; }
  .head .t .pill { font-size: 10px; font-weight: 600; background: #2a2639; color: #bdb7d6; padding: 1px 6px; border-radius: 99px; }
  .head a { color: #a78bfa; text-decoration: none; font-size: 11px; }
  .head a:hover { text-decoration: underline; }
  .x { all: unset; position: absolute; right: 10px; top: 10px; cursor: pointer; color: #8a84a3; font-size: 16px; padding: 2px 6px; border-radius: 6px; }
  .x:hover { background: #2a2639; color: #fff; }
  .sec { padding: 10px 14px 12px; border-bottom: 1px solid #2a2639; }
  .sec:last-child { border-bottom: 0; }
  .sec h4 { margin: 0 0 8px; font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: #8a84a3; font-weight: 700; }
  .row { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
  .row:last-child { margin-bottom: 0; }
  .row label { width: 64px; color: #a49fbb; flex: none; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  input[type=text], input[type=number], input[type=password], textarea, select {
    width: 100%; background: #0f0e15; color: #f3f1fa; border: 1px solid #2f2b3d; border-radius: 7px; padding: 6px 8px; font-size: 12px; outline: none; }
  input:focus, textarea:focus, select:focus { border-color: #8b5cf6; }
  textarea { resize: vertical; min-height: 54px; line-height: 1.4; }
  .num { display: flex; align-items: center; background: #0f0e15; border: 1px solid #2f2b3d; border-radius: 7px; overflow: hidden; flex: 1; }
  .num:focus-within { border-color: #8b5cf6; }
  .num span { padding: 0 0 0 8px; color: #6f6a87; font-size: 10px; }
  .num input { border: 0; background: transparent; padding: 6px 4px 6px 6px; min-width: 0; }
  .num input::-webkit-inner-spin-button { display: none; }
  .num button { all: unset; cursor: pointer; padding: 0 8px; color: #a49fbb; font-size: 14px; line-height: 26px; }
  .num button:hover { color: #fff; background: #2a2639; }
  .color { display: flex; align-items: center; gap: 6px; flex: 1; background: #0f0e15; border: 1px solid #2f2b3d; border-radius: 7px; padding: 3px 6px 3px 3px; }
  .color input[type=color] { all: unset; width: 22px; height: 22px; border-radius: 5px; cursor: pointer; border: 1px solid #3b3650; }
  .color input[type=color]::-webkit-color-swatch-wrapper { padding: 0; } .color input[type=color]::-webkit-color-swatch { border: 0; border-radius: 4px; }
  .color input[type=text] { border: 0; padding: 3px 2px; background: transparent; font-family: ui-monospace, monospace; }
  .color button { all: unset; cursor: pointer; color: #6f6a87; padding: 0 3px; } .color button:hover { color: #fff; }
  .seg { display: flex; background: #0f0e15; border: 1px solid #2f2b3d; border-radius: 7px; padding: 2px; flex: 1; }
  .seg button { all: unset; flex: 1; text-align: center; cursor: pointer; padding: 4px 0; border-radius: 5px; color: #a49fbb; }
  .seg button:hover { color: #fff; } .seg button.active { background: #2f2b3d; color: #fff; }
  .btn { all: unset; cursor: pointer; padding: 7px 10px; border-radius: 8px; background: #24212f; color: #e8e6f0; text-align: center; font-weight: 600; font-size: 12px; }
  .btn:hover { background: #2f2b3d; }
  .btn.primary { background: #8b5cf6; color: #fff; } .btn.primary:hover { background: #7c4ded; }
  .btn.danger { color: #fca5a5; } .btn.danger:hover { background: #3a1f25; }
  .btn[disabled] { opacity: .5; cursor: default; }
  .actions { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .hint { color: #6f6a87; font-size: 11px; margin-top: 6px; line-height: 1.4; }
  .ai-row { display: flex; gap: 6px; margin-top: 6px; } .ai-row .btn { flex: 1; }
  .spin { width: 12px; height: 12px; border: 2px solid rgba(255,255,255,.3); border-top-color: #fff; border-radius: 50%; display: inline-block; animation: s .7s linear infinite; vertical-align: -2px; }
  @keyframes s { to { transform: rotate(360deg); } }
  .toasts { position: fixed; left: 50%; top: 16px; transform: translateX(-50%); display: flex; flex-direction: column; gap: 6px; align-items: center; }
  .toast { pointer-events: auto; background: #17151f; color: #eee; border: 1px solid #2f2b3d; padding: 8px 12px; border-radius: 10px; font-size: 12px; max-width: 460px;
           box-shadow: 0 10px 30px rgba(0,0,0,.35); animation: in .15s ease-out; }
  .toast.err { border-color: #7f1d1d; background: #2a1215; color: #fecaca; }
  .toast.ok::before { content: "✓ "; color: #86efac; }
  @keyframes in { from { opacity: 0; transform: translateY(6px); } }
  .settings { position: fixed; left: 50%; bottom: 70px; transform: translateX(-50%); width: 340px; pointer-events: auto; background: #17151f; color: #e8e6f0;
              border: 1px solid #2f2b3d; border-radius: 14px; box-shadow: 0 20px 50px rgba(0,0,0,.45); font-size: 12px; padding: 14px; }
  .settings h3 { margin: 0 0 4px; font-size: 14px; color: #fff; }
  .settings p { margin: 0 0 12px; color: #8a84a3; line-height: 1.45; }
  .settings p a { color: #a78bfa; }
  .settings .field { margin-bottom: 10px; }
  .settings .field > span { display: block; color: #a49fbb; margin-bottom: 4px; }
  .settings .status { margin-bottom: 10px; padding: 7px 9px; border-radius: 8px; background: #14261b; color: #86efac; }
  .settings .status.none { background: #2a2215; color: #fcd34d; }
  .settings .btns { display: flex; gap: 6px; } .settings .btns .btn { flex: 1; }
  .help { position: fixed; left: 50%; bottom: 70px; transform: translateX(-50%); pointer-events: none; background: rgba(23,21,31,.92); color: #cfcbe0;
          padding: 7px 12px; border-radius: 10px; font-size: 12px; }
  `;

  root.innerHTML = `<style>${css}</style>
    <div class="box hover" hidden><div class="tag"></div></div>
    <div class="sels"></div>
    <div class="panel" hidden></div>
    <div class="settings" hidden></div>
    <div class="toasts"></div>
    <div class="help" hidden>Click any element to edit it · double-click text to rewrite it · Esc to exit</div>
    <div class="dock"></div>`;
  const $ = (s) => root.querySelector(s);
  const hoverBox = $('.hover');
  const selsLayer = $('.sels');
  const panel = $('.panel');
  const dock = $('.dock');
  const toasts = $('.toasts');
  const help = $('.help');
  const settingsEl = $('.settings');

  function toast(msg, type = 'ok', ms = 2600) {
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.textContent = msg;
    toasts.appendChild(t);
    setTimeout(() => t.remove(), type === 'err' ? 6000 : ms);
  }

  // ---------------- dock ----------------
  function renderDock() {
    const aiLabel = state.info ? (state.info.ai === 'claude-code' ? 'Claude Code' : 'Claude API') : '';
    dock.innerHTML = `
      <button class="main ${state.on ? 'on' : ''}" data-a="toggle" title="Toggle edit mode (Alt+T)"><span class="dot"></span>Tactile <kbd>Alt T</kbd></button>
      <button data-a="settings" title="AI settings (API key, model)">⚙</button>
      ${state.connError ? `<button data-a="conn" style="color:#fca5a5" title="${esc(state.connError)}">⚠ Not connected</button>` : ''}
      ${state.on ? `<span class="sep"></span>
      <button data-a="undo" ${state.canUndo ? '' : 'disabled'} title="Undo (Ctrl/Cmd+Z)">↶ Undo</button>
      <button data-a="redo" ${state.canRedo ? '' : 'disabled'} title="Redo (Ctrl/Cmd+Shift+Z)">↷</button>
      ${aiLabel ? `<span class="sep"></span><span style="padding:0 8px;color:#8a84a3" title="AI edits run through ${aiLabel}">✦ ${aiLabel}</span>` : ''}` : ''}`;
  }
  dock.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'toggle') setOn(!state.on);
    if (a === 'undo') undo();
    if (a === 'redo') redo();
    if (a === 'conn') toast(`${state.connError} — run "npx tactile doctor" in your project folder for details.`, 'err');
    if (a === 'settings') settingsEl.hidden ? openSettings() : (settingsEl.hidden = true);
  });

  // ---------------- settings ----------------
  async function openSettings(note) {
    let cfg;
    try {
      cfg = await api('/api/settings');
    } catch (e) {
      return toast(e.message, 'err');
    }
    settingsEl.innerHTML = `
      <button class="x" data-s="close">✕</button>
      <h3>✦ AI settings</h3>
      <p>${note ? esc(note) + '<br>' : ''}Paste your Claude API key. Get one at <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a> → API Keys.
        It is saved only on this computer (<code>~/.tactile/config.json</code>), never in your project.</p>
      <div class="status ${cfg.hasKey ? '' : 'none'}">${cfg.hasKey ? `Key saved: ${esc(cfg.keyHint)}` : cfg.ai === 'claude-code' ? 'No key saved. Using Claude Code instead.' : 'No key saved yet.'}</div>
      <label class="field"><span>${cfg.hasKey ? 'Replace key' : 'API key'}</span><input type="password" data-s="key" placeholder="sk-ant-…" autocomplete="off" spellcheck="false"></label>
      <label class="field"><span>Model</span><select data-s="model">${cfg.models.map((m) => `<option value="${m.id}" ${m.id === cfg.model ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select></label>
      <div class="btns">
        <button class="btn primary" data-s="save">Save</button>
        ${cfg.hasKey ? '<button class="btn danger" data-s="remove">Remove key</button>' : ''}
      </div>`;
    settingsEl.hidden = false;
    settingsEl.querySelector('[data-s="key"]').focus();
  }
  async function saveSettings(body) {
    const btn = settingsEl.querySelector('[data-s="save"]');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spin"></span> Checking…';
    }
    try {
      const res = await api('/api/settings', body);
      toast(res.message);
      state.info = { ...state.info, ai: res.ai };
      renderDock();
      settingsEl.hidden = true;
    } catch (e) {
      toast(e.message, 'err');
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Save';
      }
    }
  }
  settingsEl.addEventListener('click', (e) => {
    const a = e.target.closest('[data-s]')?.dataset.s;
    if (a === 'close') settingsEl.hidden = true;
    if (a === 'save') {
      const key = settingsEl.querySelector('[data-s="key"]').value.trim();
      const model = settingsEl.querySelector('[data-s="model"]').value;
      saveSettings(key ? { apiKey: key, model } : { model });
    }
    if (a === 'remove') saveSettings({ clearKey: true });
  });
  settingsEl.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && e.target.dataset.s === 'key') settingsEl.querySelector('[data-s="save"]').click();
    if (e.key === 'Escape') settingsEl.hidden = true;
  });

  function setOn(on) {
    state.on = on;
    localStorage.setItem(LS_KEY, on ? '1' : '0');
    if (!on) {
      select(null);
      state.hover = null;
      stopTextEdit(false);
    }
    help.hidden = !on || !!state.sel;
    document.documentElement.style.cursor = '';
    renderDock();
    draw();
  }

  // ---------------- selection ----------------
  function select(el) {
    // Commit a half-typed panel field to the element it belongs to before switching.
    if (root.activeElement && root.activeElement.blur) root.activeElement.blur();
    stopTextEdit(true);
    flushStyle();
    if (!el) {
      sessionStorage.removeItem('tactile:sel');
      state.sel = null;
      panel.hidden = true;
      help.hidden = !state.on;
      draw();
      return;
    }
    const loc = locOf(el);
    state.sel = { loc, index: Math.max(0, instances(loc).indexOf(el)), el };
    sessionStorage.setItem('tactile:sel', JSON.stringify({ loc, index: state.sel.index }));
    help.hidden = true;
    renderPanel();
    draw();
  }

  function reacquire() {
    const s = state.sel;
    if (!s || s.el.isConnected) return;
    const list = instances(s.loc);
    const el = list[s.index] || list[0];
    if (el) {
      s.el = el;
      refreshPanelValues();
    } else {
      select(null);
    }
  }

  // ---------------- drawing ----------------
  function placeBox(box, el) {
    const r = el.getBoundingClientRect();
    box.style.left = r.left + 'px';
    box.style.top = r.top + 'px';
    box.style.width = r.width + 'px';
    box.style.height = r.height + 'px';
    const tag = box.querySelector('.tag');
    if (tag) tag.style.top = r.top < 24 ? `${r.height + 4}px` : '-22px';
  }

  function draw() {
    const h = state.on && state.hover && state.hover !== state.sel?.el ? state.hover : null;
    hoverBox.hidden = !h;
    if (h) {
      const p = parseLoc(locOf(h));
      hoverBox.querySelector('.tag').innerHTML = `${esc(tagName(h))} <i>${p ? esc(shortFile(p.file)) + ':' + p.line : ''}</i>`;
      placeBox(hoverBox, h);
    }
    const s = state.on && state.sel;
    const els = s ? instances(s.loc) : [];
    while (selsLayer.children.length < els.length) {
      const b = document.createElement('div');
      b.className = 'box sel';
      b.innerHTML = '<div class="tag"></div>';
      selsLayer.appendChild(b);
    }
    [...selsLayer.children].forEach((b, i) => {
      const el = els[i];
      b.hidden = !el;
      if (!el) return;
      const primary = el === s.el;
      b.classList.toggle('dim', !primary);
      const tag = b.querySelector('.tag');
      tag.hidden = !primary;
      if (primary) tag.textContent = tagName(el);
      placeBox(b, el);
    });
    if (s && !panel.hidden && !panelPos) {
      // Keep the panel from covering what you are editing.
      const r = s.el.getBoundingClientRect();
      const left = r.right > innerWidth - 312 && r.left > 312;
      panel.style.left = left ? '12px' : 'auto';
      panel.style.right = left ? 'auto' : '12px';
    }
  }

  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (state.on) {
      if (state.hover && !state.hover.isConnected) state.hover = null;
      reacquire();
      draw();
    }
  };
  raf = requestAnimationFrame(loop);

  // ---------------- panel ----------------
  function readProps(el) {
    const cs = getComputedStyle(el);
    const sides = (p) => {
      const v = [cs[p + 'Top'], cs[p + 'Right'], cs[p + 'Bottom'], cs[p + 'Left']].map(parseFloat);
      return v.every((x) => x === v[0]) ? v[0] : '';
    };
    return {
      fontSize: parseFloat(cs.fontSize),
      fontWeight: String(Math.round(parseFloat(cs.fontWeight) / 100) * 100),
      textAlign: cs.textAlign === 'start' ? 'left' : cs.textAlign,
      color: toHex(cs.color),
      backgroundColor: toHex(cs.backgroundColor),
      padding: sides('padding'),
      margin: sides('margin'),
      borderRadius: parseFloat(cs.borderTopLeftRadius) || 0,
      opacity: Math.round(parseFloat(cs.opacity) * 100),
      width: Math.round(el.getBoundingClientRect().width),
      height: Math.round(el.getBoundingClientRect().height),
    };
  }

  const ATTRS = { a: ['href', 'target'], img: ['src', 'alt'], input: ['placeholder', 'type'], textarea: ['placeholder'], button: ['type'], iframe: ['src'], video: ['src'], source: ['src'], label: ['htmlFor'] };

  function numField(key, label, unit = 'px', step = 1) {
    return `<div class="row"><label>${label}</label><div class="num"><button data-step="-${step}" data-k="${key}">−</button>
      <input type="number" data-k="${key}" data-unit="${unit}" step="${step}"><span>${unit === 'px' ? 'px' : unit}</span>
      <button data-step="${step}" data-k="${key}">+</button></div></div>`;
  }
  function colorField(key, label) {
    return `<div class="row"><label>${label}</label><div class="color"><input type="color" data-k="${key}"><input type="text" data-k="${key}" data-color placeholder="none">
      <button data-clear="${key}" title="Remove">✕</button></div></div>`;
  }

  function renderPanel() {
    const s = state.sel;
    if (!s) return;
    const el = s.el;
    const p = parseLoc(s.loc);
    const count = instances(s.loc).length;
    const tag = tagName(el);
    const attrs = ATTRS[tag] || [];
    const textable = isTextOnly(el);
    const vscode = state.info ? `vscode://file/${state.info.root.replace(/\\/g, '/')}/${p.file}:${p.line}:${p.col + 1}` : '#';
    panel.innerHTML = `
      <div class="head">
        <div class="t">&lt;${esc(tag)}&gt; ${count > 1 ? `<span class="pill" title="Rendered ${count} times from the same line, e.g. in a list. Edits apply to all.">×${count}</span>` : ''}</div>
        <a href="${esc(vscode)}" title="Open in VS Code">${esc(p.file)}:${p.line}</a>
        <button class="x" data-a="close" title="Deselect (Esc)">✕</button>
      </div>
      ${textable ? `<div class="sec"><h4>Text</h4><textarea data-text rows="2"></textarea>
        <div class="hint">Enter to apply · or double-click the text on the page</div></div>` : ''}
      <div class="sec"><h4>Typography</h4>
        ${numField('fontSize', 'Size')}
        <div class="row"><label>Weight</label><select data-k="fontWeight">
          ${[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => `<option value="${w}">${w} ${({ 100: 'Thin', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 900: 'Black' })[w] || ''}</option>`).join('')}
        </select></div>
        <div class="row"><label>Align</label><div class="seg" data-seg="textAlign">
          ${['left', 'center', 'right', 'justify'].map((a) => `<button data-v="${a}" title="${a}">${{ left: '⇤', center: '↔', right: '⇥', justify: '☰' }[a]}</button>`).join('')}
        </div></div>
        ${colorField('color', 'Color')}
      </div>
      <div class="sec"><h4>Box</h4>
        ${colorField('backgroundColor', 'Fill')}
        ${numField('padding', 'Padding')}
        ${numField('margin', 'Margin')}
        ${numField('borderRadius', 'Radius')}
        ${numField('opacity', 'Opacity', '%', 5)}
        <div class="grid2">${numField('width', 'W').replace('<label>W</label>', '<label style="width:16px">W</label>')}${numField('height', 'H').replace('<label>H</label>', '<label style="width:16px">H</label>')}</div>
      </div>
      ${attrs.length ? `<div class="sec"><h4>Attributes</h4>${attrs.map((a) => `<div class="row"><label>${a}</label><input type="text" data-attr="${a}"></div>`).join('')}</div>` : ''}
      <div class="sec"><h4>Element</h4><div class="actions">
        <button class="btn" data-a="parent" title="Select parent (↑ arrow)">Parent</button>
        <button class="btn" data-a="up" title="Move up (Alt+↑)">↑ Move</button>
        <button class="btn" data-a="down" title="Move down (Alt+↓)">↓ Move</button>
        <button class="btn" data-a="duplicate" title="Duplicate (Ctrl/Cmd+D)">Duplicate</button>
        <button class="btn danger" data-a="delete" title="Delete (Del)" style="grid-column: span 2">Delete</button>
      </div></div>
      <div class="sec"><h4>✦ Ask AI</h4>
        <textarea data-ai rows="2" placeholder="e.g. make this a gradient card with a soft shadow"></textarea>
        <div class="ai-row"><button class="btn primary" data-a="ai">Apply with Claude</button></div>
        <div class="hint">Cmd/Ctrl+Enter to send. Claude edits ${esc(shortFile(p.file))} for you.</div>
      </div>`;
    panel.hidden = false;
    refreshPanelValues(true);
  }

  function refreshPanelValues(force) {
    const s = state.sel;
    if (!s || panel.hidden) return;
    const vals = readProps(s.el);
    const active = root.activeElement;
    panel.querySelectorAll('input[data-k], select[data-k]').forEach((inp) => {
      if (!force && inp === active) return;
      const v = vals[inp.dataset.k];
      if (inp.type === 'color') inp.value = v || '#ffffff';
      else if (inp.dataset.color !== undefined) inp.value = v || '';
      else inp.value = v === '' ? '' : v;
      if (inp.type === 'number' && v === '') inp.placeholder = 'mixed';
    });
    panel.querySelectorAll('[data-seg]').forEach((seg) => {
      seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.v === vals[seg.dataset.seg]));
    });
    const ta = panel.querySelector('[data-text]');
    if (ta && (force || ta !== active)) ta.value = s.el.textContent.trim();
    panel.querySelectorAll('[data-attr]').forEach((inp) => {
      if (!force && inp === active) return;
      const name = inp.dataset.attr === 'htmlFor' ? 'for' : inp.dataset.attr;
      inp.value = s.el.getAttribute(name) ?? '';
    });
  }

  // ---------------- edits ----------------
  const CSS_PROP = { fontSize: 'font-size', fontWeight: 'font-weight', textAlign: 'text-align', color: 'color', backgroundColor: 'background-color', padding: 'padding', margin: 'margin', borderRadius: 'border-radius', opacity: 'opacity', width: 'width', height: 'height' };

  function cssValue(key, raw) {
    if (raw === null || raw === '') return null;
    if (key === 'opacity') return String(Math.max(0, Math.min(100, Number(raw))) / 100);
    if (key === 'fontWeight') return String(raw);
    if (['fontSize', 'padding', 'margin', 'borderRadius', 'width', 'height'].includes(key)) return `${Number(raw)}px`;
    return String(raw);
  }

  const previews = new Map(); // element -> Set(css props)
  function preview(loc, key, value) {
    for (const el of instances(loc)) {
      if (value === null) el.style.removeProperty(CSS_PROP[key]);
      else el.style.setProperty(CSS_PROP[key], value, 'important');
      if (!previews.has(el)) previews.set(el, new Set());
      previews.get(el).add(CSS_PROP[key]);
    }
  }
  function clearPreviews() {
    // Only remove values that are still ours (!important). If React already wrote the
    // same property from a style={{}} prop, its value has no priority and stays.
    for (const [el, props] of previews) for (const p of props) if (el.style.getPropertyPriority(p) === 'important') el.style.removeProperty(p);
    previews.clear();
  }

  // Style edits are batched per element so dragging a value does not spam the disk.
  let pendingStyle = null;
  let styleTimer = 0;
  function queueStyle(key, raw) {
    const s = state.sel;
    if (!s) return;
    const value = cssValue(key, raw);
    preview(s.loc, key, value);
    if (!pendingStyle || pendingStyle.loc !== s.loc) {
      flushStyle();
      pendingStyle = { loc: s.loc, props: {} };
    }
    pendingStyle.props[key] = value;
    clearTimeout(styleTimer);
    styleTimer = setTimeout(flushStyle, 350);
  }
  async function flushStyle() {
    clearTimeout(styleTimer);
    const job = pendingStyle;
    pendingStyle = null;
    if (!job) return;
    try {
      await api('/api/edit', { op: 'style', loc: job.loc, props: job.props });
      // Once the dev server hot-reloads, the real styles take over from the preview.
      afterReload(() => {
        clearPreviews();
        refreshPanelValues();
      });
    } catch (e) {
      clearPreviews();
      toast(e.message, 'err');
    }
  }

  // Wait for the page to pick up a source change (HMR) before running `fn`.
  function afterReload(fn) {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      obs.disconnect();
      setTimeout(fn, 60);
    };
    const obs = new MutationObserver((muts) => {
      if (muts.some((m) => !isOurs(m.target) && !(m.type === 'attributes' && m.attributeName === 'style'))) finish();
    });
    obs.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    setTimeout(finish, 2500);
  }

  async function run(label, fn) {
    if (state.busy) return;
    state.busy = true;
    try {
      await flushStyle();
      const res = await fn();
      if (res && res.message) toast(res.message);
      else if (label) toast(label);
      afterReload(() => refreshPanelValues());
      return res;
    } catch (e) {
      toast(e.message, 'err');
    } finally {
      state.busy = false;
    }
  }

  const edit = (body, label) => run(label, () => api('/api/edit', body));

  // Snapshot text nodes so a cancelled/failed edit can be restored without
  // replacing nodes that React still owns.
  function snapshotText(el) {
    const nodes = [...el.childNodes].map((n) => [n, n.nodeValue]);
    return () => {
      for (const n of [...el.childNodes]) if (!nodes.some(([m]) => m === n)) n.remove();
      for (const [n, v] of nodes) {
        if (n.parentNode !== el) el.appendChild(n);
        if (n.nodeValue !== v) n.nodeValue = v;
      }
    };
  }

  async function commitText(value, oldText, restore) {
    const s = state.sel;
    if (!s || value === oldText) return;
    const res = await edit({ op: 'text', loc: s.loc, value, oldText }, 'Text updated');
    if (!res && restore) restore();
  }

  async function doDelete() {
    const s = state.sel;
    if (!s) return;
    const res = await edit({ op: 'delete', loc: s.loc }, `Deleted <${tagName(s.el)}>`);
    if (res) select(null);
  }
  async function doMove(dir) {
    const s = state.sel;
    if (!s) return;
    const res = await edit({ op: 'move', loc: s.loc, dir }, dir === 'up' ? 'Moved up' : 'Moved down');
    if (res && res.newLoc) {
      const index = s.index;
      afterReload(() => {
        const el = instances(res.newLoc)[index] || instances(res.newLoc)[0];
        if (el) select(el);
      });
    }
  }
  async function doAi() {
    const s = state.sel;
    const ta = panel.querySelector('[data-ai]');
    const prompt = ta?.value.trim();
    if (!s || !prompt) return ta?.focus();
    const btn = panel.querySelector('[data-a="ai"]');
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span> Claude is editing…';
    const vals = readProps(s.el);
    const dom = { tag: tagName(s.el), text: s.el.textContent.trim().slice(0, 200), computed: vals, html: s.el.outerHTML.replace(/ data-tactile="[^"]*"/g, '').slice(0, 1500) };
    const res = await run('Done', () =>
      api('/api/ai', { loc: s.loc, prompt, dom }).catch((e) => {
        if (/Tactile settings/.test(e.message)) openSettings('Claude needs an API key first.');
        throw e;
      }),
    );
    if (btn.isConnected) {
      btn.disabled = false;
      btn.textContent = 'Apply with Claude';
    }
    if (res && ta.isConnected) ta.value = '';
  }
  async function undo() {
    await run(null, () => api('/api/undo', {}));
  }
  async function redo() {
    await run(null, () => api('/api/redo', {}));
  }

  // ---------------- inline text editing ----------------
  function startTextEdit(el) {
    if (!isTextOnly(el)) return toast('This element contains other elements. Select the text itself, or use Ask AI.', 'err');
    stopTextEdit(true);
    const oldText = el.textContent;
    state.editingText = { el, oldText, restore: snapshotText(el), prevCE: el.getAttribute('contenteditable') };
    try {
      el.contentEditable = 'plaintext-only';
    } catch {
      el.contentEditable = 'true';
    }
    el.style.setProperty('outline', 'none');
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
  function stopTextEdit(commit) {
    const t = state.editingText;
    if (!t) return;
    state.editingText = null;
    const { el, oldText, prevCE, restore } = t;
    if (prevCE === null) el.removeAttribute('contenteditable');
    else el.setAttribute('contenteditable', prevCE);
    el.style.removeProperty('outline');
    const value = el.innerText.replace(/\n+$/, '');
    if (!commit || value.trim() === oldText.trim()) {
      restore();
      return;
    }
    commitText(value.trim(), oldText.trim(), restore);
  }

  // ---------------- page events ----------------
  const isEditingInput = (e) => e.composedPath().some((n) => isOurs(n) && n !== host && /^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName || ''));

  function onMove(e) {
    if (!state.on) return;
    const t = e.composedPath()[0];
    if (isOurs(t) || (state.editingText && state.editingText.el.contains(t))) {
      state.hover = null;
      return;
    }
    state.hover = findTagged(t);
  }

  function block(e) {
    if (!state.on) return;
    const t = e.composedPath()[0];
    if (isOurs(t)) return;
    if (state.editingText && state.editingText.el.contains(t)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (e.type === 'click') {
      if (state.editingText) stopTextEdit(true);
      const el = findTagged(t);
      if (el) select(el);
    }
    if (e.type === 'dblclick') {
      const el = findTagged(t);
      if (el) {
        if (state.sel?.el !== el) select(el);
        startTextEdit(el);
      }
    }
  }

  function onKey(e) {
    if (e.altKey && e.code === 'KeyT' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      setOn(!state.on);
      return;
    }
    if (!state.on) return;
    const mod = e.metaKey || e.ctrlKey;
    if (state.editingText) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        stopTextEdit(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        stopTextEdit(false);
      } else if (e.key === ' ') {
        // Buttons swallow the space key as a "press"; insert it ourselves.
        e.preventDefault();
        document.execCommand('insertText', false, ' ');
      }
      return;
    }
    if (isEditingInput(e)) return;
    const t = e.composedPath()[0];
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return;
    const s = state.sel;
    let handled = true;
    if (e.key === 'Escape') s ? select(null) : setOn(false);
    else if (mod && e.code === 'KeyZ') e.shiftKey ? redo() : undo();
    else if (mod && e.code === 'KeyY') redo();
    else if (!s) handled = false;
    else if (e.key === 'Delete' || e.key === 'Backspace') doDelete();
    else if (mod && e.code === 'KeyD') edit({ op: 'duplicate', loc: s.loc }, 'Duplicated');
    else if (e.altKey && e.key === 'ArrowUp') doMove('up');
    else if (e.altKey && e.key === 'ArrowDown') doMove('down');
    else if (e.key === 'ArrowUp') {
      const p = findTagged(s.el.parentElement);
      p ? select(p) : (handled = false);
    } else if (e.key === 'Enter') startTextEdit(s.el);
    else handled = false;
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  // ---------------- panel dragging ----------------
  let panelPos = null;
  panel.addEventListener('pointerdown', (e) => {
    const head = e.target.closest('.head');
    if (!head || e.target.closest('a, button')) return;
    e.preventDefault();
    const r = panel.getBoundingClientRect();
    const dx = e.clientX - r.left;
    const dy = e.clientY - r.top;
    const move = (ev) => {
      panelPos = { x: Math.max(0, Math.min(innerWidth - 80, ev.clientX - dx)), y: Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) };
      panel.style.left = panelPos.x + 'px';
      panel.style.top = panelPos.y + 'px';
      panel.style.right = 'auto';
    };
    const up = () => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', up, true);
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
  });

  // ---------------- panel events ----------------
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const s = state.sel;
    if (b.dataset.step && s) {
      const inp = panel.querySelector(`input[type=number][data-k="${b.dataset.k}"]`);
      const cur = Number(inp.value || 0);
      inp.value = Math.max(b.dataset.k === 'margin' ? -999 : 0, cur + Number(b.dataset.step));
      queueStyle(b.dataset.k, inp.value);
      return;
    }
    if (b.dataset.clear) {
      queueStyle(b.dataset.clear, null);
      return;
    }
    if (b.parentElement?.dataset.seg) {
      queueStyle(b.parentElement.dataset.seg, b.dataset.v);
      b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      return;
    }
    switch (b.dataset.a) {
      case 'close': select(null); break;
      case 'parent': { const p = s && findTagged(s.el.parentElement); p ? select(p) : toast('No editable parent', 'err'); break; }
      case 'up': doMove('up'); break;
      case 'down': doMove('down'); break;
      case 'duplicate': edit({ op: 'duplicate', loc: s.loc }, 'Duplicated'); break;
      case 'delete': doDelete(); break;
      case 'ai': doAi(); break;
    }
  });
  panel.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.k && t.type === 'color') {
      const txt = panel.querySelector(`input[data-color][data-k="${t.dataset.k}"]`);
      if (txt) txt.value = t.value;
      queueStyle(t.dataset.k, t.value);
    } else if (t.dataset.k && t.type === 'number') {
      if (t.value !== '') queueStyle(t.dataset.k, t.value);
    } else if (t.dataset.k && t.tagName === 'SELECT') {
      queueStyle(t.dataset.k, t.value);
    }
  });
  panel.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.color !== undefined) {
      const v = t.value.trim();
      if (!v) return queueStyle(t.dataset.k, null);
      const hex = toHex(v);
      if (!hex) return toast('Unknown color', 'err');
      queueStyle(t.dataset.k, hex);
    } else if (t.dataset.attr && state.sel) {
      edit({ op: 'attr', loc: state.sel.loc, name: t.dataset.attr, value: t.value === '' ? null : t.value }, `${t.dataset.attr} updated`);
    }
  });
  panel.addEventListener('keydown', (e) => {
    const t = e.target;
    e.stopPropagation();
    if (t.dataset.text !== undefined && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const el = state.sel.el;
      commitText(t.value.trim(), el.textContent.trim(), snapshotText(el));
    } else if (t.dataset.ai !== undefined && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      doAi();
    } else if (e.key === 'Escape') {
      t.blur();
    }
  });

  // ---------------- boot ----------------
  function mount() {
    if (!host.isConnected) document.documentElement.appendChild(host);
  }
  mount();
  new MutationObserver(mount).observe(document.documentElement, { childList: true });
  addEventListener('pointermove', onMove, true);
  for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'auxclick', 'contextmenu', 'submit']) {
    addEventListener(type, block, true);
  }
  addEventListener('keydown', onKey, true);
  addEventListener('scroll', () => state.on && draw(), true);

  renderDock();
  setOn(state.on);
  // Re-select what you were editing after a full page reload.
  try {
    const saved = JSON.parse(sessionStorage.getItem('tactile:sel') || 'null');
    if (saved && state.on) {
      let tries = 0;
      const t = setInterval(() => {
        const list = instances(saved.loc);
        if (list.length || ++tries > 40) {
          clearInterval(t);
          if (list.length && !state.sel) select(list[saved.index] || list[0]);
        }
      }, 100);
    }
  } catch {}
  api('/api/info')
    .then((info) => {
      state.connError = null;
      state.info = info;
      renderDock();
      if (state.sel) renderPanel();
    })
    .catch((e) => {
      state.connError = /fetch/i.test(e.message) ? 'Cannot reach the Tactile server (port 7331)' : e.message;
      renderDock();
      toast(`Tactile: ${state.connError}`, 'err');
    });
})();
