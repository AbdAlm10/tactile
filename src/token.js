import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DEFAULT_PORT = Number(process.env.TACTILE_PORT) || 7331;

export function getToken(root) {
  const dir = path.join(root, 'node_modules', '.cache', 'tactile');
  const file = path.join(dir, 'token');
  try {
    const t = fs.readFileSync(file, 'utf8').trim();
    if (/^[a-f0-9]{32}$/.test(t)) return t;
  } catch {}
  const t = crypto.randomBytes(16).toString('hex');
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, t, { mode: 0o600 });
  } catch {}
  return t;
}

export function overlayUrl(port = DEFAULT_PORT) {
  return `http://localhost:${port}/overlay.js`;
}

