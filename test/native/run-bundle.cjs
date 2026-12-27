// Runs a real Android/iOS Metro bundle in Node: React Native's own JS and its Fabric renderer, on top of
// a minimal in-memory replacement for the native side (views, touches). No emulator needed.
const vm = require('node:vm');

module.exports = function runBundle(code, { bundleUrl, os }) {
  const g = globalThis;
  g.window = g;
  g.global = g;
  g.RN$Bridgeless = true;
  g.process = { env: {} }; // Node's own process.env rejects what Expo's bundle does to it
  g.nativeRuntimeScheduler = undefined;
  g.nativeLoggingHook = () => {};
  g.nativePerformanceNow = () => performance.now();
  const callable = {};
  g.RN$registerCallableModule = (name, factory) => (callable[name] = factory);
  const roots = new Map();
  let onEvent;
  const node = (tag, viewName, props, handle, children = []) => ({ tag, viewName, props, handle, children });
  const find = (n, tag) => (n.tag === tag ? n : n.children.map((c) => find(c, tag)).find(Boolean));
  const current = (n) => [...roots.values()].flat().map((r) => find(r, n.tag)).find(Boolean) || n;
  const ui = {
    createNode: (tag, name, root, props, handle) => node(tag, name, { ...props }, handle),
    cloneNode: (n) => node(n.tag, n.viewName, n.props, n.handle, n.children),
    cloneNodeWithNewChildren: (n, kids) => node(n.tag, n.viewName, n.props, n.handle, kids || []),
    cloneNodeWithNewProps: (n, p) => node(n.tag, n.viewName, { ...n.props, ...p }, n.handle, n.children),
    cloneNodeWithNewChildrenAndProps: (n, a, b) => (Array.isArray(a) ? node(n.tag, n.viewName, { ...n.props, ...b }, n.handle, a) : node(n.tag, n.viewName, { ...n.props, ...a }, n.handle, [])),
    createChildSet: () => [],
    appendChild: (p, c) => (p.children.push(c), p),
    appendChildToSet: (set, c) => set.push(c),
    completeRoot: (root, set) => roots.set(root, set),
    registerEventHandler: (fn) => (onEvent = fn),
    measure: (n, cb) => cb(0, 0, 100, 40, 10, 20),
    measureInWindow: (n, cb) => cb(10, 20, 100, 40),
    getBoundingClientRect: () => [10, 20, 100, 40],
    // The test decides which view is "under the finger", as long as it is inside the inspected view.
    findNodeAtPoint: (n, x, y, cb) => {
      const inside = (m) => (ui.under(m) ? m : null);
      const walk = (m) => m.children.map(walk).find(Boolean) || inside(m);
      const hit = walk(current(n));
      cb(hit ? hit.handle : null);
    },
    under: () => false,
    unstable_DefaultEventPriority: 16, unstable_DiscreteEventPriority: 1, unstable_ContinuousEventPriority: 4, unstable_IdleEventPriority: 5, unstable_getCurrentEventPriority: () => 16,
  };
  g.nativeFabricUIManager = new Proxy(ui, { get: (o, k) => o[k] ?? (() => undefined) });
  const screen = { width: 400, height: 800, scale: 2, fontScale: 1, densityDpi: 320 };
  const constants = {
    SourceCode: { scriptURL: bundleUrl },
    PlatformConstants: { isTesting: true, reactNativeVersion: { major: 0, minor: 88, patch: 2 }, Version: 34, osVersion: '18', systemName: 'iOS', interfaceIdiom: 'phone', forceTouchAvailable: false, Model: 'test', Release: '14', Serial: '', Fingerprint: '', uiMode: 'normal', Brand: '', Manufacturer: '' },
    DeviceInfo: { Dimensions: { window: screen, screen, windowPhysicalPixels: screen, screenPhysicalPixels: screen } },
    SettingsManager: { settings: {} },
    I18nManager: { isRTL: false, doLeftAndRightSwapInRTL: true, localeIdentifier: 'en_US' },
    StatusBarManager: { HEIGHT: 24, DEFAULT_BACKGROUND_COLOR: 0 },
  };
  const modules = new Map();
  const nodeQueue = g.queueMicrotask;
  const methods = { NativeMicrotasksCxx: { queueMicrotask: (fn) => nodeQueue(fn) } };
  const nativeModule = (name) => {
    if (!modules.has(name)) modules.set(name, new Proxy({ ...methods[name] }, { get: (o, k) => (k === 'getConstants' ? () => constants[name] || {} : k === 'then' ? undefined : (o[k] ??= () => undefined)), has: () => true }));
    return modules.get(name);
  };
  // Optional native modules are absent, as on a device without them.
  g.__turboModuleProxy = (name) => (/^(Expo|EX|Exponent|NativeUnimodulesProxy|RedBox|LogBox|DevLoadingView|NativeReactNativeFeatureFlags|NativeIntersection|NativeMutation|NativeAnimated|ReactDevTools|FuseboxReactDevTools)/.test(name) ? null : nativeModule(name));
  g.nativeModuleProxy = new Proxy({}, { get: (_, name) => (typeof name === 'string' ? g.__turboModuleProxy(name) : undefined) });
  class EventEmitter { addListener() { return { remove() {} }; } removeListener() {} removeAllListeners() {} emit() {} listenerCount() { return 0; } }
  class SharedObject extends EventEmitter { release() {} }
  const expoModule = new Proxy(new EventEmitter(), { get: (o, k) => (k === 'then' ? undefined : o[k] ?? (() => undefined)) });
  g.expo = { EventEmitter, SharedObject, SharedRef: class extends SharedObject {}, NativeModule: class extends EventEmitter {}, modules: { ExpoAsset: expoModule, ExpoFontLoader: expoModule, ExponentConstants: { manifest: '{}' } }, uuidv4: () => '', uuidv5: () => '', getViewConfig: () => null };
  g.__nativeComponentRegistry__hasComponent = () => true;
  const nodeFetch = g.fetch;
  vm.runInThisContext(code, { filename: `${os}.bundle` });
  g.fetch = nodeFetch;

  const all = () => {
    const out = [];
    const visit = (n) => (out.push(n), n.children.forEach(visit));
    [...roots.values()].flat().forEach(visit);
    return out;
  };
  const text = (n) => (n.viewName === 'RCTRawText' ? n.props.text : n.children.map(text).join(''));
  const touch = async (n) => {
    const nativeEvent = () => {
      const one = { identifier: 1, pageX: 20, pageY: 30, locationX: 20, locationY: 30, timestamp: Date.now(), target: n.tag };
      return { ...one, touches: [one], changedTouches: [one] };
    };
    onEvent(n.handle, 'topTouchStart', nativeEvent());
    await new Promise((r) => setTimeout(r, 160));
    onEvent(n.handle, 'topTouchEnd', { ...nativeEvent(), touches: [] });
    await new Promise((r) => setTimeout(r, 60));
  };
  const start = (name) => callable.AppRegistry().runApplication(name, { rootTag: 11, initialProps: {} });
  return { start, ui, all, text, touch, event: (n, name, e) => onEvent(n.handle, name, { target: n.tag, ...e }) };
};
