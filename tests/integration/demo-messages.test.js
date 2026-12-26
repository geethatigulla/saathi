// What reaches a phone: nothing from the open demo without a login, and what a bank asks for once someone logs in. Twilio is faked here. Run with: npm test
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

test('an update that cannot reach a chat no longer kept is written in the history, not lost', async () => {
  const store = await import('../../server/core/store.js'), who = '9876500099', k = twKey(`whatsapp:+91${who}`), v = await P.addVillage({ state: 'KA', district: 'Mandya', name: 'Third Village' });
  const say = input => channel.receive(k, `whatsapp:+91${who}`, input, {}, { deliverNow: false });
  await say({ kind: 'text', text: v.code }); for (const id of ['lang:en', 'con:yes']) await say({ kind: 'choice', id });
  const { appId } = await channel.loadState(k); assert.ok(appId);
  await store.del(`saathi:bot:${k}`);   // what happens 30 days after their last message
  const a = await P.setStage({ role: 'operator', phone: '9800000001', name: 'Asha', villages: [v.id] }, appId, 'applied', { bank: 'Canara Bank' });
  assert.match(a.history.at(-1).what, /^Not sent on WhatsApp: their chat is over 30 days old/);
});

test('a bank asks for a paper: the applicant hears it, the village Saathi sees it and answers, the bank sees the answer', async () => {
  answer = 201;
  const { op: demoOp } = await P.demoLogin('operator'), vid = demoOp.villages[0], v = await P.getVillage(vid);
  await P.saveOfficial({ role: 'bank', phone: '9811111121', name: 'Ravi', org: 'SBI', state: v.state, districts: [v.district], password: 'test-pass-1' });
  const op = { role: 'operator', phone: '9822222221', name: 'Me', villages: [vid] }, bank = { ...(await P.listOfficials()).find(o => o.org === 'SBI') };
  const who = '9876500055', k = twKey(`whatsapp:+91${who}`), store = await import('../../server/core/store.js');
  const say = input => channel.receive(k, `whatsapp:+91${who}`, input, {}, { deliverNow: false });
  await say({ kind: 'text', text: (await P.villageView(op, vid)).village.code }); for (const id of ['lang:en', 'con:yes']) await say({ kind: 'choice', id });
  const { appId: id } = await channel.loadState(k), rec = async () => JSON.parse(await store.get(`saathi:app:${id}`));
  const put = async change => store.setKeep(`saathi:app:${id}`, JSON.stringify({ ...await rec(), ...change }));   // as if the file had been sent: that flow has its own tests
  await store.set(`saathi:bot:${k}`, JSON.stringify({ ...await channel.loadState(k), bankOk: 'x' }), 86400);   // the yes lives in the chat
  await put({ stage: 'applied', stageData: { bank: 'SBI', appliedOn: '2026-12-27' }, bankOk: 'x', sent: { bank: 'SBI', agreedAt: 'x', login: true } });

  let n = sent.length;
  let a = await P.bankNote(bank, id, 'Last 6 months bank statement');
  assert.equal(sent.length, n + 1, 'a real bank login reaches someone who joined the demo village');
  assert.match(decodeURIComponent(sent.at(-1).body).replace(/\+/g, ' '), /SBI asks: Last 6 months bank statement/); assert.ok(decodeURIComponent(sent.at(-1).body).includes(who));
  assert.equal(a.asks[0].told.ok, true);
  assert.equal((await P.villageView(op, vid)).apps.find(x => x.id === id).asks, 1, 'the village list marks it');

  // over 24 hours: said on the request; sent once they write again
  const chat = await channel.chatOf(k), old = new Date(Date.now() - 25 * 3600_000).toISOString(), st = await channel.loadState(k);
  await channel.setChat(k, chat.map(m => ({ ...m, at: old }))); await store.set(`saathi:bot:${k}`, JSON.stringify({ ...st, heardAt: old }), 86400);
  n = sent.length; a = await P.bankNote(bank, id, 'Shop photo');
  assert.equal(sent.length, n); assert.equal(a.asks[1].told.ok, false); assert.match(a.asks[1].told.what, /more than 24 hours ago/);
  await say({ kind: 'text', text: 'status' });
  n = sent.length; a = await P.tellAsk(op, id, a.asks[1].id);
  assert.equal(sent.length, n + 1); assert.equal(a.asks[1].told.ok, true);

  await assert.rejects(P.answerAsk(op, id, a.asks[1].id, '  '), /Write the answer/);
  await P.answerAsk(op, id, a.asks[1].id, 'He will bring it on Monday');
  const seen = await P.forBank(bank, await P.bankApp(bank, id));
  assert.equal(seen.asks[1].done.reply, 'He will bring it on Monday'); assert.equal(seen.asks[0].done, null);
  await assert.rejects(P.answerAsk(op, id, a.asks[1].id, 'again'), e => e.status === 409);
  await assert.rejects(P.tellAsk(op, id, 'nothing'), e => e.status === 404);

  // no login: still nothing
  n = sent.length;
  await assert.rejects(P.tellAsk({ ...demoOp, role: 'operator' }, id, a.asks[0].id), e => e.status === 403);
  await assert.rejects(P.answerAsk({ role: 'operator', phone: '9822222229', villages: [] }, id, a.asks[0].id, 'x'), e => e.status === 403);
  assert.equal(sent.length, n);

  // a request made before requests were kept on their own is still there to answer
  const { asks, ...before } = await rec(); await store.setKeep(`saathi:app:${id}`, JSON.stringify(before));
  assert.deepEqual(P.publicApp(await P.getApp(op, id)).asks.map(x => [x.text, x.done]), [['Last 6 months bank statement', null], ['Shop photo', null]]);
  a = await P.tellAsk(op, id, 'old0'); assert.equal(a.asks[0].told.ok, true);
});

test('a bank asks someone without WhatsApp: the request says the village Saathi must tell them', async () => {
  const v = await P.addVillage({ state: 'KA', district: 'Mandya', name: 'Fourth Village' }), op = { role: 'operator', phone: '9800000001', name: 'Asha', villages: [v.id] };
  const app = await P.addApp(op, { villageId: v.id, name: 'No Phone', schemeId: 'mudra', amount: 50000 }); await P.setStage(op, app.id, 'applied', { bank: 'Canara Bank' });
  const n = sent.length, a = await P.bankNote({ role: 'bank', phone: '9811111122', name: 'C', org: 'Canara Bank', state: 'KA', districts: [] }, app.id, 'PAN copy');
  assert.equal(sent.length, n); assert.match(a.asks[0].told.what, /no chat with Saathi/);
});
