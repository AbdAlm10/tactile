// AI providers. A key is matched to its provider by its format, then confirmed by listing
// the provider's models (free, no tokens used). The best model is picked from that list.
import Anthropic from '@anthropic-ai/sdk';
import { UserError } from './errors.js';

export const PROVIDERS = {
  anthropic: { name: 'Claude' },
  openai: { name: 'OpenAI', base: 'https://api.openai.com/v1' },
  gemini: { name: 'Gemini', base: 'https://generativelanguage.googleapis.com/v1beta' },
  openrouter: { name: 'OpenRouter', base: 'https://openrouter.ai/api/v1' },
  groq: { name: 'Groq', base: 'https://api.groq.com/openai/v1' },
  xai: { name: 'Grok', base: 'https://api.x.ai/v1' },
  deepseek: { name: 'DeepSeek', base: 'https://api.deepseek.com/v1' },
  mistral: { name: 'Mistral', base: 'https://api.mistral.ai/v1' },
  // Any OpenAI-compatible server: Ollama, LM Studio, llama.cpp, vLLM, LocalAI, Jan, your own…
  custom: { name: 'Local AI' },
};

// Where local AI servers usually listen. Probed when a key is not accepted by the cloud providers.
export const LOCAL_SERVERS = [
  'http://127.0.0.1:11434/v1', // Ollama
  'http://127.0.0.1:1234/v1', // LM Studio
  'http://127.0.0.1:8080/v1', // llama.cpp server, LocalAI
  'http://127.0.0.1:8000/v1', // vLLM
  'http://127.0.0.1:1337/v1', // Jan
  'http://127.0.0.1:5000/v1', // text-generation-webui
  'http://127.0.0.1:4000/v1', // LiteLLM
];

const baseOf = (provider, baseURL) => (provider === 'custom' ? baseURL : PROVIDERS[provider].base);
const authHeaders = (key) => (key ? { authorization: `Bearer ${key}` } : {});

export const ENV_KEYS = [
  ['ANTHROPIC_API_KEY', 'anthropic'],
  ['OPENAI_API_KEY', 'openai'],
  ['GEMINI_API_KEY', 'gemini'],
  ['GOOGLE_API_KEY', 'gemini'],
  ['OPENROUTER_API_KEY', 'openrouter'],
  ['GROQ_API_KEY', 'groq'],
  ['XAI_API_KEY', 'xai'],
  ['DEEPSEEK_API_KEY', 'deepseek'],
  ['MISTRAL_API_KEY', 'mistral'],
];

/** Providers a key could belong to, most likely first. */
export function candidates(key) {
  if (key.startsWith('sk-ant-')) return ['anthropic'];
  if (key.startsWith('sk-or-')) return ['openrouter'];
  if (key.startsWith('gsk_')) return ['groq'];
  if (key.startsWith('xai-')) return ['xai'];
  if (key.startsWith('AIza')) return ['gemini'];
  if (/^sk-(proj|svcacct|admin)-/.test(key)) return ['openai'];
  if (key.startsWith('sk-')) return ['openai', 'deepseek'];
  return ['mistral', 'openai', 'deepseek', 'gemini', 'groq', 'xai', 'openrouter'];
}

class Rejected extends Error {}

async function request(url, init) {
  let res;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(init?.timeout || 120000) });
  } catch (err) {
    throw new UserError(`Could not reach ${new URL(url).host}: ${err.cause?.message || err.message}`);
  }
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  if (res.status === 401 || res.status === 403 || (res.status === 400 && /api.?key/i.test(text))) throw new Rejected(text);
  if (!res.ok) {
    const msg = json?.error?.message || json?.message || text.slice(0, 200);
    throw new UserError(`AI API error ${res.status}: ${msg}`);
  }
  return json;
}

async function listModels(provider, key, baseURL) {
  if (provider === 'anthropic') {
    try {
      const page = await new Anthropic({ apiKey: key }).models.list({ limit: 100 });
      return page.data.map((m) => m.id);
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) throw new Rejected(err.message);
      throw new UserError(`AI API error: ${err.message}`);
    }
  }
  if (provider === 'gemini') {
    const json = await request(`${PROVIDERS.gemini.base}/models?pageSize=200&key=${encodeURIComponent(key)}`, { timeout: 15000 });
    return (json.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => m.name.replace(/^models\//, ''));
  }
  const json = await request(`${baseOf(provider, baseURL)}/models`, { headers: authHeaders(key), timeout: 15000 });
  return (json?.data || json?.models || []).map((m) => m?.id || m?.name).filter(Boolean);
}

const version = (id, re) => {
  const m = re.exec(id);
  return m ? parseFloat(m[1]) : -1;
};
/** The id matching `re` with the highest version number in its first group. */
const newest = (ids, re) => ids.filter((id) => re.test(id)).sort((a, b) => version(b, re) - version(a, re))[0];

/** Picks the strongest general-purpose model from a provider's list. */
export function chooseModel(provider, ids) {
  const first = (...res) => {
    for (const re of res) {
      const hit = typeof re === 'string' ? ids.find((id) => id === re) : newest(ids, re);
      if (hit) return hit;
    }
    return null;
  };
  const picks = {
    anthropic: () => first('claude-opus-5-5', /^claude-opus-(\d+(?:-\d+)?)$/, /^claude-sonnet-(\d+(?:-\d+)?)$/, /^claude-opus/, /^claude-sonnet/),
    openai: () => first(/^gpt-(\d+(?:\.\d+)?)$/, /^gpt-(\d+(?:\.\d+)?)o$/, /^gpt-(\d+(?:\.\d+)?)/),
    gemini: () => first(/^gemini-(\d+(?:\.\d+)?)-pro$/, /^gemini-(\d+(?:\.\d+)?)-pro/, /^gemini-(\d+(?:\.\d+)?)-flash$/, /^gemini-(\d+(?:\.\d+)?)/),
    openrouter: () => 'openrouter/auto',
    groq: () => first('openai/gpt-oss-120b', 'llama-3.3-70b-versatile', /^.*?(\d+)b/),
    xai: () => first(/^grok-(\d+(?:\.\d+)?)$/, /^grok-(\d+(?:\.\d+)?)(?!.*(image|vision))/),
    deepseek: () => first('deepseek-chat'),
    mistral: () => first('mistral-large-latest', 'mistral-medium-latest'),
    custom: () => ids.find((id) => !/embed|whisper|tts|rerank|vision-only|guard/i.test(id)),
  };
  return picks[provider]() || ids[0];
}

const modelCache = new Map();
export async function pickModel(provider, key, baseURL) {
  const k = provider + key + (baseURL || '');
  if (!modelCache.has(k)) {
    const ids = await listModels(provider, key, baseURL);
    if (!ids.length) throw new UserError('The AI server has no models. Load or download a model first.');
    modelCache.set(k, chooseModel(provider, ids));
  }
  return modelCache.get(k);
}

/** Accepts http://host:port, …/v1 or …/v1/chat/completions and finds the API root. */
async function findLocalBase(url, key) {
  const clean = url.trim().replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/, '');
  const tries = /\/v\d+$/.test(clean) ? [clean] : [`${clean}/v1`, clean];
  let rejected = false;
  for (const base of tries) {
    try {
      const ids = await listModels('custom', key, base);
      return { base, ids };
    } catch (err) {
      if (err instanceof Rejected) rejected = true;
    }
  }
  if (rejected) throw new Rejected('local');
  return null;
}

/**
 * Finds which provider accepts this key. Returns { provider, model, baseURL? }.
 * With `baseURL` only that server is tried (key optional). Otherwise cloud providers are
 * tried by key format, then local AI servers on this machine.
 */
export async function detectProvider(key, baseURL) {
  if (baseURL) {
    if (!/^https?:\/\/[^\s]+$/i.test(baseURL.trim())) throw new UserError('The server address must start with http:// or https://');
    let found;
    try {
      found = await findLocalBase(baseURL, key);
    } catch {
      throw new UserError('The AI server rejected this key. Check it and try again.');
    }
    if (!found) throw new UserError(`Could not reach an AI server at ${baseURL}. Is it running?`);
    if (!found.ids.length) throw new UserError('The AI server has no models. Load or download a model first.');
    const model = chooseModel('custom', found.ids);
    modelCache.set('custom' + key + found.base, model);
    return { provider: 'custom', model, baseURL: found.base };
  }
  const tried = [];
  let netError = null;
  if (key) for (const provider of candidates(key)) {
    try {
      const ids = await listModels(provider, key);
      const model = chooseModel(provider, ids);
      modelCache.set(provider + key, model);
      return { provider, model };
    } catch (err) {
      // Rejected, or unreachable (offline, firewall): try the next one, local servers last.
      if (!(err instanceof Rejected)) netError = err;
      tried.push(PROVIDERS[provider].name);
    }
  }
  // Not a cloud key: look for a local AI server on this machine.
  const local = await Promise.all(LOCAL_SERVERS.map((b) => listModels('custom', key, b).then((ids) => ({ b, ids }), () => null)));
  const hit = local.find((x) => x && x.ids.length);
  if (hit) {
    const model = chooseModel('custom', hit.ids);
    modelCache.set('custom' + key + hit.b, model);
    return { provider: 'custom', model, baseURL: hit.b };
  }
  if (netError && tried.length === candidates(key).length && !local.some(Boolean)) throw netError;
  throw new UserError(`This API key was rejected (tried ${[...tried, 'local AI servers'].join(', ')}). If your AI runs on your own server, enter its address in "Server address".`);
}

/** Sends one request and returns the model's text answer. */
export async function complete({ provider, key, model, system, user, schema, baseURL, image }) {
  // image: a data: URL (screenshot). Models that cannot read images get the text only.
  const img = typeof image === 'string' ? /^data:(image\/[\w+.-]+);base64,(.+)$/.exec(image) : null;
  try {
    if (provider === 'anthropic') return await completeAnthropic({ key, model, system, user, schema, img });
    if (provider === 'gemini') {
      const json = await request(`${PROVIDERS.gemini.base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [...(img ? [{ inline_data: { mime_type: img[1], data: img[2] } }] : []), { text: user }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
      const cand = json.candidates?.[0];
      if (!cand) throw new UserError(`The AI declined this request${json.promptFeedback?.blockReason ? ` (${json.promptFeedback.blockReason})` : ''}.`);
      return (cand.content?.parts || []).map((p) => p.text || '').join('');
    }
    const send = (format, withImage = Boolean(img)) =>
      request(`${baseOf(provider, baseURL)}/chat/completions`, {
        method: 'POST',
        // Local models can be slow.
        timeout: provider === 'custom' ? 900000 : 180000,
        headers: { 'content-type': 'application/json', ...authHeaders(key) },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: withImage ? [{ type: 'text', text: user }, { type: 'image_url', image_url: { url: image } }] : user },
          ],
          ...(format ? { response_format: { type: 'json_object' } } : {}),
        }),
      });
    let json;
    try {
      json = await send(true);
    } catch (err) {
      // Some models do not support JSON mode; the prompt asks for JSON anyway.
      if (!(err instanceof UserError)) throw err;
      if (/response_format|json/i.test(err.message)) json = await send(false);
      else if (img) json = await send(true, false).catch(() => send(false, false));
      else throw err;
    }
    const choice = json.choices?.[0];
    if (choice?.finish_reason === 'length') throw new UserError('The change was too large. Try a smaller request.');
    return choice?.message?.content || '';
  } catch (err) {
    if (err instanceof Rejected) throw new UserError('Your API key was rejected. Add a valid key in Tactile settings (⚙ in the bottom bar).');
    throw err;
  }
}

async function completeAnthropic({ key, model, system, user, schema, img }) {
  const client = new Anthropic({ apiKey: key });
  const params = {
    model,
    max_tokens: 16000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    system,
    messages: [{ role: 'user', content: img ? [{ type: 'image', source: { type: 'base64', media_type: img[1], data: img[2] } }, { type: 'text', text: user }] : user }],
  };
  let response;
  try {
    // Haiku has no server-side fallback; the other models retry a declined request on another model.
    response = model.startsWith('claude-haiku')
      ? await client.messages.create(params)
      : await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) throw new Rejected(err.message);
    if (err instanceof Anthropic.RateLimitError) throw new UserError('The AI is rate limited. Try again in a moment.');
    if (err instanceof Anthropic.APIError) throw new UserError(`AI API error ${err.status}: ${err.message}`);
    throw err;
  }
  if (response.stop_reason === 'refusal') throw new UserError('The AI declined this request.');
  if (response.stop_reason === 'max_tokens') throw new UserError('The change was too large. Try a smaller request.');
  return response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}
