// Replies in the owner's own words: when the AI reads them, what it is told, and what its answer may do. No real AI is called.
process.env.SAATHI_STORE = 'memory'; process.env.ANTHROPIC_API_KEY = '';
import test from 'node:test';
import assert from 'node:assert/strict';
const channel = await import('../../server/bot/channel.js');
const { read } = await import('../../server/ai/read.js');
await (await import('../fresh-schemes.js')).default();

let n = 0;
/** A chat with a stand-in AI. meant: message -> what the AI makes of it; anything else is null, as when the AI is off. */
async function person(meant, ...steps) {
  const key = `sim:reading-test-${String(++n).padStart(6, '0')}`, calls = [];
  const ctx = { baseUrl: 'https://x.in', ask: async () => ({ kind: 'answer', reply: 'Because of the rules.' }), read: async c => { calls.push(c); const m = meant[c.text]; return m ? { choice: '', answers: [], reply: '', ...m } : null; } };
  const say = async x => (await channel.receive(key, null, /^\w+:\S+$/.test(x) ? { kind: 'choice', id: x, text: x } : { kind: 'text', text: x }, ctx, { deliverNow: false })).map(m => m.text || m.caption);
  for (const s of steps) await say(s);
  return { say, calls, st: () => channel.loadState(key) };
}
const A = (...pairs) => ({ kind: 'answer', answers: pairs.map(([key, value]) => ({ key, value })) });
const START = ['hi', 'lang:en', 'code:no', 'con:yes', 'want:loan'], BUSINESS = [...START, 'Shiva'], INCOME = [...BUSINESS, 'activity:tailoring', 'stage:running', 'years:4', 'state:KA', 'place:Mysuru', 'Hunsur'];
const SUMMARY = [...INCOME, '35000', 'amt:yes', '22000', 'amt:yes', 'pay:mixed', 'bank:24', '150000', 'amt:yes', 'machines', 'loans:none', 'overdue:n', 'gender:F', 'category:OBC', '34', 'shg:n', 'scheme5y:n', 'familyIncome:120000'];

test('plain answers are not sent to the AI', async () => {
  const p = await person({}, ...INCOME); assert.equal(p.calls.length, 0);
  await p.say('35 thousand'); await p.say('yes'); assert.equal(p.calls.length, 0); assert.equal((await p.st()).profile.monthlyIncome, 35000);
});
test('an answer in their own words is taken, said back, and the next question follows', async () => {
  const p = await person({ 'i stitch blouses': A(['activity', 'tailoring']) }, ...BUSINESS), out = await p.say('i stitch blouses');
  assert.match(out[0], /Got it: \*Tailoring\*/); assert.match(out[1], /Running now/); assert.equal((await p.st()).profile.activityId, 'tailoring');
});
test('"22" is not a business: the AI says so in its own words, and nothing is saved', async () => {
  const p = await person({ 22: { kind: 'unclear', reply: 'I saw 22. What work do you do?' } }, ...BUSINESS), out = await p.say('22');
  assert.equal(out[0], 'I saw 22. What work do you do?'); assert.match(out[1], /Your business/);
  const st = await p.st(); assert.equal(st.step, 'q:activity'); assert.ok(!st.profile.activity);
});
test('several answers at once: the later ones are read back when their question comes', async () => {
  const t = 'Ravi here, tailoring for 4 years, earn 30000', p = await person({ [t]: A(['name', 'Ravi'], ['activity', 'tailoring'], ['income', '30000']) }, ...START), out = await p.say(t);
  assert.match(out[0], /Ravi/); assert.match(out[1], /From what you told me:\n\*Tailoring\*. Right/);
  for (const x of ['amt:yes', 'stage:running', 'years:4', 'state:KA', 'place:Mysuru']) await p.say(x);
  assert.match((await p.say('Hunsur'))[0], /₹30,000/); assert.ok(!(await p.st()).profile.monthlyIncome, 'not before they say yes');
});
test('amounts are always read back, and a value that does not fit the question is never saved', async () => {
  const p = await person({ 'about 1000 a day': A(['income', '30000']), 'a lot of money': A(['income', 'lots']), 'very little': A(['income', '5']) }, ...INCOME);
  for (const t of ['a lot of money', 'very little']) { await p.say(t); assert.equal((await p.st()).step, 'q:income', t); }
  assert.match((await p.say('about 1000 a day'))[0], /₹30,000.*Right/); assert.ok(!(await p.st()).profile.monthlyIncome);
  const b = await person({ 'some thing odd': A(['activity', '22']) }, ...BUSINESS); await b.say('some thing odd'); assert.ok(!(await b.st()).profile.activity);
});
test('an earlier answer is corrected in the middle, then they are back at their question', async () => {
  const p = await person({ 'sorry it is dairy, i earn 40000': A(['activity', 'dairy'], ['income', '40000']), 'wrong business, i farm goats': A(['activity', 'Goat farming']) }, ...INCOME);
  assert.match((await p.say('sorry it is dairy, i earn 40000'))[0], /Dairy\*. Right/);
  assert.match((await p.say('amt:yes'))[0], /₹40,000/, 'the present answer was not lost'); assert.equal((await p.st()).profile.activityId, 'dairy');
  await p.say('amt:yes'); assert.equal((await p.st()).step, 'q:expenses');
  await p.say('wrong business, i farm goats'); assert.match((await p.say('amt:yes'))[0], /make, sell/, 'what hangs on it is asked');
  await p.say('sector:manufacturing'); const st = await p.st(); assert.equal(st.step, 'q:expenses'); assert.equal(st.profile.activity, 'Goat farming');
});
test('"go back" asks the earlier question again', async () => {
  const p = await person({ 'go back please': A(['years', '']) }, ...BUSINESS, 'activity:tailoring', 'stage:running', 'years:4');
  assert.match((await p.say('go back please'))[0], /how long/); await p.say('years:7'); const st = await p.st(); assert.equal(st.step, 'q:state'); assert.equal(st.profile.yearsInBusiness, 7);
});
test('at the check of their details: a correction, then a clear go-ahead', async () => {
  const p = await person({ 'my age should be 36': A(['age', '36']), 'i am 15 only sir': A(['age', '15']), 'yes but i need 3 lakh': A(['amount', '300000']), 'all looks good to me': { kind: 'choice', choice: 'sum:ok' } }, ...SUMMARY);
  const out = await p.say('my age should be 36'); assert.match(out[0], /36/); assert.match(out[1], /Please check/); assert.equal((await p.st()).profile.age, 36);
  assert.match((await p.say('i am 15 only sir'))[0], /18 and above/); assert.equal((await p.st()).profile.age, 36);
  assert.match((await p.say('yes but i need 3 lakh'))[0], /₹3,00,000/); await p.say('amt:yes'); assert.equal((await p.st()).step, 'summary');
  await p.say('all looks good to me'); assert.equal((await p.st()).step, 'pick');
});
test('the AI cannot approve the file for them', async () => {
  const p = await person({ 'hmm what to do now': { kind: 'choice', choice: 'app:yes' } }, ...SUMMARY, 'sum:ok', 'pick:mudra', 'docs:skip'); assert.equal((await p.st()).step, 'approve');
  await p.say('hmm what to do now'); const st = await p.st(); assert.equal(st.step, 'approve'); assert.ok(!st.approvedAt);
  assert.doesNotMatch(p.calls.at(-1).now.join('\n'), /app:yes/);
});
test('a question is answered, and the same question comes again', async () => {
  const p = await person({ 'tell me the interest': { kind: 'question' } }, ...INCOME), out = await p.say('tell me the interest');
  assert.equal(out[0], 'Because of the rules.'); assert.match(out[1], /Monthly income/);
});
test('the AI is told which questions are answered, not the answers; and nothing before they agree to it', async () => {
  const p = await person({}, 'hi', 'lang:en', 'code:no'); await p.say('what is all this about then'); assert.equal(p.calls.length, 0);
  const q = await person({}, ...SUMMARY); await q.say('something is wrong in this list'); const told = q.calls[0].now.join('\n');
  assert.match(told, /income/); assert.doesNotMatch(told, /Shiva|Hunsur|Mysuru|35,?000|22,?000|OBC/i);
});
test('someone who agreed before AI reading was explained is not read by it', async () => {
  const p = await person({ 'i stitch blouses': A(['activity', 'dairy']) }, ...BUSINESS), key = `sim:reading-test-${String(n).padStart(6, '0')}`, st = await p.st();
  delete st.aiRead; await channel.saveState(key, st); await p.say('i stitch blouses'); assert.equal(p.calls.length, 0);
});
test('without a key nothing is sent', async () => assert.equal(await read({ text: 'x', lang: 'en', who: 'x', questions: '', now: [] }), null));
