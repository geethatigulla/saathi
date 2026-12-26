// Questions in the owner's own words: when the AI is asked, what it is told, and what is never sent on. No real AI is called.
process.env.SAATHI_STORE = 'memory'; process.env.ANTHROPIC_API_KEY = '';
import test from 'node:test';
import assert from 'node:assert/strict';
const channel = await import('../../server/bot/channel.js');
const { facts, problemWith, withoutPersonal, ask } = await import('../../server/ai/answer.js');
const { SCHEMES, withChanges } = await import('../../public/js/shared/schemes.js');

let n = 0;
/** A chat with a stand-in AI: reply(call) gives its result; calls keeps what it was told. */
async function person(reply, ...steps) {
  const key = `sim:answers-test-${String(++n).padStart(6, '0')}`, calls = [], ctx = { baseUrl: 'https://x.in', ask: async c => { calls.push(c); return reply(c); } };
  const say = async x => (await channel.receive(key, null, /^\w+:/.test(x) ? { kind: 'choice', id: x, text: x } : { kind: 'text', text: x }, ctx, { deliverNow: false })).map(m => m.text || m.caption);
  for (const s of steps) await say(s);
  return { say, calls, st: () => channel.loadState(key) };
}
const START = ['hi', 'lang:en', 'code:no', 'con:yes', 'want:loan'], INCOME = [...START, 'Lakshmi', 'activity:tailoring', 'stage:running', 'years:4', 'state:KA', 'place:Mysuru', 'Hunsur'];
const DONE = [...INCOME, '35000', 'amt:yes', '22000', 'amt:yes', 'pay:mixed', 'bank:24', '150000', 'amt:yes', 'machines', 'loans:none', 'overdue:n', 'gender:F', 'category:OBC', '34', 'shg:n', 'scheme5y:n', 'familyIncome:120000', 'sum:ok'];
const yes = () => ({ kind: 'answer', reply: 'It is 5%.' });

test('a question is answered, then the same question is asked again and nothing is saved from it', async () => {
  const p = await person(yes, ...INCOME), out = await p.say('how much interest for Vishwakarma?');
  assert.equal(out[0], 'It is 5%.'); assert.match(out[1], /Monthly income/);
  const st = await p.st(); assert.equal(st.step, 'q:income'); assert.ok(!st.profile.monthlyIncome);
  await p.say('and how long to repay?'); assert.deepEqual(p.calls[1].before, [{ q: 'how much interest for Vishwakarma?', a: 'It is 5%.' }], 'a follow-up knows what was just said');
  assert.match((await p.say('35000'))[0], /₹35,000/); assert.equal(p.calls.length, 2, 'an answer does not go to the AI');
});
test('a number inside a question is not their income', async () => {
  const p = await person(yes, ...INCOME); assert.equal((await p.say('someone asked me 5000 rupees to get the loan, should i pay'))[0], 'It is 5%.');
});
test('not a question, not known, and no AI at all', async () => {
  let p = await person(() => ({ kind: 'not_question' }), ...INCOME); assert.match((await p.say('it changes every month sometimes good'))[0], /send the amount/);
  p = await person(() => ({ kind: 'unknown' }), ...INCOME); assert.match((await p.say('who won the match yesterday?'))[0], /will not guess/);
  p = await person(() => null, ...INCOME); assert.match((await p.say('why do you need this?'))[0], /find schemes that fit you/);
  assert.equal(await ask({ question: 'what is this?', lang: 'en', who: 'x', list: [], about: [] }), null, 'without a key nothing is sent');
});
test('nothing goes to the AI before they agree, and commands, names and simple replies never do', async () => {
  const p = await person(yes, 'hi', 'lang:en', 'code:no');
  await p.say('what will you do with my details?'); assert.equal(p.calls.length, 0);
  await p.say('con:yes'); await p.say('want:loan'); await p.say('Mohammed Abdul Rahman Khan Saheb'); assert.match((await p.st()).profile.name, /^Mohammed Abdul Rahman Khan Saheb$/i);
  for (const x of ['help', 'status', 'I want to talk to a person', 'stop', 'delete']) await p.say(x);
  assert.equal(p.calls.length, 0);
});
test('the AI is told where they are and what the fixed rules found, but not who they are', async () => {
  const p = await person(yes, ...DONE), out = await p.say('why does Stand-Up India not fit me?');
  assert.equal(out.length, 2, 'not the whole scheme list again');
  const told = p.calls[0].about.join('\n');
  assert.match(told, /Stand-Up India: does not fit them \(only for a first, new business\)/); assert.match(told, /MUDRA loan: fits them/); assert.match(told, /₹1,50,000/);
  assert.doesNotMatch(told, /Lakshmi|Hunsur|Mysuru|35,?000|22,?000|\b34\b|1,?20,?000/);
});
test('after the QR: fixed help for a refusal and thanks, the AI for the rest', async () => {
  const p = await person(yes, ...DONE, 'pick:mudra', 'docs:skip', 'app:yes');
  assert.match((await p.say('my loan was rejected'))[0], /reason, in writing/); await p.say('thank you'); assert.equal(p.calls.length, 0);
  assert.deepEqual(await p.say('what is the PIN for?'), ['It is 5%.']);
});

test('what identifies a person is taken out of the question', () => {
  assert.equal(withoutPersonal('I am Lakshmi Devi, call 98765 43210', 'Lakshmi Devi'), 'I am [name] [name], call [number]');
  assert.equal(withoutPersonal('PAN ABCDE1234F, aadhaar 1234 5678 9012, a.b@c.in', ''), 'PAN [ID], aadhaar [number], [email]');
  assert.equal(withoutPersonal('ನನ್ನ ಹೆಸರು ಲಕ್ಷ್ಮಿ', 'ಲಕ್ಷ್ಮಿ'), 'ನನ್ನ ಹೆಸರು [name]'); assert.equal(withoutPersonal('can I get 200000 or 5 lakh?', 'Ravi'), 'can I get 200000 or 5 lakh?');
});
test('a reply with an amount, percentage or site that is not in our data is never sent', () => {
  const src = facts(withChanges({}, '2026-12-26'));
  for (const s of SCHEMES) assert.ok(src.includes(s.name), s.name);
  for (const [t, l] of [['The first loan is ₹1 lakh at 5%.', 'en'], ['Up to ₹20,00,000.', 'en'], ['₹1,00,000 at 5%', 'en'], ['ముద్ర లోన్ ₹20 లక్షల వరకు ఉంటుంది.', 'te'], ['₹1 लाख, 5% ब्याज पर।', 'hi'], ['Apply at pmvishwakarma.gov.in or a CSC.', 'en'], ['Between ₹10 lakh and ₹1 crore.', 'en'], ['It depends on the bank.', 'en']]) assert.equal(problemWith(t, src, l), null, t);
  for (const [t, l] of [['The interest is 8.5%.', 'en'], ['You get ₹37 lakh.', 'en'], ['It is thirty seven lakh.', 'en'], ['वहाँ ₹37 लाख मिलते हैं।', 'hi'], ['Apply at mudra-loan-fast.com', 'en'], ['Call 9876543210.', 'en'], ['The first loan is ₹1 lakh.', 'te'], ['మొదటి ₹1 లakh లోన్', 'te'], ['x'.repeat(900), 'en'], ['', 'en']]) assert.ok(problemWith(t, src, l), t);
});
