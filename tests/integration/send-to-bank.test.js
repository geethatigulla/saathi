// The full file to a bank: the applicant's yes in the chat, "Send to bank" by the village Saathi, and what ends it.
// Run with: npm test
process.env.SAATHI_STORE = 'memory';
process.env.ADMIN_KEY = 'test-admin-key-789';
import test from 'node:test';
import assert from 'node:assert/strict';
const { default: handler } = await import('../../api/portal.js');
const { default: waDocs } = await import('../../api/wa-docs.js');
const channel = await import('../../server/bot/channel.js');
await (await import('../fresh-schemes.js')).default();

let ip = 1;
const run = (fn, payload, headers = {}) => new Promise(resolve => {
  const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b), cookie: (String(this.headers['Set-Cookie'] || '').match(/saathi_op=([^;]*)/) || [])[1] }); } };
  fn({ method: 'POST', headers: { host: 'saathi.test', ...headers }, body: payload, socket: { remoteAddress: `10.9.0.${ip++ % 250}` } }, res);
});
const call = (cookie, payload) => run(handler, payload, { cookie });
const admin = p => run(handler, p, { 'x-admin-key': process.env.ADMIN_KEY });
const login = async data => { const r = await run(handler, { action: 'login', ...data }); assert.equal(r.status, 200, JSON.stringify(r.body)); return `saathi_op=${r.cookie}`; };
const KEY = Buffer.alloc(32, 9).toString('base64url'), IV = 'QUJDREVGR0hJSktM';

/** Someone who goes through the whole chat, with a documents PDF. */
async function person(name, n, code = village.code) {
  const key = `sim:send-to-bank-${n}`, go = input => channel.receive(key, null, input, { baseUrl: 'https://saathi.test' }, { deliverNow: false });
  const p = { key, t: text => go({ kind: 'text', text }), c: id => go({ kind: 'choice', id, text: '' }) }, { t, c } = p;
  if (code) await t(code); else { await t('hi'); }
  await c('lang:en'); if (!code) await c('code:no'); await c('con:yes'); await t(name); await c('activity:vending'); await c('stage:running'); await c('years:4');
  if (!code) { await c('state:KA'); await c('place:Mandya'); await t('Kodagahalli'); if ((await channel.loadState(key)).step === 'q:area') await c('area:rural'); }
  await t('15000'); await c('amt:yes'); await t('9000'); await c('amt:yes'); await c('pay:mostly_upi'); await c('bank:24'); await t('15000'); await c('amt:yes'); await t('Stock'); await c('loans:none'); await c('overdue:n');
  await c('gender:M'); await c('category:General'); await t('30'); await c('shg:n'); await c('sum:ok');
  const token = (await c('pick:svanidhi')).find(m => m.kind === 'link').url.split('#')[1], docs = b => run(waDocs, { token, ...b });
  assert.equal((await docs({ action: 'put', doc: 'aadhaar', fields: { name: name.toUpperCase(), idLast4: '1234' } })).status, 200);
  await docs({ action: 'pdf-part', part: 0, data: 'QUJD' });
  assert.equal((await docs({ action: 'pdf-done', parts: 1, size: 3, iv: IV, key: KEY, pages: [{ id: 'aadhaar', label: 'Aadhaar card' }] })).status, 200);
  await c('docs:done'); p.end = await c('app:yes');
  p.id = (await channel.loadState(key)).appId;
  return p;
}
const words = out => out.map(m => m.text || '').join(' ');
const asks = out => out.some(m => m.buttons?.some(b => b.id === 'bk:yes'));
const app = async id => (await call(cOp, { action: 'app', id })).body;
const send = (id, bank = 'Canara Bank', extra = {}) => call(cOp, { action: 'app-send', id, bank, ...extra });
const file = (id, cookie = cCanara) => call(cookie, { action: 'bank-file', id });
const pdf = (id, cookie = cCanara) => call(cookie, { action: 'bank-pdf', id, part: 0 });

let village, cOp, cCanara, cSbi, cGov;
test('setup: one village, two banks that cover it and one that does not', async () => {
  village = (await admin({ action: 'admin-village', state: 'KA', district: 'Mandya', name: 'Kodagahalli', lgd: '614399' })).body.village;
  await admin({ action: 'admin-operator', phone: '9700000001', name: 'Asha', password: 'operator-pass', villages: [village.id] });
  for (const [phone, org, districts] of [['9700000002', 'Canara Bank', 'Mandya'], ['9700000003', 'State Bank of India', ''], ['9700000004', 'Karnataka Bank', 'Udupi']])
    assert.equal((await admin({ action: 'admin-official', role: 'bank', phone, name: 'Officer', org, state: 'KA', districts, password: 'bank-pass-1' })).status, 200);
  await admin({ action: 'admin-official', role: 'govt', phone: '9700000005', name: 'G', org: 'Industries', state: 'KA', password: 'govt-pass-1' });
  cOp = await login({ phone: '9700000001', password: 'operator-pass' });
  cCanara = await login({ role: 'bank', phone: '9700000002', password: 'bank-pass-1' });
  cSbi = await login({ role: 'bank', phone: '9700000003', password: 'bank-pass-1' });
  cGov = await login({ role: 'govt', phone: '9700000005', password: 'govt-pass-1' });
});

test('asked after the QR; nothing is sent without a yes', async () => {
  const p = await person('Meena K', '0001');
  assert.ok(asks(p.end), 'the question comes with the QR');
  assert.deepEqual((await app(p.id)).banks, ['Canara Bank', 'State Bank of India'], 'only banks that cover the village');
  let r = await send(p.id); assert.equal(r.status, 403); assert.match(r.body.error, /has not allowed/);
  assert.match(words(await p.t('no')), /cannot open your file/);
  assert.equal((await send(p.id)).status, 403);
  // recorded by hand: the bank sees the basics, as before
  await call(cOp, { action: 'app-stage', id: p.id, stage: 'applied', bank: 'Canara Bank' });
  const b = (await call(cCanara, { action: 'bank-app', id: p.id })).body.app;
  assert.equal(b.full, null); assert.ok(!b.details && !b.pdf && !b.qr && !b.trail);
  assert.equal((await file(p.id)).status, 403); assert.equal((await pdf(p.id)).status, 403);
  // they change their mind: the full file can follow, to the same bank only
  assert.ok(asks(await p.t('bank'))); assert.match(words(await p.t('yes')), /Allowed/);
  assert.equal((await send(p.id, 'State Bank of India')).status, 409);
  assert.equal((await send(p.id)).status, 200); assert.equal((await file(p.id)).status, 200);
});

test('a yes, then Send to bank: that bank opens the full file and the PDF, nobody else does', async () => {
  const p = await person('Ravi Kumar', '0002');
  await p.c('bk:yes'); await channel.drainOutbox(p.key);
  assert.equal((await file(p.id)).status, 403, 'a yes alone shows nothing: it is not sent yet');
  assert.equal((await send(p.id, 'Karnataka Bank')).status, 400, 'a bank outside the area');
  assert.equal((await send(p.id, 'Bank')).status, 400);
  assert.equal((await call(cCanara, { action: 'app-send', id: p.id, bank: 'Canara Bank' })).status, 403, 'only the village Saathi sends');
  const r = await send(p.id, 'Canara Bank', { branch: 'Mandya' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.app.stage, 'applied'); assert.equal(r.body.app.stageData.branch, 'Mandya');
  assert.match((await channel.drainOutbox(p.key))[0].text, /full file to Canara Bank/, 'the applicant is told which bank');

  const seen = (await call(cCanara, { action: 'bank-app', id: p.id })).body.app;
  assert.deepEqual(seen.full.docs, ['Aadhaar card']); assert.equal(seen.full.pdf, true);
  assert.ok(!JSON.stringify(seen).includes(KEY), 'the key comes only when the file is opened');
  assert.equal((await call(cCanara, { action: 'bank-view' })).body.apps.find(a => a.id === p.id).full, true);
  const f = await file(p.id);
  assert.equal(f.status, 200); assert.equal(f.body.key, KEY); assert.equal(f.body.file.docsPdf.iv, IV);
  assert.ok(f.body.file.form.some(x => x.label === 'Applicant name') && !f.body.file.trail);
  assert.deepEqual((await pdf(p.id)).body, { data: 'QUJD' });
  await file(p.id);
  const h = (await app(p.id)).app.history.map(x => x.what);
  assert.equal(h.filter(x => x === 'Opened the full file').length, 1, 'recorded once a day'); assert.ok(h.includes('Opened the documents PDF'));
  for (const c of [cSbi, cGov, cOp, '']) { assert.ok((await file(p.id, c)).status >= 400); assert.ok((await pdf(p.id, c)).status >= 400); }

  // one yes, one bank
  assert.equal((await send(p.id)).status, 409);
  await call(cOp, { action: 'app-stage', id: p.id, stage: 'applied', bank: 'State Bank of India' });
  assert.equal((await file(p.id, cSbi)).status, 403, 'renaming the bank by hand does not pass the file on');
  assert.equal((await file(p.id)).status, 403);
  await call(cOp, { action: 'app-stage', id: p.id, stage: 'applied', bank: 'Canara Bank' });

  // the decision closes the file
  await call(cCanara, { action: 'bank-stage', id: p.id, stage: 'not_approved', reason: 'No quotation' });
  assert.equal((await file(p.id)).status, 403);
  await call(cOp, { action: 'app-stage', id: p.id, stage: 'docs_ready' });
  assert.equal((await send(p.id, 'State Bank of India')).status, 409, 'another bank needs another yes');
  await p.t('bank'); await p.t('1');
  assert.equal((await send(p.id, 'State Bank of India')).status, 200);
  assert.equal((await file(p.id, cSbi)).status, 200); assert.equal((await file(p.id)).status, 403);
});

test('"No", "stop" and "delete" each end the bank\'s access at once', async () => {
  const p = await person('Lakshmi R', '0003');
  await p.c('bk:yes'); await send(p.id); assert.equal((await file(p.id)).status, 200);
  await p.t('bank'); await p.c('bk:no');
  assert.equal((await file(p.id)).status, 403);
  assert.ok((await app(p.id)).app.history.some(h => h.what === 'Stopped sharing the full file with Canara Bank'));
  await p.t('bank'); await p.c('bk:yes');
  assert.equal((await file(p.id)).status, 403, 'a new yes does not bring back the old sending');
  assert.equal((await send(p.id)).status, 200); assert.equal((await file(p.id)).status, 200);

  assert.match(words(await p.t('stop')), /Sharing stopped[\s\S]*bank can no longer open/);
  assert.equal((await file(p.id)).status, 403); assert.equal((await pdf(p.id)).status, 403);
  assert.match(words(await p.c('bk:yes')), /no live file/, 'an old button does not share again');
  assert.equal((await send(p.id)).status, 409);

  const q = await person('Nagaraju S', '0004');
  await q.c('bk:yes'); await send(q.id); await q.t('delete'); await q.c('del:yes');
  assert.equal((await file(q.id)).status, 404);
});

test('a new application does not reach the bank that got the earlier one', async () => {
  const p = await person('Kavya M', '0005');
  await p.c('bk:yes'); await send(p.id); assert.equal((await file(p.id)).status, 200);
  await p.t('new loan'); await p.c('res:new');
  assert.equal((await file(p.id)).status, 404);
  assert.equal((await call(cCanara, { action: 'bank-app', id: p.id })).body.app.full.gone, true);
  assert.equal((await pdf(p.id)).status, 404);
});

test('without a village: not asked, and told how; joining later brings the question', async () => {
  const p = await person('Suresh B', '0006', null);
  assert.ok(!asks(p.end)); assert.match(words(await p.t('bank')), /Only a village Saathi/);
  assert.ok(asks(await p.t(`village ${village.code}`)));
  await p.t('yes'); p.id = (await channel.loadState(p.key)).appId;
  assert.equal((await send(p.id)).status, 200);
  const f = await file(p.id);
  assert.equal(f.status, 200); assert.equal(f.body.key, null, 'the PDF key was only in the QR, so the PDF needs the QR');
});

test('days waiting follow the calendar in India, at any hour', async () => {
  const { days } = await import('../../server/portal/portal.js');
  assert.equal(days('2026-12-26', '2026-12-26T04:00:00Z'), 0);
  assert.equal(days('2026-12-26', '2026-12-26T18:19:00Z'), 0, 'late evening of the same day');
  assert.equal(days('2026-12-26', '2026-12-26T18:31:00Z'), 1, 'after midnight in India');
  assert.equal(days('2026-12-26', '2026-12-27T17:00:00Z'), 1);
  assert.equal(days('2026-12-01', '2026-12-26'), 25); assert.equal(days('2026-12-26', '2026-12-25'), 0); assert.equal(days(null, '2026-12-25'), null);
});

test('the open demo: the sample bank opens a sample full file', async () => {
  const demo = async role => { const r = await run(handler, { action: 'demo', role }); return { c: `saathi_op=${r.cookie}`, v: r.body.villages?.[0] }; };
  const op = await demo('operator'), bank = await demo('bank');
  const kavya = (await call(bank.c, { action: 'bank-view' })).body.apps.find(a => a.name === 'Kavya');
  assert.equal(kavya.full, true); assert.equal((await file(kavya.id, bank.c)).status, 200);
  const l = (await call(op.c, { action: 'village', villageId: op.v.id })).body.apps.find(a => a.name === 'Lakshmi');
  assert.deepEqual((await call(op.c, { action: 'app', id: l.id })).body.banks, ['Canara Bank'], 'real banks are not offered in the demo');
  assert.equal((await call(op.c, { action: 'app-send', id: l.id, bank: 'Canara Bank' })).status, 200);
  assert.equal((await file(l.id, bank.c)).status, 200);
});
