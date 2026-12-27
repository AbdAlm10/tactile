/* Tactile in-page editor. Plain JS, no dependencies, isolated in a shadow root. */
(() => {
  if (window.__tactileLoaded || window.name === 'tactile-audit') return; // the page check opens hidden copies of the page
  window.__tactileLoaded = true;

  const script = document.querySelector('script[data-tactile-token]');
  if (!script) return console.warn('[tactile] overlay script tag not found');
  const TOKEN = script.getAttribute('data-tactile-token');
  const API = new URL(script.src).origin;
  const ATTR = 'data-tactile';
  const LS_KEY = 'tactile:on';
  const VERSION = '0.7.0'; // kept equal to package.json by a test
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
    'Line height': 'ارتفاع السطر',
    'Letter spacing': 'تباعد الحروف',
    'Spacing': 'المسافات',
    'Border': 'الحدود',
    'Width': 'السماكة',
    'Style': 'النمط',
    'None': 'بلا',
    'Solid': 'متصل',
    'Dashed': 'متقطع',
    'Dotted': 'منقّط',
    'Appearance': 'المظهر',
    'Shadow': 'الظل',
    'Drag to reorder': 'اسحب لتغيير الترتيب',
    'Panel sections': 'أقسام لوحة التعديل',
    'Reset panel layout': 'إعادة ترتيب اللوحة الافتراضي',
    'Numbered notes: mark places on the page, write a change next to each number, send them all to the AI (Alt+N)': 'الترقيم: ضع أرقاماً على أماكن في الصفحة، اكتب التعديل بجانب كل رقم، وأرسلها كلها للذكاء الاصطناعي (Alt+N)',
    'Notes': 'ترقيم',
    'What should change here?': 'ما التعديل المطلوب هنا؟',
    'Click places on the page to number them, write the change next to each number, then send them all to the AI together.': 'اضغط على أماكن في الصفحة لترقيمها، اكتب التعديل بجانب كل رقم، ثم أرسلها كلها للذكاء الاصطناعي دفعة واحدة.',
    'Close (Esc)': 'إغلاق (Esc)',
    'No numbers yet. Click anything on the page.': 'لا توجد أرقام بعد. اضغط على أي شيء في الصفحة.',
    'Send a screenshot with the numbers too': 'أرسل لقطة شاشة مع الأرقام أيضاً',
    'Send to AI': 'إرسال للذكاء الاصطناعي',
    'Copy as text': 'نسخ كنص',
    'Clear all': 'مسح الكل',
    'Write a change next to at least one number.': 'اكتب تعديلاً بجانب رقم واحد على الأقل.',
    'No screenshot (it was not allowed). Sending the details only.': 'لم يتم التقاط الشاشة (لم يُسمح). سيتم إرسال التفاصيل فقط.',
    'Copied': 'تم النسخ',
    'Could not copy': 'تعذّر النسخ',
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
    'Screen size to edit': 'مقاس الشاشة المراد تعديله',
    'State to edit': 'الحالة المراد تعديلها',
    'All screens': 'كل الشاشات',
    'Normal': 'عادي',
    'Hover': 'عند المرور',
    'Focus': 'عند التركيز',
    'Pressed': 'عند الضغط',
    'Dark mode': 'الوضع الداكن',
    'Style edits apply to {x} only.': 'تعديلات التنسيق تطبَّق على {x} فقط.',
    'This window is narrower than {n}px, so you will not see the change until you widen it.': 'النافذة أضيق من {n} بكسل، فلن ترى التعديل حتى توسّعها.',
    'You will see the change when the element is in this state.': 'سترى التعديل عندما يكون العنصر في هذه الحالة.',
    'Project color': 'لون من المشروع',
    'Decrease': 'إنقاص',
    'Increase': 'زيادة',
    'Element properties': 'خصائص العنصر',
    'The page reloaded while a fix was being measured, so the fix was taken back.': 'أُعيد تحميل الصفحة أثناء قياس إصلاح، فتم التراجع عنه.',
    'Check': 'فحص',
    'Page check': 'فحص الصفحة',
    'Check this page on phone, tablet and desktop, and fix what is wrong': 'افحص الصفحة على الجوال والتابلت والكمبيوتر وأصلح الأخطاء',
    'Checking on phone, tablet and desktop…': 'جارٍ الفحص على الجوال والتابلت والكمبيوتر…',
    'Trying a fix and measuring it…': 'جارٍ تجربة حل وقياسه…',
    'Nothing found. This page looks fine at {w}px.': 'لا توجد مشاكل. الصفحة سليمة على {w} بكسل.',
    '{n} found': 'عدد المشاكل: {n}',
    'Fix': 'إصلاح',
    'Fix all': 'إصلاح الكل',
    'Fix with AI': 'إصلاح بالذكاء الاصطناعي',
    'Check again': 'إعادة الفحص',
    'Show': 'إظهار',
    'needs {x}': 'المطلوب {x}',
    'Fixed and measured again: {n}': 'تم إصلاحه وقياسه من جديد: {n}',
    'Not fixed: {n}. Nothing was changed for these.': 'لم يُصلَح: {n}. لم يتغيّر شيء بسببها.',
    'No safe fix found. {n} tried, none passed the check.': 'لم أجد حلاً آمناً. جُرّب {n} ولم ينجح أي منها.',
    'Every fix is measured on all three sizes and kept only if it works and breaks nothing else.': 'كل إصلاح يُقاس على المقاسات الثلاثة، ولا يبقى إلا إذا نجح ولم يخرّب شيئاً آخر.',
    'A matter of taste. Nothing is changed for you.': 'مسألة ذوق، ولن يتغيّر شيء تلقائياً.',
    'The page scrolls sideways': 'الصفحة تتحرك بالعرض',
    'Text sticks out of its box': 'النص يخرج من صندوقه',
    'Text is cut off': 'النص مقصوص',
    'Text is squeezed into a narrow column': 'النص محشور في عمود ضيق',
    'Image does not load': 'الصورة لا تظهر',
    'Image is stretched': 'الصورة ممطوطة',
    'Too small to tap': 'أصغر من أن يُضغط بسهولة',
    'Text is too small': 'النص صغير جداً',
    'Lines are too close together': 'الأسطر متقاربة جداً',
    'Lines are too long to read comfortably': 'الأسطر أطول من أن تُقرأ براحة',
    'Texts in one row do not line up': 'نصوص الصف الواحد غير متحاذية',
    'Text is hard to read on its background': 'النص صعب القراءة على خلفيته',
    'Letter spacing breaks joined Arabic letters': 'تباعد الحروف يفكّك الحروف العربية المتصلة',
    'Arabic text runs left to right': 'النص العربي اتجاهه من اليسار إلى اليمين',
    'One item differs from its neighbours': 'عنصر مختلف عن العناصر المجاورة',
    'Spacing is off the scale': 'مسافة خارج السلّم المعتمد',
    'Purple-blue gradient, a very common template look': 'تدرّج بنفسجي/أزرق: شكل قوالب شائع جداً',
    'Gradient text, a very common template look': 'نص بتدرّج لوني: شكل قوالب شائع جداً',
    'Emoji used as icons': 'رموز إيموجي بدل الأيقونات',
    'Row of identical icon + title + text cards': 'صف بطاقات متطابقة (أيقونة + عنوان + نص)',
    'Another edit was made during the check, so the check stopped. Your edit was kept.': 'حصل تعديل آخر أثناء الفحص فتوقف الفحص. تعديلك محفوظ.',
    'The page took too long to load for checking.': 'تأخرت الصفحة بالتحميل أثناء الفحص.',
    'This page does not allow being shown in a frame, so it cannot be checked here. Try "npx tactile audit".': 'هذه الصفحة تمنع عرضها داخل إطار، فلا يمكن فحصها هنا. جرّب "npx tactile audit".',
    'Page editor toolbar': 'شريط محرر الصفحة',
    'Unknown screen size or state.': 'مقاس شاشة أو حالة غير معروفة.',
    'Screen-size and hover styles need Tailwind CSS in this project. Ask AI instead.': 'تنسيقات الشاشات والحالات تحتاج Tailwind CSS في هذا المشروع. اطلب من الذكاء الاصطناعي بدلاً من ذلك.',
    'This style is computed in code. Ask AI to change it for one screen size.': 'هذا التنسيق محسوب بالكود. اطلب من الذكاء الاصطناعي تعديله لمقاس واحد.',
    'This property can only be changed for all screen sizes.': 'هذه الخاصية تُعدَّل لكل الشاشات فقط.',
    'The classes of this element are computed in code. Ask AI to change it.': 'أصناف هذا العنصر محسوبة بالكود. اطلب من الذكاء الاصطناعي تعديله.',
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
    [/^Saved, but (.+): sets this at the current window size\. Pick it at the top of the panel to change what you see\.$/, 'تم الحفظ، لكن $1: هو الذي يحدّد هذا في مقاس النافذة الحالي. اختره من أعلى اللوحة لتغيير ما تراه.'],
    [/^Deleted <(.+)>$/, 'تم حذف <$1>'],
    [/^(.+) updated$/, 'تم تحديث $1'],
    [/^Undid: (\w+) in (.+)$/, 'تم التراجع عن تعديل في $2'],
    [/^Redid: (\w+) in (.+)$/, 'تمت إعادة التعديل في $2'],
    [/^(Undid|Redid): AI: (\d+) notes$/, (m, a, n) => (a === 'Undid' ? 'تم التراجع عن' : 'تمت إعادة') + ` تعديلات الذكاء الاصطناعي (${n} أرقام)`],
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
    mode: 'edit', // or 'notes'
    screen: '', // '' = every screen size, or a breakpoint name: md
    pseudo: '', // '' = normal, or hover / focus / active / dark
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
    host.setAttribute('dir', LANG === 'ar' ? 'rtl' : 'ltr');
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
  [hidden] { display: none !important; }
  input[type=number] { direction: ltr; }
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
  .panel { position: fixed; top: 12px; right: 12px; width: 304px; max-height: calc(100vh - 24px); overflow: auto; pointer-events: auto;
           background: var(--bg); color: var(--tx); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 20px 50px rgba(0,0,0,.4); font-size: 12px; }
  .panel::-webkit-scrollbar { width: 8px; } .panel::-webkit-scrollbar-thumb { background: var(--line); border-radius: 8px; }
  .head { cursor: grab; user-select: none; padding: 12px 14px 10px; border-bottom: 1px solid var(--hov); position: sticky; top: 0; background: var(--bg); z-index: 1; }
  .head .t { padding-inline-end: 26px; font-size: 13px; font-weight: 700; color: var(--strong); display: flex; align-items: center; gap: 6px; }
  .head .t .pill { font-size: 10px; font-weight: 600; background: var(--hov); color: var(--tx3); padding: 1px 6px; border-radius: 99px; }
  .head a { color: var(--ac2); text-decoration: none; font-size: 11px; }
  .head a:hover { text-decoration: underline; }
  .x { all: unset; position: absolute; inset-inline-end: 10px; top: 10px; cursor: pointer; color: var(--tx4); font-size: 16px; padding: 2px 6px; border-radius: 6px; }
  .x:hover { background: var(--hov); color: var(--strong); }
  .scope { display: flex; gap: 6px; margin-top: 8px; }
  .scope select { padding: 4px 6px; font-size: 11px; } .scope select.set { border-color: var(--ac); color: var(--strong); }
  .scope-hint { margin-top: 6px; font-size: 11px; line-height: 1.4; color: var(--warn-tx); }
  .brand { display: flex; flex-wrap: wrap; gap: 4px; margin-block: -2px 8px; margin-inline: 78px 0; }
  .brand button { all: unset; cursor: pointer; width: 16px; height: 16px; border-radius: 4px; box-shadow: 0 0 0 1px var(--sw); }
  button:focus-visible, .sh:focus-visible, .brand button:focus-visible, .dock button:focus-visible, .btn:focus-visible, .x:focus-visible, .seg button:focus-visible, .num button:focus-visible { outline: 2px solid var(--ac2); outline-offset: 1px; }
  @media (prefers-reduced-motion: reduce) { .box, .toast, .chev { transition: none; animation: none; } }
  .sec { border-bottom: 1px solid var(--hov); }
  .sec:last-child { border-bottom: 0; }
  .sec.dragging { opacity: .5; }
  .sec.drop-before { box-shadow: inset 0 2px 0 var(--ac); } .sec.drop-after { box-shadow: inset 0 -2px 0 var(--ac); }
  .sh { display: flex; align-items: center; gap: 6px; padding: 9px 12px 9px 8px; padding-inline: 8px 12px; cursor: pointer; user-select: none; }
  .sh:hover { background: color-mix(in srgb, var(--hov) 60%, transparent); }
  .sh h4 { flex: 1; margin: 0; font-size: 10.5px; letter-spacing: .07em; text-transform: uppercase; color: var(--tx3); font-weight: 700; }
  .grip { cursor: grab; color: var(--tx5); font-size: 11px; letter-spacing: -2px; padding: 0 4px; opacity: .6; }
  .sh:hover .grip { opacity: 1; }
  .chev { color: var(--tx5); font-size: 10px; transition: transform .15s; }
  .sec.collapsed .chev { transform: rotate(-90deg); }
  :host([dir=rtl]) .sec.collapsed .chev { transform: rotate(90deg); }
  .sb { padding: 2px 14px 12px; }
  .sec.collapsed .sb { display: none; }
  .row { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
  .row:last-child { margin-bottom: 0; }
  .row label { width: 72px; color: var(--tx3); flex: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  label[data-scrub] { cursor: ew-resize; }
  .sub { font-size: 10.5px; color: var(--tx5); margin: 8px 0 4px; }
  .minis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
  .mini { display: flex; align-items: center; background: var(--field); border: 1px solid var(--line); border-radius: 6px; overflow: hidden; }
  .mini:focus-within { border-color: var(--ac); }
  .mini i { font-style: normal; color: var(--tx5); font-size: 10px; padding-inline-start: 5px; }
  .mini input { border: 0 !important; background: transparent !important; padding: 5px 3px !important; text-align: center; min-width: 0; }
  .mini input::-webkit-inner-spin-button { display: none; }
  .bm { direction: ltr; position: relative; border: 1px dashed var(--sw); border-radius: 8px; padding: 22px 34px; margin-top: 4px; background: color-mix(in srgb, var(--warn-tx) 6%, transparent); }
  .bm .lbl { position: absolute; top: 3px; left: 6px; font-size: 9.5px; color: var(--tx5); text-transform: uppercase; letter-spacing: .06em; }
  .bm .in { position: relative; border: 1px solid var(--sw); border-radius: 6px; padding: 22px 34px; background: color-mix(in srgb, var(--ok-tx) 7%, transparent); }
  .bm .core { height: 18px; border-radius: 4px; background: color-mix(in srgb, var(--ac) 18%, transparent); border: 1px solid color-mix(in srgb, var(--ac) 35%, transparent); }
  .bm input[type=number] { position: absolute; width: 36px; padding: 2px 0 !important; text-align: center; font-size: 11px !important; background: transparent !important; border: 1px solid transparent !important; border-radius: 4px !important; }
  .bm input:hover { border-color: var(--line) !important; } .bm input:focus { border-color: var(--ac) !important; background: var(--field) !important; }
  .bm input::-webkit-inner-spin-button { display: none; }
  .bm .t { top: 2px; left: 50%; transform: translateX(-50%); } .bm .b { bottom: 2px; left: 50%; transform: translateX(-50%); }
  .bm .l { left: 0; top: 50%; transform: translateY(-50%); } .bm .r { right: 0; top: 50%; transform: translateY(-50%); }
  .layout-list { display: flex; flex-direction: column; gap: 4px; max-height: 160px; overflow: auto; }
  .layout-list label { display: flex; align-items: center; gap: 8px; color: var(--tx2); cursor: pointer; }
  .settings { max-height: calc(100vh - 100px); overflow: auto; }
  .dock button.active { background: color-mix(in srgb, var(--ac) 22%, transparent); color: var(--strong); }
  .badge { min-width: 16px; height: 16px; padding: 0 4px; border-radius: 99px; background: var(--ac); color: #fff; font-size: 10px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; }
  .pins { position: fixed; inset: 0; pointer-events: none; }
  .pin { position: fixed; width: 24px; height: 24px; margin: -12px 0 0 -12px; border-radius: 50% 50% 50% 4px; background: var(--ac); color: #fff; font: 700 12px/24px ui-sans-serif, system-ui, sans-serif;
         text-align: center; box-shadow: 0 0 0 2px #fff, 0 4px 12px rgba(0,0,0,.35); pointer-events: auto; cursor: pointer; transform: rotate(0); direction: ltr; }
  .pin.focus { box-shadow: 0 0 0 2px #fff, 0 0 0 5px color-mix(in srgb, var(--ac) 45%, transparent), 0 4px 12px rgba(0,0,0,.35); }
  .checks { width: 380px !important; }
  .checks ul { list-style: none; margin: 0 0 10px; padding: 0; }
  .checks li { display: flex; gap: 8px; align-items: flex-start; padding: 8px 0; border-top: 1px solid var(--hov); }
  .checks li > i { flex: none; width: 8px; height: 8px; margin-top: 5px; border-radius: 50%; background: #64748b; }
  .checks li > i.error { background: #ef4444; } .checks li > i.warn { background: #f59e0b; } .checks li > i.fixed { background: #22c55e; }
  .checks li > div { flex: 1; min-width: 0; line-height: 1.45; color: var(--tx); }
  .checks li small { display: block; font-size: 11px; color: var(--tx4); overflow-wrap: anywhere; }
  .checks li .btn { flex: none; }
  .notes { position: fixed; bottom: 70px; inset-inline-end: 16px; width: 320px; max-height: calc(100vh - 100px); display: flex; flex-direction: column; pointer-events: auto;
           background: var(--bg); color: var(--tx); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 20px 50px rgba(0,0,0,.4); font-size: 12px; }
  .notes .nh { padding: 12px 14px 8px; position: relative; }
  .notes .nh h3 { margin: 0; font-size: 13px; color: var(--strong); }
  .notes .nh p { margin: 4px 0 0; color: var(--tx4); line-height: 1.4; }
  .notes .list { overflow: auto; padding: 0 14px; display: flex; flex-direction: column; gap: 8px; }
  .note { display: grid; grid-template-columns: 24px 1fr auto; gap: 8px; align-items: start; }
  .note .num { all: unset; width: 22px; height: 22px; border-radius: 50%; background: var(--ac); color: #fff; font-weight: 700; font-size: 11px; display: flex; align-items: center; justify-content: center; margin-top: 2px; cursor: pointer; }
  .note .where { font-size: 10.5px; color: var(--tx5); margin-bottom: 3px; direction: ltr; text-align: start; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .note textarea { min-height: 40px; }
  .note .rm { all: unset; cursor: pointer; color: var(--tx5); padding: 2px 4px; border-radius: 5px; } .note .rm:hover { color: var(--danger); background: var(--danger-bg); }
  .notes .nf { padding: 10px 14px 12px; border-top: 1px solid var(--hov); margin-top: 10px; display: flex; flex-direction: column; gap: 8px; }
  .notes .nf .chk { display: flex; align-items: center; gap: 6px; color: var(--tx3); cursor: pointer; }
  .notes .nf .row2 { display: flex; gap: 6px; } .notes .nf .row2 .btn { flex: 1; }
  .empty { color: var(--tx5); padding: 8px 0 2px; line-height: 1.5; }
  :host(.capturing) .panel, :host(.capturing) .notes, :host(.capturing) .dock, :host(.capturing) .toasts, :host(.capturing) .settings, :host(.capturing) .checks, :host(.capturing) .help, :host(.capturing) .box { display: none !important; }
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
    <div class="pins"></div>
    <div class="notes" hidden></div>
    <div class="panel" role="region" hidden></div>
    <div class="settings" role="dialog" hidden></div>
    <div class="settings checks" role="dialog" hidden></div>
    <div class="toasts" role="status" aria-live="polite"></div>
    <div class="help" hidden></div>
    <div class="dock" role="toolbar"></div>`;
  const $ = (s) => root.querySelector(s);
  const hoverBox = $('.hover');
  const selsLayer = $('.sels');
  const panel = $('.panel');
  const dock = $('.dock');
  const toasts = $('.toasts');
  const help = $('.help');
  const settingsEl = $('.settings');
  /** Names icon-only controls for screen readers and exposes pressed/expanded state. Runs after each render. */
  function a11y(box) {
    box.querySelectorAll('button[title]:not([aria-label]), input[title]:not([aria-label])').forEach((n) => n.setAttribute('aria-label', n.title));
    box.querySelectorAll('.row').forEach((row) => {
      const name = row.querySelector('label')?.textContent.trim();
      row.querySelectorAll('input, select, .seg').forEach((n) => n.getAttribute('aria-label') || n.setAttribute('aria-label', name));
      row.querySelectorAll('[data-step]').forEach((b) => b.setAttribute('aria-label', `${t(b.dataset.step.startsWith('-') ? 'Decrease' : 'Increase')} ${name}`));
    });
    box.querySelectorAll('.seg').forEach((g) => g.setAttribute('role', 'group'));
    box.querySelectorAll('.sh').forEach((h) => {
      h.setAttribute('role', 'button');
      h.tabIndex = 0;
      h.setAttribute('aria-expanded', String(!h.parentElement.classList.contains('collapsed')));
    });
  }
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
      <button data-a="notes" class="${state.mode === 'notes' ? 'active' : ''}" title="${t('Numbered notes: mark places on the page, write a change next to each number, send them all to the AI (Alt+N)')}">① ${t('Notes')}${notes.length ? ` <span class="badge">${notes.length}</span>` : ''}</button>
      <button data-a="check" title="${t('Check this page on phone, tablet and desktop, and fix what is wrong')}">◎ ${t('Check')}</button>
      <button data-a="undo" ${state.canUndo ? '' : 'disabled'} title="${t('Undo (Ctrl/Cmd+Z)')}">${t('↶ Undo')}</button>
      <button data-a="redo" ${state.canRedo ? '' : 'disabled'} title="${t('Redo (Ctrl/Cmd+Shift+Z)')}">↷</button>
      ${aiLabel ? `<span class="sep"></span><span style="padding:0 8px;color:#8a84a3" title="${t('AI edits run through {x}', { x: aiLabel })}">✦ ${aiLabel}</span>` : ''}` : ''}`;
    dock.setAttribute('aria-label', t('Page editor toolbar'));
    dock.querySelector('[data-a="toggle"]').setAttribute('aria-pressed', String(state.on));
    a11y(dock);
  }
  dock.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'toggle') setOn(!state.on);
    if (a === 'notes') setMode(state.mode === 'notes' ? 'edit' : 'notes');
    if (a === 'check') checksEl.hidden ? openChecks() : closeChecks();
    if (a === 'undo') undo();
    if (a === 'redo') redo();
    if (a === 'conn') toast(`${state.connError} — run "npx tactile doctor" in your project folder for details.`, 'err');
    if (a === 'settings') settingsEl.hidden ? openSettings() : (settingsEl.hidden = true);
  });

  // ---------------- page check ----------------
  const checksEl = $('.checks');
  const checks = { session: null, issues: [], results: new Map(), busy: '' };
  function loadAudit() {
    return window.__tactileAudit ? Promise.resolve() : new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = API + '/audit.js';
      s.onload = () => (s.remove(), resolve());
      s.onerror = () => reject(new Error('Cannot reach the Tactile server (port 7331)'));
      document.head.append(s);
    });
  }
  async function openChecks() {
    settingsEl.hidden = true;
    help.hidden = true;
    checksEl.hidden = false;
    checks.results.clear();
    await withChecks('Checking on phone, tablet and desktop…', async () => {
      await loadAudit();
      checks.session ||= new window.__tactileAudit.Session({ api });
      checks.issues = await (checks.session.views ? checks.session.refresh() : checks.session.run());
    });
  }
  function closeChecks() {
    checksEl.hidden = true;
    if (checks.busy) return; // finishes the fix it is measuring, then cleans up in withChecks
    checks.session?.close();
    checks.session = null;
  }
  async function withChecks(label, fn) {
    if (checks.busy) return;
    checks.busy = label;
    renderChecks();
    try {
      await flushStyle();
      await fn();
    } catch (e) {
      toast(e.message, 'err');
    }
    checks.busy = '';
    if (checksEl.hidden) closeChecks();
    else renderChecks();
  }
  const fixChecks = (only, ai) => withChecks('Trying a fix and measuring it…', async () => {
    await checks.session.refresh();
    const results = await checks.session.fixAll({ only, ai });
    for (const r of results) checks.results.set(r.id, r);
    checks.issues = checks.session.issues;
    const fixed = results.filter((r) => r.status === 'fixed').length;
    if (fixed) toast(t('Fixed and measured again: {n}', { n: fixed }));
    if (results.length > fixed) toast(t('Not fixed: {n}. Nothing was changed for these.', { n: results.length - fixed }), 'err');
  });
  function renderChecks() {
    checksEl.setAttribute('aria-label', t('Page check'));
    checksEl.setAttribute('aria-busy', String(Boolean(checks.busy)));
    const off = checks.busy ? 'disabled' : '';
    const place = (loc) => `<span dir="ltr">${esc((loc || '').replace(/:\d+$/, ''))}</span>`;
    const row = (i) => {
      const r = checks.results.get(i.id);
      const failed = r && r.status === 'open';
      const button = i.level === 'advice' || !i.loc ? '' : failed ? (state.info?.ai ? `<button class="btn" data-c="ai" data-id="${esc(i.id)}" ${off}>${t('Fix with AI')}</button>` : '') : `<button class="btn" data-c="fix" data-id="${esc(i.id)}" ${off}>${t('Fix')}</button>`;
      return `<li><i class="${i.level}"></i><div>${t(i.title)}${i.value ? ` <b dir="ltr">${esc(i.value)}</b>` : ''}${i.need ? ` (${t('needs {x}', { x: esc(i.need) })})` : ''}
        <small>${place(i.loc)} · <span dir="ltr">${i.widths.join(', ')}px</span>${i.text ? ` · “${esc(i.text.slice(0, 40))}”` : ''}</small>
        ${failed ? `<small>${t('No safe fix found. {n} tried, none passed the check.', { n: r.tried.length })}${r.hint ? `<br>${esc(r.hint)}` : ''}</small>` : ''}${i.level === 'advice' ? `<small>${t('A matter of taste. Nothing is changed for you.')}</small>` : ''}</div>
        ${i.loc ? `<button class="btn" data-c="show" data-loc="${esc(i.loc)}">${t('Show')}</button>` : ''}${button}</li>`;
    };
    const fixed = [...checks.results.values()].filter((r) => r.status === 'fixed');
    const scroll = checksEl.scrollTop;
    checksEl.innerHTML = `
      <button class="x" data-c="close" title="${t('Close (Esc)')}">✕</button>
      <h3>◎ ${t('Page check')}</h3>
      <p>${checks.busy ? `<span class="spin"></span> ${t(checks.busy)}` : checks.issues.length ? t('{n} found', { n: checks.issues.length }) + '. ' + t('Every fix is measured on all three sizes and kept only if it works and breaks nothing else.') : t('Nothing found. This page looks fine at {w}px.', { w: `<span dir="ltr">${(window.__tactileAudit?.WIDTHS || []).join(', ')}</span>` })}</p>
      <ul>${fixed.map((r) => `<li><i class="fixed"></i><div>✓ ${t(window.__tactileAudit.RULES[r.rule].title)}<small>${place(r.loc)}</small></div></li>`).join('')}${checks.issues.map(row).join('')}</ul>
      <div class="btns">
        ${checks.issues.some((i) => i.level !== 'advice' && i.loc && !checks.results.has(i.id)) ? `<button class="btn primary" data-c="all" ${off}>${t('Fix all')}</button>` : ''}
        <button class="btn" data-c="again" ${off}>${t('Check again')}</button>
      </div>`;
    checksEl.scrollTop = scroll;
    a11y(checksEl);
  }
  checksEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    const { c, id, loc } = b.dataset;
    if (c === 'close') closeChecks();
    if (c === 'again') openChecks();
    if (c === 'all') fixChecks();
    if (c === 'fix') fixChecks([id]);
    if (c === 'ai') fixChecks([id], true);
    if (c === 'show') {
      const el = instances(loc)[0];
      if (!el) return;
      select(el);
      el.scrollIntoView({ block: 'center' });
    }
  });
  checksEl.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeChecks();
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
      <button class="x" data-s="close" title="${t('Close (Esc)')}">✕</button>
      <h3>${t('✦ Settings')}</h3>
      <label class="field"><span>${t('Theme')}</span><select data-s="theme">
        ${['dark', 'light', 'auto'].map((v) => `<option value="${v}" ${look.theme === v ? 'selected' : ''}>${t({ dark: 'Dark', light: 'Light', auto: 'Same as system' }[v])}</option>`).join('')}
      </select></label>
      <div class="field"><span>${t('Accent color')}</span><div class="swatches">
        ${ACCENTS.map((c) => `<button data-accent="${c}" class="${look.accent === c ? 'active' : ''}" style="background:${c}" title="${c}"></button>`).join('')}
        <input type="color" data-s="accent" value="${look.accent}" title="${t('Custom color')}">
      </div></div>
      <div class="field"><span>${t('Panel sections')}</span><div class="layout-list">
        ${layout.order.map((k) => `<label><input type="checkbox" data-layout="${k}" ${layout.hidden[k] ? '' : 'checked'}> ${t(SECTIONS[k].title)}</label>`).join('')}
      </div><button class="btn" data-s="reset-layout" style="margin-top:6px;width:100%">${t('Reset panel layout')}</button></div>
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
    settingsEl.setAttribute('aria-label', t('✦ Settings'));
    a11y(settingsEl);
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
    if (a === 'reset-layout') {
      Object.assign(layout, { order: [...DEFAULT_ORDER], collapsed: {}, hidden: {} });
      saveLayout();
      if (state.sel) renderPanel();
      openSettings();
    }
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
    if (e.target.dataset.layout) {
      layout.hidden[e.target.dataset.layout] = !e.target.checked;
      saveLayout();
      if (state.sel) renderPanel();
      return;
    }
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
      state.mode = 'edit';
      notesEl.hidden = true;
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
    drawPins();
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
  const SIDE = ['Top', 'Right', 'Bottom', 'Left'];
  const CORNER = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'];
  const SHADOWS = {
    none: 'none',
    sm: '0 1px 2px 0 rgb(0 0 0 / 0.08)',
    md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
    lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
    xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
  };

  function readProps(el) {
    const cs = getComputedStyle(el);
    const same = (vals) => (vals.every((x) => x === vals[0]) ? vals[0] : '');
    const r = el.getBoundingClientRect();
    const out = {
      fontSize: isIcon(el) ? Math.round(r.width) : parseFloat(cs.fontSize),
      fontWeight: String(Math.round(parseFloat(cs.fontWeight) / 100) * 100),
      lineHeight: cs.lineHeight === 'normal' ? '' : Math.round(parseFloat(cs.lineHeight) * 10) / 10,
      letterSpacing: cs.letterSpacing === 'normal' ? 0 : Math.round(parseFloat(cs.letterSpacing) * 10) / 10,
      textAlign: cs.textAlign === 'start' ? (cs.direction === 'rtl' ? 'right' : 'left') : cs.textAlign === 'end' ? (cs.direction === 'rtl' ? 'left' : 'right') : cs.textAlign,
      color: toHex(cs.color),
      backgroundColor: toHex(cs.backgroundColor),
      opacity: Math.round(parseFloat(cs.opacity) * 100),
      width: Math.round(r.width),
      height: Math.round(r.height),
      borderStyle: same(SIDE.map((x) => cs[`border${x}Style`])),
      borderColor: toHex(cs.borderTopColor),
      boxShadow: cs.boxShadow === 'none' ? 'none' : '',
    };
    for (const k of ['padding', 'margin']) {
      const v = SIDE.map((x) => Math.round(parseFloat(cs[k + x]) * 10) / 10);
      SIDE.forEach((x, i) => (out[k + x] = v[i]));
      out[k] = same(v);
    }
    const bw = SIDE.map((x) => Math.round(parseFloat(cs[`border${x}Width`]) * 10) / 10);
    SIDE.forEach((x, i) => (out[`border${x}Width`] = bw[i]));
    out.borderWidth = same(bw);
    const rad = CORNER.map((x) => Math.round(parseFloat(cs[`border${x}Radius`]) || 0));
    CORNER.forEach((x, i) => (out[`border${x}Radius`] = rad[i]));
    out.borderRadius = same(rad);
    return out;
  }

  const ATTRS = { a: ['href', 'target'], img: ['src', 'alt'], input: ['placeholder', 'type'], textarea: ['placeholder'], button: ['type'], iframe: ['src'], video: ['src'], source: ['src'], label: ['htmlFor'] };

  function numField(key, label, unit = 'px', step = 1) {
    return `<div class="row"><label data-scrub="${key}" title="${esc(label)}">${label}</label><div class="num"><button data-step="-${step}" data-k="${key}">−</button>
      <input type="number" data-k="${key}" data-unit="${unit}" step="${step}"><span>${unit}</span>
      <button data-step="${step}" data-k="${key}">+</button></div></div>`;
  }
  function colorField(key, label) {
    const brand = state.info?.theme?.colors || [];
    return `<div class="row"><label>${label}</label><div class="color"><input type="color" data-k="${key}"><input type="text" dir="ltr" data-k="${key}" data-color placeholder="${t('none')}">
      <button data-clear="${key}" title="${t('Remove')}">✕</button></div></div>${brand.length ? `<div class="brand">${brand.map((c) => `<button data-token="${key}" data-hex="${c.hex}" style="background:${c.hex}" title="${esc(t('Project color'))}: ${esc(c.name)}"></button>`).join('')}</div>` : ''}`;
  }
  const minis = (keys, marks) =>
    `<div class="minis" dir="ltr">${keys.map((k, i) => `<label class="mini" title="${esc(k)}"><i>${marks[i]}</i><input type="number" data-k="${k}"></label>`).join('')}</div>`;
  const seg = (key, opts) => `<div class="seg" data-seg="${key}">${opts.map(([v, label, title]) => `<button data-v="${esc(v)}" title="${esc(title || label)}">${label}</button>`).join('')}</div>`;

  // ---------------- panel sections (order and visibility are yours to change) ----------------
  const SECTIONS = {
    text: { title: 'Text', show: (el) => el.textContent.trim().length > 0 && el.textContent.length < 2000,
      body: () => `<textarea data-text rows="2" aria-label="${t('Text')}"></textarea><div class="hint">${t('Enter to apply · or double-click the text on the page')}</div>` },
    typography: { title: 'Typography', body: () => `
        ${numField('fontSize', t('Size'))}
        <div class="row"><label>${t('Weight')}</label><select data-k="fontWeight">
          ${[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => `<option value="${w}">${w} ${({ 100: 'Thin', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 900: 'Black' })[w] || ''}</option>`).join('')}
        </select></div>
        ${numField('lineHeight', t('Line height'))}
        ${numField('letterSpacing', t('Letter spacing'), 'px', 0.5)}
        <div class="row"><label>${t('Align')}</label>${seg('textAlign', [['left', '⇤'], ['center', '↔'], ['right', '⇥'], ['justify', '☰']])}</div>
        ${colorField('color', t('Color'))}` },
    spacing: { title: 'Spacing', body: () => `
        ${numField('padding', t('Padding'))}
        ${numField('margin', t('Margin'))}
        <div class="bm"><span class="lbl">${t('Margin')}</span>
          ${SIDE.map((x) => `<input type="number" class="${x[0].toLowerCase()}" data-k="margin${x}" title="${t('Margin')} ${x}">`).join('')}
          <div class="in"><span class="lbl">${t('Padding')}</span>
            ${SIDE.map((x) => `<input type="number" class="${x[0].toLowerCase()}" data-k="padding${x}" title="${t('Padding')} ${x}">`).join('')}
            <div class="core"></div>
          </div>
        </div>` },
    size: { title: 'Size', body: () => `<div class="grid2">${numField('width', 'W').replace('<label', '<label style="width:18px"')}${numField('height', 'H').replace('<label', '<label style="width:18px"')}</div>` },
    border: { title: 'Border', body: () => `
        ${numField('borderWidth', t('Width'))}
        ${minis(SIDE.map((x) => `border${x}Width`), ['↑', '→', '↓', '←'])}
        <div class="row" style="margin-top:6px"><label>${t('Style')}</label>${seg('borderStyle', [['none', '∅', t('None')], ['solid', '—', t('Solid')], ['dashed', '╌', t('Dashed')], ['dotted', '┈', t('Dotted')]])}</div>
        ${colorField('borderColor', t('Color'))}
        ${numField('borderRadius', t('Radius'))}
        ${minis(CORNER.map((x) => `border${x}Radius`), ['↖', '↗', '↘', '↙'])}` },
    appearance: { title: 'Appearance', body: () => `
        ${colorField('backgroundColor', t('Fill'))}
        ${numField('opacity', t('Opacity'), '%', 5)}
        <div class="row"><label>${t('Shadow')}</label>${seg('boxShadow', Object.keys(SHADOWS).map((k) => [SHADOWS[k], k === 'none' ? '∅' : k.toUpperCase(), k === 'none' ? t('None') : k.toUpperCase()]))}</div>` },
    attributes: { title: 'Attributes', show: (el) => (ATTRS[tagName(el)] || []).length > 0,
      body: (el) => ATTRS[tagName(el)].map((a) => `<div class="row"><label>${a}</label><input type="text" data-attr="${a}"></div>`).join('') },
    element: { title: 'Element', body: () => `<div class="actions">
        <button class="btn" data-a="parent" title="${t('Select parent (↑ arrow)')}">${t('Parent')}</button>
        <button class="btn" data-a="up" title="${t('Move up (Alt+↑)')}">${t('↑ Move')}</button>
        <button class="btn" data-a="down" title="${t('Move down (Alt+↓)')}">${t('↓ Move')}</button>
        <button class="btn" data-a="duplicate" title="${t('Duplicate (Ctrl/Cmd+D)')}">${t('Duplicate')}</button>
        <button class="btn danger" data-a="delete" title="${t('Delete (Del)')}" style="grid-column: span 2">${t('Delete')}</button>
      </div>` },
    ai: { title: '✦ Ask AI', body: (el, p) => `
        <textarea data-ai rows="2" placeholder="${t('e.g. make this a gradient card with a soft shadow')}"></textarea>
        <div class="ai-row"><button class="btn primary" data-a="ai">${t('Apply with AI')}</button></div>
        <div class="hint">${t('Cmd/Ctrl+Enter to send. The AI edits {f} for you.', { f: `<span dir="ltr">${esc(shortFile(p.file))}</span>` })}</div>` },
  };
  const DEFAULT_ORDER = Object.keys(SECTIONS);
  const layout = (() => {
    let l = {};
    try { l = JSON.parse(localStorage.getItem('tactile:layout') || '{}'); } catch {}
    const order = (l.order || []).filter((k) => SECTIONS[k]);
    for (const k of DEFAULT_ORDER) if (!order.includes(k)) order.splice(DEFAULT_ORDER.indexOf(k), 0, k);
    return { order, collapsed: l.collapsed || {}, hidden: l.hidden || {} };
  })();
  const saveLayout = () => localStorage.setItem('tactile:layout', JSON.stringify(layout));

  // ---------------- screen size and state being edited ----------------
  const PSEUDO = { hover: 'Hover', focus: 'Focus', active: 'Pressed', dark: 'Dark mode' };
  const breakpoints = () => Object.entries(state.info?.theme?.breakpoints || {}).sort((a, b) => a[1] - b[1]);
  const variant = () => [state.screen, state.pseudo].filter(Boolean).join(':');
  const minWidth = (name) => state.info?.theme?.breakpoints[name];
  /** Whether styles of a variant like "md" or "md:hover" show on screen right now (states count as not showing). */
  const showsNow = (v) => v.split(':').every((x) => (x === '' ? true : minWidth(x) !== undefined && matchMedia(`(min-width: ${minWidth(x)}px)`).matches));
  function scopeBar() {
    if (!state.info?.theme) return '';
    const opt = (v, label, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
    const v = variant();
    const hint = !v ? '' : state.screen && !showsNow(state.screen) ? t('This window is narrower than {n}px, so you will not see the change until you widen it.', { n: minWidth(state.screen) })
      : state.pseudo ? t('You will see the change when the element is in this state.') : t('Style edits apply to {x} only.', { x: `${state.screen} (≥ ${minWidth(state.screen)}px)` });
    return `<div class="scope">
        <select data-scope="screen" class="${state.screen ? 'set' : ''}" aria-label="${t('Screen size to edit')}" title="${t('Screen size to edit')}">${opt('', t('All screens'), state.screen)}${breakpoints().map(([n, px]) => opt(n, `${n} ≥ ${px}px`, state.screen)).join('')}</select>
        <select data-scope="pseudo" class="${state.pseudo ? 'set' : ''}" aria-label="${t('State to edit')}" title="${t('State to edit')}">${opt('', t('Normal'), state.pseudo)}${Object.entries(PSEUDO).map(([k, l]) => opt(k, t(l), state.pseudo)).join('')}</select>
      </div>${hint ? `<div class="scope-hint">${esc(hint)}</div>` : ''}`;
  }

  function renderPanel() {
    const s = state.sel;
    if (!s) return;
    const el = s.el;
    const p = parseLoc(s.loc);
    const count = instances(s.loc).length;
    const tag = tagName(el);
    const vscode = state.info ? `vscode://file/${state.info.root.replace(/\\/g, '/')}/${p.file}:${p.line}:${p.col + 1}` : '#';
    const scroll = panel.scrollTop;
    panel.innerHTML = `
      <div class="head">
        <div class="t">&lt;${esc(tag)}&gt; ${count > 1 ? `<span class="pill" title="${t('Rendered {n} times from the same line, e.g. in a list. Edits apply to all.', { n: count })}">×${count}</span>` : ''}</div>
        <a dir="ltr" href="${esc(vscode)}" title="${t('Open in VS Code')}">${esc(p.file)}:${p.line}</a>
        <button class="x" data-a="close" title="${t('Deselect (Esc)')}">✕</button>
        ${scopeBar()}
      </div>
      ${layout.order
        .filter((k) => !layout.hidden[k] && (!SECTIONS[k].show || SECTIONS[k].show(el)))
        .map((k) => `<div class="sec ${layout.collapsed[k] ? 'collapsed' : ''}" data-sec="${k}">
          <div class="sh" data-toggle="${k}"><span class="grip" data-grip="${k}" title="${t('Drag to reorder')}">⋮⋮</span><h4>${t(SECTIONS[k].title)}</h4><span class="chev">▾</span></div>
          <div class="sb">${SECTIONS[k].body(el, p)}</div></div>`)
        .join('')}`;
    panel.hidden = false;
    panel.scrollTop = scroll;
    panel.setAttribute('aria-label', t('Element properties'));
    a11y(panel);
    refreshPanelValues(true);
  }

  // Reorder sections by dragging their ⋮⋮ handle.
  panel.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('[data-grip]');
    if (!grip) return;
    e.preventDefault();
    e.stopPropagation();
    const sec = grip.closest('.sec');
    sec.classList.add('dragging');
    let target = null;
    let after = false;
    const move = (ev) => {
      const over = root.elementsFromPoint ? root.elementsFromPoint(ev.clientX, ev.clientY).map((n) => n.closest?.('.sec')).find(Boolean) : null;
      panel.querySelectorAll('.drop-before, .drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'));
      if (!over || over === sec) return (target = null);
      const r = over.getBoundingClientRect();
      after = ev.clientY > r.top + r.height / 2;
      target = over;
      over.classList.add(after ? 'drop-after' : 'drop-before');
    };
    const up = () => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', up, true);
      sec.classList.remove('dragging');
      panel.querySelectorAll('.drop-before, .drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'));
      if (!target) return;
      const from = sec.dataset.sec;
      const order = layout.order.filter((k) => k !== from);
      order.splice(order.indexOf(target.dataset.sec) + (after ? 1 : 0), 0, from);
      layout.order = order;
      saveLayout();
      renderPanel();
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
  });

  // Drag a field's label sideways to change its number (like design tools).
  panel.addEventListener('pointerdown', (e) => {
    const lbl = e.target.closest('label[data-scrub]');
    if (!lbl) return;
    const inp = panel.querySelector(`input[type=number][data-k="${lbl.dataset.scrub}"]`);
    if (!inp) return;
    e.preventDefault();
    const x0 = e.clientX;
    const v0 = Number(inp.value || 0);
    const step = Number(inp.step) || 1;
    const move = (ev) => {
      const v = Math.round((v0 + Math.round((ev.clientX - x0) / 3) * step) * 10) / 10;
      const min = /^margin|letterSpacing/.test(lbl.dataset.scrub) ? -999 : 0;
      if (String(Math.max(min, v)) === inp.value) return;
      inp.value = Math.max(min, v);
      queueStyle(lbl.dataset.scrub, inp.value);
    };
    const up = () => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', up, true);
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
  });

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
      seg.querySelectorAll('button').forEach((b) => {
        b.classList.toggle('active', b.dataset.v === vals[seg.dataset.seg]);
        b.setAttribute('aria-pressed', String(b.dataset.v === vals[seg.dataset.seg]));
      });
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
  const CSS_PROP = new Proxy({}, { get: (_, k) => String(k).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()) });
  const UNITLESS = new Set(['fontWeight', 'textAlign', 'color', 'backgroundColor', 'borderColor', 'borderStyle', 'boxShadow', 'opacity']);

  function cssValue(key, raw) {
    if (raw === null || raw === '') return null;
    if (key === 'opacity') return String(Math.max(0, Math.min(100, Number(raw))) / 100);
    if (UNITLESS.has(key)) return String(raw);
    return `${Number(raw)}px`;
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
    // A border width shows nothing while the style is "none": make it solid.
    if (/^border(Top|Right|Bottom|Left)?Width$/.test(key) && Number(raw) > 0 && getComputedStyle(s.el).borderTopStyle === 'none' && !pendingStyle?.props.borderStyle) {
      queueStyle('borderStyle', 'solid');
    }
    const value = cssValue(key, raw);
    const v = variant();
    if (showsNow(v)) preview(s.loc, key, value);
    if (!pendingStyle || pendingStyle.loc !== s.loc || pendingStyle.variant !== v) {
      flushStyle();
      pendingStyle = { loc: s.loc, variant: v, props: {} };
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
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const res = await api('/api/edit', { op: 'style', loc: job.loc, props: job.props, variant: job.variant, rem });
      // md:p-8 beats the p-6 that was just written: say so instead of looking broken.
      const winner = (res.overrides || []).filter((v) => showsNow(v) && (!job.variant || minWidth(v) > (minWidth(job.variant) || 0))).pop();
      if (winner && showsNow(job.variant)) toast(`Saved, but ${winner}: sets this at the current window size. Pick it at the top of the panel to change what you see.`, 'err');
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
    if (state.mode === 'notes') {
      if (e.type === 'click') {
        const el = findTagged(t);
        if (el) addNote(el, e.clientX, e.clientY);
      }
      return;
    }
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
    if (e.altKey && e.code === 'KeyN' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      setMode(state.mode === 'notes' ? 'edit' : 'notes');
      return;
    }
    if (!state.on) return;
    if (state.mode === 'notes' && e.key === 'Escape' && !isEditingInput(e)) {
      e.preventDefault();
      setMode('edit');
      return;
    }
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

  // ---------------- numbered notes ----------------
  const notesEl = $('.notes');
  const pinsLayer = $('.pins');
  let notes = [];
  try { notes = JSON.parse(sessionStorage.getItem('tactile:notes') || '[]'); } catch {}
  let focusNote = null;
  const saveNotes = () => sessionStorage.setItem('tactile:notes', JSON.stringify(notes));
  const noteEl = (n) => instances(n.loc)[n.index] || instances(n.loc)[0];

  function setMode(mode) {
    if (mode === 'notes' && !state.on) setOn(true);
    state.mode = mode;
    if (mode === 'notes') select(null);
    help.hidden = true;
    renderNotes();
    renderDock();
    draw();
  }

  function addNote(el, x, y) {
    const r = el.getBoundingClientRect();
    const loc = locOf(el);
    const n = { id: Date.now() + Math.random(), n: notes.reduce((m, x) => Math.max(m, x.n), 0) + 1, loc, index: Math.max(0, instances(loc).indexOf(el)),
      rx: r.width ? (x - r.left) / r.width : 0.5, ry: r.height ? (y - r.top) / r.height : 0.5, text: '' };
    notes.push(n);
    saveNotes();
    focusNote = n.id;
    renderNotes();
    renderDock();
    notesEl.querySelector(`textarea[data-note="${n.id}"]`)?.focus();
  }

  function renderNotes() {
    notesEl.hidden = state.mode !== 'notes';
    if (notesEl.hidden) return;
    const list = notes.map((n) => {
      const p = parseLoc(n.loc);
      const el = noteEl(n);
      return `<div class="note">
        <button class="num" data-focus="${n.id}">${n.n}</button>
        <div><div class="where">${el ? '&lt;' + esc(tagName(el)) + '&gt; ' : ''}${p ? esc(shortFile(p.file)) + ':' + p.line : ''}</div>
          <textarea rows="2" data-note="${n.id}" placeholder="${t('What should change here?')}">${esc(n.text)}</textarea></div>
        <button class="rm" data-rm="${n.id}" title="${t('Remove')}">✕</button></div>`;
    }).join('');
    notesEl.innerHTML = `
      <div class="nh"><h3>① ${t('Notes')}</h3><p>${t('Click places on the page to number them, write the change next to each number, then send them all to the AI together.')}</p>
        <button class="x" data-n="close" title="${t('Close (Esc)')}">✕</button></div>
      <div class="list">${list || `<div class="empty">${t('No numbers yet. Click anything on the page.')}</div>`}</div>
      <div class="nf">
        <label class="chk"><input type="checkbox" data-n="shot" ${localStorage.getItem('tactile:shot') === '0' ? '' : 'checked'}> ${t('Send a screenshot with the numbers too')}</label>
        <div class="row2"><button class="btn primary" data-n="send" ${notes.length ? '' : 'disabled'}>✦ ${t('Send to AI')}</button></div>
        <div class="row2"><button class="btn" data-n="copy" ${notes.length ? '' : 'disabled'}>${t('Copy as text')}</button><button class="btn danger" data-n="clear" ${notes.length ? '' : 'disabled'}>${t('Clear all')}</button></div>
      </div>`;
  }

  function drawPins() {
    const show = state.on && notes.length && (state.mode === 'notes' || true);
    while (pinsLayer.children.length < notes.length) {
      const d = document.createElement('div');
      d.className = 'pin';
      pinsLayer.appendChild(d);
    }
    [...pinsLayer.children].forEach((d, i) => {
      const n = notes[i];
      const el = show && n ? noteEl(n) : null;
      d.hidden = !el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      d.textContent = n.n;
      d.dataset.id = n.id;
      d.classList.toggle('focus', focusNote === n.id);
      d.style.left = r.left + n.rx * r.width + 'px';
      d.style.top = r.top + n.ry * r.height + 'px';
    });
  }

  function describe(el) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      tag: tagName(el),
      text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 200),
      classes: (el.getAttribute('class') || '').slice(0, 300),
      box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height), viewport: `${innerWidth}x${innerHeight}` },
      style: { fontSize: cs.fontSize, fontWeight: cs.fontWeight, color: cs.color, background: cs.backgroundColor, padding: cs.padding, margin: cs.margin, border: cs.border, borderRadius: cs.borderRadius, display: cs.display },
      html: el.outerHTML.replace(/ data-tactile="[^"]*"/g, '').slice(0, 800),
    };
  }

  // Asks the browser for a picture of this tab (the user picks/approves it), with the numbers on it.
  async function captureTab() {
    let stream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'browser' }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' });
    } catch {
      return null;
    }
    host.classList.add('capturing');
    try {
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await new Promise((r) => setTimeout(r, 450));
      const scale = Math.min(1, 1600 / video.videoWidth);
      const c = document.createElement('canvas');
      c.width = Math.round(video.videoWidth * scale);
      c.height = Math.round(video.videoHeight * scale);
      c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.82);
    } finally {
      stream.getTracks().forEach((tr) => tr.stop());
      host.classList.remove('capturing');
    }
  }

  function notesText() {
    return notes
      .filter((n) => n.text.trim())
      .map((n) => {
        const el = noteEl(n);
        const p = parseLoc(n.loc);
        return `${n.n}. ${n.text.trim()}\n   → ${el ? `<${tagName(el)}> "${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 60)}"` : ''} (${p ? `${p.file}:${p.line}` : n.loc})`;
      })
      .join('\n');
  }

  async function sendNotes() {
    const ready = notes.filter((n) => n.text.trim());
    if (!ready.length) return toast('Write a change next to at least one number.', 'err');
    const btn = notesEl.querySelector('[data-n="send"]');
    const wantShot = notesEl.querySelector('[data-n="shot"]')?.checked;
    let image = null;
    if (wantShot) {
      image = await captureTab();
      if (!image) toast('No screenshot (it was not allowed). Sending the details only.', 'err');
    }
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span class="spin"></span> ${t('AI is editing…')}`;
    }
    const payload = ready.map((n) => {
      const el = noteEl(n);
      return { n: n.n, loc: n.loc, note: n.text.trim(), dom: el ? { ...describe(el), marker: { x: Math.round(n.rx * 100) + '%', y: Math.round(n.ry * 100) + '%' } } : null };
    });
    const res = await run('Done', () =>
      api('/api/ai-notes', { notes: payload, image, lang: LANG }).catch((e) => {
        if (/Tactile settings/.test(e.message)) openSettings('The AI needs an API key first.');
        throw e;
      }),
    );
    if (res) {
      notes = notes.filter((n) => !ready.includes(n));
      saveNotes();
    }
    renderNotes();
    renderDock();
  }

  notesEl.addEventListener('input', (e) => {
    const id = e.target.dataset.note;
    if (!id) return;
    const n = notes.find((x) => String(x.id) === id);
    if (n) {
      n.text = e.target.value;
      saveNotes();
    }
  });
  notesEl.addEventListener('focusin', (e) => {
    if (e.target.dataset.note) focusNote = Number(e.target.dataset.note);
  });
  notesEl.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) sendNotes();
    if (e.key === 'Escape') e.target.blur?.();
  });
  notesEl.addEventListener('change', (e) => {
    if (e.target.dataset.n === 'shot') localStorage.setItem('tactile:shot', e.target.checked ? '1' : '0');
  });
  notesEl.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.rm) {
      notes = notes.filter((n) => String(n.id) !== b.dataset.rm);
      saveNotes();
      renderNotes();
      renderDock();
    } else if (b.dataset.focus) {
      focusNote = Number(b.dataset.focus);
      const n = notes.find((x) => x.id === focusNote);
      noteEl(n)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      notesEl.querySelector(`textarea[data-note="${b.dataset.focus}"]`)?.focus();
    } else if (b.dataset.n === 'close') setMode('edit');
    else if (b.dataset.n === 'send') sendNotes();
    else if (b.dataset.n === 'clear') {
      notes = [];
      saveNotes();
      renderNotes();
      renderDock();
    } else if (b.dataset.n === 'copy') {
      try {
        await navigator.clipboard.writeText(notesText());
        toast('Copied');
      } catch {
        toast('Could not copy', 'err');
      }
    }
  });
  pinsLayer.addEventListener('click', (e) => {
    const pin = e.target.closest('.pin');
    if (!pin) return;
    if (state.mode !== 'notes') setMode('notes');
    focusNote = Number(pin.dataset.id);
    notesEl.querySelector(`textarea[data-note="${pin.dataset.id}"]`)?.focus();
  });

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
    const tog = e.target.closest('[data-toggle]');
    if (tog && !e.target.closest('[data-grip]')) {
      const k = tog.dataset.toggle;
      layout.collapsed[k] = !layout.collapsed[k];
      saveLayout();
      tog.parentElement.classList.toggle('collapsed', layout.collapsed[k]);
      tog.setAttribute('aria-expanded', String(!layout.collapsed[k]));
      return;
    }
    const b = e.target.closest('button');
    if (!b) return;
    const s = state.sel;
    if (b.dataset.step && s) {
      const inp = panel.querySelector(`input[type=number][data-k="${b.dataset.k}"]`);
      const cur = Number(inp.value || 0);
      inp.value = Math.round(Math.max(/^margin|letterSpacing/.test(b.dataset.k) ? -999 : 0, cur + Number(b.dataset.step)) * 10) / 10;
      queueStyle(b.dataset.k, inp.value);
      return;
    }
    if (b.dataset.token) {
      queueStyle(b.dataset.token, b.dataset.hex);
      panel.querySelectorAll(`[data-k="${b.dataset.token}"]`).forEach((inp) => (inp.value = b.dataset.hex));
      return;
    }
    if (b.dataset.clear) {
      queueStyle(b.dataset.clear, null);
      return;
    }
    if (b.parentElement?.dataset.seg) {
      queueStyle(b.parentElement.dataset.seg, b.dataset.v);
      b.parentElement.querySelectorAll('button').forEach((x) => {
        x.classList.toggle('active', x === b);
        x.setAttribute('aria-pressed', String(x === b));
      });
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
    if (t.dataset.scope) {
      flushStyle();
      state[t.dataset.scope] = t.value;
      renderPanel();
      panel.querySelector(`[data-scope="${t.dataset.scope}"]`).focus();
      return;
    }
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
    if (t.dataset.toggle && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      t.click();
    } else if (t.dataset.text !== undefined && e.key === 'Enter' && !e.shiftKey) {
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
      // The page went away while a fix was being measured: nobody knows if it works, so it goes back.
      const pending = sessionStorage.getItem('tactile:trial');
      if (pending) {
        sessionStorage.removeItem('tactile:trial');
        api('/api/undo', { discard: pending }).then(() => toast('The page reloaded while a fix was being measured, so the fix was taken back.', 'err'), () => {});
      }
    })
    .catch((e) => {
      state.connError = /fetch/i.test(e.message) ? 'Cannot reach the Tactile server (port 7331)' : e.message;
      renderDock();
      toast(`Tactile: ${state.connError}`, 'err');
    });
})();
