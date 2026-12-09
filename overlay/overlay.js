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
  const VERSION = '0.5.0'; // kept equal to package.json by a test
  const LANG_KEY = 'tactile:lang';

  // ---------------- language ----------------
  let LANG = localStorage.getItem(LANG_KEY) || (/^ar/i.test(document.documentElement.lang || navigator.language || '') ? 'ar' : 'en');
  const AR = {
    'Toggle edit mode (Alt+T)': 'تشغيل/إيقاف وضع التعديل (Alt+T)',
    'Settings (language, API key, model)': 'الإعدادات (اللغة، مفتاح API، النموذج)',
    '⚠ Not connected': '⚠ غير متصل',
    'Undo (Ctrl/Cmd+Z)': 'تراجع (Ctrl/Cmd+Z)',
    '↶ Undo': '↶ تراجع',
    'Redo (Ctrl/Cmd+Shift+Z)': 'إعادة (Ctrl/Cmd+Shift+Z)',
    'AI edits run through {x}': 'تعديلات الذكاء الاصطناعي عبر {x}',
    'Click any element to edit it · double-click text to rewrite it · Esc to exit': 'اضغط على أي عنصر لتعديله · اضغط مرتين على النص لتغييره · Esc للخروج',
    '✦ Settings': '✦ الإعدادات',
    'Language': 'اللغة',
    'Server address (only for a local or self-hosted AI)': 'عنوان الخادم (فقط لذكاء اصطناعي محلي أو على خادمك)',
    'The server address must start with http:// or https://': 'عنوان الخادم يجب أن يبدأ بـ http:// أو https://',
    'The AI server rejected this key. Check it and try again.': 'خادم الذكاء الاصطناعي رفض هذا المفتاح. تحقق منه وحاول مجدداً.',
    'The AI server has no models. Load or download a model first.': 'لا يوجد نماذج على خادم الذكاء الاصطناعي. حمّل نموذجاً أولاً.',
    'Theme': 'المظهر',
    'Dark': 'داكن',
    'Light': 'فاتح',
    'Same as system': 'حسب النظام',
    'Accent color': 'اللون الأساسي',
    'Custom color': 'لون مخصص',
    'Paste an API key from any AI provider: {list}. The provider and the best model are detected automatically. The key is saved only on this computer ({path}), never in your project.': 'الصق مفتاح API من أي مزوّد ذكاء اصطناعي: {list}. يتم التعرّف على المزوّد واختيار أفضل نموذج تلقائياً. يُحفظ المفتاح على هذا الجهاز فقط ({path})، وليس داخل مشروعك.',
    'Connected: {x}': 'متصل: {x}',
    '(from an environment variable)': '(من متغير بيئة)',
    'No key saved. Using Claude Code instead.': 'لا يوجد مفتاح محفوظ. يتم استخدام Claude Code بدلاً منه.',
    'No key saved yet.': 'لم يتم حفظ مفتاح بعد.',
    'Replace key': 'استبدال المفتاح',
    'API key': 'مفتاح API',
    'Save': 'حفظ',
    'Remove key': 'حذف المفتاح',
    'Checking…': 'جارٍ التحقق…',
    'Rendered {n} times from the same line, e.g. in a list. Edits apply to all.': 'يظهر {n} مرات من نفس السطر (مثلاً في قائمة). التعديل يطبَّق عليها كلها.',
    'Open in VS Code': 'فتح في VS Code',
    'Deselect (Esc)': 'إلغاء التحديد (Esc)',
    'Text': 'النص',
    'Enter to apply · or double-click the text on the page': 'Enter للتطبيق · أو اضغط مرتين على النص في الصفحة',
    'Typography': 'الخط',
    'Size': 'الحجم',
    'Weight': 'السماكة',
    'Align': 'المحاذاة',
    'Color': 'اللون',
    'Box': 'الصندوق',
    'Fill': 'الخلفية',
    'Padding': 'الحشوة',
    'Margin': 'الهامش',
    'Radius': 'الانحناء',
    'Opacity': 'الشفافية',
    'Attributes': 'الخصائص',
    'Element': 'العنصر',
    'Select parent (↑ arrow)': 'تحديد العنصر الأب (سهم ↑)',
    'Parent': 'الأب',
    'Move up (Alt+↑)': 'تحريك للأعلى (Alt+↑)',
    'Move down (Alt+↓)': 'تحريك للأسفل (Alt+↓)',
    '↑ Move': '↑ تحريك',
    '↓ Move': '↓ تحريك',
    'Duplicate (Ctrl/Cmd+D)': 'تكرار (Ctrl/Cmd+D)',
    'Duplicate': 'تكرار',
    'Delete (Del)': 'حذف (Del)',
    'Delete': 'حذف',
    '✦ Ask AI': '✦ اطلب من الذكاء الاصطناعي',
    'e.g. make this a gradient card with a soft shadow': 'مثلاً: اجعلها بطاقة بتدرج لوني وظل ناعم',
    'Apply with AI': 'تطبيق بالذكاء الاصطناعي',
    'AI is editing…': 'الذكاء الاصطناعي يعدّل…',
    'Cmd/Ctrl+Enter to send. The AI edits {f} for you.': 'Ctrl+Enter للإرسال. الذكاء الاصطناعي سيعدّل {f}.',
    'Remove': 'إزالة',
    'none': 'بلا',
    'mixed': 'مختلط',
    // toasts and server messages
    'Text updated': 'تم تحديث النص',
    'Moved up': 'تم التحريك للأعلى',
    'Moved down': 'تم التحريك للأسفل',
    'Duplicated': 'تم التكرار',
    'Done': 'تم',
    'No editable parent': 'لا يوجد عنصر أب قابل للتعديل',
    'Unknown color': 'لون غير معروف',
    'The AI needs an API key first.': 'الذكاء الاصطناعي يحتاج مفتاح API أولاً.',
    'This element contains other elements. Select the text itself, or use Ask AI.': 'هذا العنصر يحتوي عناصر أخرى. اختر النص نفسه، أو استخدم الذكاء الاصطناعي.',
    'Cannot reach the Tactile server (port 7331)': 'تعذّر الوصول لخادم Tactile (المنفذ 7331)',
    'API key saved': 'تم حفظ المفتاح',
    'Settings saved': 'تم حفظ الإعدادات',
    'Language changed': 'تم تغيير اللغة',
    'That does not look like an API key.': 'هذا لا يبدو مفتاح API.',
    'Describe the change first': 'اكتب التعديل المطلوب أولاً',
    'Your API key was rejected. Add a valid key in Tactile settings (⚙ in the bottom bar).': 'تم رفض مفتاحك. أضف مفتاحاً صحيحاً من إعدادات Tactile (⚙ في الشريط السفلي).',
    'The AI is rate limited. Try again in a moment.': 'تم تجاوز حد الطلبات. حاول بعد قليل.',
    'No AI key found. Add your API key in Tactile settings (⚙ in the bottom bar).': 'لا يوجد مفتاح ذكاء اصطناعي. أضف مفتاحك من إعدادات Tactile (⚙ في الشريط السفلي).',
    'The AI declined this request.': 'الذكاء الاصطناعي رفض هذا الطلب.',
    'The change was too large. Try a smaller request.': 'التعديل كبير جداً. جرّب طلباً أصغر.',
    'The AI returned an unreadable answer. Try again.': 'رد الذكاء الاصطناعي غير مفهوم. حاول مجدداً.',
    'The AI made no changes.': 'الذكاء الاصطناعي لم يُجرِ أي تعديل.',
    'The AI proposed an edit that does not match the file. Try again.': 'الذكاء الاصطناعي اقترح تعديلاً لا يطابق الملف. حاول مجدداً.',
    'The AI proposed an ambiguous edit. Try a more specific request.': 'تعديل الذكاء الاصطناعي غير واضح. اكتب طلباً أدق.',
    'Invalid element location': 'موقع العنصر غير صالح',
    'Location is outside the project': 'الموقع خارج المشروع',
    'Could not find this element in the source. Was the file changed? Try again in a second.': 'لم أجد هذا العنصر في الكود. هل تغيّر الملف؟ حاول بعد ثانية.',
    'Nothing to undo': 'لا يوجد ما يمكن التراجع عنه',
    'Nothing to redo': 'لا يوجد ما يمكن إعادته',
    'File changed outside Tactile, so redo history was cleared.': 'تغيّر الملف خارج Tactile، فتم مسح سجل الإعادة.',
    'This text is computed in code, so it cannot be edited directly. Ask AI instead.': 'هذا النص محسوب بالكود ولا يمكن تعديله مباشرة. اطلب من الذكاء الاصطناعي.',
    'This text is not in your code. It probably comes from a database or an API, so change it there.': 'هذا النص غير موجود في الكود. غالباً يأتي من قاعدة بيانات أو API، فعدّله هناك.',
    'No style changes': 'لا توجد تغييرات',
    'Already the first element': 'هذا أول عنصر',
    'This element is the root of its component, so it has no siblings to move between. Select its parent.': 'هذا العنصر هو جذر المكوّن، فلا يوجد عناصر بجانبه لتحريكه بينها. اختر العنصر الأب.',
    'Already the last element': 'هذا آخر عنصر',
    'Invalid attribute name': 'اسم خاصية غير صالح',
    'This file has no editable template.': 'هذا الملف لا يحتوي قالباً قابلاً للتعديل.',
    'This element has a dynamic style binding. Ask AI to change it.': 'تنسيق هذا العنصر ديناميكي. اطلب من الذكاء الاصطناعي تعديله.',
    'Request too large': 'الطلب كبير جداً',
    'Invalid JSON': 'بيانات غير صالحة',
  };
  const AR_RE = [
    [/^Deleted <(.+)>$/, 'تم حذف <$1>'],
    [/^(.+) updated$/, 'تم تحديث $1'],
    [/^Undid: (\w+) in (.+)$/, 'تم التراجع عن تعديل في $2'],
    [/^Redid: (\w+) in (.+)$/, 'تمت إعادة التعديل في $2'],
    [/^Undid: AI: (.+)$/, 'تم التراجع عن تعديل الذكاء الاصطناعي: $1'],
    [/^Redid: AI: (.+)$/, 'تمت إعادة تعديل الذكاء الاصطناعي: $1'],
    [/^Undid: (.+)$/, 'تم التراجع: $1'],
    [/^Redid: (.+)$/, 'تمت الإعادة: $1'],
    [/^An older Tactile server \(v(.+)\) is still running\..*$/s, 'نسخة قديمة من خادم Tactile (v$1) لا تزال تعمل. أوقف كل عمليات Node (في ويندوز: taskkill /F /IM node.exe) ثم شغّل خادم التطوير من جديد.'],
    [/^Tactile server error \((\d+)\)$/, 'خطأ في خادم Tactile ($1)'],
    [/^AI API error (\d+): (.+)$/s, 'خطأ من مزوّد الذكاء الاصطناعي ($1): $2'],
    [/^AI API error: (.+)$/s, 'خطأ من مزوّد الذكاء الاصطناعي: $1'],
    [/^Could not reach (.+?): (.+)$/s, 'تعذّر الوصول إلى $1: $2'],
    [/^This API key was rejected \(tried (.+)\)\. If your AI runs on your own server, enter its address in "Server address"\.$/, (m, x) => `تم رفض المفتاح (جرّبت: ${x.replace('local AI servers', 'الخوادم المحلية')}). إذا كان الذكاء الاصطناعي على خادمك الخاص، اكتب عنوانه في «عنوان الخادم».`],
    [/^Could not reach an AI server at (.+)\. Is it running\?$/, 'تعذّر الوصول إلى خادم ذكاء اصطناعي على $1. هل هو شغّال؟'],
    [/^Connected to (.+)$/, 'تم الاتصال بـ $1'],
    [/^The AI declined this request \((.+)\)\.$/, 'الذكاء الاصطناعي رفض هذا الطلب ($1).'],
    [/^Could not start Claude Code: (.+)$/s, 'تعذّر تشغيل Claude Code: $1'],
    [/^Claude Code failed: (.+)$/s, 'فشل Claude Code: $1'],
    [/^Can't find (.+) in the project\. Restart the dev server from the project folder\.$/, 'لم أجد $1 في المشروع. أعد تشغيل خادم التطوير من مجلد المشروع.'],
    [/^(.+) changed outside Tactile, so undo history was cleared\.$/, 'تغيّر $1 خارج Tactile، فتم مسح سجل التراجع.'],
    [/^This text appears in (\d+) places \((.+)\)\. Ask AI to pick the right one\.$/, 'هذا النص موجود في $1 أماكن ($2). اطلب من الذكاء الاصطناعي اختيار الصحيح.'],
    [/^Can't (\w+) this element.*$/s, 'لا يمكن تنفيذ هذا على العنصر.'],
    [/^Unknown operation: (.+)$/, 'عملية غير معروفة: $1'],
    [/^Tactile token mismatch\..*$/s, 'رمز Tactile غير مطابق. أوقف خادم التطوير وشغّله من جديد ثم حدّث الصفحة.'],
    [/^Failed to fetch$|^NetworkError.*$|^Load failed$/, 'تعذّر الاتصال بخادم Tactile. هل خادم التطوير يعمل؟'],
    [/^Tactile: (.+)$/s, (m, x) => 'Tactile: ' + tr(x)],
    [/^(.+) — run "npx tactile doctor" in your project folder for details\.$/s, (m, x) => tr(x) + ' — شغّل "npx tactile doctor" في مجلد مشروعك للتفاصيل.'],
  ];
  // t(): UI strings with {placeholders}. tr(): messages from the server or toasts.
  const t = (s, v = {}) => ((LANG === 'ar' && AR[s]) || s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  function tr(msg) {
    msg = String(msg);
    if (LANG !== 'ar') return msg;
    if (AR[msg]) return AR[msg];
    for (const [re, to] of AR_RE) if (re.test(msg)) return msg.replace(re, to);
    return msg;
  }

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
  const ACCENTS = ['#8b5cf6', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#f97316', '#ef4444', '#ec4899'];
  const look = { theme: localStorage.getItem('tactile:theme') || 'dark', accent: localStorage.getItem('tactile:accent') || ACCENTS[0] };
  const darkQuery = matchMedia('(prefers-color-scheme: dark)');
  const applyDir = () => {
    host.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:2147483647;direction:${LANG === 'ar' ? 'rtl' : 'ltr'};--ac:${look.accent};`;
    host.dataset.theme = look.theme === 'auto' ? (darkQuery.matches ? 'dark' : 'light') : look.theme;
  };
  darkQuery.addEventListener?.('change', applyDir);
  applyDir();
  const root = host.attachShadow({ mode: 'open' });
  // Nodes inside the shadow root are not host.contains() matches, so check the root too.
  const isOurs = (node) => node === host || (node instanceof Node && (host.contains(node) || node.getRootNode() === root));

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
  :host { all: initial;
    --ac: #8b5cf6; --ac2: color-mix(in srgb, var(--ac) 65%, white); --ach: color-mix(in srgb, var(--ac) 85%, black);
    --bg: #17151f; --bg2: #24212f; --line: #2f2b3d; --hov: #2a2639; --field: #0f0e15; --sw: #3b3650;
    --strong: #fff; --tx: #e8e6f0; --tx2: #cfcbe0; --tx3: #a49fbb; --tx4: #8a84a3; --tx5: #6f6a87;
    --danger: #fca5a5; --danger-bg: #3a1f25; --err-line: #7f1d1d; --err-bg: #2a1215; --err-tx: #fecaca;
    --ok-bg: #14261b; --ok-tx: #86efac; --warn-bg: #2a2215; --warn-tx: #fcd34d; }
  :host([data-theme=light]) {
    --ac2: color-mix(in srgb, var(--ac) 80%, white);
    --bg: #ffffff; --bg2: #f1f0f5; --line: #e2e0ea; --hov: #eeedf3; --field: #f7f6fa; --sw: #d6d3e0;
    --strong: #0f0e15; --tx: #1f1d29; --tx2: #3b3850; --tx3: #5c5873; --tx4: #6f6a87; --tx5: #8a84a3;
    --danger: #dc2626; --danger-bg: #fee2e2; --err-line: #fecaca; --err-bg: #fef2f2; --err-tx: #991b1b;
    --ok-bg: #ecfdf5; --ok-tx: #047857; --warn-bg: #fffbeb; --warn-tx: #b45309; }
  .swatches { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
  .swatches button { all: unset; cursor: pointer; width: 20px; height: 20px; border-radius: 50%; border: 2px solid transparent; box-shadow: 0 0 0 1px var(--line); }
  .swatches button.active { border-color: var(--strong); }
  .swatches input[type=color] { all: unset; width: 20px; height: 20px; border-radius: 50%; cursor: pointer; overflow: hidden; box-shadow: 0 0 0 1px var(--line); }
  .swatches input[type=color]::-webkit-color-swatch-wrapper { padding: 0; } .swatches input[type=color]::-webkit-color-swatch { border: 0; border-radius: 50%; }
  * { box-sizing: border-box; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .box { position: fixed; pointer-events: none; border-radius: 2px; transition: all .06s ease-out; }
  .hover { outline: 1.5px dashed var(--ac2); background: color-mix(in srgb, var(--ac2) 8%, transparent); }
  .sel { outline: 2px solid var(--ac); }
  .sel.dim { outline-color: color-mix(in srgb, var(--ac) 45%, transparent); outline-style: dashed; }
  .tag { position: absolute; left: -2px; top: -22px; white-space: nowrap; font-size: 11px; line-height: 18px; padding: 0 6px;
         background: var(--ac); color: #fff; border-radius: 4px; font-weight: 600; }
  .tag i { font-style: normal; opacity: .75; font-weight: 400; }
  .hover .tag { background: var(--ac2); }
  .dock { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); pointer-events: auto; display: flex; align-items: center; gap: 4px;
          background: var(--bg); color: var(--tx); border: 1px solid var(--line); border-radius: 999px; padding: 5px; box-shadow: 0 10px 30px rgba(0,0,0,.35); font-size: 12px; }
  .dock button { all: unset; cursor: pointer; padding: 6px 10px; border-radius: 999px; color: var(--tx2); display: inline-flex; align-items: center; gap: 6px; }
  .dock button:hover:not([disabled]) { background: var(--hov); color: var(--strong); }
  .dock button[disabled] { opacity: .35; cursor: default; }
  .dock .main { font-weight: 700; color: var(--strong); }
  .dock .main.on { background: var(--ac); color: #fff; }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--tx5); }
  .on .dot { background: #fff; box-shadow: 0 0 0 3px rgba(255,255,255,.25); }
  .sep { width: 1px; height: 18px; background: var(--line); }
  kbd { font-size: 10px; opacity: .6; }
  .panel { position: fixed; top: 12px; right: 12px; width: 288px; max-height: calc(100vh - 24px); overflow: auto; pointer-events: auto;
           background: var(--bg); color: var(--tx); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 20px 50px rgba(0,0,0,.4); font-size: 12px; }
  .panel::-webkit-scrollbar { width: 8px; } .panel::-webkit-scrollbar-thumb { background: var(--line); border-radius: 8px; }
  .head { cursor: grab; user-select: none; padding: 12px 14px 10px; border-bottom: 1px solid var(--hov); position: sticky; top: 0; background: var(--bg); z-index: 1; }
  .head .t { padding-inline-end: 26px; font-size: 13px; font-weight: 700; color: var(--strong); display: flex; align-items: center; gap: 6px; }
  .head .t .pill { font-size: 10px; font-weight: 600; background: var(--hov); color: var(--tx3); padding: 1px 6px; border-radius: 99px; }
  .head a { color: var(--ac2); text-decoration: none; font-size: 11px; }
  .head a:hover { text-decoration: underline; }
  .x { all: unset; position: absolute; inset-inline-end: 10px; top: 10px; cursor: pointer; color: var(--tx4); font-size: 16px; padding: 2px 6px; border-radius: 6px; }
  .x:hover { background: var(--hov); color: var(--strong); }
  .sec { padding: 10px 14px 12px; border-bottom: 1px solid var(--hov); }
  .sec:last-child { border-bottom: 0; }
  .sec h4 { margin: 0 0 8px; font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: var(--tx4); font-weight: 700; }
  .row { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
  .row:last-child { margin-bottom: 0; }
  .row label { width: 64px; color: var(--tx3); flex: none; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  input[type=text], input[type=number], input[type=password], textarea, select {
    width: 100%; background: var(--field); color: var(--tx); border: 1px solid var(--line); border-radius: 7px; padding: 6px 8px; font-size: 12px; outline: none; }
  input:focus, textarea:focus, select:focus { border-color: var(--ac); }
  textarea { resize: vertical; min-height: 54px; line-height: 1.4; }
  .num { display: flex; align-items: center; background: var(--field); border: 1px solid var(--line); border-radius: 7px; overflow: hidden; flex: 1; }
  .num:focus-within { border-color: var(--ac); }
  .num span { padding: 0; padding-inline-start: 8px; color: var(--tx5); font-size: 10px; }
  .num input { border: 0; background: transparent; padding: 6px 4px; min-width: 0; }
  .num input::-webkit-inner-spin-button { display: none; }
  .num button { all: unset; cursor: pointer; padding: 0 8px; color: var(--tx3); font-size: 14px; line-height: 26px; }
  .num button:hover { color: var(--strong); background: var(--hov); }
  .color { display: flex; align-items: center; gap: 6px; flex: 1; background: var(--field); border: 1px solid var(--line); border-radius: 7px; padding: 3px 6px; }
  .color input[type=color] { all: unset; width: 22px; height: 22px; border-radius: 5px; cursor: pointer; border: 1px solid var(--sw); }
  .color input[type=color]::-webkit-color-swatch-wrapper { padding: 0; } .color input[type=color]::-webkit-color-swatch { border: 0; border-radius: 4px; }
  .color input[type=text] { border: 0; padding: 3px 2px; background: transparent; font-family: ui-monospace, monospace; }
  .color button { all: unset; cursor: pointer; color: var(--tx5); padding: 0 3px; } .color button:hover { color: var(--strong); }
  .seg { display: flex; background: var(--field); border: 1px solid var(--line); border-radius: 7px; padding: 2px; flex: 1; }
  .seg button { all: unset; flex: 1; text-align: center; cursor: pointer; padding: 4px 0; border-radius: 5px; color: var(--tx3); }
  .seg button:hover { color: var(--strong); } .seg button.active { background: var(--line); color: var(--strong); }
  .btn { all: unset; cursor: pointer; padding: 7px 10px; border-radius: 8px; background: var(--bg2); color: var(--tx); text-align: center; font-weight: 600; font-size: 12px; }
  .btn:hover { background: var(--line); }
  .btn.primary { background: var(--ac); color: #fff; } .btn.primary:hover { background: var(--ach); }
  .btn.danger { color: var(--danger); } .btn.danger:hover { background: var(--danger-bg); }
  .btn[disabled] { opacity: .5; cursor: default; }
  .actions { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .hint { color: var(--tx5); font-size: 11px; margin-top: 6px; line-height: 1.4; }
  .ai-row { display: flex; gap: 6px; margin-top: 6px; } .ai-row .btn { flex: 1; }
  .spin { width: 12px; height: 12px; border: 2px solid color-mix(in srgb, currentColor 30%, transparent); border-top-color: currentColor; border-radius: 50%; display: inline-block; animation: s .7s linear infinite; vertical-align: -2px; }
  @keyframes s { to { transform: rotate(360deg); } }
  .toasts { position: fixed; left: 50%; top: 16px; transform: translateX(-50%); display: flex; flex-direction: column; gap: 6px; align-items: center; }
  .toast { pointer-events: auto; background: var(--bg); color: var(--tx); border: 1px solid var(--line); padding: 8px 12px; border-radius: 10px; font-size: 12px; max-width: 460px;
           box-shadow: 0 10px 30px rgba(0,0,0,.35); animation: in .15s ease-out; }
  .toast.err { border-color: var(--err-line); background: var(--err-bg); color: var(--err-tx); }
  .toast.ok::before { content: "✓ "; color: var(--ok-tx); }
  @keyframes in { from { opacity: 0; transform: translateY(6px); } }
  .settings { position: fixed; left: 50%; bottom: 70px; transform: translateX(-50%); width: 340px; pointer-events: auto; background: var(--bg); color: var(--tx);
              border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 20px 50px rgba(0,0,0,.45); font-size: 12px; padding: 14px; }
  .settings h3 { padding-inline-end: 26px; margin: 0 0 4px; font-size: 14px; color: var(--strong); }
  .settings p { margin: 0 0 12px; color: var(--tx4); line-height: 1.45; }
  .settings p a { color: var(--ac2); }
  .settings .field { margin-bottom: 10px; }
  .settings .field > span { display: block; color: var(--tx3); margin-bottom: 4px; }
  .settings .status { margin-bottom: 10px; padding: 7px 9px; border-radius: 8px; background: var(--ok-bg); color: var(--ok-tx); }
  .settings .status.none { background: var(--warn-bg); color: var(--warn-tx); }
  .settings .btns { display: flex; gap: 6px; } .settings .btns .btn { flex: 1; }
  .ltr { direction: ltr; unicode-bidi: isolate; }
  .help { position: fixed; left: 50%; bottom: 70px; transform: translateX(-50%); pointer-events: none; background: color-mix(in srgb, var(--bg) 92%, transparent); color: var(--tx2);
          padding: 7px 12px; border-radius: 10px; font-size: 12px; }
  `;

  root.innerHTML = `<style>${css}</style>
    <div class="box hover" hidden><div class="tag"></div></div>
    <div class="sels"></div>
    <div class="panel" hidden></div>
    <div class="settings" hidden></div>
    <div class="toasts"></div>
    <div class="help" hidden></div>
    <div class="dock"></div>`;
  const $ = (s) => root.querySelector(s);
  const hoverBox = $('.hover');
  const selsLayer = $('.sels');
  const panel = $('.panel');
  const dock = $('.dock');
  const toasts = $('.toasts');
  const help = $('.help');
  const settingsEl = $('.settings');
  const renderHelp = () => (help.textContent = t('Click any element to edit it · double-click text to rewrite it · Esc to exit'));
  renderHelp();

  function toast(msg, type = 'ok', ms = 2600) {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = tr(msg);
    toasts.appendChild(el);
    setTimeout(() => el.remove(), type === 'err' ? 6000 : ms);
  }

  // ---------------- dock ----------------
  function renderDock() {
    const aiLabel = state.info?.aiLabel || '';
    dock.innerHTML = `
      <button class="main ${state.on ? 'on' : ''}" data-a="toggle" title="${t('Toggle edit mode (Alt+T)')}"><span class="dot"></span>Tactile <kbd>Alt T</kbd></button>
      <button data-a="settings" title="${t('Settings (language, API key, model)')}">⚙</button>
      ${state.connError ? `<button data-a="conn" style="color:#fca5a5" title="${esc(tr(state.connError))}">${t('⚠ Not connected')}</button>` : ''}
      ${state.on ? `<span class="sep"></span>
      <button data-a="undo" ${state.canUndo ? '' : 'disabled'} title="${t('Undo (Ctrl/Cmd+Z)')}">${t('↶ Undo')}</button>
      <button data-a="redo" ${state.canRedo ? '' : 'disabled'} title="${t('Redo (Ctrl/Cmd+Shift+Z)')}">↷</button>
      ${aiLabel ? `<span class="sep"></span><span style="padding:0 8px;color:#8a84a3" title="${t('AI edits run through {x}', { x: aiLabel })}">✦ ${aiLabel}</span>` : ''}` : ''}`;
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
      <h3>${t('✦ Settings')}</h3>
      <label class="field"><span>${t('Theme')}</span><select data-s="theme">
        ${['dark', 'light', 'auto'].map((v) => `<option value="${v}" ${look.theme === v ? 'selected' : ''}>${t({ dark: 'Dark', light: 'Light', auto: 'Same as system' }[v])}</option>`).join('')}
      </select></label>
      <div class="field"><span>${t('Accent color')}</span><div class="swatches">
        ${ACCENTS.map((c) => `<button data-accent="${c}" class="${look.accent === c ? 'active' : ''}" style="background:${c}" title="${c}"></button>`).join('')}
        <input type="color" data-s="accent" value="${look.accent}" title="${t('Custom color')}">
      </div></div>
      <label class="field"><span>${t('Language')}</span><select data-s="lang">
        <option value="en" ${LANG === 'en' ? 'selected' : ''}>English</option>
        <option value="ar" ${LANG === 'ar' ? 'selected' : ''}>العربية</option>
      </select></label>
      <p>${note ? esc(tr(note)) + '<br>' : ''}${t('Paste an API key from any AI provider: {list}. The provider and the best model are detected automatically. The key is saved only on this computer ({path}), never in your project.', {
        list: '<span dir="ltr">OpenAI, Gemini, Claude, Groq, OpenRouter, Grok, DeepSeek, Mistral</span>',
        path: '<code dir="ltr">~/.tactile/config.json</code>',
      })}</p>
      <div class="status ${cfg.provider || cfg.ai === 'claude-code' ? '' : 'none'}">${
        cfg.provider
          ? t('Connected: {x}', { x: `<span dir="ltr">${esc(cfg.provider)}${cfg.model ? ' · ' + esc(cfg.model) : ''}${cfg.hasKey ? ' · ' + esc(cfg.keyHint) : ''}</span>` }) + (cfg.fromEnv ? ' ' + t('(from an environment variable)') : '')
          : cfg.ai === 'claude-code'
            ? t('No key saved. Using Claude Code instead.')
            : t('No key saved yet.')
      }</div>
      <label class="field"><span>${cfg.hasKey ? t('Replace key') : t('API key')}</span><input type="password" dir="ltr" data-s="key" placeholder="sk-…  /  AIza…  /  gsk_…" autocomplete="off" spellcheck="false"></label>
      <label class="field"><span>${t('Server address (only for a local or self-hosted AI)')}</span><input type="text" dir="ltr" data-s="base" value="${esc(cfg.baseURL || '')}" placeholder="http://localhost:11434/v1" autocomplete="off" spellcheck="false"></label>
      <div class="btns">
        <button class="btn primary" data-s="save">${t('Save')}</button>
        ${cfg.hasKey ? `<button class="btn danger" data-s="remove">${t('Remove key')}</button>` : ''}
      </div>`;
    settingsEl.hidden = false;
    help.hidden = true;
    settingsEl.querySelector('[data-s="key"]').focus();
  }
  async function saveSettings(body) {
    const btn = settingsEl.querySelector('[data-s="save"]');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span class="spin"></span> ${t('Checking…')}`;
    }
    try {
      const res = await api('/api/settings', body);
      toast(res.message);
      state.info = { ...state.info, ai: res.ai, aiLabel: res.aiLabel };
      renderDock();
      settingsEl.hidden = true;
    } catch (e) {
      toast(e.message, 'err');
      if (btn) {
        btn.disabled = false;
        btn.textContent = t('Save');
      }
    }
  }
  settingsEl.addEventListener('click', (e) => {
    const a = e.target.closest('[data-s]')?.dataset.s;
    if (a === 'close') settingsEl.hidden = true;
    if (a === 'save') {
      const key = settingsEl.querySelector('[data-s="key"]').value.trim();
      const baseURL = settingsEl.querySelector('[data-s="base"]').value.trim();
      if (!key && !baseURL) return settingsEl.querySelector('[data-s="key"]').focus();
      saveSettings({ apiKey: key, baseURL });
    }
    if (a === 'remove') saveSettings({ clearKey: true });
  });
  function setLook(next) {
    Object.assign(look, next);
    localStorage.setItem('tactile:theme', look.theme);
    localStorage.setItem('tactile:accent', look.accent);
    applyDir();
    settingsEl.querySelectorAll('[data-accent]').forEach((b) => b.classList.toggle('active', b.dataset.accent === look.accent));
  }
  settingsEl.addEventListener('input', (e) => {
    if (e.target.dataset.s === 'accent') setLook({ accent: e.target.value });
  });
  settingsEl.addEventListener('click', (e) => {
    const c = e.target.closest('[data-accent]')?.dataset.accent;
    if (c) setLook({ accent: c });
  });
  settingsEl.addEventListener('change', (e) => {
    if (e.target.dataset.s === 'theme') return setLook({ theme: e.target.value });
    if (e.target.dataset.s !== 'lang') return;
    LANG = e.target.value;
    localStorage.setItem(LANG_KEY, LANG);
    applyDir();
    renderHelp();
    renderDock();
    if (state.sel) renderPanel();
    openSettings();
    toast('Language changed');
  });
  settingsEl.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && (e.target.dataset.s === 'key' || e.target.dataset.s === 'base')) settingsEl.querySelector('[data-s="save"]').click();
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
      fontSize: isIcon(el) ? Math.round(el.getBoundingClientRect().width) : parseFloat(cs.fontSize),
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
    return `<div class="row"><label>${label}</label><div class="color"><input type="color" data-k="${key}"><input type="text" dir="ltr" data-k="${key}" data-color placeholder="${t('none')}">
      <button data-clear="${key}" title="${t('Remove')}">✕</button></div></div>`;
  }

  function renderPanel() {
    const s = state.sel;
    if (!s) return;
    const el = s.el;
    const p = parseLoc(s.loc);
    const count = instances(s.loc).length;
    const tag = tagName(el);
    const attrs = ATTRS[tag] || [];
    const textable = el.textContent.trim().length > 0 && el.textContent.length < 2000;
    const vscode = state.info ? `vscode://file/${state.info.root.replace(/\\/g, '/')}/${p.file}:${p.line}:${p.col + 1}` : '#';
    panel.innerHTML = `
      <div class="head">
        <div class="t">&lt;${esc(tag)}&gt; ${count > 1 ? `<span class="pill" title="${t('Rendered {n} times from the same line, e.g. in a list. Edits apply to all.', { n: count })}">×${count}</span>` : ''}</div>
        <a dir="ltr" href="${esc(vscode)}" title="${t('Open in VS Code')}">${esc(p.file)}:${p.line}</a>
        <button class="x" data-a="close" title="${t('Deselect (Esc)')}">✕</button>
      </div>
      ${textable ? `<div class="sec"><h4>${t('Text')}</h4><textarea data-text rows="2"></textarea>
        <div class="hint">${t('Enter to apply · or double-click the text on the page')}</div></div>` : ''}
      <div class="sec"><h4>${t('Typography')}</h4>
        ${numField('fontSize', t('Size'))}
        <div class="row"><label>${t('Weight')}</label><select data-k="fontWeight">
          ${[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => `<option value="${w}">${w} ${({ 100: 'Thin', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 900: 'Black' })[w] || ''}</option>`).join('')}
        </select></div>
        <div class="row"><label>${t('Align')}</label><div class="seg" data-seg="textAlign">
          ${['left', 'center', 'right', 'justify'].map((a) => `<button data-v="${a}" title="${a}">${{ left: '⇤', center: '↔', right: '⇥', justify: '☰' }[a]}</button>`).join('')}
        </div></div>
        ${colorField('color', t('Color'))}
      </div>
      <div class="sec"><h4>${t('Box')}</h4>
        ${colorField('backgroundColor', t('Fill'))}
        ${numField('padding', t('Padding'))}
        ${numField('margin', t('Margin'))}
        ${numField('borderRadius', t('Radius'))}
        ${numField('opacity', t('Opacity'), '%', 5)}
        <div class="grid2">${numField('width', 'W').replace('<label>W</label>', '<label style="width:16px">W</label>')}${numField('height', 'H').replace('<label>H</label>', '<label style="width:16px">H</label>')}</div>
      </div>
      ${attrs.length ? `<div class="sec"><h4>${t('Attributes')}</h4>${attrs.map((a) => `<div class="row"><label>${a}</label><input type="text" data-attr="${a}"></div>`).join('')}</div>` : ''}
      <div class="sec"><h4>${t('Element')}</h4><div class="actions">
        <button class="btn" data-a="parent" title="${t('Select parent (↑ arrow)')}">${t('Parent')}</button>
        <button class="btn" data-a="up" title="${t('Move up (Alt+↑)')}">${t('↑ Move')}</button>
        <button class="btn" data-a="down" title="${t('Move down (Alt+↓)')}">${t('↓ Move')}</button>
        <button class="btn" data-a="duplicate" title="${t('Duplicate (Ctrl/Cmd+D)')}">${t('Duplicate')}</button>
        <button class="btn danger" data-a="delete" title="${t('Delete (Del)')}" style="grid-column: span 2">${t('Delete')}</button>
      </div></div>
      <div class="sec"><h4>${t('✦ Ask AI')}</h4>
        <textarea data-ai rows="2" placeholder="${t('e.g. make this a gradient card with a soft shadow')}"></textarea>
        <div class="ai-row"><button class="btn primary" data-a="ai">${t('Apply with AI')}</button></div>
        <div class="hint">${t('Cmd/Ctrl+Enter to send. The AI edits {f} for you.', { f: `<span dir="ltr">${esc(shortFile(p.file))}</span>` })}</div>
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
      if (inp.type === 'number' && v === '') inp.placeholder = t('mixed');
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
  const isIcon = (el) => el && (el.tagName.toLowerCase() === 'svg' || (el.tagName.toLowerCase() === 'img' && /\.svg(\?|$)/.test(el.getAttribute('src') || '')));
  function queueStyle(key, raw) {
    const s = state.sel;
    if (!s) return;
    // Icons have no font size: "Size" scales them (width and height together).
    if (key === 'fontSize' && isIcon(s.el)) {
      queueStyle('width', raw);
      queueStyle('height', raw);
      return;
    }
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
    btn.innerHTML = `<span class="spin"></span> ${t('AI is editing…')}`;
    const vals = readProps(s.el);
    const dom = { tag: tagName(s.el), text: s.el.textContent.trim().slice(0, 200), computed: vals, html: s.el.outerHTML.replace(/ data-tactile="[^"]*"/g, '').slice(0, 1500) };
    const res = await run('Done', () =>
      api('/api/ai', { loc: s.loc, prompt, dom, lang: LANG }).catch((e) => {
        if (/Tactile settings/.test(e.message)) openSettings('The AI needs an API key first.');
        throw e;
      }),
    );
    if (btn.isConnected) {
      btn.disabled = false;
      btn.textContent = t('Apply with AI');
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
    if (!isTextOnly(el)) {
      // Mixed content: edit it in the panel, so the page's own DOM is left to the framework.
      const ta = panel.querySelector('[data-text]');
      if (ta) {
        ta.focus();
        ta.select();
      }
      return;
    }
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
      if (info.version !== VERSION) {
        state.connError = `An older Tactile server (v${info.version}) is still running. Stop all Node processes (Windows: taskkill /F /IM node.exe), then start the dev server again.`;
        toast(state.connError, 'err');
      }
      renderDock();
      if (state.sel) renderPanel();
    })
    .catch((e) => {
      state.connError = /fetch/i.test(e.message) ? 'Cannot reach the Tactile server (port 7331)' : e.message;
      renderDock();
      toast(`Tactile: ${state.connError}`, 'err');
    });
})();
