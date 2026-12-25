// Free-form edits ("make this section feel more premium") go to an AI model.
// Mode "api": any supported provider's API (key saved in Tactile settings or an env var);
//   the provider is detected from the key and the best model is picked automatically.
// Mode "claude-code": shells out to the `claude` CLI, which edits files itself.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { UserError } from './errors.js';
import { loadConfig } from './config.js';
import { PROVIDERS, ENV_KEYS, detectProvider, pickModel, complete } from './providers.js';

/** The key to use: the one saved in settings, else the first provider env var found. */
export function activeCredentials() {
  const cfg = loadConfig();
  if (cfg.apiKey || cfg.baseURL) return { provider: cfg.provider || 'anthropic', key: cfg.apiKey || '', model: cfg.model, baseURL: cfg.baseURL };
  for (const [name, provider] of ENV_KEYS) if (process.env[name]) return { provider, key: process.env[name], model: process.env.TACTILE_MODEL };
  return null;
}

/** Detects the provider of a key and the best model it can use. Throws a UserError if no provider accepts it. */
export async function verifyKey(apiKey, baseURL) {
  return detectProvider(apiKey, baseURL);
}

export function detectAiMode() {
  const forced = process.env.TACTILE_AI;
  if (forced === 'api' || forced === 'claude-code') return forced;
  if (activeCredentials()) return 'api';
  const which = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['claude'], { encoding: 'utf8' });
  if (which.status === 0 && which.stdout.trim()) return 'claude-code';
  return 'api';
}

export function aiLabel() {
  const mode = detectAiMode();
  if (mode === 'claude-code') return 'Claude Code';
  const c = activeCredentials();
  return c ? `${PROVIDERS[c.provider].name}${c.model ? ` · ${c.model}` : ''}` : '';
}

const SYSTEM = `You are Tactile's code editor. A developer clicked an element in their running web app and described a change.
Change the source so the element looks/behaves as requested. Rules:
- Make the smallest change that fully does what was asked. Keep the file's existing style, formatting and conventions (Tailwind classes if the file uses Tailwind, otherwise what it already uses).
- Never touch data-tactile attributes (they are not in the source anyway).
- Return edits as exact search/replace pairs on the given file. Each "search" must be copied verbatim from the file and occur exactly once; include a few surrounding characters when needed to make it unique.
- If the request cannot be done inside this file, return no edits and explain why in "summary".
- Reply with only a JSON object: {"summary": string, "edits": [{"search": string, "replace": string}]}.`;

const SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'One short sentence describing what you changed' },
    edits: {
      type: 'array',
      items: {
        type: 'object',
        properties: { search: { type: 'string' }, replace: { type: 'string' } },
        required: ['search', 'replace'],
        additionalProperties: false,
      },
    },
  },
  required: ['summary', 'edits'],
  additionalProperties: false,
};

function buildPrompt(ctx, req) {
  return `File: ${ctx.rel}
The selected element starts at line ${ctx.line}, column ${ctx.col + 1}. Its source:
\`\`\`jsx
${ctx.snippet}
\`\`\`
${req.dom ? `\nHow it renders in the browser right now:\n${JSON.stringify(req.dom, null, 2)}\n` : ''}
Full file:
\`\`\`
${ctx.code}
\`\`\`

Requested change: ${req.prompt}${req.lang === 'ar' ? '\n\nWrite the summary in Arabic.' : ''}`;
}

export async function runAi(editor, req) {
  const prompt = String(req.prompt || '').trim();
  if (!prompt) throw new UserError('Describe the change first');
  const ctx = await editor.context(req.loc);
  const mode = detectAiMode();
  return mode === 'claude-code' ? runClaudeCode(editor, ctx, req) : runApi(editor, ctx, req);
}

async function runApi(editor, ctx, req) {
  const cred = activeCredentials();
  if (!cred) throw new UserError('No AI key found. Add your API key in Tactile settings (⚙ in the bottom bar).');
  const model = cred.model || (await pickModel(cred.provider, cred.key, cred.baseURL));
  const text = await complete({ ...cred, model, system: SYSTEM, user: buildPrompt(ctx, req), schema: SCHEMA });
  let out;
  try {
    out = JSON.parse(text.replace(/^[\s\S]*?(\{[\s\S]*\})[\s\S]*$/, '$1'));
  } catch {
    throw new UserError('The AI returned an unreadable answer. Try again.');
  }
  if (!Array.isArray(out.edits) || out.edits.length === 0) throw new UserError(out.summary || 'The AI made no changes.');

  let code = ctx.code;
  for (const { search, replace } of out.edits) {
    const first = code.indexOf(search);
    if (!search || first < 0) throw new UserError('The AI proposed an edit that does not match the file. Try again.');
    if (code.indexOf(search, first + 1) >= 0) throw new UserError('The AI proposed an ambiguous edit. Try a more specific request.');
    code = code.slice(0, first) + replace + code.slice(first + search.length);
  }
  const changed = await editor.commit(ctx.abs, ctx.code, code, `AI: ${req.prompt.slice(0, 40)}`);
  return { changed, message: out.summary };
}

function runClaudeCode(editor, ctx, req) {
  const prompt = `${buildPrompt(ctx, req)}

Edit ${ctx.rel} (and only other files if strictly needed) to make this change. Do not run the dev server or install packages. Reply with one short sentence describing what you changed.`;
  return claudeCode(editor, prompt, `AI: ${req.prompt.slice(0, 40)}`);
}

/** Runs the `claude` CLI in the project. Every file it changes, adds or removes becomes one undo step. */
async function claudeCode(editor, prompt, label) {
  const before = await editor.snapshot();
  const { status, stdout, stderr } = await new Promise((resolve, reject) => {
    const child = spawn('claude', ['-p', '--permission-mode', 'acceptEdits', '--allowedTools', 'Read,Edit,MultiEdit,Glob,Grep'], {
      cwd: editor.root,
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', (e) => reject(new UserError(`Could not start Claude Code: ${e.message}`)));
    child.on('close', (status) => resolve({ status, stdout, stderr }));
    child.stdin.on('error', () => {}); // it exited before reading the prompt; `close` reports why
    child.stdin.end(prompt);
  });
  // Recorded even when it failed half way, so a partial edit can be undone too.
  const changed = await editor.recordSince(before, label);
  if (status !== 0) throw new UserError(`Claude Code failed: ${(stderr || stdout).trim().slice(0, 300)}`);
  const message = stdout.trim().split('\n').pop();
  if (!changed.length) throw new UserError(message || 'The AI made no changes.');
  return { changed: true, message: message || 'Done' };
}

// ---------- numbered notes: several places, one request ----------

const NOTES_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'One or two short sentences describing what you changed' },
    edits: {
      type: 'array',
      items: {
        type: 'object',
        properties: { file: { type: 'string' }, search: { type: 'string' }, replace: { type: 'string' } },
        required: ['file', 'search', 'replace'],
        additionalProperties: false,
      },
    },
  },
  required: ['summary', 'edits'],
  additionalProperties: false,
};

const NOTES_SYSTEM = `${SYSTEM.split('\n- Reply with only')[0]}
- The developer put numbered markers on their page and wrote a change next to each number. Make every change.
- Each edit names the file it applies to, exactly as given ("File: …").
- Reply with only a JSON object: {"summary": string, "edits": [{"file": string, "search": string, "replace": string}]}.`;

export async function runAiNotes(editor, req) {
  const notes = (Array.isArray(req.notes) ? req.notes : []).filter((n) => n && n.loc && String(n.note || '').trim());
  if (!notes.length) throw new UserError('Write a change next to at least one number.');
  const files = new Map();
  const parts = [];
  for (const n of notes) {
    const ctx = await editor.context(n.loc);
    if (!files.has(ctx.rel)) files.set(ctx.rel, { abs: ctx.abs, code: ctx.code, rel: ctx.rel });
    parts.push(`#${n.n} — ${String(n.note).trim()}
Element: <${n.dom?.tag || '?'}> in ${ctx.rel}, line ${ctx.line}, column ${ctx.col + 1}
Source:
\`\`\`
${ctx.snippet.slice(0, 4000)}
\`\`\`
${n.dom ? `How it renders now: ${JSON.stringify(n.dom)}` : ''}`);
  }
  let budget = 400000;
  const fileText = [...files.values()]
    .map((f) => {
      const body = f.code.length <= budget ? f.code : f.code.slice(0, budget);
      budget -= body.length;
      return `File: ${f.rel}\n\`\`\`\n${body}\n\`\`\``;
    })
    .join('\n\n');
  const user = `${req.image ? 'The attached screenshot shows the page with the numbered markers.\n\n' : ''}Changes:\n\n${parts.join('\n\n')}\n\n${fileText}${req.lang === 'ar' ? '\n\nWrite the summary in Arabic.' : ''}`;
  const label = `AI: ${notes.length} notes`;

  if (detectAiMode() === 'claude-code') {
    let shot = '';
    if (req.image) {
      const dir = path.join(editor.root, 'node_modules', '.cache', 'tactile');
      await fs.mkdir(dir, { recursive: true });
      shot = path.join(dir, 'screenshot.jpg');
      await fs.writeFile(shot, Buffer.from(String(req.image).split(',')[1] || '', 'base64'));
    }
    const prompt = `${NOTES_SYSTEM.split('\n- Reply with only')[0]}

${user}${shot ? `\n\nThe screenshot with the markers is at ${shot}. Read it first.` : ''}

Edit the files to make every change. Do not run the dev server or install packages. Reply with one short sentence describing what you changed.`;
    return claudeCode(editor, prompt, label);
  }

  const cred = activeCredentials();
  if (!cred) throw new UserError('No AI key found. Add your API key in Tactile settings (⚙ in the bottom bar).');
  const model = cred.model || (await pickModel(cred.provider, cred.key, cred.baseURL));
  const text = await complete({ ...cred, model, system: NOTES_SYSTEM, user, schema: NOTES_SCHEMA, image: req.image });
  let out;
  try {
    out = JSON.parse(text.replace(/^[\s\S]*?(\{[\s\S]*\})[\s\S]*$/, '$1'));
  } catch {
    throw new UserError('The AI returned an unreadable answer. Try again.');
  }
  if (!Array.isArray(out.edits) || out.edits.length === 0) throw new UserError(out.summary || 'The AI made no changes.');
  const next = new Map([...files.values()].map((f) => [f.rel, f.code]));
  for (const { file, search, replace } of out.edits) {
    const rel = [...next.keys()].find((r) => r === file || r.endsWith('/' + String(file).replace(/^\.?\//, '')) || String(file).endsWith(r));
    if (!rel) throw new UserError('The AI proposed an edit that does not match the file. Try again.');
    const code = next.get(rel);
    const first = code.indexOf(search);
    if (!search || first < 0) throw new UserError('The AI proposed an edit that does not match the file. Try again.');
    if (code.indexOf(search, first + 1) >= 0) throw new UserError('The AI proposed an ambiguous edit. Try a more specific request.');
    next.set(rel, code.slice(0, first) + replace + code.slice(first + search.length));
  }
  const changed = await editor.commitMany(
    [...files.values()].map((f) => ({ abs: f.abs, before: f.code, after: next.get(f.rel) })),
    label,
  );
  return { changed, message: out.summary };
}
