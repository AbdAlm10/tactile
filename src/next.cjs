// Next.js integration: wrap your config with withTactile(). Dev-only.
const path = require('node:path');

const LOADER = path.join(__dirname, 'loader.cjs');

function withTactile(nextConfig = {}, options = {}) {
  if (process.env.NODE_ENV === 'production' || process.env.TACTILE === '0') return nextConfig;
  const root = process.cwd();
  const port = options.port || Number(process.env.TACTILE_PORT) || 7331;

  import('./server.js').then((m) => m.startServer({ root, port })).catch((e) => console.error('[tactile]', e));

  const loaderOptions = { root, port };
  const rule = { loaders: [{ loader: LOADER, options: loaderOptions }] };
  const existing = (nextConfig.turbopack && nextConfig.turbopack.rules) || {};

  const resolveConfig = (cfg) => ({
    ...cfg,
    turbopack: {
      ...cfg.turbopack,
      rules: {
        ...existing,
        '*.tsx': existing['*.tsx'] || rule,
        '*.jsx': existing['*.jsx'] || rule,
      },
    },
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
