import { transform } from './transform.js';
import { startServer, getToken, overlayUrl, DEFAULT_PORT } from './server.js';

/**
 * Vite plugin. Dev-only: production builds are untouched.
 * @param {{ port?: number }} [options]
 */
export default function tactile(options = {}) {
  const port = options.port || DEFAULT_PORT;
  let root = process.cwd();
  return {
    name: 'tactile',
    enforce: 'pre',
    apply: 'serve',
    configResolved(config) {
      root = config.root;
    },
    async configureServer() {
      await startServer({ root, port });
    },
    transform(code, id) {
      return transform(code, id, root);
    },
    transformIndexHtml() {
      return [
        {
          tag: 'script',
          attrs: { src: overlayUrl(port), 'data-tactile-token': getToken(root), async: true },
          injectTo: 'body',
        },
      ];
    },
  };
}

export { tactile };
