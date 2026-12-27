// Lets the app in an emulator reach the Tactile server through Metro (the app already talks to Metro),
// so nothing has to be configured for 10.0.2.2, localhost or adb reverse.
const http = require('node:http');

const strip = (ip) => String(ip || '').replace(/^::ffff:/, '');

/**
 * Emulators and simulators run on this computer, so their requests come from a loopback address or from
 * the computer's own address, and name it directly. Metro itself listens to the whole network, and a tunnel
 * (expo start --tunnel) makes strangers look local except for the host name: both are refused, because
 * these endpoints write to your source code.
 */
function fromThisComputer(req) {
  const from = strip(req.socket.remoteAddress);
  const own = strip(req.socket.localAddress);
  const named = String(req.headers.host || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  const local = (ip) => ip === '::1' || /^127\.\d+\.\d+\.\d+$/.test(ip) || ip === own;
  // 10.0.2.2 and 10.0.3.2 are how the Android emulators call the computer they run on.
  return local(from) && (named === 'localhost' || /^10\.0\.[23]\.2$/.test(named) || local(named)) && !req.headers['x-forwarded-for'] && !req.headers.forwarded;
}

function tactileProxy(port, { allowDevices = false } = {}) {
  return (req, res, next) => {
    if (!req.url || !req.url.startsWith('/__tactile/api/')) return next();
    const fail = (status, error) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error }));
    };
    if (!allowDevices && !fromThisComputer(req)) return fail(403, 'Editing from another device is off. Turn it on with withTactile(config, { allowDevices: true }) on a network you trust.');
    // A web page must not reach the server this way: native apps send no Origin header.
    if (req.headers.origin) return fail(403, 'Not allowed from a web page.');
    const up = http.request(
      { host: '127.0.0.1', port, path: req.url.slice('/__tactile'.length), method: req.method, headers: { 'content-type': 'application/json', host: `localhost:${port}`, 'x-tactile-token': req.headers['x-tactile-token'] || '' } },
      (r) => {
        res.writeHead(r.statusCode, { 'content-type': 'application/json' });
        r.pipe(res);
      },
    );
    up.on('error', () => (res.headersSent ? res.destroy() : fail(502, 'The Tactile server is not running. Restart the dev server.')));
    req.pipe(up);
  };
}

module.exports = { tactileProxy, fromThisComputer };
