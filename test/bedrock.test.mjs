import test from 'node:test';
import assert from 'node:assert/strict';
import { converse, readAnswer, parseJson, bedrockConfig, shortReason } from '../scripts/lib/bedrock.mjs';

const env = { BEDROCK_API_KEY: 'made-up-key' };
const good = (text, extra = {}) => JSON.stringify({ stopReason: 'end_turn', usage: { inputTokens: 5, outputTokens: 2 }, output: { message: { content: [{ reasoningContent: { reasoningText: { text: 'thinking' } } }, { text }] } }, ...extra });
const fake = (answers, calls = []) => async (url, o) => { calls.push({ url, o }); const [status, body] = answers.shift(); return { status, text: async () => body }; };

test('Bedrock: when the first model is refused, the second one answers', async () => {
  const calls = [];
  const r = await converse({ user: 'hi' }, { env, fetchImpl: fake([[400, '{"message":"data retention"}'], [200, good('red')]], calls) });
  assert.equal(r.text, 'red');
  assert.equal(r.modelId, 'global.anthropic.claude-sonnet-4-6');
  assert.deepEqual(r.tried, [{ modelId: 'global.anthropic.claude-opus-5-6', problem: 'HTTP 400: data retention', answered: false }]);
  assert.match(calls[0].url, /bedrock-runtime\.us-east-1\..*claude-opus-5-6\/converse$/);
});
test('Bedrock: no temperature, and never less than 8000 output tokens', async () => {
  const calls = [];
  await converse({ user: 'hi', maxTokens: 50 }, { env, fetchImpl: fake([[200, good('ok')]], calls) });
  assert.deepEqual(JSON.parse(calls[0].o.body).inferenceConfig, { maxTokens: 8000 });
});
test('Bedrock: cut-off, refused and empty answers are failures, even when they carry text', () => {
  assert.match(readAnswer(200, good('half an ans', { stopReason: 'max_tokens' })).problem, /cut off/);
  assert.match(readAnswer(200, good('I cannot', { stopReason: 'refusal' })).problem, /refused/);
  assert.match(readAnswer(200, good('')).problem, /empty/);
  assert.equal(readAnswer(200, good('half', { stopReason: 'max_tokens' })).text, undefined);
});
test('Bedrock: busy answers are tried again, and the key never appears in an error', async () => {
  const waits = [];
  await assert.rejects(converse({ user: 'hi', retries: 2 }, { env, wait: async (ms) => waits.push(ms), fetchImpl: fake([[429, ''], [503, ''], [403, ''], [403, '']]) }), (e) => !e.message.includes('made-up-key') && e.tried.length === 2);
  assert.deepEqual(waits, [2000]);
});
test('Bedrock: empty settings fall back to the defaults, and a missing key is said clearly', async () => {
  assert.equal(bedrockConfig({ AWS_REGION: '', BEDROCK_MODEL_IDS: '' }).models.length, 2);
  await assert.rejects(converse({ user: 'hi' }, { env: {} }), /BEDROCK_API_KEY is not set/);
  assert.deepEqual(parseJson('Sure: ```json\n{"a":1}\n```'), { a: 1 });
});
test('Bedrock: the reason of a refusal is printed short, without key, account number or address', () => {
  const said = shortReason(JSON.stringify({ message: 'User: arn:aws:iam::123456789012:user/BedrockAPIKey-x is not allowed with made-up-key for account 123456789012, see https://example.test/help. ' + 'word '.repeat(80) }), 'made-up-key');
  assert.match(said, /is not allowed with \[hidden\] for account \[hidden\], see \[link\]/);
  assert.ok(said.length <= 203 && !/made-up-key|123456789012|arn:/.test(said));
  assert.equal(shortReason('<html>no json</html>'), '');
});
test('Bedrock: an answer that came but was cut off is marked, a connection problem is not', async () => {
  const cut = good('half', { stopReason: 'max_tokens' });
  await assert.rejects(converse({ user: 'hi' }, { env, fetchImpl: fake([[200, cut], [200, cut]]) }), (e) => e.answered === true);
  await assert.rejects(converse({ user: 'hi' }, { env, fetchImpl: fake([[400, ''], [403, '']]) }), (e) => e.answered === false);
});
test('Bedrock: with "oneAnswer" a cut-off answer is not followed by another model, a refusal is', async () => {
  const cut = good('half', { stopReason: 'max_tokens' });
  const stop = fake([[200, cut], [200, good('second')]]);
  await assert.rejects(converse({ user: 'hi', oneAnswer: true }, { env, fetchImpl: stop }), (e) => e.tried.length === 1 && e.answered);
  assert.equal((await converse({ user: 'hi', oneAnswer: true }, { env, fetchImpl: fake([[400, ''], [200, good('second')]]) })).text, 'second');
});
