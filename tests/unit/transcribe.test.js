// Voice notes to text, tested against stand-in answers (no real AI calls, no cost).
import test from 'node:test';
import assert from 'node:assert/strict';

Object.assign(process.env, { OPENAI_API_KEY: 'test-openai', GEMINI_API_KEY: 'test-gemini', AI_PROVIDER: 'openai', MOCK_AI: '0' });
const json = (status, o) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
let calls = [], openai, gemini;
globalThis.fetch = async url => { const to = String(url).includes('openai.com') ? 'openai' : 'gemini'; calls.push(to); return to === 'openai' ? openai() : gemini(); };
const { transcribe, outOfCredit, CAN_HEAR } = await import('../../server/ai/transcribe.js');
const hear = () => { calls = []; return transcribe(Buffer.alloc(900), 'audio/ogg', 'kn'); };

test('the chosen provider answers', async () => {
  assert.equal(CAN_HEAR, true);
  openai = () => json(200, { text: ' haudu ' });
  assert.equal(await hear(), 'haudu'); assert.deepEqual(calls, ['openai']);
});
test('no credit, a bad key or an outage goes to the backup at once', async () => {
  gemini = () => json(200, { candidates: [{ content: { parts: [{ text: 'haudu' }] } }] });
  for (const [status, error] of [[429, { type: 'insufficient_quota', message: 'You have no credits remaining.' }], [401, { message: 'bad key' }], [500, {}]]) {
    openai = () => json(status, { error });
    assert.equal(await hear(), 'haudu'); assert.deepEqual(calls, ['openai', 'gemini'], String(status));
  }
});
test('if both fail, the error is about the main one', async () => {
  openai = () => json(401, { error: { message: 'bad key' } }); gemini = () => json(403, { error: { message: 'no' } });
  await assert.rejects(hear(), /OpenAI 401/);
});
test('an empty account is told apart from a busy moment', () => {
  assert.ok(outOfCredit({ type: 'insufficient_quota', code: 'credit_balance_exhausted' }));
  assert.ok(!outOfCredit({ type: 'requests', code: 'rate_limit_exceeded', message: 'Rate limit reached for requests per min. Please try again in 20s.' }));
});
