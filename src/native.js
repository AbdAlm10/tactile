// The editor inside a React Native app (Android emulator, iOS simulator). Development only.
// Metro loads this file after react-native itself (see metro-transformer.cjs); it wraps the app's
// root with a small overlay: tap an element, change it, and the edit is written to your source.
// Finding the element under a touch works the same way as React Native's own Element Inspector.
import * as React from 'react';
import * as RN from 'react-native';

const h = React.createElement;
const { View, Text, TextInput, ScrollView, Pressable, StyleSheet } = RN;

// ---------------- language ----------------
let ar = false;
try { ar = /^ar/i.test(Intl.DateTimeFormat().resolvedOptions().locale); } catch {}
const AR = {
  Edit: 'تعديل', Done: 'إنهاء', 'Tap any element to edit it': 'اضغط على أي عنصر لتعديله', Text: 'النص', Size: 'حجم الخط', Color: 'اللون', Fill: 'الخلفية',
  Padding: 'الحشوة', Margin: 'الهامش', Radius: 'الانحناء', Width: 'العرض', Height: 'الارتفاع', Gap: 'التباعد', Opacity: 'الشفافية',
  Parent: 'الأب', Duplicate: 'تكرار', Delete: 'حذف', Undo: 'تراجع', Redo: 'إعادة', Apply: 'تطبيق', 'Ask AI to change this…': 'اطلب من الذكاء الاصطناعي تعديل هذا…',
  'This element is not in your code.': 'هذا العنصر ليس من كودك.', 'No editable parent': 'لا يوجد عنصر أب قابل للتعديل', Saved: 'تم الحفظ', 'Working…': 'جارٍ العمل…', 'Move up': 'تحريك للأعلى', 'Move down': 'تحريك للأسفل', Close: 'إغلاق', Increase: 'زيادة', Decrease: 'إنقاص',
};
const t = (s) => (ar && AR[s]) || s;

// ---------------- finding elements ----------------
const isHost = (fiber) => typeof fiber.type === 'string';

/**
 * React keeps two copies of each fiber and swaps them on every render. Returns the copy on screen now,
 * or null when the element is gone.
 */
export function currentFiber(fiber) {
  const path = [];
  for (let f = fiber; f; f = f.return) path.unshift(f);
  let cur = path[0]?.stateNode?.current || path[0];
  for (const want of path.slice(1)) {
    cur = cur.child;
    while (cur && cur !== want && cur !== want.alternate) cur = cur.sibling;
    if (!cur) return null;
  }
  return cur || null;
}
const propsOf = (fiber) => (currentFiber(fiber) || fiber).memoizedProps || {};
/** The native view a component renders. */
function hostOf(fiber) {
  for (let f = currentFiber(fiber); f; f = f.child) if (isHost(f)) return f;
  return null;
}

/** The fiber (React's internal node) behind a native view. */
export function fiberOf(instance) {
  return instance?.__internalInstanceHandle || instance?._internalFiberInstanceHandleDEV || instance?.__reactFiber || null;
}

/**
 * The nearest element, from this one upwards, that came from the project's source. Components count as
 * well as native views, because <Text> does not pass its tag on to the native side.
 */
export function taggedFrom(fiber, not) {
  for (let f = fiber; f; f = f.return) {
    const loc = f.memoizedProps?.dataSet?.tactile;
    if (loc && loc !== not) return { loc, fiber: f };
  }
  return null;
}

/** Calls back with { loc, fiber } for the element at a point inside `root`, or null. */
export function pickAt(root, x, y, done, hook = globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__) {
  let answered = false;
  for (const renderer of hook?.renderers?.values() || []) {
    const inspect = renderer?.rendererConfig?.getInspectorDataForViewAtPoint;
    if (!inspect) continue;
    inspect(root, x, y, (data) => {
      if (answered || !data?.hierarchy?.length) return;
      const hit = taggedFrom(fiberOf(data.closestPublicInstance) || data.closestInstance);
      answered = true;
      done(hit);
    });
  }
}

/** Calls back with (x, y, width, height, pageX, pageY). React Native creates a view's public instance only when a ref asks for it, so ask the renderer. */
function measureFiber(fiber, done) {
  const node = hostOf(fiber)?.stateNode;
  const fabric = globalThis.nativeFabricUIManager;
  if (node?.node && fabric?.measure) fabric.measure(node.node, done);
  else (node?.canonical?.publicInstance || node)?.measure?.(done);
}
const textOf = (fiber) => {
  const kids = [].concat(propsOf(fiber).children ?? []);
  return kids.length && kids.every((k) => typeof k === 'string' || typeof k === 'number') ? kids.join('') : null;
};

// ---------------- server ----------------
let config = { token: '', base: '' };
async function api(path, body) {
  let res;
  try {
    res = await fetch(`${config.base}/__tactile/api/${path}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-tactile-token': config.token }, body: body && JSON.stringify(body) });
  } catch {
    throw new Error('Cannot reach the dev server.');
  }
  const json = await res.json().catch(() => ({ error: `Tactile server error (${res.status})` }));
  if (!res.ok || json.error) throw new Error(json.error || String(res.status));
  return json;
}

// ---------------- panel ----------------
const NUMBERS = [['fontSize', 'Size', 1], ['padding', 'Padding', 2], ['margin', 'Margin', 2], ['gap', 'Gap', 2], ['borderRadius', 'Radius', 2], ['width', 'Width', 4], ['height', 'Height', 4]];
const COLORS = [['color', 'Color'], ['backgroundColor', 'Fill']];

/** Text field that sends its value when you finish typing. */
function Field({ label, value, onSubmit, ...rest }) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);
  const send = () => draft !== value && onSubmit(draft);
  return h(TextInput, { value: draft, onChangeText: setDraft, onBlur: send, onSubmitEditing: send, accessibilityLabel: label, style: s.input, placeholderTextColor: '#8a84a3', autoCapitalize: 'none', autoCorrect: false, returnKeyType: 'done', ...rest });
}
const Btn = ({ label, title, onPress, primary, danger, disabled }) =>
  h(Pressable, { onPress, disabled, accessibilityRole: 'button', accessibilityLabel: title || label, style: ({ pressed }) => [s.btn, primary && s.primary, (pressed || disabled) && { opacity: 0.5 }] }, h(Text, { style: [s.btnText, danger && { color: '#fca5a5' }] }, label));

function Panel({ sel, busy, run, onParent, onClose, atTop }) {
  const props = propsOf(sel.fiber);
  const style = StyleSheet.flatten(props.style) || {};
  const text = textOf(sel.fiber);
  const isText = text !== null || style.fontSize !== undefined;
  const [prompt, setPrompt] = React.useState('');
  const set = (key, value) => run('edit', { op: 'style', loc: sel.loc, props: { [key]: value } });
  const shown = NUMBERS.filter(([k]) => (k === 'fontSize' ? isText : k === 'gap' ? !isText : true));
  return h(View, { style: [s.panel, atTop ? { top: 40 } : { bottom: 0 }], accessibilityLabel: 'Tactile' },
    h(View, { style: s.row },
      h(Text, { style: s.title, numberOfLines: 1 }, sel.loc.replace(/:\d+$/, '')),
      h(Btn, { label: '✕', title: t('Close'), onPress: onClose })),
    h(ScrollView, { style: { maxHeight: 260 }, keyboardShouldPersistTaps: 'handled' },
      text !== null && h(View, { style: s.row }, h(Text, { style: s.label }, t('Text')),
        h(Field, { label: t('Text'), value: text, onSubmit: (value) => run('edit', { op: 'text', loc: sel.loc, value, oldText: text }) })),
      shown.map(([key, label, step]) => {
        const cur = typeof style[key] === 'number' ? style[key] : null;
        const bump = (d) => set(key, `${Math.max(key === 'margin' ? -999 : 0, (cur ?? (key === 'width' || key === 'height' ? Math.round(sel.frame?.[key] || 0) : key === 'fontSize' ? 14 : 0)) + d)}px`);
        return h(View, { key, style: s.row }, h(Text, { style: s.label }, t(label)),
          h(Btn, { label: '−', title: `${t('Decrease')} ${t(label)}`, onPress: () => bump(-step), disabled: busy }),
          h(Field, { label: t(label), value: cur === null ? '' : String(cur), placeholder: '–', keyboardType: 'numbers-and-punctuation', onSubmit: (v) => (v.trim() === '' ? set(key, null) : Number.isFinite(Number(v)) && set(key, `${Number(v)}px`)) }),
          h(Btn, { label: '+', title: `${t('Increase')} ${t(label)}`, onPress: () => bump(step), disabled: busy }));
      }),
      COLORS.filter(([k]) => k !== 'color' || isText).map(([key, label]) => h(View, { key, style: s.row }, h(Text, { style: s.label }, t(label)),
        h(View, { style: [s.swatch, { backgroundColor: style[key] || 'transparent' }] }),
        h(Field, { label: t(label), value: typeof style[key] === 'string' ? style[key] : '', placeholder: '#7c3aed', onSubmit: (v) => set(key, v.trim() || null) }))),
      h(View, { style: [s.row, { flexWrap: 'wrap' }] },
        h(Btn, { label: t('Parent'), onPress: onParent }),
        h(Btn, { label: '↑', title: t('Move up'), disabled: busy, onPress: () => run('edit', { op: 'move', loc: sel.loc, dir: 'up' }) }),
        h(Btn, { label: '↓', title: t('Move down'), disabled: busy, onPress: () => run('edit', { op: 'move', loc: sel.loc, dir: 'down' }) }),
        h(Btn, { label: t('Duplicate'), disabled: busy, onPress: () => run('edit', { op: 'duplicate', loc: sel.loc }) }),
        h(Btn, { label: t('Delete'), danger: true, disabled: busy, onPress: () => run('edit', { op: 'delete', loc: sel.loc }, onClose) })),
      h(View, { style: s.row },
        h(TextInput, { value: prompt, onChangeText: setPrompt, placeholder: t('Ask AI to change this…'), accessibilityLabel: t('Ask AI to change this…'), placeholderTextColor: '#8a84a3', style: s.input, multiline: true }),
        h(Btn, { label: '✦', title: t('Apply'), primary: true, disabled: busy || !prompt.trim(), onPress: () => run('ai', { loc: sel.loc, prompt, lang: ar ? 'ar' : 'en', dom: { platform: RN.Platform.OS, text, style } }, () => setPrompt('')) }))));
}

function Overlay({ appRef }) {
  const [on, setOn] = React.useState(false);
  const [sel, setSel] = React.useState(null);
  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [, redraw] = React.useReducer((n) => n + 1, 0);
  const origin = React.useRef({ x: 0, y: 0 });
  // The keyboard would cover a panel at the bottom, and with it the field being typed in.
  const [typing, setTyping] = React.useState(false);
  React.useEffect(() => {
    const subs = [RN.Keyboard.addListener('keyboardDidShow', () => setTyping(true)), RN.Keyboard.addListener('keyboardDidHide', () => setTyping(false))];
    return () => subs.forEach((x) => x.remove());
  }, []);

  const say = (msg) => setNote(msg);
  React.useEffect(() => {
    if (!note) return undefined;
    const timer = setTimeout(() => setNote(''), 4000);
    return () => clearTimeout(timer);
  }, [note]);
  React.useEffect(() => {
    RN.DevSettings?.addMenuItem?.('Tactile: edit', () => setOn((v) => !v));
  }, []);

  // Keep the outline on the element while the app scrolls or Fast Refresh applies an edit.
  const measure = React.useCallback((hit) => {
    measureFiber(hit.fiber, (x, y, width, height, px, py) => {
      const frame = { left: px - origin.current.x, top: py - origin.current.y, width, height };
      setSel((cur) => (cur && cur.fiber === hit.fiber && JSON.stringify(cur.frame) !== JSON.stringify(frame) ? { ...cur, frame } : cur));
    });
  }, []);
  React.useEffect(() => {
    if (!sel) return undefined;
    const timer = setInterval(() => {
      if (!currentFiber(sel.fiber)) return setSel(null); // left the screen
      measure(sel);
      return redraw();
    }, 400);
    return () => clearInterval(timer);
  }, [sel?.fiber, measure]);

  const select = (hit) => {
    if (!hit) return say(t('This element is not in your code.'));
    setSel({ ...hit, frame: null });
    measure(hit);
  };
  const touch = (e) => {
    const { locationX, locationY } = e.nativeEvent;
    appRef.current?.measure?.((x, y, w, height, px, py) => (origin.current = { x: px || 0, y: py || 0 }));
    pickAt(appRef.current, locationX, locationY, select);
  };
  const run = async (path, body, after) => {
    if (busy) return;
    setBusy(true);
    if (path === 'ai') say(t('Working…'));
    try {
      const res = await api(path, body);
      if (res.newLoc) setSel(null);
      say(res.message || t('Saved'));
      after?.();
    } catch (e) {
      say(e.message);
    } finally {
      setBusy(false);
    }
  };
  const parent = () => {
    const up = taggedFrom((currentFiber(sel.fiber) || sel.fiber).return, sel.loc);
    up ? select(up) : say(t('No editable parent'));
  };

  const screen = RN.Dimensions.get('window').height;
  const atTop = typing || Boolean(sel?.frame && sel.frame.top + sel.frame.height / 2 > screen / 2);
  return h(View, { style: StyleSheet.absoluteFill, pointerEvents: 'box-none' },
    on && h(View, { style: StyleSheet.absoluteFill, onStartShouldSetResponder: () => true, onResponderRelease: touch, testID: 'tactile-touch' }),
    on && sel?.frame && h(View, { pointerEvents: 'none', testID: 'tactile-outline', style: [s.outline, sel.frame] }),
    note ? h(View, { pointerEvents: 'none', style: s.toast, accessibilityLiveRegion: 'polite' }, h(Text, { style: s.btnText }, note)) : null,
    on && sel && h(Panel, { key: sel.loc, sel, busy, run, atTop, onParent: parent, onClose: () => setSel(null) }),
    !sel && h(View, { style: s.dock },
      h(Btn, { label: on ? t('Done') : `✦ ${t('Edit')}`, primary: true, onPress: () => { setOn(!on); if (!on) say(t('Tap any element to edit it')); } }),
      on && h(Btn, { label: '↶', title: t('Undo'), disabled: busy, onPress: () => run('undo', {}) }),
      on && h(Btn, { label: '↷', title: t('Redo'), disabled: busy, onPress: () => run('redo', {}) })));
}

/** Wraps the app: the app itself sits in its own view, so the overlay never picks its own buttons. */
export function TactileRoot({ children }) {
  const appRef = React.useRef(null);
  return h(View, { style: { flex: 1 } }, h(View, { ref: appRef, collapsable: false, style: { flex: 1 } }, children), h(Overlay, { appRef }));
}

export function install({ token }) {
  const url = RN.TurboModuleRegistry?.get?.('SourceCode')?.getConstants?.().scriptURL || RN.NativeModules?.SourceCode?.scriptURL || '';
  const base = /^https?:\/\/[^/]+/.exec(url)?.[0];
  if (!base) return; // running from a bundled file, not from the dev server
  config = { token, base };
  RN.AppRegistry.setWrapperComponentProvider(() => TactileRoot);
}

export const configure = (next) => (config = { ...config, ...next });

const s = StyleSheet.create({
  outline: { position: 'absolute', borderWidth: 2, borderColor: '#8b5cf6', borderRadius: 3 },
  panel: { position: 'absolute', left: 8, right: 8, margin: 8, padding: 10, borderRadius: 16, backgroundColor: '#17151f', gap: 6, elevation: 12 },
  dock: { position: 'absolute', bottom: 36, alignSelf: 'center', flexDirection: 'row', gap: 6, padding: 6, borderRadius: 99, backgroundColor: '#17151f', elevation: 12 },
  toast: { position: 'absolute', top: 56, alignSelf: 'center', maxWidth: '90%', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: '#17151f', elevation: 12, zIndex: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  title: { flex: 1, color: '#a78bfa', fontSize: 12, fontWeight: '600' },
  label: { width: 64, color: '#a49fbb', fontSize: 13 },
  input: { flex: 1, minHeight: 40, color: '#fff', backgroundColor: '#0f0e15', borderRadius: 10, paddingHorizontal: 10, fontSize: 14 },
  swatch: { width: 28, height: 28, borderRadius: 8, borderWidth: 1, borderColor: '#3b3850' },
  btn: { minHeight: 40, minWidth: 40, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#262333', alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: '#7c3aed' },
  btnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
