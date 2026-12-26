// The WhatsApp bot, end to end, with the in-memory store and no network. Run with: npm test
process.env.SAATHI_STORE = 'memory';
import test from 'node:test';
import assert from 'node:assert/strict';
const channel = await import('../../server/bot/channel.js');
const { parseAmount, amountWords } = await import('../../server/bot/bot.js');
const { default: session } = await import('../../api/session.js');
await (await import('../fresh-schemes.js')).default();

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
  assert.deepEqual(ids(last(out)), ['lang:kn', 'lang:hi', 'lang:en', 'lang:te']);
  out = await tap('lang:en');
  assert.match(out[0].text, /Your village code/); assert.deepEqual(ids(last(out)), ['code:no']);
  out = await tap('code:no');
  assert.match(out[0].text, /not the government or a bank/);
  out = await tap('con:yes');
  assert.match(out[0].text, /your name/i);
  out = await say('Lakshmamma B');
  assert.ok(ids(out[0]).includes('activity:tailoring'));
  out = await tap('activity:tailoring');
  out = await tap('stage:running');
  out = await tap('years:4');
  assert.ok(ids(out[0]).includes('state:KA'), 'asks the state first');
  out = await tap('state:KA');
  assert.equal(ids(out[0]).length, 31); assert.ok(ids(out[0]).includes('place:Kolar'), 'then a district in that state');
  out = await say('Bengaluru'); assert.equal(ids(last(out)).length, 31, 'three districts have this name: asked again');
  out = await say('kolar');
  assert.match(out[0].text, /village or town/);
  out = await say('Vemgal');
  out = await say('38 thousand');
  assert.match(out[0].text, /₹38,000/); assert.match(out[0].text, /38 thousand rupees/);
  out = await tap('amt:yes');
  assert.match(out[0].text, /Monthly spending/);
  out = await say('25000');
  out = await tap('amt:yes');
  out = await tap('pay:mostly_upi');
  out = await tap('bank:24');
  out = await say('3 lakh');
  out = await tap('amt:yes');
  out = await say('two industrial sewing machines');
  out = await tap('loans:none');
  assert.match(out[0].text, /overdue/);
  out = await tap('overdue:n');
  out = await tap('gender:F');
  out = await tap('category:General');
  out = await say('38');
  assert.ok(ids(out[0]).includes('shg:y'));
  out = await tap('shg:n');
  out = await tap('scheme5y:n'); // tailoring is a PM Vishwakarma trade
  out = await tap('familyIncome:120000'); // a woman in Karnataka: Udyogini has a family income limit
  assert.match(out[0].text, /Please check/); assert.match(out[0].text, /LAKSHMAMMA B/); assert.match(out[0].text, /Karnataka/);
  out = await tap('sum:ok');
  const res = out.map(m => m.text || '').join('\n');
  assert.match(res, /I checked \*\d+ schemes\* \(central \+ Karnataka\)/);
  assert.match(res, /✅ \*MUDRA loan\*: Kishore/);
  assert.match(res, /Opens later[\s\S]*Udyogini/, 'closed state schemes are shown as opening later');
  assert.match(res, /Paused now:\* PMEGP, PMFME/);
  const pick = last(out);
  assert.match(pick.text, /Which scheme/);
  assert.ok(ids(pick).includes('pick:mudra') && ids(pick).includes('pick:vishwakarma') && ids(pick).includes('pick:best'));
  assert.ok(!ids(pick).includes('pick:pmegp') && !ids(pick).includes('pick:ka_udyogini'), 'paused and closed schemes cannot be picked');
  out = await tap('pick:mudra');
  const all = out.map(m => m.text || '').join('\n');
  assert.match(all, /Apply at: Any bank branch/); assert.match(all, /Based on what you told me/);
  if (out.some(m => ids(m).includes('aff:safe'))) out = await tap('aff:safe');
  const link = out.find(m => m.kind === 'link');
  assert.ok(link && /\/docs\.html#[a-f0-9]{40}$/.test(link.url), 'safe photo link is sent');
  assert.match(out.map(m => m.text || '').join('\n'), /Documents for MUDRA loan[\s\S]*Aadhaar[\s\S]*Carry these/);

  // The safe page saves what it read, then finishes.
  const st = await channel.loadState(key);
  st.docs.aadhaar = { name: 'LAKSHMAMMA B', idLast4: '4821' };
  st.docs.passbook = { name: 'LAKSHMI B', idLast4: '7731' };
  st.docs.pan = { name: 'LAKSHMAMMA B', idLast4: '1234' };
  st.docs.quotation = { vendor: 'GANESH MACHINERY', amount: 900000 }; // far more than the loan
  await channel.saveState(key, st);
  assert.equal(await channel.keyForDocToken(link.url.split('#')[1]), key);
  await channel.finishDocs(key, ctx);
  const notes = await channel.drainOutbox(key);
  assert.match(notes.map(m => m.text).join('\n'), /has the name \*LAKSHMI B\*/);
  assert.match(notes.map(m => m.text).join('\n'), /PAN card: LAKSHMAMMA B \(XXXXX1234X\)/, 'PAN shows its 4 digits in masked form');
  assert.match(notes.map(m => m.text).join('\n'), /quotation is \*₹9,00,000\*, but your loan is \*₹[\d,]+\*\. The bank will ask how you will pay the other/, 'owner is told the quotation is bigger than the loan');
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
  assert.ok(got.body.file.form.some(f => f.label === 'PAN (only its 4 digits are kept)' && f.value === 'XXXXX1234X'));
  assert.ok(got.body.file.trail.some(t => /Quotation ₹9,00,000 vs loan/.test(t.text)), 'the quotation check is in the history');
  assert.equal(got.body.file.chosen.id, 'mudra');
  assert.ok(got.body.file.catalog.results.some(r => r.id === 'ka_udyogini' && r.status === 'closed'));
  const opened = await channel.drainOutbox(key);
  assert.match(opened.map(m => m.text).join('\n'), /file was just opened/, 'owner is told on WhatsApp');

  out = await say('stop');
  assert.match(out[0].text, /Sharing stopped/);
  assert.equal((await call({ action: 'file-get', id: fileId, pin })).status, 404);
});

test('wrong answers are asked again, never guessed', async () => {
  const k = 'sim:test-bot-000000000002';
  const s = (text) => channel.receive(k, null, { kind: 'text', text }, ctx, { deliverNow: false });
  await s('hi'); await channel.receive(k, null, { kind: 'choice', id: 'lang:hi' }, ctx, { deliverNow: false }); await s('1');
  await channel.receive(k, null, { kind: 'choice', id: 'con:yes' }, ctx, { deliverNow: false });
  await s('Ramesh'); await s('1'); await s('1'); await s('3'); await s('1'); await s('20'); await s('Malur');
  const out = await s('pata nahi');
  assert.match(out[0].text, /अंकों में/, 'asks for a number, in Hindi');
});

test('the English "Start" consent button starts the questions (its title is also a greeting word)', async () => {
  const k = 'sim:test-bot-000000000003';
  // Taps carry the button's visible title, as WhatsApp and the test chat send them.
  const tapT = (id, text) => channel.receive(k, null, { kind: 'choice', id, text }, ctx, { deliverNow: false });
  const s = (text) => channel.receive(k, null, { kind: 'text', text }, ctx, { deliverNow: false });
  await s('hi');
  await tapT('lang:en', 'English');
  let out = await tapT('code:no', 'No code');
  assert.ok(ids(last(out)).includes('con:yes'));
  out = await tapT('con:yes', 'Start');
  assert.match(out[0].text, /your name/i, 'tapping Start goes on to the first question');

  // Typing "start" at the consent question also means yes; "hi" there still shows the languages again.
  await channel.saveState(k, null);
  await s('hi'); await tapT('lang:en', 'English'); await tapT('code:no', 'No code');
  out = await s('hi');
  assert.deepEqual(ids(last(out)), ['lang:kn', 'lang:hi', 'lang:en', 'lang:te']);
  await tapT('lang:en', 'English'); await tapT('code:no', 'No code');
  out = await s('Start');
  assert.match(out[0].text, /your name/i, 'typing start goes on to the first question');
  await channel.saveState(k, null);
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
  await t('hi'); await c('lang:en'); await c('code:no'); await c('con:yes'); await t('Lakshmamma B');
  await c('activity:tailoring'); await c('stage:running'); await c('years:4'); await c('state:KA'); await c('place:Kolar'); await t('Vemgal');
  await t('38000'); await c('amt:yes'); await t('25000'); await c('amt:yes'); await c('pay:mostly_upi'); await c('bank:24'); await t('100000'); await c('amt:yes');
  await t('machine'); await c('loans:none'); await c('overdue:n'); await c('gender:F'); await c('category:General'); await t('38');
  await c('shg:n'); await c('scheme5y:n'); await c('familyIncome:x');
  await c('sum:ok');
  let out = await c('pick:mudra');
  if (out.some(m => ids(m).includes('aff:safe'))) out = await c('aff:safe');
  const st = await channel.loadState(k);
  st.docs.aadhaar = { name: 'RAVI KUMAR', idLast4: '1111' };
  await channel.saveState(k, st);
  out = await c('docs:done');
  const q = out[out.length - 1];
  assert.match(q.text, /RAVI KUMAR/); assert.match(q.text, /LAKSHMAMMA B/);
  assert.deepEqual(ids(q), ['mm:docs', 'mm:name'], 'no "it is mine" way through');
  for (const go2 of [c('mm:mine'), t('approve'), t('yes'), c('app:yes')]) { const again = await go2; assert.deepEqual(ids(again[again.length - 1]), ['mm:docs', 'mm:name']); }
  assert.equal((await channel.loadState(k)).approvedAt ?? null, null, 'cannot be approved');
  out = await c('mm:docs');
  assert.ok(out.some(m => m.kind === 'link'), 'asked to add their own documents again');
  assert.equal((await channel.loadState(k)).docs.aadhaar, undefined, 'the wrong document is removed');
});

test("one loan, one person: another person's document is refused, by the page's own endpoint too", async () => {
  const { default: handler } = await import('../../api/wa-docs.js');
  const post = payload => new Promise(resolve => { const res = { statusCode: 200, setHeader() {}, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b) }); } }; handler({ method: 'POST', headers: {}, body: payload, socket: { remoteAddress: '127.0.0.1' } }, res); });
  const start = async (k, name) => { await owner(k, { name, activity: 'tailoring', state: 'KA', income: 38000, amount: 100000, gender: 'F', category: 'General' }); let out = await channel.receive(k, null, { kind: 'choice', id: 'pick:mudra' }, ctx, { deliverNow: false }); if (out.some(m => ids(m).includes('aff:safe'))) out = await channel.receive(k, null, { kind: 'choice', id: 'aff:safe' }, ctx, { deliverNow: false }); return out.find(m => m.kind === 'link').url.split('#')[1]; };
  const put = (token, doc, name, more = {}) => post({ action: 'put', token, doc, fields: { name, idLast4: '1234', ownerConfirmed: true, ...more.fields }, replace: more.replace });

  let k = 'sim:one-person-00000000001', token = await start(k, 'Ravi');
  let r = await put(token, 'aadhaar', 'SUNIL KUMAR'); assert.equal(r.status, 409); assert.match(r.body.error, /SUNIL KUMAR.*Ravi/i);
  assert.equal((await put(token, 'aadhaar', 'RAVI KUMAR')).status, 200);
  assert.equal((await put(token, 'pan', 'KUMAR RAVI')).status, 200, 'the same name in another order is the same person');
  r = await put(token, 'passbook', 'RAVI SHANKAR'); assert.equal(r.status, 409, 'fits the short name in the chat, but not the Aadhaar'); assert.match(r.body.error, /Aadhaar card.*RAVI KUMAR/);
  assert.equal((await put(token, 'passbook', 'SUNIL KUMAR', { replace: true })).status, 409, 'replacing never lets in someone who is not the applicant');
  assert.equal((await put(token, 'passbook', 'ರವಿ')).status, 400, 'a name that cannot be compared is not accepted');
  assert.deepEqual(Object.keys((await channel.loadState(k)).docs), ['aadhaar', 'pan']);
  assert.equal((await put(token, 'passbook', 'RAVI SHANKAR', { replace: true })).status, 200);
  assert.deepEqual(Object.keys((await channel.loadState(k)).docs), ['passbook'], 'the other person leaves the file');

  k = 'sim:one-person-00000000002'; token = await start(k, 'ರವಿ'); // a name typed in Kannada: the documents are compared with each other
  assert.equal((await put(token, 'aadhaar', 'RAVI KUMAR')).status, 200); assert.equal((await put(token, 'pan', 'SUNIL KUMAR')).status, 409);

  assert.equal((await put(token, 'pan', 'RAVI KUMAR', { fields: { readName: 'SUNIL KUMAR' } })).status, 200);
  const st = await channel.loadState(k); assert.equal(st.docs.pan.flag, 'edited'); assert.equal(st.docs.pan.readName, 'SUNIL KUMAR', 'a name changed by hand is shown to whoever checks the file');
});

/** Answers every question for a sample owner and returns the scheme results. */
async function owner(k, a) {
  const go = (input) => channel.receive(k, null, input, ctx, { deliverNow: false });
  const t = text => go({ kind: 'text', text }), c = id => go({ kind: 'choice', id });
  await t('hi'); await c('lang:en'); await c('code:no'); await c('con:yes'); await t(a.name);
  await c('activity:' + a.activity); await c('stage:' + (a.isNew ? 'new' : 'running')); if (!a.isNew) await c('years:4');
  await c('state:' + a.state); await (a.state === 'x' ? t('Pune') : c('place:' + { KA: 'Kolar', AP: 'Kurnool' }[a.state])); await t('Vemgal'); if (a.isNew) await c('area:rural');
  await t(String(a.income)); await c('amt:yes'); await t(String(a.expenses || Math.round(a.income * 0.65))); await c('amt:yes'); await c('pay:' + (a.pay || 'mixed')); await c('bank:24'); await t(String(a.amount)); await c('amt:yes');
  await t('stock'); if (a.emi) { await c('loans:bank'); await t(String(a.emi)); await c('amt:yes'); } else await c('loans:none'); await c('overdue:' + (a.overdue || 'n')); await c('gender:' + a.gender); await c('category:' + a.category); await t('35');
  let out = await c('shg:' + (a.shg ? 'y' : 'n'));
  while (last(out).kind !== 'buttons' || !ids(last(out)).includes('sum:ok')) {
    const q = ids(last(out))[0] || '';
    out = await c(q.startsWith('scheme5y') ? 'scheme5y:n' : q.startsWith('familyIncome') ? 'familyIncome:120000' : q);
  }
  return { out: await c('sum:ok'), c, t };
}

test('a street vendor gets PM SVANidhi and only its documents', async () => {
  const k = 'sim:test-bot-000000000010';
  const { out, c } = await owner(k, { name: 'Ravi K', activity: 'vending', state: 'x', income: 15000, amount: 15000, gender: 'M', category: 'General' });
  assert.match(out.map(m => m.text || '').join('\n'), /✅ \*PM SVANidhi\*/);
  assert.match(out[0].text, /\(central\)/, 'no state schemes for another state');
  const after = await c('pick:svanidhi');
  const text = after.map(m => m.text || '').join('\n');
  assert.match(text, /pmsvanidhi\.mohua\.gov\.in/);
  assert.match(text, /Documents for PM SVANidhi/); assert.match(text, /Vending certificate/);
  assert.doesNotMatch(text, /PAN card|EMI about/, 'no PAN and no EMI check for SVANidhi');
  const st = await channel.loadState(k);
  assert.deepEqual(st.photoDocs, ['aadhaar', 'passbook']);
  const rb = await c('docs:skip');
  assert.match(rb[rb.length - 1].text, /PM SVANidhi/); assert.doesNotMatch(rb[rb.length - 1].text, /EMI/);
  const qr = await c('app:yes');
  assert.ok(qr.some(m => m.kind === 'image'), 'QR is made for a scheme without an EMI check');
});

test('a woman in an Andhra Pradesh SHG making pickles sees AP schemes; "suggest" picks one', async () => {
  const k = 'sim:test-bot-000000000011';
  const { out, c } = await owner(k, { name: 'Lakshmi P', activity: 'food', isNew: true, state: 'AP', income: 30000, amount: 400000, gender: 'F', category: 'OBC', shg: true });
  const res = out.map(m => m.text || '').join('\n');
  assert.match(res, /central \+ Andhra Pradesh/);
  assert.match(res, /AP Food Processing Policy 4\.0 subsidy\*: 45% capital subsidy/);
  assert.match(res, /Stree Nidhi/); assert.match(res, /SHG bank loan/);
  assert.doesNotMatch(res, /Udyogini/, 'no Karnataka schemes');
  const after = await c('pick:best');
  assert.match(after[0].text, /I suggest this one/);
  assert.ok((await channel.loadState(k)).schemeId);
});

test('documents PDF: locked on the phone, stored locked, opened only with the PIN and the key from the QR link', async () => {
  const { default: waDocs } = await import('../../api/wa-docs.js');
  const { qrCard } = await import('../../server/qr/card.js');
  const callDocs = payload => new Promise(resolve => {
    const req = { method: 'POST', headers: { host: 'saathi.test' }, body: payload, socket: { remoteAddress: '127.0.0.1' } };
    const res = { statusCode: 200, setHeader() {}, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b) }); } };
    waDocs(req, res);
  });
  const k = 'sim:test-bot-000000000012';
  const { c, t } = await owner(k, { name: 'Ravi K', activity: 'vending', state: 'x', income: 15000, amount: 15000, gender: 'M', category: 'General' });
  const out = await c('pick:svanidhi');
  const token = out.find(m => m.kind === 'link').url.split('#')[1];
  // What the phone does: a PDF, locked with a new random key
  const pdf = new TextEncoder().encode('%PDF-1.4 sample documents');
  const raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const locked = Buffer.from(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, pdf)).toString('base64');
  const keyText = Buffer.from(raw).toString('base64url');
  assert.equal((await callDocs({ action: 'pdf-part', token, part: 0, data: locked })).status, 200);
  assert.equal((await callDocs({ action: 'pdf-part', token, part: 99, data: locked })).status, 400, 'too many parts are refused');
  assert.equal((await callDocs({ action: 'pdf-done', token, parts: 1, size: pdf.length, iv: Buffer.from(iv).toString('base64'), key: keyText, masked: true, accountMasked: true, pages: [{ id: 'aadhaar', label: 'Aadhaar card' }] })).status, 200);
  await c('docs:skip');
  const qr = await c('app:yes');
  const img = qr.find(m => m.kind === 'image');
  assert.ok(img.link.endsWith('.' + keyText), 'the key is only after # in the QR link');
  assert.equal(img.png.readUInt32BE(16) >= 520, true, 'the QR is sent as the Saathi card');
  const [fileId] = img.link.split('#')[1].split('.');
  const pin = img.caption.match(/PIN: (\d) (\d) (\d) (\d)/).slice(1).join('');
  const got = await call({ action: 'file-get', id: fileId, pin });
  assert.deepEqual(got.body.file.docsPdf.pages, [{ id: 'aadhaar', label: 'Aadhaar card' }]);
  assert.ok(!JSON.stringify(got.body).includes(keyText), 'the file never contains the key');
  assert.equal((await call({ action: 'file-pdf', id: fileId, pin: pin === '0000' ? '1111' : '0000', part: 0 })).status, 401, 'needs the PIN');
  const part = await call({ action: 'file-pdf', id: fileId, pin, part: 0 });
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, Buffer.from(part.body.data, 'base64'));
  assert.equal(new TextDecoder().decode(plain), '%PDF-1.4 sample documents');
  // Once the QR is made, Saathi no longer has the key: only the QR link does
  assert.ok(!JSON.stringify(await channel.loadState(k)).includes(keyText), 'the key is deleted after the QR is made');
  // "qr" again: the owner is asked first, because a new QR cannot carry the PDF
  const ask = await t('qr');
  assert.match(ask[0].text, /Only that QR has the key to the PDF/);
  assert.deepEqual(ask[0].buttons.map(b => b.id), ['qr:keep', 'qr:new']);
  assert.match((await c('qr:keep'))[0].text, /Use the QR I sent before/);
  assert.equal((await channel.loadState(k)).fileId, fileId, 'keeping it changes nothing');
  assert.equal((await call({ action: 'file-pdf', id: fileId, pin, part: 0 })).status, 200, 'the first QR still opens the PDF');
  await t('qr');
  const again = await t('2'); // typed instead of tapped
  const img2 = again.find(m => m.kind === 'image');
  assert.ok(!img2.link.split('#')[1].includes('.'), 'the new QR link has no PDF key');
  assert.match(again.map(m => m.text || '').join('\n'), /not your documents PDF/);
  const [fileId2] = img2.link.split('#')[1].split('.');
  const pin2 = img2.caption.match(/PIN: (\d) (\d) (\d) (\d)/).slice(1).join('');
  assert.equal((await call({ action: 'file-get', id: fileId2, pin: pin2 })).body.file.docsPdf, null);
  const st2 = await channel.loadState(k);
  assert.equal(st2.pdf, null, 'the locked copy is deleted too');
  assert.match(st2.audit.map(a => a.text).join('\n'), /key was put only into this QR link[\s\S]*Documents PDF deleted/);
  assert.equal((await t('qr')).find(m => m.kind === 'image') != null, true, 'with no PDF left, "qr" makes a new QR at once');
  await c('del:yes').catch(() => {});
  assert.ok(qrCard('x', { name: 'नाम', scheme: 'MUDRA loan' }).slice(1, 4).toString() === 'PNG', 'non-Latin names are left off the card, not garbled');
});

test('state, then district, then village: chosen without a code, filled in by a code', async () => {
  const P = await import('../../server/portal/portal.js');
  const near = await P.addVillage({ state: 'KA', district: 'Kolar', name: 'Vemgal Town', area: 'urban' });
  await P.addVillage({ state: 'KA', district: 'Mandya', name: 'Elsewhere' });
  const chat = k => { const go = i => channel.receive(k, null, i, ctx, { deliverNow: false }); return { t: text => go({ kind: 'text', text }), c: id => go({ kind: 'choice', id }) }; };
  const begin = async ({ t, c }, stage) => { await t('Ravi'); await c('activity:tailoring'); let o = await c('stage:' + stage); if (stage === 'running') o = await c('years:4'); return o; };
  // no code: choose
  let x = chat('sim:test-place-00000000001'); await x.t('hi'); await x.c('lang:en'); await x.c('code:no'); await x.c('con:yes');
  let out = await begin(x, 'new'); assert.ok(ids(out[0]).includes('state:TG'));
  await x.c('state:KA'); out = await x.c('place:Kolar');
  assert.deepEqual(ids(out[0]), ['village:Vemgal Town', 'village:x'], 'only villages of that district');
  out = await x.c('village:Vemgal Town'); assert.match(out[0].text, /Monthly income/, 'the village record says it is a town');
  let st = await channel.loadState('sim:test-place-00000000001');
  assert.deepEqual([st.profile.state, st.profile.place, st.profile.village, st.profile.area], ['KA', 'Kolar', 'Vemgal Town', 'urban']);
  assert.ok(!st.village, 'choosing a village does not share the chat with it: only the code does');
  // not in the list: typed, and a new unit is asked village or town
  x = chat('sim:test-place-00000000002'); await x.t('hi'); await x.c('lang:en'); await x.c('code:no'); await x.c('con:yes'); await begin(x, 'new');
  await x.c('state:KA'); await x.c('place:Kolar'); out = await x.c('village:x'); assert.match(out[0].text, /Name of your village/);
  out = await x.t('Narasapura'); assert.ok(ids(out[0]).includes('area:rural'));
  // a code sent in the middle of these questions answers them
  out = await x.t(near.code); assert.match(last(out).text, /Monthly income/);
  // with the code first, none of them is asked
  x = chat('sim:test-place-00000000003'); await x.t(near.code); await x.c('lang:en'); await x.c('con:yes');
  out = await begin(x, 'running'); assert.match(out[0].text, /Monthly income/);
  st = await channel.loadState('sim:test-place-00000000003');
  assert.deepEqual([st.profile.state, st.profile.place, st.profile.village, st.profile.area], ['KA', 'Kolar', 'Vemgal Town', 'urban']);
});

const texts = out => out.map(m => m.text || '').join('\n');
test('"suggest one" prefers a cheaper scheme for the trade when it covers the amount, else MUDRA', async () => {
  const who = { name: 'Ravi K', state: 'x', income: 15000, gender: 'M', category: 'General' };
  const best = async (k, a) => { const { c } = await owner(k, { ...who, ...a }); const out = await c('pick:best'); return [(await channel.loadState(k)).schemeId, out[0].text]; };
  let [id, said] = await best('sim:test-suggest-000000001', { activity: 'vending', amount: 15000 });
  assert.equal(id, 'svanidhi'); assert.match(said, /lower interest/);
  assert.equal((await best('sim:test-suggest-000000002', { activity: 'tailoring', amount: 100000 }))[0], 'vishwakarma');
  [id, said] = await best('sim:test-suggest-000000003', { activity: 'vending', amount: 200000 });
  assert.equal(id, 'mudra', 'the first SVANidhi loan is far less than they need'); assert.doesNotMatch(said, /lower interest/);
});
test('no "OK, ₹0": when no loan fits, the owner can change the amount, and nothing is recorded as safe', async () => {
  const k = 'sim:test-afford-0000000001';
  const { c, t } = await owner(k, { name: 'Ravi K', activity: 'repair', state: 'x', income: 20000, expenses: 14000, emi: 8000, amount: 50000, pay: 'mostly_cash', gender: 'M', category: 'General' });
  let out = await c('pick:mudra');
  assert.match(texts(out), /not safe/); assert.doesNotMatch(texts(out) + JSON.stringify(out), /₹0/);
  assert.deepEqual(ids(last(out)), ['aff:change', 'aff:keep']);
  out = await c('aff:safe'); assert.equal((await channel.loadState(k)).step, 'afford', 'there is no safe amount to accept');
  out = await c('aff:change'); assert.match(out[0].text, /Loan needed/);
  await t('20000'); out = await c('amt:yes'); assert.match(texts(out), /₹20,000/); assert.ok(ids(last(out)).includes('sum:ok'));
});
test('an overdue loan is asked about, never assumed: MUDRA is not offered, and "not sure" is left for the bank to check', async () => {
  const who = { name: 'Ravi K', activity: 'shop', state: 'x', income: 30000, amount: 50000, gender: 'M', category: 'General' };
  let r = await owner('sim:test-overdue-000000001', { ...who, overdue: 'y' });
  assert.match(texts(r.out), /Clear the overdue loan/); assert.doesNotMatch(texts(r.out), /[✅❓] \*MUDRA/);
  r = await owner('sim:test-overdue-000000002', { ...who, overdue: 'x' });
  assert.match(texts(r.out), /❓ \*MUDRA loan\*.*no loan is overdue/);
});
test('under 18: no scheme and no file; a corrected age goes on', async () => {
  const k = 'sim:test-minor-00000000001', go = i => channel.receive(k, null, i, ctx, { deliverNow: false });
  const st = (await import('../../server/bot/bot.js')).newState(k, null); st.step = 'q:age'; await channel.saveState(k, st);
  let out = await go({ kind: 'text', text: '15' });
  assert.match(out[0].text, /18 and above/); assert.equal(out.length, 1); assert.equal((await channel.loadState(k)).step, 'q:age'); assert.equal((await channel.loadState(k)).profile.age, null);
  out = await go({ kind: 'text', text: '51' }); assert.ok(ids(out[0]).includes('shg:y'));
  const { checkAll } = await import('../../public/js/shared/schemes.js');
  assert.ok(checkAll({ age: 15, activityId: 'vending', loanAmount: 15000, loanOverdue: false }).every(x => x.result === 'not'));
});
test('times are Indian time wherever the server runs', async () => {
  const { istStamp, istDay, istShort } = await import('../../server/core/time.js'), d = new Date('2026-12-24T20:12:00Z');
  assert.match(istStamp(d), /^25\/12\/2026, 1:42/); assert.match(istShort(d), /25 Dec.*01:42/); assert.equal(istDay(d), '2026-12-25');
});
