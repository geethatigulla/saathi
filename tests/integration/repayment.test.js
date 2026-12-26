// After the sanction: interest, EMI and payments, the full "status" asked in any words, and updates that waited. Twilio is faked. Run with: npm test
process.env.SAATHI_STORE = 'memory';
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'test' });
import test from 'node:test';
import assert from 'node:assert/strict';
const sent = [];
globalThis.fetch = async (url, o) => { sent.push(new URLSearchParams(String(o?.body || '')).get('Body') || ''); return new Response('{"sid":"SMtest"}', { status: 201 }); };
const P = await import('../../server/portal/portal.js');
const channel = await import('../../server/bot/channel.js');
const store = await import('../../server/core/store.js');
const { twKey } = await import('../../server/core/keys.js');
const { asksLoan } = await import('../../server/bot/understand.js');
const { loanOf, addMonths, emiFor } = await import('../../public/js/shared/loan.js');
const { combine } = await import('../../server/whatsapp/twilio.js');
const { istDay } = await import('../../server/core/time.js');

const DAY = 86400_000, ago = n => istDay(new Date(Date.now() - n * DAY));
let no = 0;
async function setup(lang = 'en') {
  const who = `98760000${String(++no).padStart(2, '0')}`, wa = `whatsapp:+91${who}`, key = twKey(wa), v = await P.addVillage({ state: 'KA', district: 'Mandya', name: `Loan Village ${no}` });
  const op = { role: 'operator', phone: '9800000001', name: 'Asha', villages: [v.id] }, bank = { role: 'bank', phone: '9811111122', name: 'Kiran', org: 'State Bank of India', state: 'KA', districts: [] };
  const go = input => channel.receive(key, wa, input, {}, { deliverNow: false }), say = async text => (await go({ kind: 'text', text })).map(m => m.text || m.caption || '').join('\n\n');
  await say(v.code); await go({ kind: 'choice', id: `lang:${lang}` }); await go({ kind: 'choice', id: 'con:yes' });
  const id = (await channel.loadState(key)).appId; assert.ok(id);
  await P.setStage(op, id, 'applied', { bank: 'State Bank of India', ref: 'SBI-77' });
  const silent = async () => {   // they last wrote more than 24 hours ago
    const old = new Date(Date.now() - 25 * 3600_000).toISOString(), st = await channel.loadState(key);
    if (st) await store.set(`saathi:bot:${key}`, JSON.stringify({ ...st, heardAt: old })); await channel.setChat(key, [{ who: 'applicant', at: old, text: 'hi' }]);
  };
  const forget = async () => { await store.del(`saathi:bot:${key}`); await store.del(`saathi:chat:${key}`); assert.equal(await channel.loadState(key), null); };
  return { key, v, op, bank, go, say, id, silent, forget, channelStep: async () => (await channel.loadState(key)).step, rec: async () => JSON.parse(await store.get(`saathi:app:${id}`)) };
}
const terms = { rate: '12', months: '12', emi: '' };

test('the sums: EMI, payments, what is left, late and finished', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28'); assert.equal(addMonths('2027-11-15', 3), '2028-02-15');
  assert.equal(emiFor(100000, 12, 12), 8885); assert.equal(emiFor(12000, 0, 12), 1000);
  const d = { disbursed: 100000, rate: 12, months: 12, emi: 8885, firstEmi: '2027-01-10' }, on = '2027-01-10', two = [{ on, amount: 8885 }, { on: '2027-02-10', amount: 8885 }];
  const l = loanOf(d, two, '2027-03-01');
  assert.deepEqual([l.total, l.interest, l.paid, l.count, l.left, l.leftCount, l.next, l.last, l.late], [106620, 6620, 17770, 2, 88850, 10, '2027-03-10', '2027-12-10', 0]);
  assert.equal(loanOf(d, two, '2027-03-10').late, 0, 'due today is not late'); const late = loanOf(d, two, '2027-04-11'); assert.deepEqual([late.late, late.lateAmount], [2, 17770]);
  const part = loanOf(d, [{ on, amount: 10000 }], '2027-02-15'); assert.deepEqual([part.count, part.left, part.lateAmount], [1, 96620, 7770]);
  const end = loanOf(d, [{ on, amount: 106620 }], '2027-02-15'); assert.deepEqual([end.done, end.count, end.left, end.next, end.doneOn, end.late], [true, 12, 0, null, on, 0]);
  assert.equal(loanOf({ disbursed: 5000 }, [], on), null, 'nothing is made up while the terms are missing');
});

test('two months after the payout, in a chat already forgotten: status tells everything, asked in any words', async () => {
  const s = await setup(); sent.length = 0;
  await P.setStage(s.bank, s.id, 'sanctioned', { sanctioned: '100000', sanctionedOn: ago(75), ...terms });
  assert.match(sent.at(-1), /sanctioned ₹1,00,000[\s\S]*EMI: ₹8,885 a month for 12 months\. Interest: 12% a year\. In all you repay ₹1,06,620/);
  await P.setStage(s.bank, s.id, 'disbursed', { disbursed: '100000', disbursedOn: ago(70) });
  assert.match(sent.at(-1), /First EMI: \d/);
  assert.match(await s.say('status'), /Paid: 0 of 12 EMIs[\s\S]*Not recorded as paid yet: 2 EMI/, 'time passing is not a payment');
  await P.recordPayment(s.bank, s.id, { amount: '8885', on: ago(39), seen: 0 }); assert.match(sent.at(-1), /payment of ₹8,885[\s\S]*Paid: 1 of 12 EMIs\. Left to pay: ₹97,735/);
  await P.recordPayment(s.op, s.id, { amount: '8885', on: ago(8), seen: 1 });
  assert.equal(sent.length, 4, 'one message for each step');
  assert.match((await s.channelStep()), /^q:/); const mid = await s.say('how much is remaining in my loan'); assert.match(mid, /Left to pay: \*₹88,850\*/); assert.match(mid, /Your name\?$/, 'midway through the questions: answered, then the same question');
  await s.forget();
  const full = [/Given to the bank · State Bank of India · SBI-77/, /Sanctioned ₹1,00,000/, /Money paid out ₹1,00,000/, /EMI: ₹8,885 a month, 12 months, 12% interest a year/, /In all: ₹1,06,620 \(interest ₹6,620\)/, /Paid: 2 of 12 EMIs \(₹17,770\)/, /Left to pay: \*₹88,850\* \(10 EMIs\)/, /Next EMI: /, /Last EMI: /];
  for (const q of ['status', 'how much is left to pay', 'what happened to my loan', 'mera kitna baki hai', 'How many EMIs have I paid?']) { const r = await s.say(q); for (const f of full) assert.match(r, f, q); await s.forget(); }
});

test('an update WhatsApp would not take comes first when they write again, once', async () => {
  const s = await setup(); await s.silent(); sent.length = 0;
  await P.setStage(s.bank, s.id, 'review'); await P.bankNote(s.bank, s.id, 'Shop photo'); await P.setStage(s.bank, s.id, 'sanctioned', { sanctioned: '100000', ...terms });
  assert.equal(sent.length, 0); assert.equal((await s.rec()).missed.length, 3);
  const r = await s.say('hello'); assert.match(r, /^📬 \*Updates while you were away\*[\s\S]*is checking[\s\S]*Shop photo[\s\S]*sanctioned ₹1,00,000/);
  const a = await s.rec(); assert.equal(a.missed.length, 0); assert.equal(a.asks[0].told.ok, true, 'the village Saathi and the bank see that they know now');
  assert.doesNotMatch(await s.say('status'), /while you were away/);
  await s.forget(); await P.setStage(s.bank, s.id, 'disbursed', { disbursed: '100000', disbursedOn: ago(0) });
  assert.match(await s.say('hi'), /^📬\n\n🎉 Saathi update/, 'also after the chat was forgotten');
});

test('payments: no double entry, no wrong amounts or days, a mistake can be taken back, and the end is told', async () => {
  const s = await setup();
  const bad = (p, status, why) => assert.rejects(p, e => { assert.equal(e.status, status, e.message); return true; }, why);
  await bad(P.recordPayment(s.bank, s.id, { amount: 10, on: ago(0), seen: 0 }), 409, 'before the payout');
  await P.setStage(s.bank, s.id, 'sanctioned', { sanctioned: '12000', sanctionedOn: ago(50) }); assert.match(await s.say('status'), /Sanctioned ₹12,000/);
  await P.setStage(s.bank, s.id, 'disbursed', { disbursed: '12000', disbursedOn: ago(40) }); assert.match(await s.say('status'), /EMI details are not recorded yet/);
  await bad(P.saveTerms(s.bank, s.id, { rate: '90', months: '12' }), 400); await bad(P.saveTerms(s.bank, s.id, { rate: '10', months: '2.5' }), 400); await bad(P.saveTerms(s.bank, s.id, { rate: '10', months: '12', emi: '500' }), 400, 'would never be repaid');
  sent.length = 0; await P.saveTerms(s.bank, s.id, { rate: '0', months: '12' }); assert.match(sent.at(-1), /repayment details[\s\S]*₹1,000 a month for 12 months/);
  await bad(P.recordPayment(s.bank, s.id, { amount: 1000, on: ago(41), seen: 0 }), 400); await bad(P.recordPayment(s.bank, s.id, { amount: 1000, on: ago(-1), seen: 0 }), 400); await bad(P.recordPayment(s.bank, s.id, { amount: 12001, on: ago(1), seen: 0 }), 400);
  const both = await Promise.allSettled([0, 1].map(() => P.recordPayment(s.bank, s.id, { amount: 1000, on: ago(1), seen: 0 })));
  assert.deepEqual(both.map(x => x.status).sort(), ['fulfilled', 'rejected']); assert.equal((await s.rec()).paid.length, 1);
  await P.undoPayment(s.bank, s.id, (await s.rec()).paid[0].id); assert.match(sent.at(-1), /was removed[\s\S]*Paid: 0 of 12/);
  await P.recordPayment(s.bank, s.id, { amount: 12000, on: ago(0), seen: 0 }); assert.match(sent.at(-1), /fully repaid/); assert.match(await s.say('status'), /Fully repaid on/);
  const other = { role: 'operator', phone: '9800000002', name: 'B', villages: ['nope'] };
  await assert.rejects(P.recordPayment(other, s.id, { amount: 1, on: ago(0), seen: 1 }), 'another village');
});

test('a loan being repaid is not cleaned up; one with no EMI details is, 180 days after the payout', async () => {
  for (const [t, kept] of [[terms, true], [{}, false]]) {
    const s = await setup(); await P.setStage(s.bank, s.id, 'sanctioned', { sanctioned: '100000', sanctionedOn: ago(200), ...t }); await P.setStage(s.bank, s.id, 'disbursed', { disbursed: '100000', disbursedOn: ago(200) });
    const a = await s.rec(), old = new Date(Date.now() - 200 * DAY).toISOString(); await store.setKeep(`saathi:app:${s.id}`, JSON.stringify({ ...a, closedAt: old, updatedAt: old }));
    assert.equal((await P.villageView(s.op, s.v.id)).apps.length, kept ? 1 : 0);
  }
});

test('taken off the list by the village Saathi: they are told, now or when they write; deleting it themselves leaves nothing', async () => {
  let s = await setup(); sent.length = 0; await P.deleteApp(s.op, s.id); assert.match(sent.at(-1), /removed your application/);
  s = await setup(); await s.silent(); await P.deleteApp(s.op, s.id); assert.match(await s.say('hi'), /removed your application/);
  s = await setup(); await s.silent(); sent.length = 0; await s.say('delete'); await s.go({ kind: 'choice', id: 'del:yes' });
  assert.equal(sent.length, 0); assert.deepEqual(await channel.chatOf(s.key), []); assert.doesNotMatch(await s.say('hi'), /removed/);
});

test('status in Kannada, Hindi and Telugu has no English sentences or empty gaps', async () => {
  for (const [lang, q, re] of [['kn', 'ಎಷ್ಟು ಬಾಕಿ ಇದೆ', /ಬಾಕಿ: \*₹88,850\*/], ['hi', 'कितना बाकी है', /बाकी: \*₹88,850\*/], ['te', 'ఎంత బాకీ ఉంది', /మిగిలింది: \*₹88,850\*/]]) {
    const s = await setup(lang); await P.setStage(s.bank, s.id, 'sanctioned', { sanctioned: '100000', sanctionedOn: ago(75), ...terms }); await P.setStage(s.bank, s.id, 'disbursed', { disbursed: '100000', disbursedOn: ago(70) });
    for (const n of [0, 1]) await P.recordPayment(s.bank, s.id, { amount: 8885, on: ago(5), seen: n });
    await s.forget(); const r = await s.say(q); assert.match(r, re); assert.doesNotMatch(r, /\{\w+\}|undefined|NaN|Paid:|Left to pay/);
  }
});

test('which questions are about their own loan', () => {
  for (const q of ['what is my loan status', 'any update?', 'next emi', 'when is my next EMI', 'remaining amount of my loan emi', 'how much do i still owe', 'कितनी किस्त बाकी है', 'ಮುಂದಿನ ಕಂತು ಯಾವಾಗ', 'ఎన్ని వాయిదాలు కట్టాను']) assert.ok(asksLoan(q), q);
  for (const q of ['what is the emi for 50000', 'how much loan can I get', 'what documents are needed', 'do I need GST', 'I want another loan', 'my buyer has not paid the invoice', 'what is the interest for mudra', 'yes', 'tailoring']) assert.ok(!asksLoan(q), q);
});

test('a long text is sent as several messages, none over the limit and nothing lost', () => {
  const body = Array.from({ length: 60 }, (_, i) => `Line ${i} ${'x'.repeat(50)}`).join('\n'), out = combine([{ body, media: 'm' }]);
  assert.ok(out.length > 1 && out.every(p => p.body.length <= 1500)); assert.equal(out.map(p => p.body).join('\n'), body); assert.deepEqual(out.map(p => p.media), ['m', ...out.slice(1).map(() => undefined)]);
});
