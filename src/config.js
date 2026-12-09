// User-level settings (API key, model). Stored in your home folder, never in the
// project, so a key can't end up in git by accident.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CONFIG_PATH = path.join(os.homedir(), '.tactile', 'config.json');

export const MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (best)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (faster)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (fastest, cheapest)' },
];

export function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    return {};
  }
}

export function saveConfig(next) {
  const cfg = { ...loadConfig(), ...next };
  for (const k of Object.keys(cfg)) if (cfg[k] === null || cfg[k] === '') delete cfg[k];
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  return cfg;
}

export function keyHint(key) {
  return key ? `${key.slice(0, 7)}…${key.slice(-4)}` : '';
}
