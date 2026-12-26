// Nothing done in the open demo village reaches a phone, whoever does it. Twilio is faked here. Run with: npm test
process.env.SAATHI_STORE = 'memory';
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'test' });   // read when the modules load
import test from 'node:test';
import assert from 'node:assert/strict';
const sent = [];
let answer = 201;
globalThis.fetch = async (url, o) => { sent.push({ url: String(url), body: String(o?.body || '') }); return new Response('{"sid":"SMtest"}', { status: answer }); };
const P = await import('../../server/portal/portal.js');
const channel = await import('../../server/bot/channel.js');
const { twKey } = await import('../../server/core/keys.js');

const phone = '9876512345', key = twKey(`whatsapp:+91${phone}`);
const given = async villageId => {   // a real login with this village, and an applicant Saathi could message
  const op = { role: 'operator', phone: '9800000001', name: 'Asha', villages: [villageId] };
  const a = await P.addApp(op, { villageId, name: 'Real Person', phone, schemeId: 'mudra', amount: 50000 });
  return P.setStage(op, a.id, 'applied', { bank: 'Canara Bank' });
};

test('the demo village never messages a phone, and a real village still does', async () => {
  assert.ok(channel.canPush(key), 'this phone could be messaged');
  await channel.receive(key, `whatsapp:+91${phone}`, { kind: 'text', text: 'hi' }, {}, { deliverNow: false });
  const { op } = await P.demoLogin('operator');
  const inDemo = await given(op.villages[0]);
  assert.equal(inDemo.stage, 'applied');
  assert.equal(sent.length, 0, 'nothing leaves the demo village');
  assert.ok(!inDemo.history.some(h => /sent to the applicant/.test(h.what)), 'and it is not recorded as sent');
  // the demo bank officer cannot reach them either
  const bank = await P.actorFor((await P.demoLogin('bank')).token);
  await assert.rejects(P.bankNote(bank, inDemo.id, 'Pay Rs 999'), e => e.status === 403);
  assert.equal(sent.length, 0);

  const v = await P.addVillage({ state: 'KA', district: 'Mandya', name: 'Kodagahalli' });
  const real = await given(v.id);
  assert.equal(sent.length, 1); assert.match(sent[0].url, /twilio/); assert.ok(real.history.some(h => /sent to the applicant/.test(h.what)));
});

test('the history says what really happened: sending failed, or the 24 hours are over', async () => {
  const v = await P.addVillage({ state: 'KA', district: 'Mandya', name: 'Second Village' }), said = a => a.history.at(-1).what;
  answer = 400; assert.match(said(await given(v.id)), /^Not sent on WhatsApp: sending failed/);
  answer = 201; assert.match(said(await given(v.id)), /^Update sent/);
  const old = new Date(Date.now() - 25 * 3600_000).toISOString(), n = sent.length;
  await channel.setChat(key, [{ who: 'applicant', at: old, text: 'hi' }, { who: 'saathi', at: new Date().toISOString(), text: 'later' }]);
  assert.match(said(await given(v.id)), /^Not sent on WhatsApp: the applicant last wrote more than 24 hours ago/);
  assert.equal(sent.length, n, 'not even tried');
});
