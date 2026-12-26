// Questions about running the business: how they are reached, that figures are checked, and that the village never sees them.
process.env.SAATHI_STORE = 'memory'; process.env.ANTHROPIC_API_KEY = '';
import test from 'node:test';
import assert from 'node:assert/strict';
const channel = await import('../../server/bot/channel.js');
const P = await import('../../server/portal/portal.js');
const B = await import('../../server/core/business.js');
const { facts, problemWith } = await import('../../server/ai/answer.js');
const { withChanges } = await import('../../public/js/shared/schemes.js');
const { aboutBusiness } = await import('../../server/bot/understand.js');
const { workOut, fromSums } = await import('../../server/ai/sums.js');

let n = 0;
async function person(reply, ...steps) {
  const key = `sim:business-test-${String(++n).padStart(6, '0')}`, calls = [], ctx = { baseUrl: 'https://x.in', ask: async c => { calls.push(c); return reply(c); } };
  const send = async x => channel.receive(key, null, /^\w+:/.test(x) ? { kind: 'choice', id: x, text: x } : { kind: 'text', text: x }, ctx, { deliverNow: false });
  const say = async x => (await send(x)).map(m => m.text || m.caption);
  for (const s of steps) await say(s);
  return { key, say, send, calls, st: () => channel.loadState(key), seen: async () => JSON.stringify(await channel.chatOf(key)) };
}
const answer = () => ({ topic: 'business', kind: 'answer', reply: 'SECRET-REPLY about tax.' });
const START = ['hi', 'lang:en', 'code:no', 'con:yes'];

test('after agreeing they choose: a loan, or a question; and they can move between the two', async () => {
  const p = await person(answer, ...START.slice(0, 3)), first = await p.send('con:yes');
  assert.deepEqual(first[0].buttons.map(b => b.id), ['want:loan', 'want:ask']);
  assert.match((await p.say('want:ask'))[0], /village Saathi cannot see/);
  assert.match((await p.say('Do I need GST for my shop?'))[0], /SECRET-REPLY/); assert.equal((await p.st()).step, 'ask');
  await p.say('and if I also do repairs?'); assert.equal(p.calls[1].before[0].topic, 'business'); assert.ok(p.calls[1].topics.length);
  assert.match((await p.say('ask:loan'))[0], /name/i); await p.say('Lakshmi'); assert.match((await p.st()).profile.name, /^lakshmi$/i);
  await p.say('ask'); await p.say('what is a fair price?'); assert.equal((await p.st()).back, 'q:activity');
  assert.match((await p.say('Go to my loan'))[0], /business/i); assert.equal((await p.st()).step, 'q:activity');
  await p.say('ask'); await p.say('activity:tailoring'); assert.equal((await p.st()).step, 'q:stage', 'a button of the loan question still works');
});
test('a question typed at the choice is answered at once, and a first message about a loan skips the choice', async () => {
  let p = await person(answer, ...START); assert.match((await p.say('my buyer has not paid for two months'))[0], /SECRET-REPLY/);
  p = await person(answer, 'I need a loan of 2 lakh for my tailoring shop', 'lang:en', 'code:no'); assert.match((await p.say('con:yes'))[0], /name/i);
});
test('the village Saathi never sees a business question, asked anywhere, answered or not', async () => {
  const v = await P.addVillage({ state: 'KA', district: 'Mandya', name: 'Private Village' });
  for (const reply of [answer, () => null, () => ({ topic: 'business', kind: 'unknown' })]) {
    const p = await person(reply, 'I got a TAXWORD gst notice what to do', v.code, 'lang:en', 'con:yes', 'my gst TAXWORD notice came', 'ask:loan', 'Lakshmi');
    await p.say('what happens with my gst TAXWORD notice?'); await p.say('ask'); await p.say('TAXWORD again please');
    const seen = await p.seen(); assert.doesNotMatch(seen, /TAXWORD|SECRET-REPLY|chartered/); assert.match(seen, /Lakshmi/i, 'the loan part is still there');
    const { appId } = await p.st(); assert.doesNotMatch(JSON.stringify(await P.getApp({ role: 'operator', phone: '9800000001', name: 'Asha', villages: [v.id] }, appId)), /TAXWORD|SECRET-REPLY/);
    assert.ok(await channel.lastHeard(p.key) > Date.now() - 5000, 'updates can still be sent within 24 hours');
  }
});
test('a loan question the AI calls business is private too, and a loan answer is not hidden', async () => {
  const p = await person(answer, ...START, 'want:loan'); await p.say('how should I plan this HIDDENWORD thing?'); assert.doesNotMatch(await p.seen(), /HIDDENWORD/);
  const q = await person(() => ({ topic: 'loan', kind: 'answer', reply: 'It is 5%.' }), ...START, 'want:loan'); await q.say('how much interest for Vishwakarma?'); assert.match(await q.seen(), /Vishwakarma/);
});
test('not known, or no answer now: no guess, and where to check', async () => {
  let p = await person(() => ({ topic: 'business', kind: 'unknown' }), ...START, 'want:ask'); assert.match((await p.say('what is the GST rate on pickles?'))[0], /will not guess[\s\S]*chartered accountant/);
  p = await person(() => null, ...START, 'want:ask'); assert.match((await p.say('what is the GST rate on pickles?'))[0], /right now[\s\S]*gst\.gov\.in/);
});
test('without an AI key the chat goes straight to the loan, as before', async () => {
  const key = 'sim:business-test-nokey0', c = x => channel.receive(key, null, /:/.test(x) ? { kind: 'choice', id: x } : { kind: 'text', text: x }, {}, { deliverNow: false });
  for (const s of START.slice(0, 3)) await c(s); assert.match((await c('con:yes'))[0].text, /name/i);
});
test('delete removes everything, business questions included', async () => {
  const p = await person(answer, ...START, 'want:ask', 'Do I need GST?', 'delete', 'del:yes'); assert.equal(await p.st(), null); assert.equal(await p.seen(), '[]');
});

const topics = B.topicsOn({}, '2026-12-26'), src = facts(withChanges({}, '2026-12-26'), topics);
const check = (reply, question = '', sums = [], lang = 'en', own = []) => problemWith(reply, src, lang, { question, sums, own });
test('a business figure must be a checked rule or a sum that works out', () => {
  assert.equal(check('Above ₹40 lakh for goods and ₹20 lakh for services. Check gst.gov.in.'), null);
  assert.equal(check('The buyer must pay within 45 days.'), null);
  assert.equal(check('Charge ₹125.', 'cost is 100 rupees, I want 20% margin', ['100/(1-20/100)']), null);
  assert.equal(check('Divide ₹100 by 0.8: charge ₹125.', 'cost is 100 rupees, I want 20% margin', ['100/(1-20/100)']), null, 'a step of the sum');
  assert.equal(check('About ₹1.67 lakh a month.', 'sales are 20 lakh a year', ['2000000/12']), null);
  assert.equal(check('₹125 ಬೆಲೆ ಇಡಿ, 20% ಲಾಭ ಸಿಗುತ್ತದೆ.', '100 ರೂಪಾಯಿ ಖರ್ಚು, 20% ಲಾಭ ಬೇಕು', ['100/(1-20/100)'], 'kn'), null);
  assert.equal(check('At ₹15 lakh you are below ₹20 lakh.', 'my sales are 15 lakh', [], 'en', ['1500000']), null, 'their own sales');
  assert.ok(check('At ₹16 lakh you are below it.', 'my sales are 15 lakh', [], 'en', ['1600000']), 'they never said this');
  assert.ok(check('Charge ₹130.', 'cost is 100 rupees, I want 20% margin', ['100/(1-20/100)']), 'a wrong result');
  assert.ok(check('GST on this is 18%.'), 'a rate from memory'); assert.ok(check('The penalty is ₹10,000.'));
  assert.ok(check('Yes, the limit is ₹75 lakh.', 'is the GST limit 75 lakh?'), 'their wrong figure is not repeated as true');
  assert.ok(check('Yes, the limit is ₹75 lakh.', 'is the GST limit 75 lakh?', ['7500000']), 'one number is not a sum');
  assert.ok(check('Pay 12% tax.', 'my sales are 1200000', ['1200000/12']), 'a plain constant is not a rate');
  assert.ok(check('Register at gst-help-fast.com.')); assert.ok(problemWith('Charge ₹125.', src, 'en'), 'sums do not count for loans');
});
test('sums: plain arithmetic only', () => {
  assert.equal(workOut('(2+3)*4').value, 20); assert.equal(workOut('₹1,00,000 × 2').value, 200000);
  for (const bad of ['', '2+', '1/0', '(2+3', '2 3 process.exit()', 'a+1', '2**3']) assert.equal(workOut(bad), null, bad);
  assert.deepEqual(fromSums(['999*2'], [5]), []); assert.deepEqual(fromSums(['5*2', '10-5'], [5]), [5, 10, 10, 5, 5]);
});
test('rules that are too old or switched off are not given to the AI; a check brings them back', async () => {
  const old = B.businessFacts(B.topicsOn({}, '2027-03-01')); assert.doesNotMatch(old, /₹40 lakh|45 days/); assert.match(old, /no checked rules/);
  assert.match(B.businessFacts(B.topicsOn({}, '2027-01-27')), /not checked lately[\s\S]*₹40 lakh/);
  assert.match(B.businessFacts(B.topicsOn({ gst: { checkedOn: '2027-02-28' } }, '2027-03-01')), /₹40 lakh/);
  let d = await B.adminTopics(); d = await B.markTopic({ rev: d.rev, id: 'gst', what: 'off' }); assert.doesNotMatch(B.businessFacts(await B.loadTopics()), /₹40 lakh/);
  await assert.rejects(B.markTopic({ rev: d.rev - 1, id: 'gst', what: 'on' }), /another window/); await assert.rejects(B.markTopic({ rev: d.rev, id: 'gst', what: 'constructor' }), /not in Saathi/);
  await B.markTopic({ rev: d.rev, id: 'gst', what: 'on' }); assert.match(B.businessFacts(await B.loadTopics()), /₹40 lakh/);
});
test('business words are known in four languages, and loan words are not among them', () => {
  for (const t of ['Do I need GST?', 'ನನಗೆ ತೆರಿಗೆ ನೋಟಿಸ್ ಬಂದಿದೆ', 'जीएसटी का नोटिस आया', 'నాకు పన్ను నోటీసు వచ్చింది', 'my buyer has not paid']) assert.ok(aboutBusiness(t), t);
  for (const t of ['how much interest for Vishwakarma?', 'when will I get the loan', 'ಸಾಲ ಯಾವಾಗ ಸಿಗುತ್ತೆ', 'लोन कब मिलेगा', 'లోన్ ఎప్పుడు వస్తుంది']) assert.ok(!aboutBusiness(t), t);
});
