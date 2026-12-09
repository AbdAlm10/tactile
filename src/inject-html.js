// Injects the Tactile <script> into HTML responses from frameworks that render
// pages on the server (SvelteKit, Astro, Remix, …) instead of a static index.html.

export function scriptTag(src, token) {
  return `<script src="${src}" data-tactile-token="${token}" async></script>`;
}

export function injectScript(html, tag) {
  if (html.includes('data-tactile-token')) return html;
  const i = html.lastIndexOf('</body>');
  return i >= 0 ? html.slice(0, i) + tag + html.slice(i) : html + tag;
}

/** Connect-style middleware that rewrites text/html responses. */
export function htmlInjector(getTag) {
  return (req, res, next) => {
    if (req.method !== 'GET' || !String(req.headers.accept || '').includes('text/html')) return next();
    const origWrite = res.write;
    const origEnd = res.end;
    const origWriteHead = res.writeHead;
    const chunks = [];
    let html = null;
    const isHtml = () => {
      if (html === null) html = /text\/html/.test(String(res.getHeader('content-type') || ''));
      return html;
    };
    res.writeHead = function (status, ...rest) {
      const headers = rest.find((r) => r && typeof r === 'object');
      if (headers) {
        for (const k of Object.keys(headers)) {
          if (k.toLowerCase() === 'content-type' && /text\/html/.test(String(headers[k]))) html = true;
        }
        if (html) for (const k of Object.keys(headers)) if (k.toLowerCase() === 'content-length') delete headers[k];
      }
      if (isHtml()) res.removeHeader('content-length');
      return origWriteHead.call(this, status, ...rest);
    };
    res.write = function (chunk, ...rest) {
      if (!isHtml()) return origWrite.call(this, chunk, ...rest);
      if (chunk) chunks.push(Buffer.from(chunk));
      return true;
    };
    res.end = function (chunk, ...rest) {
      if (!isHtml()) return origEnd.call(this, chunk, ...rest);
      if (chunk && typeof chunk !== 'function') chunks.push(Buffer.from(chunk));
      const out = injectScript(Buffer.concat(chunks).toString('utf8'), getTag());
      if (!res.headersSent) res.removeHeader('content-length');
      origWrite.call(this, out);
      return origEnd.call(this);
    };
    next();
  };
}
