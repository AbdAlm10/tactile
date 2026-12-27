// React Native / Expo integration (Metro bundler). Dev-only.
//
//   // metro.config.js
//   const { getDefaultConfig } = require('expo/metro-config');
//   const { withTactile } = require('tactile-dev/metro');
//   module.exports = withTactile(getDefaultConfig(__dirname));
//
// Then edit in the Android emulator or iOS simulator (✦ Edit button), or in the web build
// (press "w" in Expo). Edits are written to your React Native source, so every platform updates.
const path = require('node:path');
const { tactileProxy } = require('./metro-proxy.cjs');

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

  const proxy = tactileProxy(port, options);
  const enhance = config.server && config.server.enhanceMiddleware;
  // Linked or hoisted installs: let Metro read the overlay file, which lives outside the project then.
  const outside = path.relative(root, __dirname).startsWith('..');
  const nodeModules = outside ? path.dirname(path.dirname(require.resolve('react-native/package.json', { paths: [root] }))) : '';

  return {
    ...config,
    ...(outside && { watchFolders: [...(config.watchFolders || []), __dirname] }),
    resolver: { ...config.resolver, ...(outside && { nodeModulesPaths: [...((config.resolver && config.resolver.nodeModulesPaths) || []), nodeModules] }) },
    server: {
      ...config.server,
      enhanceMiddleware(middleware, server) {
        const next = enhance ? enhance(middleware, server) : middleware;
        return (req, res, done) => proxy(req, res, () => next(req, res, done));
      },
    },
    transformer: { ...config.transformer, babelTransformerPath: path.join(__dirname, 'metro-transformer.cjs') },
    // Our transform output depends on the version and port, so keep Metro's cache keyed on it.
    cacheVersion: `${config.cacheVersion || ''}tactile-${require('../package.json').version}-${port}`,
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
