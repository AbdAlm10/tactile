// Metro babel transformer: tags components for Tactile, then hands off to the
// project's normal transformer (Expo's or React Native's).
const path = require('node:path');

const upstream = require(process.env.TACTILE_UPSTREAM_TRANSFORMER);

let mods = null;
async function load() {
  if (!mods) mods = Promise.all([import('./transform.js'), import('./token.js')]);
  return mods;
}

// Added at the end of tagged files (so line numbers stay put). Runs only in a
// browser, loads the editor once.
function loaderSnippet(src, token) {
  return `\n;if (typeof document !== 'undefined' && !document.querySelector('script[data-tactile-token]')) { var __t = document.createElement('script'); __t.src = ${JSON.stringify(src)}; __t.async = true; __t.setAttribute('data-tactile-token', ${JSON.stringify(token)}); document.head.appendChild(__t); }\n`;
}

// Added to the end of react-native's own entry file for Android and iOS: by then its exports are ready, and
// the app has not been started yet, so the overlay can wrap its root.
function nativeSnippet(token) {
  return `\n;if (__DEV__) { try { require(${JSON.stringify(path.join(__dirname, 'native.js'))}).install({ token: ${JSON.stringify(token)} }); } catch (e) { console.warn('[tactile] ' + e.message); } }\n`;
}
const RN_ENTRY = /[\\/]node_modules[\\/]react-native[\\/]index\.js$/;

module.exports = {
  ...upstream,
  async transform(args) {
    const { filename, src, options } = args;
    const native = options && (options.platform === 'android' || options.platform === 'ios');
    if (!options || !options.dev || !(native || options.platform === 'web')) return upstream.transform(args);
    const root = process.env.TACTILE_ROOT || options.projectRoot || process.cwd();
    const abs = path.resolve(options.projectRoot || root, filename);
    if (native && RN_ENTRY.test(abs)) {
      const [, token] = await load();
      return upstream.transform({ ...args, src: src + nativeSnippet(token.getToken(root)) });
    }
    if (!/node_modules/.test(filename) && !abs.startsWith(__dirname + path.sep)) {
      const [{ transform }, token] = await load();
      const out = transform(src, abs, root);
      if (out && native) return upstream.transform({ ...args, src: out.code });
      if (out) {
        const port = Number(process.env.TACTILE_PORT) || token.DEFAULT_PORT;
        return upstream.transform({ ...args, src: out.code + loaderSnippet(token.overlayUrl(port), token.getToken(root)) });
      }
    }
    return upstream.transform(args);
  },
};
