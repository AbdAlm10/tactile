// webpack / Turbopack loader used by withTactile().
module.exports = function tactileLoader(source, map) {
  const callback = this.async();
  const options = (this.getOptions ? this.getOptions() : this.query) || {};
  const root = options.root || process.cwd();
  const port = options.port || 7331;
  import('./token.js')
    .then(async (server) => {
      const { transform } = await import('./transform.js');
      const out = transform(source, this.resourcePath, root, { src: server.overlayUrl(port), token: server.getToken(root) });
      if (!out) return callback(null, source, map);
      callback(null, out.code, out.map);
    })
    .catch((err) => callback(err));
};
