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

module.exports = {
  ...upstream,
  async transform(args) {
    const { filename, src, options } = args;
    if (options && options.dev && options.platform === 'web' && !/node_modules/.test(filename)) {
      const [{ transform }, token] = await load();
      const root = process.env.TACTILE_ROOT || options.projectRoot || process.cwd();
      const abs = path.resolve(options.projectRoot || root, filename);
      const out = transform(src, abs, root);
      if (out) {
        const port = Number(process.env.TACTILE_PORT) || token.DEFAULT_PORT;
        return upstream.transform({ ...args, src: out.code + loaderSnippet(token.overlayUrl(port), token.getToken(root)) });
      }
    }
    return upstream.transform(args);
  },
};
