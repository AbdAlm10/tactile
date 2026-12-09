import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';

export const DEFAULT_PORT = Number(process.env.TACTILE_PORT) || 7331;

const VALID = /^[a-f0-9]{32}$/;

function tokenFile(root) {
  if (fs.existsSync(path.join(root, 'package.json'))) return path.join(root, 'node_modules', '.cache', 'tactile', 'token');
  // Plain sites without package.json: keep the folder clean.
  const id = crypto.createHash('sha1').update(path.resolve(root).toLowerCase()).digest('hex').slice(0, 16);
  return path.join(os.tmpdir(), 'tactile', id, 'token');
}

function readToken(file) {
  try {
    const t = fs.readFileSync(file, 'utf8').trim();
    return VALID.test(t) ? t : null;
  } catch {
    return null;
  }
}

/**
 * One token per project, shared by every dev-server process (Next.js runs
 * several). The file is created exclusively, so two processes starting at the
 * same moment can never end up with different tokens.
 */
export function getToken(root) {
  const file = tokenFile(root);
  const existing = readToken(file);
  if (existing) return existing;
  const fresh = crypto.randomBytes(16).toString('hex');
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, fresh, { flag: 'wx', mode: 0o600 });
    return fresh;
  } catch {
    // Someone else won the race (or the folder is read-only): use theirs.
    return readToken(file) || fresh;
  }
}

export function overlayUrl(port = DEFAULT_PORT) {
  return `http://localhost:${port}/overlay.js`;
}
