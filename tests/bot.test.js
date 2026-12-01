// The WhatsApp bot, end to end, with the in-memory store and no network. Run with: npm test
process.env.SAATHI_STORE = 'memory';
import test from 'node:test';
import assert from 'node:assert/strict';
const channel = await import('../lib/channel.js');
const { parseAmount, amountWords } = await import('../lib/bot.js');
const { default: session } = await import('../api/session.js');

const ctx = { baseUrl: 'https://saathi.test' };
const key = 'sim:test-bot-000000000001';
const say = (text) => channel.receive(key, null, { kind: 'text', text }, ctx, { deliverNow: false });
const tap = (id) => channel.receive(key, null, { kind: 'choice', id, text: id }, ctx, { deliverNow: false });
const last = out => out[out.length - 1];
const ids = m => (m.buttons || m.rows || []).map(b => b.id);
function call(payload) {
  return new Promise(resolve => {
    const req = { method: 'POST', headers: {}, body: payload, socket: { remoteAddress: '127.0.0.1' } };
    const res = { statusCode: 200, setHeader() {}, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b) }); } };
    session(req, res);
  });
}

test('amounts are understood in words and digits', () => {
  assert.equal(parseAmount('35000'), 35000);
  assert.equal(parseAmount('₹35,000'), 35000);
  assert.equal(parseAmount('35 thousand'), 35000);
  assert.equal(parseAmount('35k'), 35000);
  assert.equal(parseAmount('1.5 lakh'), 150000);
  assert.equal(parseAmount('1 lakh 50 thousand'), 150000);
  assert.equal(parseAmount('೩೫ ಸಾವಿರ'), 35000);
  assert.equal(parseAmount('2 लाख'), 200000);
  assert.equal(parseAmount('no idea'), null);
  assert.equal(amountWords(150000, 'en'), '1 lakh 50 thousand rupees');
});

test('a full WhatsApp conversation: hi -> questions -> schemes -> documents -> approve -> QR with PIN', async () => {
  let out = await say('hi');
  assert.deepEqual(ids(last(out)), ['lang:kn', 'lang:hi', 'lang:en']);
  out = await tap('lang:en');
  assert.match(out[0].text, /not the government or a bank/);
  out = await tap('con:yes');
  assert.match(out[0].text, /your name/i);
  out = await say('Lakshmamma B');
  assert.ok(ids(out[0]).includes('activity:tailoring'));
  out = await tap('activity:tailoring');
  out = await tap('stage:running');
  out = await tap('years:4');
  out = await say('Vemgal, Kolar');
  out = await tap('area:rural');
  out = await say('38 thousand');
  assert.match(out[0].text, /₹38,000/); assert.match(out[0].text, /38 thousand rupees/);
  out = await tap('amt:yes');
  out = await tap('pay:mostly_upi');
  out = await tap('bank:24');
  out = await say('3 lakh');
  out = await tap('amt:yes');
  out = await say('two industrial sewing machines');
  out = await tap('loans:none');
  out = await tap('gender:F');
  out = await tap('category:General');
  out = await say('38');
  assert.match(out[0].text, /Please check/); assert.match(out[0].text, /LAKSHMAMMA B/);
  out = await tap('sum:ok');
  const all = out.map(m => m.text || '').join('\n');
  assert.match(all, /MUDRA/); assert.match(all, /Based on what you told me/);
  if (out.some(m => ids(m).includes('aff:safe'))) out = await tap('aff:safe');
  const link = out.find(m => m.kind === 'link');
  assert.ok(link && /\/docs\.html#[a-f0-9]{40}$/.test(link.url), 'safe photo link is sent');
  assert.match(out.map(m => m.text || '').join('\n'), /Aadhaar/);

  // The safe page saves what it read, then finishes.
  const st = await channel.loadState(key);
  st.docs.aadhaar = { name: 'LAKSHMAMMA B', idLast4: '4821' };
  st.docs.passbook = { name: 'LAKSHMI B', idLast4: '7731' };
  await channel.saveState(key, st);
  assert.equal(await channel.keyForDocToken(link.url.split('#')[1]), key);
  await channel.finishDocs(key, ctx);
  const notes = await channel.drainOutbox(key);
  assert.match(notes.map(m => m.text).join('\n'), /has the name \*LAKSHMI B\*/);
  assert.deepEqual(ids(notes[notes.length - 1]), ['app:yes', 'app:change']);

  out = await tap('app:yes');
  const img = out.find(m => m.kind === 'image');
  assert.ok(img && img.png.slice(1, 4).toString() === 'PNG', 'QR is sent as a PNG');
  const pin = img.caption.match(/PIN: (\d) (\d) (\d) (\d)/).slice(1).join('');
  const fileId = (await channel.loadState(key)).fileId;
  const got = await call({ action: 'file-get', id: fileId, pin });
  assert.equal(got.status, 200);
  assert.ok(got.body.file.form.some(f => f.label === 'Applicant name' && f.value === 'LAKSHMAMMA B'));
  assert.ok(got.body.file.form.some(f => f.label === 'Aadhaar, last 4 digits' && f.value === '4821'));
  const opened = await channel.drainOutbox(key);
  assert.match(opened.map(m => m.text).join('\n'), /file was just opened/, 'owner is told on WhatsApp');

  out = await say('stop');
  assert.match(out[0].text, /Sharing stopped/);
  assert.equal((await call({ action: 'file-get', id: fileId, pin })).status, 404);
});

test('wrong answers are asked again, never guessed', async () => {
  const k = 'sim:test-bot-000000000002';
  const s = (text) => channel.receive(k, null, { kind: 'text', text }, ctx, { deliverNow: false });
  await s('hi'); await channel.receive(k, null, { kind: 'choice', id: 'lang:hi' }, ctx, { deliverNow: false });
  await channel.receive(k, null, { kind: 'choice', id: 'con:yes' }, ctx, { deliverNow: false });
  await s('Ramesh'); await s('1'); await s('1'); await s('3'); await s('Malur'); await s('1');
  const out = await s('pata nahi');
  assert.match(out[0].text, /अंकों में/, 'asks for a number, in Hindi');
});

test('delete removes everything', async () => {
  let out = await say('delete');
  assert.deepEqual(ids(out[0]), ['del:yes', 'del:no']);
  out = await tap('del:yes');
  assert.match(out[0].text, /Deleted/);
  assert.equal(await channel.loadState(key), null);
});

test("someone else's documents are caught and the owner is asked", async () => {
  const k = 'sim:test-bot-000000000009';
  const go = (input) => channel.receive(k, null, input, ctx, { deliverNow: false });
  const t = text => go({ kind: 'text', text }), c = id => go({ kind: 'choice', id });
  await t('hi'); await c('lang:en'); await c('con:yes'); await t('Lakshmamma B');
  await c('activity:tailoring'); await c('stage:running'); await c('years:4'); await t('Kolar'); await c('area:rural');
  await t('38000'); await c('amt:yes'); await c('pay:mostly_upi'); await c('bank:24'); await t('100000'); await c('amt:yes');
  await t('machine'); await c('loans:none'); await c('gender:F'); await c('category:General'); await t('38');
  let out = await c('sum:ok');
  if (out.some(m => ids(m).includes('aff:safe'))) out = await c('aff:safe');
  const st = await channel.loadState(k);
  st.docs.aadhaar = { name: 'RAVI KUMAR', idLast4: '1111' };
  await channel.saveState(k, st);
  out = await c('docs:done');
  const q = out[out.length - 1];
  assert.match(q.text, /RAVI KUMAR/); assert.match(q.text, /LAKSHMAMMA B/);
  assert.deepEqual(ids(q), ['mm:docs', 'mm:name', 'mm:mine']);
  out = await c('mm:docs');
  assert.ok(out.some(m => m.kind === 'link'), 'asked to add their own documents again');
  assert.equal((await channel.loadState(k)).docs.aadhaar, undefined, 'the wrong document is removed');
});
