// The AI provider layer, tested against stand-in answers (no real AI calls, no cost).
import test from 'node:test';
import assert from 'node:assert/strict';

Object.assign(process.env, { ANTHROPIC_API_KEY: 'test-claude', GEMINI_API_KEY: 'test-gemini', OPENAI_API_KEY: '', AI_PROVIDER: 'claude', MOCK_AI: '0' });
for (const k of ['ANTHROPIC_BASE_URL', 'CLAUDE_MODEL', 'CLAUDE_FAST_MODEL']) delete process.env[k];

let calls = []; let claudeAnswer; let geminiAnswer;
const json = (status, o) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  const to = String(url).includes('anthropic.com') ? 'claude' : String(url).includes('googleapis.com') ? 'gemini' : 'other';
  calls.push({ to, body: JSON.parse(init.body) });
  return to === 'claude' ? claudeAnswer() : geminiAnswer();
};
const claudeSays = (o, stop = 'end_turn') => () => json(200, { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: stop, usage: { input_tokens: 1, output_tokens: 1 },
  content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: JSON.stringify(o) }] });
const geminiSays = text => () => json(200, { candidates: [{ content: { parts: [{ text }] } }] });

const ai = await import('../lib/ai.js');
const agent = (await import('../api/agent.js')).default;
const readDoc = (await import('../api/read-doc.js')).default;
async function post(handler, body) {
  calls = [];
  const res = { statusCode: 0, setHeader() { }, end(t) { this.out = JSON.parse(t); } };
  await handler({ method: 'POST', headers: {}, socket: { remoteAddress: '1.1.1.1' }, body }, res);
  return res;
}
// What Claude accepts in one schema: at most 16 "or null" fields and 24 optional fields, and no extra properties.
function limits(s, t = { orNull: 0, optional: 0 }) {
  if (Array.isArray(s.type)) t.orNull++;
  if (s.properties) { assert.equal(s.additionalProperties, false); t.optional += Object.keys(s.properties).length - s.required.length; Object.values(s.properties).forEach(p => limits(p, t)); }
  if (s.items) limits(s.items, t);
  return t;
}

test('Claude is the main provider when chosen; Gemini is the backup', () => {
  assert.equal(ai.PROVIDER, 'claude');
  assert.deepEqual(ai.ORDER, ['claude', 'gemini']);
  assert.equal(ai.SERVER_TTS, false);
});

test('the conversation step sends Claude a form within its limits and gets every field back', async () => {
  claudeAnswer = claudeSays({ reply_local: 'ನಮಸ್ಕಾರ', reply_en: 'Hello', done: false, profile: { activity: 'Tailoring', sector: 'Manufacturing', gender: 'unknown', place: '', loanAmount: -1, expectedExtraIncome: 0, isNewVenture: null, existingLoans: [{ source: 'shg', amount: 5000, monthlyRatePct: 2, emi: -1 }] } });
  const r = await post(agent, { task: 'intake', lang: 'kn', turns: [{ role: 'user', content: 'I do tailoring' }] });
  assert.equal(r.statusCode, 200);
  assert.equal(r.out.profile.activity, 'Tailoring');
  assert.equal(r.out.profile.sector, 'manufacturing'); // letter case corrected
  for (const k of ['loanAmount', 'place', 'gender', 'isNewVenture', 'age']) assert.equal(r.out.profile[k], null, k); // "not known" becomes null, as the page expects
  assert.equal(r.out.profile.expectedExtraIncome, 0); // a real zero stays
  assert.deepEqual(r.out.profile.existingLoans, [{ source: 'shg', amount: 5000, monthlyRatePct: 2, emi: null }]);
  const b = calls[0].body;
  assert.equal(b.model, 'claude-opus-5-5');
  assert.ok(!('temperature' in b));
  const t = limits(b.output_config.format.schema);
  assert.ok(t.orNull <= 2 && t.optional === 0, JSON.stringify(t)); // 24 optional fields was refused as "too complex"
});

test('a document photo is sent to Claude as an image, before the question about it', async () => {
  claudeAnswer = claudeSays({ docType: 'pan', readable: true, issue: null, name: 'LAKSHMAMMA B', dobOrYear: null, idLast4: 'ABCDE1234F', vendor: null, amount: null, months: null, total: null, isSample: true, notes: null });
  const r = await post(readDoc, { image: 'A'.repeat(2000), expected: 'pan' });
  assert.equal(r.statusCode, 200);
  assert.equal(r.out.idLast4, '1234');
  const c = calls[0].body.messages[0].content;
  assert.deepEqual(c.map(x => x.type), ['image', 'text']);
  assert.deepEqual([c[0].source.media_type, c[0].source.data.length], ['image/jpeg', 2000]);
  const t = limits(calls[0].body.output_config.format.schema);
  assert.ok(t.orNull <= 16 && t.optional <= 24);
});

test('when Claude cannot answer, the same request goes to the backup', async () => {
  geminiAnswer = geminiSays('{"intent":"yes"}');
  const fails = {
    'bad key': () => json(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }),
    'no credit': () => json(400, { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }),
    'retired model': () => json(404, { type: 'error', error: { type: 'not_found_error', message: 'model' } }),
    'declined': claudeSays({}, 'refusal'),
    'cut off': claudeSays({}, 'max_tokens')
  };
  for (const [why, answer] of Object.entries(fails)) {
    claudeAnswer = answer;
    const r = await post(agent, { task: 'confirm', text: 'haudu' });
    assert.deepEqual([r.statusCode, r.out.intent, calls.at(-1).to], [200, 'yes', 'gemini'], why);
  }
});

test('if every provider fails, the message is about the main one', async () => {
  claudeAnswer = () => json(402, { type: 'error', error: { type: 'billing_error', message: 'billing' } });
  geminiAnswer = () => json(403, { error: { message: 'no' } });
  const r = await post(agent, { task: 'confirm', text: 'ok' });
  assert.equal(r.statusCode, 502);
  assert.match(r.out.error, /out of credit/);
});

test('voice notes skip Claude, which cannot hear', async () => {
  geminiAnswer = geminiSays('haudu'); calls = [];
  assert.equal(await ai.transcribe(Buffer.alloc(900), 'audio/ogg', 'kn'), 'haudu');
  assert.deepEqual(calls.map(c => c.to), ['gemini']);
});
