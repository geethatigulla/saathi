// WhatsApp through Twilio: numbered options, TwiML replies, signature check. Run with: npm test
process.env.SAATHI_STORE = 'memory';
process.env.TWILIO_AUTH_TOKEN = 'test-token';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
const tw = await import('../../server/whatsapp/twilio.js');
const { default: handler } = await import('../../api/twilio.js');

const URL_ = 'http://localhost:3000/api/twilio';
const sign = params => createHmac('sha1', 'test-token').update(URL_ + Object.keys(params).sort().map(k => k + params[k]).join('')).digest('base64');
let n = 0;
function send(body, { badSig = false } = {}) {
  const params = { From: 'whatsapp:+919900000001', To: 'whatsapp:+14155238886', Body: body, NumMedia: '0', MessageSid: 'SM' + (++n) };
  const raw = new URLSearchParams(params).toString();
  return new Promise(resolve => {
    const req = { method: 'POST', headers: { host: 'localhost:3000', 'x-twilio-signature': badSig ? 'nope' : sign(params) }, rawBody: raw };
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b = '') { resolve({ status: this.statusCode, xml: String(b) }); } };
    handler(req, res);
  });
}

test('options are numbered with a "reply with the number" line', () => {
  const r = tw.render({ kind: 'buttons', text: 'Pick', buttons: [{ id: 'a', title: 'Yes' }, { id: 'b', title: 'No' }] }, 'en');
  assert.match(r.body, /\*1\.\* Yes\n\*2\.\* No/); assert.match(r.body, /Reply with a number/); assert.deepEqual(r.ids, ['a', 'b']);
});
test('TwiML escapes text and keeps message order', () => {
  const x = tw.twiml([{ body: 'a < b & c' }, { body: 'two', media: 'https://x/q.png' }]);
  assert.match(x, /<Message><Body>a &lt; b &amp; c<\/Body><\/Message><Message><Body>two<\/Body><Media>https:\/\/x\/q.png<\/Media><\/Message>/);
});
test('signature matches whichever spelling of the address Twilio signed', () => {
  const p = { Body: 'hi', From: 'whatsapp:+1' };
  const sig = createHmac('sha1', 'test-token').update('https://a.example/api/twilio/' + 'Bodyhi' + 'Fromwhatsapp:+1').digest('base64');
  assert.equal(tw.signatureOk(['https://a.example/api/twilio', 'https://a.example/api/twilio/'], p, sig), true);
  assert.equal(tw.signatureOk(['https://a.example/api/twilio'], p, sig), false);
});
test('requests without a valid Twilio signature are refused', async () => assert.equal((await send('hi', { badSig: true })).status, 401));
test('a WhatsApp chat over Twilio, answering with numbers', async () => {
  let r = await send('hi');
  assert.match(r.xml, /\*3\.\* English/);
  r = await send('3');                       // English
  assert.match(r.xml, /village code[\s\S]*\*1\.\* No code/); assert.doesNotMatch(r.xml, /Reply with a number/, 'a code can be typed here');
  r = await send('1');                       // No code
  assert.match(r.xml, /not the government or a bank/);
  r = await send('1');                       // Yes, start
  assert.match(r.xml, /your name/i);
  r = await send('Test Owner');
  assert.match(r.xml, /\*1\.\* Tailoring/);
  r = await send('1');                       // Tailoring
  assert.match(r.xml, /running now/i);
});

test('a turn is combined into one WhatsApp message; an image starts its own and carries the text after it', () => {
  const parts = [{ body: 'one' }, { body: 'two' }, { body: 'caption', media: 'https://x/q.png' }, { body: 'after' }];
  assert.deepEqual(tw.combine(parts), [{ body: 'one\n\ntwo', media: undefined }, { body: 'caption\n\nafter', media: 'https://x/q.png' }]);
  assert.equal(tw.combine([{ body: 'a'.repeat(1000) }, { body: 'b'.repeat(1000) }]).length, 2, 'splits before the length limit');
});
test('two quick messages from one owner are handled one after the other', async () => {
  const ch = await import('../../server/bot/channel.js');
  const k = 'tw:test-lock-0001';
  await ch.receive(k, 'whatsapp:+1', { kind: 'text', text: 'hi' }, { baseUrl: 'http://x' }, { deliverNow: false });
  const [a, b] = await Promise.all([
    ch.receive(k, 'whatsapp:+1', { kind: 'text', text: '3' }, { baseUrl: 'http://x' }, { deliverNow: false }),
    ch.receive(k, 'whatsapp:+1', { kind: 'text', text: '1' }, { baseUrl: 'http://x' }, { deliverNow: false })
  ]);
  assert.match(a.map(m => m.text).join(' '), /village code/);   // "3" picked English
  assert.match(b.map(m => m.text).join(' '), /not the government/);            // then "1" = No code, against the updated state
});

test('numbers sent on WhatsApp show as the words they stand for in the village dashboard', async () => {
  const ch = await import('../../server/bot/channel.js'), k = 'tw:test-numbers-0001';
  const t = text => ch.receive(k, 'whatsapp:+919800000001', { kind: 'text', text }, { baseUrl: 'http://x' }, { deliverNow: false });
  await t('hi'); await t('3'); await t('1'); await t('1'); await t('Test Owner'); await t('1');
  assert.deepEqual((await ch.chatOf(k)).filter(m => m.who === 'applicant').map(m => m.text), ['hi', 'English', 'No code', 'Start', 'Test Owner', 'Tailoring']);
});
