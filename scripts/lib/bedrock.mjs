// Small AWS Bedrock client (Converse API) with one key. Same method as our newsletter repository, with stricter rules:
//  - the key only travels in a request header. It is never put on a command line, in a file or in an error message;
//  - no temperature (newer models refuse it), and room for at least 8000 output tokens, because newer models think first;
//  - a cut-off, refused or empty answer is a failure, never a result. Then the next model is tried.
//
// BEDROCK_API_KEY    the secret (GitHub Actions only)
// AWS_REGION         optional, us-east-1 when empty
// BEDROCK_MODEL_IDS  optional, comma separated, tried in order

const DEFAULT_MODELS = 'global.anthropic.claude-opus-5-6,global.anthropic.claude-sonnet-4-6';
export const LEAST_TOKENS = 8000;
const COMPLETE = new Set(['end_turn', 'stop_sequence']);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export function bedrockConfig(env = process.env) {
  return {
    key: (env.BEDROCK_API_KEY || '').trim(),
    region: env.AWS_REGION || 'us-east-1',
    models: (env.BEDROCK_MODEL_IDS || DEFAULT_MODELS).split(',').map((s) => s.trim()).filter(Boolean),
  };
}
export const bedrockConfigured = (env) => !!bedrockConfig(env).key;

const REASONS = { max_tokens: 'the answer was cut off', refusal: 'the model refused', content_filtered: 'the answer was filtered', guardrail_intervened: 'a safety rule stopped the answer', model_context_window_exceeded: 'the question was too long' };

/** The short reason Bedrock gives for a refusal. The logs are public, so keys, account numbers and addresses are taken out. */
export function shortReason(body, key = '') {
  let text = '';
  try { const d = JSON.parse(body); text = String(d.message || d.Message || d.__type || ''); } catch { /* no readable reason */ }
  if (key) text = text.split(key).join('[hidden]');
  text = text.replace(/arn:\S+/gi, '[hidden]').replace(/https?:\/\/\S+/gi, '[link]').replace(/\b\d{12}\b/g, '[hidden]').replace(/[A-Za-z0-9+/=_-]{40,}/g, '[hidden]').replace(/\s+/g, ' ').trim();
  return text.length > 200 ? `${text.slice(0, 200)}...` : text;
}

/** Turns one web answer into { text } or { problem, again }. "again" = worth another try with the same model. */
export function readAnswer(status, body, key) {
  if (status < 200 || status >= 300) { const why = shortReason(body, key); return { problem: `HTTP ${status}${why ? `: ${why}` : ''}`, again: status === 429 || status >= 500 }; }
  let data;
  try { data = JSON.parse(body); } catch { return { problem: 'the answer could not be read' }; }
  const usage = data.usage || null;
  if (!COMPLETE.has(data.stopReason)) return { problem: REASONS[data.stopReason] || `stopped early (${data.stopReason || 'no reason given'})`, usage };
  const text = (data.output?.message?.content || []).map((c) => c.text || '').join('').trim(); // thinking parts have no "text" and are left out
  return text ? { text, usage } : { problem: 'the answer was empty', usage };
}

/**
 * Asks the models in order until one gives a complete answer.
 * Returns { text, modelId, usage, tried } or throws an Error with `tried` ([{ modelId, problem }]) and `answered` (a model did answer, but not completely).
 */
export async function converse({ system, user, maxTokens = LEAST_TOKENS, retries = 4, timeoutMs = 300000, oneAnswer = false }, { env = process.env, fetchImpl = fetch, wait = pause } = {}) {
  const { key, region, models } = bedrockConfig(env);
  if (!key) throw Object.assign(new Error('BEDROCK_API_KEY is not set.'), { tried: [] });
  const payload = JSON.stringify({
    ...(system ? { system: [{ text: system }] } : {}),
    messages: [{ role: 'user', content: [{ text: user }] }],
    inferenceConfig: { maxTokens: Math.max(LEAST_TOKENS, maxTokens) },
  });
  const tried = [];
  for (const modelId of models) {
    let problem = 'no answer', answered = false;
    for (let attempt = 0; attempt < retries; attempt++) {
      let answer;
      try {
        const res = await fetchImpl(`https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(modelId)}/converse`, {
          method: 'POST', body: payload, signal: AbortSignal.timeout(timeoutMs),
          headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', accept: 'application/json' },
        });
        answer = readAnswer(res.status, await res.text(), key);
      } catch (e) {
        answer = { problem: e.name === 'TimeoutError' ? 'too slow' : 'connection problem', again: true };
      }
      if (answer.text) return { text: answer.text, modelId, usage: answer.usage, tried };
      problem = answer.problem;
      answered ||= !!answer.usage; // it did answer, but we cannot use it (for example cut off)
      if (!answer.again) break;
      if (attempt < retries - 1) await wait(2000 * 2 ** attempt);
    }
    tried.push({ modelId, problem, answered });
    if (answered && oneAnswer) break; // the report allows two answers a day, so an unusable one counts as one
  }
  throw Object.assign(new Error(`No model gave a complete answer. ${tried.map((t) => `${t.modelId}: ${t.problem}`).join('; ')}.`), { tried, answered: tried.some((t) => t.answered) });
}

/** Takes the JSON object out of an answer, also when it is wrapped in ```json marks or a sentence. */
export function parseJson(text) {
  if (!text) return null;
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let t = (fence ? fence[1] : text).trim();
  if (!t.startsWith('{')) t = t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1);
  try { return JSON.parse(t); } catch { return null; }
}

export const usageLine = (u) => (u ? `${u.inputTokens ?? '?'} in / ${u.outputTokens ?? '?'} out` : 'not given');
