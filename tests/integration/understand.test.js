// Messages that are not answers (questions, "stop", asking for a person), amounts as people say them, and what Saathi
// says after the QR. In-memory store, no network. Run with: npm test
process.env.SAATHI_STORE = 'memory';
import test from 'node:test';
import assert from 'node:assert/strict';
const channel = await import('../../server/bot/channel.js');
const portal = await import('../../server/portal/portal.js');
const { parseAmount, liveDetails } = await import('../../server/bot/bot.js');
const U = await import('../../server/bot/understand.js');
await (await import('../fresh-schemes.js')).default();

const ctx = { baseUrl: 'https://saathi.test' };
let n = 0;
/** A new person, after the given messages. say() returns the reply as one text; st() is the saved conversation. */
async function person(...first) {
  const key = `sim:understand-${String(++n).padStart(8, '0')}`;
  const send = async input => (await channel.receive(key, null, input, ctx, { deliverNow: false })).map(m => m.text || m.caption || '').join('\n');
  const p = { say: text => send({ kind: 'text', text }), tap: id => send({ kind: 'choice', id, text: id }), st: () => channel.loadState(key) };
  for (const x of first) await (x.includes(':') ? p.tap(x) : p.say(x));
  return p;
}
const START = ['hi', 'lang:en', 'code:no', 'con:yes'];
const TO_INCOME = [...START, 'Lakshmi', 'activity:tailoring', 'stage:running', 'years:4', 'state:KA', 'place:Mysuru', 'Hunsur'];
const TO_SCHEMES = [...TO_INCOME, '35000', 'amt:yes', '22000', 'amt:yes', 'pay:mixed', 'bank:24', '1.5L', 'amt:yes', '2 sewing machines', 'loans:none', 'overdue:n', 'gender:F', 'category:OBC', '34', 'shg:n', 'scheme5y:n', 'familyIncome:120000', 'sum:ok'];
const TO_QR = [...TO_SCHEMES, 'pick:mudra', 'docs:skip', 'app:yes'];

test('amounts: short forms, and words in English, Hindi and Kannada', () => {
  const same = { '1.5L': 150000, '2l': 200000, '1.5 lac': 150000, 'fifty thousand': 50000, 'thirty-five thousand rupees': 35000, 'two and a half lakh': 250000, 'one lakh fifty thousand': 150000,
    'five hundred': 500, 'two hundred and fifty': 250, 'thirty to forty thousand': 35000,
    'पचास हज़ार': 50000, 'पैंतीस हजार': 35000, 'डेढ़ लाख': 150000, 'साढ़े तीन लाख': 350000, 'सवा दो लाख': 225000, 'एक लाख पचास हज़ार रुपये': 150000, 'पाँच सौ': 500, '1 लाख पचास हज़ार': 150000,
    'ಐವತ್ತು ಸಾವಿರ': 50000, 'ಮೂವತ್ತೈದು ಸಾವಿರ': 35000, 'ಒಂದೂವರೆ ಲಕ್ಷ': 150000, 'ಒಂದು ಲಕ್ಷ ಐವತ್ತು ಸಾವಿರ': 150000, 'ಐದು ಸಾವಿರದ ಐನೂರು': 5500,
    'యాభై వేలు': 50000, 'ముప్పై ఐదు వేల రూపాయలు': 35000, 'లక్ష యాభై వేలు': 150000, 'రెండు లక్షలు': 200000, 'లక్షన్నర': 150000, 'ఒకటిన్నర లక్షలు': 150000, 'వెయ్యి': 1000, 'నూట యాభై': 150, '౩౫ వేలు': 35000,
    'pachas hazaar': 50000, 'dedh lakh': 150000, 'sadhe teen lakh': 350000, 'ek lakh pachas hazar rupees': 150000, 'saath hazaar': 60000, 'saat hazaar': 7000, 'paintis hajar': 35000, '35 hazaar': 35000,
    'aivattu savira': 50000, 'ondu laksha': 100000, 'muvattaidu saavira': 35000, 'yabhai velu': 50000, 'muppai aidu velu': 35000, 'rendu lakshalu': 200000,
    'one shop 35000': 35000, 'I do 35000 a month': 35000 };
  for (const [said, value] of Object.entries(same)) assert.equal(parseAmount(said), value, said);
  for (const said of ['no idea', 'some thousand', 'हज़ार', 'it depends']) assert.equal(parseAmount(said), null, said);
});

test('an amount that is a slip is asked again; a corrected amount is taken at "Right?"', async () => {
  const p = await person(...TO_INCOME);
  assert.match(await p.say('1'), /only ₹1\b/); assert.match(await p.say('35'), /only ₹35\b/);
  assert.match(await p.say('1000 per day'), /one \*month\*/);
  assert.equal((await p.st()).step, 'q:income');
  assert.match(await p.say('fifty thousand'), /₹50,000/);
  assert.match(await p.say('40000'), /₹40,000\*.*Right/);
  await p.tap('amt:yes');
  assert.equal((await p.st()).profile.monthlyIncome, 40000);
});

test('a question is answered and asked again, never saved as the answer', async () => {
  const p = await person(...START, 'My name is Lakshmi, I run a tailoring shop');
  assert.equal((await p.st()).profile.name, 'LAKSHMI');
  for (const q of ['why do you need this?', 'What is Mudra loan', 'ಯಾಕೆ ಬೇಕು', 'यह क्यों चाहिए']) {
    const reply = await p.say(q);
    assert.match(reply, /only to find schemes/, q); assert.match(reply, /Your business\?/, q);
  }
  assert.equal((await p.st()).step, 'q:activity'); assert.equal((await p.st()).profile.activity ?? null, null);
  await p.say('Beauty parlour');
  assert.equal((await p.st()).profile.activity, 'Beauty parlour', 'a real answer is still taken');
});

test('ordinary answers are not mistaken for questions, "stop" or asking for a person', () => {
  for (const t of ['Howrah', 'Willson', 'travel agent', 'call centre', 'human hair wigs', 'Tailoring?', 'to hire a person', 'bus stop shop', 'whole grain flour', 'ಬೆಂದೂರು', 'Beauty parlour'])
    assert.ok(!U.isQuestion(t) && !U.isStop(t) && !U.wantsPerson(t), t);
  assert.equal(U.nameIn('Lakshmi, W/o Ramesh'), 'Lakshmi, W/o Ramesh');
  assert.equal(U.nameIn('मेरा नाम लक्ष्मी है'), 'लक्ष्मी'); assert.equal(U.nameIn('ನನ್ನ ಹೆಸರು ಲಕ್ಷ್ಮಿ'), 'ಲಕ್ಷ್ಮಿ');
});

test('"stop" in the middle stops the questions; anything later offers to go on from the same question', async () => {
  for (const word of ['stop', 'Stop.', 'ನಿಲ್ಲಿಸಿ', 'बंद करो']) {
    const p = await person(...TO_INCOME);
    assert.match(await p.say(word), /I have stopped/, word);
    assert.match(liveDetails(await p.st()).step, /^Question \d+ of/, 'the dashboard still shows where they are');
    assert.match(await p.say('ok'), /Continue\?/);
    assert.match(await p.tap('res:cont'), /Monthly income/);
  }
});

test('the first message is not lost: the trade and loan in it are read back instead of asked', async () => {
  const p = await person('I need a loan of 2 lakh for my tailoring shop in Mysuru', 'lang:en', 'code:no', 'con:yes');
  assert.match(await p.say('Lakshmi'), /first message:\n\*Tailoring\*\. Right\?/);
  assert.match(await p.tap('amt:yes'), /Running now/);
  let reply; for (const x of ['stage:running', 'years:4', 'state:KA', 'place:Mysuru']) await p.tap(x);
  for (const x of ['Hunsur', '35000', '1', '22000', '1', '1']) reply = await p.say(x);
  reply = await p.tap('bank:24'); assert.match(reply, /first message:\n\*₹2,00,000\*/);
  assert.match(await p.say('stop'), /stopped/); await p.say('hi'); assert.match(await p.tap('res:cont'), /₹2,00,000\*.*Right/, 'still there after a break');
  assert.match(await p.tap('amt:yes'), /What is it for/);
  const st = await p.st(); assert.equal(st.profile.loanAmount, 200000); assert.equal(st.profile.activityId, 'tailoring');
});
test('a wrong guess from the first message is asked normally, and other numbers are not taken as a loan', async () => {
  const p = await person('ನನಗೆ ಅಂಗಡಿಗೆ 1 ಲಕ್ಷ ಸಾಲ ಬೇಕು', 'lang:en', 'code:no', 'con:yes', 'Ravi');
  assert.match(await p.tap('amt:no'), /Your business\?/); await p.tap('activity:dairy');
  assert.equal((await p.st()).profile.activityId, 'dairy'); assert.equal((await p.st()).hint.amount, 100000);
  for (const t of ['call me on 9876543210', 'my income is 35000, need help', 'hello friend', 'I live in 560001']) assert.equal(U.firstMessage(t, parseAmount).amount, undefined, t);
});

test('the whole conversation in Telugu: no English sentence, and nothing WhatsApp would cut', async () => {
  const key = 'sim:understand-telugu-1', out = [];
  const send = async (kind, x) => { const r = await channel.receive(key, null, kind === 'text' ? { kind, text: x } : { kind, id: x, text: x }, ctx, { deliverNow: false }); out.push(...r); return r; };
  await send('text', 'నమస్కారం'); assert.equal((await send('text', 'తెలుగు'))[0].text.split('\n')[0], '🏡 *మీ గ్రామ కోడ్?*');
  await send('text', 'లేదు'); await send('text', 'అవును');
  assert.match((await send('text', 'ఇది ఎందుకు?'))[0].text, /పథకాలు వెతకడానికి/);
  assert.match((await send('text', 'నా పేరు లక్ష్మి'))[0].text, /మీ వ్యాపారం/); assert.equal((await channel.loadState(key)).profile.name, 'లక్ష్మి');
  for (const x of ['activity:tailoring', 'stage:running', 'years:4', 'state:AP', 'place:Guntur']) await send('choice', x);
  await send('text', 'తెనాలి'); assert.match((await send('text', 'ముప్పై ఐదు వేలు'))[0].text, /₹35,000.*సరేనా/);
  await send('text', 'అవును'); await send('text', '22000'); await send('text', 'సరే'); await send('choice', 'pay:mixed'); await send('choice', 'bank:24');
  await send('text', 'లక్ష యాభై వేలు'); await send('text', 'అవును'); await send('text', '2 కుట్టు మిషన్లు');
  for (const x of ['loans:none', 'overdue:n', 'gender:F', 'category:OBC']) await send('choice', x);
  await send('text', '౩౪'); assert.equal((await channel.loadState(key)).profile.age, 34, 'an age in Telugu digits');
  for (const x of ['shg:n', 'scheme5y:n', 'familyIncome:120000', 'sum:ok', 'pick:mudra', 'docs:skip', 'app:yes']) await send('choice', x);
  assert.equal((await channel.loadState(key)).step, 'post');
  for (const m of out.slice(1)) {
    const body = String(m.text || m.caption).replace(/https?:\S+|\b[\w.]+\.(in|org)\b/g, '');
    assert.match(body, /[\u0C00-\u0C7F]/, body); assert.doesNotMatch(body, /\b(the|your|you|for|not|will|please)\b/i, body);
    for (const b of m.buttons || []) assert.ok([...b.title].length <= 20, `button: ${b.title}`);
    if (m.rows && m.rows.length <= 10) for (const r of m.rows) assert.ok([...r.title].length <= 24, `row: ${r.title}`);
    if (m.label) assert.ok([...m.label].length <= 20, m.label);
  }
});

test('an age in Hindi digits is understood', async () => {
  const p = await person(...TO_INCOME, '35000', 'amt:yes', '22000', 'amt:yes', 'pay:mixed', 'bank:24', '150000', 'amt:yes', 'machines', 'loans:none', 'overdue:n', 'gender:F', 'category:OBC', '३४');
  assert.equal((await p.st()).profile.age, 34);
});

test('stop, then delete and "no", still leads back to the question', async () => {
  const p = await person(...TO_INCOME, 'stop', 'delete', 'del:no');
  assert.equal((await p.st()).step, 'q:income');
  await p.say('stop'); await p.say('hi'); await p.say('delete'); await p.tap('del:no'); await p.say('hi');
  assert.match(await p.tap('res:cont'), /Monthly income/);
});

test('asking for a person or to complain gives the contacts and repeats the question', async () => {
  const p = await person(...START, 'Lakshmi');
  for (const t of ['talk to a person', 'human', 'complaint', 'I want to complain', 'ದೂರು', 'शिकायत']) {
    const reply = await p.say(t);
    assert.match(reply, /cms\.rbi\.org\.in/, t); assert.match(reply, /Your business\?/, t);
  }
  assert.equal((await p.st()).step, 'q:activity');
});

test('someone who joined a village is given their own Saathi owner to call', async () => {
  const v = await portal.addVillage({ state: 'KA', district: 'Kolar', name: 'Vemgal', area: 'rural' });
  await portal.saveOperator({ phone: '9876500011', name: 'Ramesh K', password: 'a-long-password-1', villages: [v.id] });
  const p = await person('hi', `village ${v.code}`, 'lang:en', 'con:yes');
  assert.match(await p.say('talk to a person'), /Ramesh K.*9876500011/);
});

test('the slow month is called a guess, not a fact', async () => {
  const p = await person(...TO_SCHEMES);
  const reply = await p.tap('pick:mudra');
  assert.match(reply, /looks safe/); assert.match(reply, /I assumed \*\w+\* is your slowest month/); assert.match(reply, /guess/);
  assert.doesNotMatch(reply, /even in/);
});

test('after the QR: useful replies instead of only the command list', async () => {
  const p = await person(...TO_QR);
  assert.equal((await p.st()).step, 'post');
  assert.match(await p.say('the bank rejected me'), /reason, in writing/);
  assert.match(await p.say('when will I get the money?'), /decides when/);
  assert.match(await p.say('what documents do I need?'), /Aadhaar card[\s\S]*passport photos/);
  assert.match(await p.say('thank you'), /welcome/);
  assert.match(await p.say('how is the weather'), /cannot answer that here[\s\S]*\*status\*/);
  const qr = (await p.st()).fileId;
  assert.match(await p.say('I want another loan'), /present QR will stop working/);
  await p.tap('res:cont');
  assert.equal((await p.st()).step, 'post'); assert.equal((await p.st()).fileId, qr, '"No" keeps the QR');
  await p.say('I want another loan');
  assert.match(await p.tap('res:new'), /Start\?/);
  assert.equal((await p.st()).fileId ?? null, null);
});

test('a voice note: the model repeating our hint is not an answer, and a misheard number is not guessed', async () => {
  const { isHint } = await import('../../server/ai/transcribe.js');
  assert.ok(isHint('ఒక చిన్న వ్యాపారి.', 'te')); assert.ok(isHint('हज़ार, लाख, रुपये, लोन, कारोबार।', 'hi'));
  for (const [t, l] of [['యాభై వేల రూపాయలు', 'te'], ['रुको', 'hi'], ['ಎರಡು ಲಕ್ಷ ರೂಪಾಯಿ', 'kn'], ['I need a loan', 'en'], ['50000', 'en'], ['', 'te']]) assert.ok(!isHint(t, l), t);
  assert.equal(parseAmount('ఇనబై రెండు వేల రూపాయలు'), null, 'not 2,000');
  assert.equal(parseAmount('ಒಂದು ವರೇ ಲಕ್ಷ'), 150000); assert.equal(parseAmount('देढ़ लाख'), 150000);
});
