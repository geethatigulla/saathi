// Bank, government and business-owner logins, and the WhatsApp <-> portal round trip, against the in-memory store.
// Run with: npm test
process.env.SAATHI_STORE = 'memory';
process.env.ADMIN_KEY = 'test-admin-key-456';
import test from 'node:test';
import assert from 'node:assert/strict';
const { default: handler } = await import('../../api/portal.js');
const { publish } = await import('../../server/qr/files.js');
const channel = await import('../../server/bot/channel.js');
const bot = await import('../../server/bot/bot.js');
const { twKey } = await import('../../server/core/keys.js');
await (await import('../fresh-schemes.js')).default();

let ip = 1;
function call(payload, { cookie = '', admin = '' } = {}) {
  return new Promise(resolve => {
    const headers = { host: 'saathi.test', cookie };
    if (admin) headers['x-admin-key'] = admin;
    const req = { method: 'POST', headers, body: payload, socket: { remoteAddress: `10.1.0.${ip++ % 250}` } };
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b), cookie: (String(this.headers['Set-Cookie'] || '').match(/saathi_op=([^;]*)/) || [])[1] }); } };
    handler(req, res);
  });
}
const admin = p => call(p, { admin: process.env.ADMIN_KEY });
async function login(data) {
  const r = await call({ action: 'login', ...data });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return `saathi_op=${r.cookie}`;
}
const FILE = name => ({ owner: { name, activity: 'Tailoring', place: 'Kodagahalli', loanPurpose: 'Sewing machine' }, loan: { amount: 120000, scheme: 'MUDRA loan' },
  chosen: { id: 'mudra', name: 'MUDRA loan (Kishore)', applyAt: 'Any bank branch' }, documents: [{ id: 'aadhaar' }] });

let village, cOp, cCanara, cSbi, cGovKA, cGovAP;
const simKey = 'sim:roles-test-owner-0001';
const ctx = { baseUrl: 'https://saathi.test' };
const say = text => channel.receive(simKey, null, { kind: 'text', text }, ctx, { deliverNow: false });

test('admin creates a village (with a code) and one login of each kind', async () => {
  village = (await admin({ action: 'admin-village', state: 'KA', district: 'Mandya', block: 'Mandya', name: 'Kodagahalli', lgd: '614313' })).body.village;
  assert.match(village.code, /^KOD\d{3}$/);
  assert.equal((await admin({ action: 'admin-operator', phone: '9800000001', name: 'Asha', password: 'operator-pass', villages: [village.id] })).status, 200);
  assert.equal((await admin({ action: 'admin-official', role: 'bank', phone: '9800000002', name: 'R. Rao', org: 'Canara Bank', state: 'KA', districts: 'Mandya', password: 'canara-pass' })).status, 200);
  assert.equal((await admin({ action: 'admin-official', role: 'bank', phone: '9800000003', name: 'S. Iyer', org: 'State Bank of India', state: 'KA', password: 'sbi-pass-1' })).status, 200);
  assert.equal((await admin({ action: 'admin-official', role: 'govt', phone: '9800000004', name: 'K. Murthy', org: 'Department of Industries and Commerce', state: 'KA', password: 'govt-ka-pass' })).status, 200);
  assert.equal((await admin({ action: 'admin-official', role: 'govt', phone: '9800000005', name: 'P. Reddy', org: 'Industries Department', state: 'AP', password: 'govt-ap-pass' })).status, 200);
  assert.equal((await admin({ action: 'admin-official', role: 'govt', phone: '9800000002', name: 'X', org: 'Y', state: 'KA', password: 'whatever-1' })).status, 409, 'one kind per number');
  const list = (await admin({ action: 'admin-list' })).body;
  assert.equal(list.officials.length, 4);
  assert.ok(!JSON.stringify(list).includes('hash'));
  cOp = await login({ phone: '9800000001', password: 'operator-pass' });
  cCanara = await login({ role: 'bank', phone: '9800000002', password: 'canara-pass' });
  cSbi = await login({ role: 'bank', phone: '9800000003', password: 'sbi-pass-1' });
  cGovKA = await login({ role: 'govt', phone: '9800000004', password: 'govt-ka-pass' });
  cGovAP = await login({ role: 'govt', phone: '9800000005', password: 'govt-ap-pass' });
  assert.equal((await call({ action: 'login', role: 'bank', phone: '9800000004', password: 'govt-ka-pass' })).status, 401, 'a govt login is not a bank login');
  assert.equal((await call({ action: 'login', phone: '9800000002', password: 'canara-pass' })).status, 401, 'a bank login is not a village login');
  const me = (await call({ action: 'me' }, { cookie: cCanara })).body;
  assert.equal(me.op, null); assert.equal(me.actor.role, 'bank'); assert.equal(me.actor.org, 'Canara Bank');
});

test('WhatsApp: "village <code>" puts the owner\'s QR file in the village list', async () => {
  const { id } = await publish(simKey, FILE('Shanthamma Devi'));
  const st = bot.newState(simKey, null); Object.assign(st, { step: 'post', lang: 'kn', fileId: id, approvedAt: new Date().toISOString() });
  await channel.saveState(simKey, st);
  assert.match((await say('status'))[0].text, /ಇನ್ನೂ/, 'nothing tracked yet');
  assert.match((await say('village ZZZ999'))[0].text, /ಕೋಡ್ ಸಿಗಲಿಲ್ಲ/);
  assert.match((await say(`village ${village.code.toLowerCase()}`))[0].text, /Kodagahalli.*Asha/s);
  assert.match((await say(`village ${village.code}`))[0].text, /ಈಗಾಗಲೇ/, 'only once');
  const v = (await call({ action: 'village', villageId: village.id }, { cookie: cOp })).body;
  assert.equal(v.village.code, village.code);
  assert.equal(v.apps.length, 1); assert.equal(v.apps[0].source, 'whatsapp'); assert.equal(v.apps[0].stage, 'docs_ready');
});

let appId;
test('village Saathi owner gives it to the bank: the owner hears it on WhatsApp', async () => {
  appId = (await call({ action: 'village', villageId: village.id }, { cookie: cOp })).body.apps[0].id;
  await channel.drainOutbox(simKey);
  const a = (await call({ action: 'app-stage', id: appId, stage: 'applied', bank: 'Canara Bank', branch: 'Mandya', ref: 'CB-77' }, { cookie: cOp })).body.app;
  assert.ok(a.history.some(h => h.what === 'Update sent to the applicant on WhatsApp'));
  const sent = await channel.drainOutbox(simKey);
  assert.equal(sent.length, 1); assert.match(sent[0].text, /Canara Bank.*CB-77/); assert.match(sent[0].text, /ಸಾಥಿ ಮಾಹಿತಿ/, 'in the owner\'s language');
});

test('bank officer: sees only their bank\'s applications, records the decision, cannot do the village steps', async () => {
  const canara = (await call({ action: 'bank-view' }, { cookie: cCanara })).body;
  assert.equal(canara.apps.length, 1); assert.equal(canara.apps[0].village, 'Kodagahalli'); assert.equal(canara.apps[0].ref, 'CB-77');
  assert.equal((await call({ action: 'bank-view' }, { cookie: cSbi })).body.apps.length, 0, 'other bank sees nothing');
  assert.equal((await call({ action: 'bank-app', id: appId }, { cookie: cSbi })).status, 403);
  assert.equal((await call({ action: 'bank-stage', id: appId, stage: 'applied', bank: 'SBI' }, { cookie: cCanara })).status, 403);
  assert.equal((await call({ action: 'village', villageId: village.id }, { cookie: cCanara })).status, 403, 'not a village login');
  await channel.drainOutbox(simKey);
  const n = (await call({ action: 'bank-note', id: appId, note: 'Please bring the sewing machine quotation' }, { cookie: cCanara })).body.app;
  assert.ok(n.history.some(h => /Bank asked/.test(h.what)));
  assert.match((await channel.drainOutbox(simKey))[0].text, /quotation/);
  const s = (await call({ action: 'bank-stage', id: appId, stage: 'sanctioned', sanctioned: 100000, bank: 'Hacked Bank' }, { cookie: cCanara })).body.app;
  assert.equal(s.stage, 'sanctioned'); assert.equal(s.stageData.bank, 'Canara Bank', 'bank name cannot be changed by the bank');
  assert.ok(s.history.some(h => h.by === 'R. Rao, Canara Bank'));
  assert.match((await channel.drainOutbox(simKey))[0].text, /1,00,000/);
  assert.match((await say('status'))[0].text, /ಮಂಜೂರು.*Canara Bank/s, 'WhatsApp status reads the portal');
});

test('government officer: their state only, names shortened, read-only', async () => {
  await call({ action: 'app-add', villageId: village.id, name: 'Ravi Kumar', phone: '9000011111', schemeId: 'mudra', amount: 50000 }, { cookie: cOp });
  const g = (await call({ action: 'govt-view' }, { cookie: cGovKA })).body;
  assert.equal(g.totals.total, 2); assert.equal(g.byDistrict[0].name, 'Mandya'); assert.equal(g.byDistrict[0].amountSanctioned, 100000);
  assert.deepEqual(g.network[0].operators, ['Asha']);
  assert.ok(g.apps.some(x => x.name === 'Ravi K.'));
  assert.ok(!JSON.stringify(g).includes('9000011111'), 'no phone numbers');
  assert.ok(g.bySource.some(x => x.name === 'WhatsApp village code'));
  assert.equal((await call({ action: 'govt-view' }, { cookie: cGovAP })).body.totals.total, 0, 'AP sees no KA data');
  assert.equal((await call({ action: 'bank-stage', id: appId, stage: 'disbursed' }, { cookie: cGovKA })).status, 403);
  assert.equal((await call({ action: 'pipeline' }, { cookie: cGovKA })).body.counts.fromWhatsApp, 1);
});

test('business owner: WhatsApp number + QR PIN, sees only their own applications', async () => {
  const phone = '9876500001';
  const { id, pin } = await publish(twKey(`whatsapp:+91${phone}`), FILE('Gowramma'));
  await call({ action: 'app-track', villageId: village.id, fileId: id, pin }, { cookie: cOp });
  const wrong = String((Number(pin) + 1) % 10000).padStart(4, '0');
  assert.equal((await call({ action: 'login', role: 'owner', phone, pin: wrong })).status, 401);
  assert.equal((await call({ action: 'login', role: 'owner', phone: '9876500002', pin })).status, 401, 'another number');
  const c = await login({ role: 'owner', phone, pin });
  const me = (await call({ action: 'me' }, { cookie: c })).body;
  assert.equal(me.actor.role, 'owner'); assert.equal(me.actor.phone, '98xxxxxx01');
  const v = (await call({ action: 'owner-view' }, { cookie: c })).body;
  assert.equal(v.apps.length, 1); assert.equal(v.apps[0].helper.name, 'Asha'); assert.equal(v.apps[0].village.name, 'Kodagahalli');
  assert.equal(v.files.length, 1);
  assert.equal((await call({ action: 'village', villageId: village.id }, { cookie: c })).status, 403, 'not a village login');
  assert.equal((await call({ action: 'owner-delete', id: appId }, { cookie: c })).status, 403, 'not their application');
  assert.equal((await call({ action: 'owner-delete', id: v.apps[0].id }, { cookie: c })).status, 200);
  assert.equal((await call({ action: 'owner-view' }, { cookie: c })).body.apps.length, 0);
});

test('"Try with sample data": no password, only the sample village, never seen by real officers, never on WhatsApp', async () => {
  const outBefore = JSON.stringify(channel.simOutbox ? channel.simOutbox(simKey) : null);
  const demo = async role => { const r = await call({ action: 'demo', role }); assert.equal(r.status, 200, JSON.stringify(r.body)); return { cookie: `saathi_op=${r.cookie}`, body: r.body }; };
  const op = await demo('operator');
  assert.ok(op.body.op && op.body.villages.length === 1 && op.body.villages[0].name === 'Koramangala' && op.body.villages[0].code.startsWith('KOR'));
  const sv = op.body.villages[0];
  const vv = (await call({ action: 'village', villageId: sv.id }, { cookie: op.cookie })).body;
  assert.equal(vv.apps.length, 9); assert.ok(vv.apps.every(a => a.sample), 'every fictional person is tagged Sample');
  assert.equal((await call({ action: 'village', villageId: village.id }, { cookie: op.cookie })).status, 403, 'not the real village');
  const bank = await demo('bank');
  const bv = (await call({ action: 'bank-view' }, { cookie: bank.cookie })).body;
  assert.ok(bv.apps.length >= 3 && bv.apps.every(a => a.sample && a.village === 'Koramangala'));
  assert.ok(bv.apps.every(a => a.ref?.startsWith('SAMPLE') || !a.ref));
  const kavya = bv.apps.find(a => a.name === 'Kavya');
  assert.equal((await call({ action: 'bank-stage', id: kavya.id, stage: 'review' }, { cookie: bank.cookie })).status, 200);
  const gv = (await call({ action: 'govt-view' }, { cookie: (await demo('govt')).cookie })).body;
  assert.deepEqual(gv.network.map(n => n.village), ['Koramangala']); assert.equal(gv.totals.total, 9);
  const own = (await call({ action: 'owner-view' }, { cookie: (await demo('owner')).cookie })).body;
  assert.equal(own.apps.length, 1); assert.equal(own.apps[0].stage, 'review');
  assert.ok(!own.apps[0].history.some(h => /WhatsApp$/.test(h.what) && /sent/i.test(h.what)), 'samples never message anyone');
  // real officers do not see the sample village
  assert.ok(!(await call({ action: 'bank-view' }, { cookie: cCanara })).body.apps.some(a => a.sample));
  assert.ok(!(await call({ action: 'govt-view' }, { cookie: cGovKA })).body.network.some(n => n.code === sv.code));
  // the sample people have a conversation, answers and documents
  const kv = (await call({ action: 'app', id: kavya.id }, { cookie: op.cookie })).body;
  assert.ok(kv.chat.length > 30 && kv.chat[0].who === 'applicant' && kv.chat[0].text === `village ${sv.code}`);
  assert.ok(kv.app.details.docs.length >= 3 && kv.app.details.person.length >= 5 && kv.app.approvedAt);
  assert.ok(!/PIN: \d/.test(JSON.stringify(kv.chat)), 'the QR PIN is never in the conversation shown');
  assert.equal(JSON.stringify(channel.simOutbox ? channel.simOutbox(simKey) : null), outBefore);
  // a second visitor gets the same sample, not a copy
  const op2 = await demo('operator');
  assert.equal(op2.body.villages[0].id, sv.id);
  assert.equal((await call({ action: 'demo', role: 'admin' })).status, 400);
});

test('village code first: the applicant appears at once, the chat, documents and approval follow, and "delete" removes them', async () => {
  const { default: waDocs } = await import('../../api/wa-docs.js');
  const docs = payload => new Promise(resolve => waDocs({ method: 'POST', headers: { host: 'saathi.test' }, body: payload, socket: { remoteAddress: '127.0.0.1' } },
    { statusCode: 200, setHeader() {}, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b) }); } }));
  const key = 'sim:code-first-owner-0001';
  const go = input => channel.receive(key, null, input, ctx, { deliverNow: false });
  const t = text => go({ kind: 'text', text }), c = id => go({ kind: 'choice', id, text: '' });
  const list = async () => (await call({ action: 'village', villageId: village.id }, { cookie: cOp })).body.apps;
  const before = (await list()).length;

  const first = await t(village.code.toLowerCase());                       // just the code, as the very first message
  assert.match(first[0].text, /Kodagahalli.*✓[\s\S]*see this chat and your documents/); assert.equal(first[1].kind, 'buttons');
  let a = (await list()).find(x => x.name === 'New applicant');
  assert.equal((await list()).length, before + 1); assert.equal(a.live, true); assert.equal(a.stage, 'interested');
  await c('lang:en'); await c('con:yes'); await t('Meena K'); await c('activity:vending'); await c('stage:running'); await c('years:4');
  a = (await list()).find(x => x.id === a.id);
  assert.equal(a.name, 'Meena K'); assert.match(a.step, /^Question \d+ of \d+$/);
  const id = a.id, get = async (cookie = cOp) => call({ action: 'app', id }, { cookie });
  let r = (await get()).body;
  assert.ok(r.chat.some(m => m.who === 'applicant' && m.text === 'Street vending'), 'a tapped option is shown by its words');
  assert.match((await t(village.code))[0].text, /already with/);

   await t('15000'); await c('amt:yes'); await t('9000'); await c('amt:yes'); await c('pay:mostly_upi'); await c('bank:24'); await t('15000'); await c('amt:yes'); await t('Stock'); await c('loans:none'); await c('overdue:n');
  await c('gender:M'); await c('category:General'); await t('30'); await c('shg:n'); await c('sum:ok');
  const token = (await c('pick:svanidhi')).find(m => m.kind === 'link').url.split('#')[1];
  await docs({ action: 'put', token, doc: 'aadhaar', fields: { name: 'MEENA K', idLast4: '1234' } });
  const keyText = Buffer.alloc(32, 7).toString('base64url');
  assert.equal((await docs({ action: 'pdf-part', token, part: 0, data: 'QUJD' })).status, 200);
  assert.equal((await docs({ action: 'pdf-done', token, parts: 1, size: 3, iv: 'QUJDREVGR0hJSktM', key: keyText, pages: [{ id: 'aadhaar', label: 'Aadhaar card' }] })).status, 200);
  r = (await get()).body;
  assert.equal(r.app.details.docs[0].last4, '1234'); assert.equal(r.app.pdf.open, true); assert.equal(r.app.approvedAt, null);
  assert.ok(!JSON.stringify(r).includes(keyText) && !JSON.stringify(r).includes(token), 'no document key or private link in the page data');
  assert.deepEqual((await call({ action: 'app-pdf', id, part: 0 }, { cookie: cOp })).body, { data: 'QUJD', iv: 'QUJDREVGR0hJSktM', key: keyText });
  for (const cookie of [cCanara, cGovKA, '']) assert.ok([401, 403].includes((await call({ action: 'app-pdf', id, part: 0 }, { cookie })).status), 'documents are for the village Saathi only');

  await c('docs:done'); const end = await c('app:yes');
  assert.doesNotMatch(end.map(m => m.text || '').join(' '), /Got a village code/, 'already in a village');
  r = (await get()).body;
  assert.equal(r.app.stage, 'docs_ready'); assert.ok(r.app.approvedAt && r.app.qr.fileId); assert.equal(r.app.scheme.id, 'svanidhi');
  assert.ok(!/PIN: \d/.test(JSON.stringify(r.chat)));
  await call({ action: 'app-stage', id, stage: 'applied', bank: 'Canara Bank', ref: 'CB-9' }, { cookie: cOp });
  r = (await get()).body;
  assert.match(r.chat[r.chat.length - 1].text, /Canara Bank.*CB-9/, 'the update sent on WhatsApp is in the conversation');
  await t('status');
  assert.equal((await get()).body.app.stage, 'applied', 'chatting does not undo what the village Saathi recorded');
  const bank = (await call({ action: 'bank-app', id }, { cookie: cCanara })).body.app;
  assert.ok(bank.applicant.name && !bank.pdf && !bank.details && !bank.trail, 'the bank sees the application, not the conversation');

  await t('delete'); await c('del:yes');
  assert.equal((await get()).status, 404); assert.deepEqual(await channel.chatOf(key), []);
});

test('"hi" first: Saathi asks for the village code, says when it is wrong, and a right one joins', async () => {
  const key = 'sim:code-asked-owner-0001', go = input => channel.receive(key, null, input, ctx, { deliverNow: false });
  const t = text => go({ kind: 'text', text }), c = id => go({ kind: 'choice', id, text: '' });
  await t('hi');
  assert.match((await c('lang:en'))[0].text, /Your village code/);
  let out = await t('ZZZ999'); assert.match(out[0].text, /could not find/); assert.equal(out[1].buttons[0].id, 'code:no');
  assert.match((await t('what is that'))[0].text, /Your village code/, 'asked again');
  out = await t(`my code is ${village.code}`);
  assert.match(out[0].text, /Connected to \*Kodagahalli/); assert.ok(out[out.length - 1].buttons.some(b => b.id === 'con:yes'));
  const r = (await call({ action: 'village', villageId: village.id }, { cookie: cOp })).body;
  assert.ok(r.apps.some(a => a.name === 'New applicant') && /^\d{8,15}$/.test(r.wa), 'in the dashboard, and the number to share is known');
  await c('con:yes'); await t('delete'); await c('del:yes');
});

const demoAs = async role => { const r = await call({ action: 'demo', role }); assert.equal(r.status, 200, JSON.stringify(r.body)); return { cookie: `saathi_op=${r.cookie}`, v: r.body.villages?.[0] }; };
const chatIn = (key, code) => channel.receive(key, null, { kind: 'text', text: code }, ctx, { deliverNow: false });

test('the open demo hides everyone who joined, except the chat started in the same browser', async () => {
  const { cookie, v } = await demoAs('operator'), mine = 'demo-visitor-browser-0001', other = 'demo-other-person-0001';
  const list = async (sid, c = cookie) => (await call({ action: 'village', villageId: v.id, sid }, { cookie: c })).body;
  await chatIn(`sim:${mine}`, v.code); await chatIn(`sim:${other}`, v.code);
  assert.equal((await list()).apps.length, 9); assert.ok((await list()).apps.every(a => a.sample)); assert.equal((await list()).totals.total, 9, 'not counted either');
  const own = (await list(mine)).apps.filter(a => !a.sample); assert.equal(own.length, 1, 'only my own chat');
  const hidden = (await list(other)).apps.find(a => !a.sample).id;
  assert.equal((await call({ action: 'app', id: own[0].id, sid: mine }, { cookie })).status, 200);
  for (const p of [{ action: 'app' }, { action: 'app-pdf', part: 0 }, { action: 'app-stage', stage: 'applied', bank: 'Canara Bank' }, { action: 'app-update', note: 'x' }, { action: 'app-delete' }])
    assert.equal((await call({ ...p, id: hidden, sid: mine }, { cookie })).status, 403, p.action);
  assert.equal((await call({ action: 'pipeline' }, { cookie })).body.counts.total, 9);
  // given to the demo bank by whoever started it: still not for other visitors, in any of the demo logins
  assert.equal((await call({ action: 'app-stage', id: hidden, stage: 'applied', bank: 'Canara Bank', sid: other }, { cookie })).status, 200);
  const bank = (await demoAs('bank')).cookie, govt = (await demoAs('govt')).cookie;
  assert.ok((await call({ action: 'bank-view' }, { cookie: bank })).body.apps.every(a => a.sample));
  for (const p of [{ action: 'bank-app' }, { action: 'bank-stage', stage: 'review' }, { action: 'bank-note', note: 'Pay now' }]) assert.equal((await call({ ...p, id: hidden }, { cookie: bank })).status, 403, p.action);
  assert.equal((await call({ action: 'govt-view' }, { cookie: govt })).body.totals.total, 9);
  // the chat id opens nothing outside the demo
  assert.equal((await call({ action: 'app', id: hidden, sid: other }, { cookie: cOp })).status, 403);
});

test('the open demo cannot add people or phone numbers', async () => {
  const { cookie, v } = await demoAs('operator'), phone = '9876512345';
  const refused = async p => { const r = await call(p, { cookie }); assert.equal(r.status, 403, p.action); assert.match(r.body.error, /switched off in the open demo/); };
  await refused({ action: 'app-add', villageId: v.id, name: 'Someone Else', phone });
  await refused({ action: 'app-track', villageId: v.id, fileId: 'x', pin: '1234' });
  const sample = (await call({ action: 'village', villageId: v.id }, { cookie })).body.apps[0];
  await refused({ action: 'app-update', id: sample.id, phone });
});

test('the open demo village keeps who joined through a rebuild and a rename', async () => {
  let { cookie, v } = await demoAs('operator');
  const sid = 'demo-keeps-owner-0001'; await chatIn(`sim:${sid}`, v.code);
  for (const id of ['lang:en', 'con:yes']) await channel.receive(`sim:${sid}`, null, { kind: 'choice', id }, ctx, { deliverNow: false });
  // ten days later, after the village was called something else
  const store = await import('../../server/core/store.js'), list = async () => (await call({ action: 'village', villageId: v.id, sid }, { cookie })).body;
  for (const a of (await list()).apps) { const rec = JSON.parse(await store.get(`saathi:app:${a.id}`)); rec.createdAt = new Date(Date.now() - 10 * 86400_000).toISOString(); await store.setKeep(`saathi:app:${a.id}`, JSON.stringify(rec)); }
  const rec = JSON.parse(await store.get(`saathi:village:${v.id}`)), old = v.code; await store.setKeep(`saathi:village:${v.id}`, JSON.stringify({ ...rec, name: 'Old name' }));
  await store.del('saathi:demo:built:7');
  v = (await call({ action: 'me' }, { cookie })).body.villages[0];   // a browser that already had the dashboard open
  assert.equal(v.name, 'Koramangala'); assert.notEqual(v.code, old);
  const apps = (await list()).apps;
  assert.equal(apps[0].name, 'New applicant', 'your own chat comes first'); assert.equal(apps[0].sample, false);
  assert.equal(apps.length, 10, 'the samples are rebuilt, not doubled'); assert.ok(apps.slice(1).every(a => a.sample));
  assert.equal((await (await import('../../server/portal/portal.js')).villageByCode(old)).id, v.id, 'the old code still works');
});

test('"Not now" leaves nothing behind, and a code sent without ever agreeing goes after a day', async () => {
  const store = await import('../../server/core/store.js'), phone = '9876511111', key = twKey(`whatsapp:+91${phone}`);
  const go = input => channel.receive(key, `whatsapp:+91${phone}`, input, ctx, { deliverNow: false }), t = text => go({ kind: 'text', text }), c = id => go({ kind: 'choice', id });
  const list = async () => (await call({ action: 'village', villageId: village.id }, { cookie: cOp })).body.apps, before = (await list()).length;
  const full = async id => (await call({ action: 'app', id }, { cookie: cOp })).body.app;
  await t(village.code);
  let a = (await list()).find(x => x.name === 'New applicant'); assert.ok(a, 'seen at once'); assert.equal((await full(a.id)).applicant.phone, null, 'without the number until they agree');
  await c('lang:en'); await c('con:no');
  assert.equal((await list()).length, before); assert.equal(await channel.loadState(key), null); assert.deepEqual(await channel.chatOf(key), []);
  // agreeing keeps them, with the number
  await t(village.code); await c('lang:en'); await c('con:yes');
  a = (await list()).find(x => x.name === 'New applicant'); assert.equal((await full(a.id)).applicant.phone, phone);
  await t('delete'); await c('del:yes'); assert.equal((await list()).length, before);
  // never answered
  await t(village.code); a = (await list()).find(x => x.name === 'New applicant');
  const rec = JSON.parse(await store.get(`saathi:app:${a.id}`)); rec.createdAt = new Date(Date.now() - 25 * 3600_000).toISOString(); await store.setKeep(`saathi:app:${a.id}`, JSON.stringify(rec));
  assert.equal((await list()).length, before);
  await c('lang:en'); await c('con:yes'); assert.equal((await list()).length, before + 1, 'agreeing later still joins the village they chose');
  await t('delete'); await c('del:yes');
});

test('"delete" also removes an application the Saathi owner added from the QR', async () => {
  const key = 'sim:delete-from-qr-owner-01', { id, pin } = await publish(key, FILE('Tracked Person'));
  const st = bot.newState(key, null); Object.assign(st, { step: 'post', lang: 'en', fileId: id }); await channel.saveState(key, st);
  const app = (await call({ action: 'app-track', villageId: village.id, fileId: id, pin }, { cookie: cOp })).body.app;
  for (const input of [{ kind: 'text', text: 'delete' }, { kind: 'choice', id: 'del:yes' }]) await channel.receive(key, null, input, ctx, { deliverNow: false });
  assert.equal((await call({ action: 'app', id: app.id }, { cookie: cOp })).status, 404);
});

test('a bank decision and messages from the applicant at the same moment are both kept', async () => {
  const key = 'sim:same-moment-owner-0001', go = input => channel.receive(key, null, input, ctx, { deliverNow: false });
  await go({ kind: 'text', text: village.code }); await go({ kind: 'choice', id: 'lang:en' }); await go({ kind: 'choice', id: 'con:yes' });
  const id = (await channel.loadState(key)).appId;
  await call({ action: 'app-stage', id, stage: 'applied', bank: 'Canara Bank' }, { cookie: cOp });
  await Promise.all([go({ kind: 'text', text: 'Asha Devi' }), call({ action: 'bank-stage', id, stage: 'sanctioned', sanctioned: 90000 }, { cookie: cCanara }), call({ action: 'app-update', id, note: 'Called the bank' }, { cookie: cOp }), call({ action: 'bank-note', id, note: 'Bring PAN' }, { cookie: cCanara })]);
  const a = (await call({ action: 'app', id }, { cookie: cOp })).body.app;
  assert.equal(a.stage, 'sanctioned'); assert.equal(a.stageData.sanctioned, 90000); assert.equal(a.notes.length, 2); assert.ok(a.details.person.some(([, v]) => v === 'ASHA DEVI'));
});

test('admin removes a login: it stops at once, and the number can be used again', async () => {
  const make = () => admin({ action: 'admin-official', role: 'bank', phone: '9800000077', name: 'Left Bank', org: 'Canara Bank', state: 'KA', password: 'leaving-pass' });
  await make(); const cookie = await login({ role: 'bank', phone: '9800000077', password: 'leaving-pass' });
  assert.equal((await call({ action: 'bank-view' }, { cookie })).status, 200);
  assert.equal((await call({ action: 'admin-remove', role: 'bank', phone: '9800000077' }, { cookie })).status, 401, 'only the admin');
  assert.equal((await admin({ action: 'admin-remove', role: 'govt', phone: '9800000077' })).status, 404, 'the right kind');
  assert.equal((await admin({ action: 'admin-remove', role: 'bank', phone: '9800000077' })).status, 200);
  assert.equal((await call({ action: 'bank-view' }, { cookie })).status, 401);
  assert.equal((await call({ action: 'login', role: 'bank', phone: '9800000077', password: 'leaving-pass' })).status, 401);
  assert.ok(!(await admin({ action: 'admin-list' })).body.officials.some(o => o.phone === '9800000077'));
  assert.equal((await make()).status, 200);
});
