// React Native / Expo integration (Metro bundler). Dev-only.
//
//   // metro.config.js
//   const { getDefaultConfig } = require('expo/metro-config');
//   const { withTactile } = require('tactile-dev/metro');
//   module.exports = withTactile(getDefaultConfig(__dirname));
//
// Then open the web build (press "w" in Expo) and use Tactile there. Edits are
// written to your React Native source, so iOS/Android pick them up too.
const path = require('node:path');

function withTactile(config, options = {}) {
  if (process.env.NODE_ENV === 'production' || process.env.TACTILE === '0') return config;
  const root = config.projectRoot || process.cwd();
  const port = options.port || Number(process.env.TACTILE_PORT) || 7331;
  const upstream = (config.transformer && config.transformer.babelTransformerPath) || resolveDefaultTransformer(root);

  // Metro runs transforms in worker processes; they inherit these.
  process.env.TACTILE_UPSTREAM_TRANSFORMER = upstream;
  process.env.TACTILE_ROOT = root;
  process.env.TACTILE_PORT = String(port);

  import('./server.js').then((m) => m.startServer({ root, port })).catch((e) => console.error('[tactile]', e));

  return {
    ...config,
    transformer: { ...config.transformer, babelTransformerPath: path.join(__dirname, 'metro-transformer.cjs') },
    // Our transform output depends on the token/port, so keep Metro's cache keyed on it.
    cacheVersion: `${config.cacheVersion || ''}tactile-${port}`,
  };
}

function resolveDefaultTransformer(root) {
  for (const id of ['@expo/metro-config/babel-transformer', '@react-native/metro-babel-transformer', 'metro-react-native-babel-transformer']) {
    try {
      return require.resolve(id, { paths: [root] });
    } catch {}
  }
  throw new Error('[tactile] Could not find a Metro babel transformer. Is this an Expo / React Native project?');
}

module.exports = withTactile;
module.exports.withTactile = withTactile;
module.exports.default = withTactile;
