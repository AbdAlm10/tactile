// Free-form edits ("make this section feel more premium") go to Claude.
// Mode "api": Claude API via @anthropic-ai/sdk, returns exact search/replace edits.
// Mode "claude-code": shells out to the `claude` CLI, which edits files itself.
import Anthropic from '@anthropic-ai/sdk';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { UserError } from './editor.js';
import { loadConfig } from './config.js';

const DEFAULT_MODEL = 'claude-opus-5-5';
export const currentModel = () => loadConfig().model || process.env.TACTILE_MODEL || DEFAULT_MODEL;

/** A client using the key saved in Tactile's settings, else the usual env vars / `ant` profile. */
export function makeClient(apiKey = loadConfig().apiKey) {
  return apiKey ? new Anthropic({ apiKey }) : new Anthropic();
}

/** Cheap check (no tokens used) that a key works. */
export async function verifyKey(apiKey, model) {
  try {
    await makeClient(apiKey).models.retrieve(model || DEFAULT_MODEL);
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new UserError('This API key was rejected. Check it and try again.');
    if (err instanceof Anthropic.PermissionDeniedError) throw new UserError('This key has no access to that model.');
    if (err instanceof Anthropic.NotFoundError) throw new UserError('That model is not available for this key.');
    if (err instanceof Anthropic.APIError) throw new UserError(`Claude API error ${err.status}: ${err.message}`);
    throw new UserError(`Could not reach the Claude API: ${err.message}`);
  }
}

export function detectAiMode() {
  const forced = process.env.TACTILE_AI;
  if (forced === 'api' || forced === 'claude-code') return forced;
  if (loadConfig().apiKey) return 'api';
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return 'api';
  const which = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['claude'], { encoding: 'utf8' });
  if (which.status === 0 && which.stdout.trim()) return 'claude-code';
  return 'api'; // may still work through an `ant auth login` profile
}

const SYSTEM = `You are Tactile's code editor. A developer clicked an element in their running web app and described a change.
Change the source so the element looks/behaves as requested. Rules:
- Make the smallest change that fully does what was asked. Keep the file's existing style, formatting and conventions (Tailwind classes if the file uses Tailwind, otherwise what it already uses).
- Never touch data-tactile attributes (they are not in the source anyway).
- Return edits as exact search/replace pairs on the given file. Each "search" must be copied verbatim from the file and occur exactly once; include a few surrounding characters when needed to make it unique.
- If the request cannot be done inside this file, return no edits and explain why in "summary".`;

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

Requested change: ${req.prompt}`;
}

export async function runAi(editor, req) {
  const prompt = String(req.prompt || '').trim();
  if (!prompt) throw new UserError('Describe the change first');
  const ctx = await editor.context(req.loc);
  const mode = detectAiMode();
  return mode === 'claude-code' ? runClaudeCode(editor, ctx, req) : runApi(editor, ctx, req);
}

async function runApi(editor, ctx, req) {
  const client = makeClient();
  const model = currentModel();
  const params = {
    model,
    max_tokens: 16000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: buildPrompt(ctx, req) }],
  };
  let response;
  try {
    // Haiku has no server-side fallback; the other models retry a declined request on another model.
    response = model.startsWith('claude-haiku')
      ? await client.messages.create(params)
      : await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      throw new UserError('Your API key was rejected. Add a valid key in Tactile settings (⚙ in the bottom bar).');
    }
    if (err instanceof Anthropic.RateLimitError) throw new UserError('Claude is rate limited. Try again in a moment.');
    if (err instanceof Anthropic.APIError) throw new UserError(`Claude API error ${err.status}: ${err.message}`);
    if (/credentials|api key|apiKey|authToken/i.test(String(err?.message))) {
      throw new UserError('No Claude credentials found. Add your API key in Tactile settings (⚙ in the bottom bar).');
    }
    throw err;
  }
  if (response.stop_reason === 'refusal') throw new UserError('Claude declined this request.');
  if (response.stop_reason === 'max_tokens') throw new UserError('The change was too large. Try a smaller request.');
  const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let out;
  try {
    out = JSON.parse(text);
  } catch {
    throw new UserError('Claude returned an unreadable answer. Try again.');
  }
  if (!Array.isArray(out.edits) || out.edits.length === 0) throw new UserError(out.summary || 'Claude made no changes.');

  let code = ctx.code;
  for (const { search, replace } of out.edits) {
    const first = code.indexOf(search);
    if (!search || first < 0) throw new UserError('Claude proposed an edit that does not match the file. Try again.');
    if (code.indexOf(search, first + 1) >= 0) throw new UserError('Claude proposed an ambiguous edit. Try a more specific request.');
    code = code.slice(0, first) + replace + code.slice(first + search.length);
  }
  const changed = await editor.commit(ctx.abs, ctx.code, code, `AI: ${req.prompt.slice(0, 40)}`);
  return { changed, message: out.summary };
}

function runClaudeCode(editor, ctx, req) {
  const prompt = `${buildPrompt(ctx, req)}

Edit ${ctx.rel} (and only other files if strictly needed) to make this change. Do not run the dev server or install packages. Reply with one short sentence describing what you changed.`;
  return new Promise((resolve, reject) => {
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
    child.on('close', async (status) => {
      if (status !== 0) return reject(new UserError(`Claude Code failed: ${(stderr || stdout).trim().slice(0, 300)}`));
      const after = await fs.readFile(ctx.abs, 'utf8');
      // Record the target file so the edit can be undone from the toolbar.
      if (after !== ctx.code) {
        editor.undoStack.push({ abs: ctx.abs, before: ctx.code, after, label: `AI: ${req.prompt.slice(0, 40)}` });
        editor.redoStack = [];
      }
      resolve({ changed: true, message: stdout.trim().split('\n').pop() || 'Done' });
    });
    child.stdin.end(prompt);
  });
}
