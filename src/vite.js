import { transform } from './transform.js';
import { transformMarkup, isMarkupFile } from './markup.js';
import { startServer, getToken, overlayUrl, DEFAULT_PORT } from './server.js';
import { htmlInjector, scriptTag } from './inject-html.js';

/**
 * Vite plugin (React, Vue, Svelte, Solid, Preact, plain HTML, SvelteKit, Nuxt…).
 * Dev-only: production builds are untouched. Put it first in `plugins`.
 * @param {{ port?: number }} [options]
 */
export default function tactile(options = {}) {
  if (process.env.TACTILE === '0') return { name: 'tactile' };
  const port = options.port || DEFAULT_PORT;
  let root = process.cwd();
  return {
    name: 'tactile',
    enforce: 'pre',
    apply: 'serve',
    configResolved(config) {
      root = config.root;
    },
    async configureServer(server) {
      await startServer({ root, port });
      // SSR frameworks render HTML themselves; add the editor to those pages too.
      server.middlewares.use(htmlInjector(() => scriptTag(overlayUrl(port), getToken(root))));
    },
    transform(code, id) {
      if (isMarkupFile(id)) return id.endsWith('.html') ? null : transformMarkup(code, id, root);
      return transform(code, id, root);
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const tagged = ctx && ctx.filename ? transformMarkup(html, ctx.filename, root) : null;
        return {
          html: tagged ? tagged.code : html,
          tags: [
            {
              tag: 'script',
              attrs: { src: overlayUrl(port), 'data-tactile-token': getToken(root), async: true },
              injectTo: 'body',
            },
          ],
        };
      },
    },
  };
}

export { tactile };
