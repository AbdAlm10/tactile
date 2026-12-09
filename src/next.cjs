// Next.js integration: wrap your config with withTactile(). Dev-only.
const path = require('node:path');

const LOADER = path.join(__dirname, 'loader.cjs');

function nextVersion(root) {
  try {
    const v = require(require.resolve('next/package.json', { paths: [root] })).version;
    const [maj, min] = v.split('.').map(Number);
    return maj * 100 + min;
  } catch {
    return 9999;
  }
}

function withTactile(nextConfig = {}, options = {}) {
  if (process.env.NODE_ENV === 'production' || process.env.TACTILE === '0') return nextConfig;
  const root = process.cwd();
  const port = options.port || Number(process.env.TACTILE_PORT) || 7331;

  import('./server.js').then((m) => m.startServer({ root, port })).catch((e) => console.error('[tactile]', e));

  const loaderOptions = { root, port };
  const rule = { loaders: [{ loader: LOADER, options: loaderOptions }] };
  const existing = (nextConfig.turbopack && nextConfig.turbopack.rules) || {};

  const rules = {
    ...existing,
    '*.tsx': existing['*.tsx'] || rule,
    '*.jsx': existing['*.jsx'] || rule,
  };
  // Next 15.0-15.2 read Turbopack rules from experimental.turbo; 15.3+ from turbopack.
  const version = nextVersion(root);
  const legacyTurbo = version < 1503;
  // Plain .js files can hold JSX in Next apps. Next 16+ can skip node_modules for them.
  if (version >= 1600 && !existing['*.js']) rules['*.js'] = { ...rule, condition: { not: 'foreign' } };

  const resolveConfig = (cfg) => ({
    ...cfg,
    ...(legacyTurbo
      ? { experimental: { ...cfg.experimental, turbo: { ...(cfg.experimental && cfg.experimental.turbo), rules: { ...((cfg.experimental && cfg.experimental.turbo && cfg.experimental.turbo.rules) || {}), ...rules } } } }
      : { turbopack: { ...cfg.turbopack, rules } }),
    webpack(config, ctx) {
      if (ctx.dev) {
        config.module.rules.unshift({
          test: /\.(jsx|tsx|js)$/,
          exclude: /node_modules/,
          enforce: 'pre',
          use: [{ loader: LOADER, options: loaderOptions }],
        });
      }
      return typeof cfg.webpack === 'function' ? cfg.webpack(config, ctx) : config;
    },
  });

  if (typeof nextConfig === 'function') {
    return async (...args) => resolveConfig(await nextConfig(...args));
  }
  return resolveConfig(nextConfig);
}

module.exports = withTactile;
module.exports.withTactile = withTactile;
module.exports.default = withTactile;
