// Bank, government and business-owner logins, and the WhatsApp <-> portal round trip, against the in-memory store.
// Run with: npm test
process.env.SAATHI_STORE = 'memory';
process.env.ADMIN_KEY = 'test-admin-key-456';
import test from 'node:test';
import assert from 'node:assert/strict';
const { default: handler } = await import('../api/portal.js');
const { publish } = await import('../lib/files.js');
const channel = await import('../lib/channel.js');
const bot = await import('../lib/bot.js');
const { twKey } = await import('../lib/keys.js');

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
  assert.ok(op.body.op && op.body.villages.length === 1 && op.body.villages[0].name === 'Hyderabad' && op.body.villages[0].code.startsWith('HYD'));
  const sv = op.body.villages[0];
  const vv = (await call({ action: 'village', villageId: sv.id }, { cookie: op.cookie })).body;
  assert.equal(vv.apps.length, 0, 'the village dashboard leaves the fictional people out'); assert.equal(vv.totals.total, 0);
  assert.equal((await call({ action: 'village', villageId: village.id }, { cookie: op.cookie })).status, 403, 'not the real village');
  const bank = await demo('bank');
  const bv = (await call({ action: 'bank-view' }, { cookie: bank.cookie })).body;
  assert.ok(bv.apps.length >= 3 && bv.apps.every(a => a.sample && a.village === 'Hyderabad'));
  assert.ok(bv.apps.every(a => a.ref?.startsWith('SAMPLE') || !a.ref));
  const kavya = bv.apps.find(a => a.name === 'Kavya');
  assert.equal((await call({ action: 'bank-stage', id: kavya.id, stage: 'review' }, { cookie: bank.cookie })).status, 200);
  const gv = (await call({ action: 'govt-view' }, { cookie: (await demo('govt')).cookie })).body;
  assert.deepEqual(gv.network.map(n => n.village), ['Hyderabad']); assert.equal(gv.totals.total, 9);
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
  const { default: waDocs } = await import('../api/wa-docs.js');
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

  await t('Vemgal'); await c('area:rural'); await c('state:x'); await t('15000'); await c('amt:yes'); await c('pay:mostly_upi'); await c('bank:24'); await t('15000'); await c('amt:yes'); await t('Stock'); await c('loans:none');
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

test('the open demo village keeps who you add: by hand or by WhatsApp, through a rebuild and a rename', async () => {
  const demo = async () => { const r = await call({ action: 'demo', role: 'operator' }); return { cookie: `saathi_op=${r.cookie}`, v: r.body.villages[0] }; };
  let { cookie, v } = await demo();
  const add = await call({ action: 'app-add', villageId: v.id, name: 'Added By Hand', activity: 'Tea stall', amount: 50000 }, { cookie });
  assert.equal(add.status, 200); assert.equal(add.body.app.sample, false);
  const key = 'sim:demo-keeps-owner-0001'; await channel.receive(key, null, { kind: 'text', text: v.code }, ctx, { deliverNow: false });
  // ten days later, after the village was called something else
  const store = await import('../lib/store.js'), list = async () => (await call({ action: 'village', villageId: v.id }, { cookie })).body;
  for (const a of (await list()).apps) { const rec = JSON.parse(await store.get(`saathi:app:${a.id}`)); rec.createdAt = new Date(Date.now() - 10 * 86400_000).toISOString(); await store.setKeep(`saathi:app:${a.id}`, JSON.stringify(rec)); }
  const rec = JSON.parse(await store.get(`saathi:village:${v.id}`)), old = v.code; await store.setKeep(`saathi:village:${v.id}`, JSON.stringify({ ...rec, name: 'Old name' }));
  await store.del('saathi:demo:built:3');
  v = (await call({ action: 'me' }, { cookie })).body.villages[0];   // a browser that already had the dashboard open
  assert.equal(v.name, 'Hyderabad'); assert.notEqual(v.code, old);
  assert.deepEqual((await list()).apps.map(a => a.name).sort(), ['Added By Hand', 'New applicant']);
  assert.equal((await (await import('../lib/portal.js')).villageByCode(old)).id, v.id, 'the old code still works');
});

test('Apply link: the owner copies details, applies on the official site, and the number reaches the dashboard', async () => {
  const { default: waDocs } = await import('../api/wa-docs.js');
  const post = payload => new Promise(resolve => waDocs({ method: 'POST', headers: { host: 'saathi.test' }, body: payload, socket: { remoteAddress: '127.0.0.1' } },
    { statusCode: 200, setHeader() {}, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b) }); } }));
  const key = 'sim:apply-link-owner-0001', go = input => channel.receive(key, null, input, ctx, { deliverNow: false });
  const t = text => go({ kind: 'text', text }), c = id => go({ kind: 'choice', id, text: '' });
  await t(village.code); await c('lang:en'); await c('con:yes'); await t('Ravi T'); await c('activity:vending'); await c('stage:running'); await c('years:4');
  await t('Ameerpet'); await c('area:urban'); await c('state:TG'); await t('15000'); await c('amt:yes'); await c('pay:mostly_upi'); await c('bank:24'); await t('15000'); await c('amt:yes'); await t('Stock'); await c('loans:none');
  await c('gender:M'); await c('category:General'); await t('30'); await c('shg:n'); await c('sum:ok');
  assert.ok(!(await t('apply')).some(m => /apply\.html/.test(m.url || '')), 'no Apply link before approval');
  const tok = (await c('pick:svanidhi')).find(m => m.kind === 'link').url.split('#')[1], k = Buffer.alloc(32, 9).toString('base64url');
  await post({ action: 'put', token: tok, doc: 'aadhaar', fields: { name: 'RAVI T', idLast4: '1234' } });
  await post({ action: 'pdf-part', token: tok, part: 0, data: 'QUJD' });
  await post({ action: 'pdf-done', token: tok, parts: 1, size: 3, iv: 'QUJDREVGR0hJSktM', key: k, masked: true, pages: [{ id: 'aadhaar', label: 'Aadhaar card' }] });
  await c('docs:done'); const link = (await c('app:yes')).find(m => m.kind === 'link');
  const [token, docKey] = link.url.split('/apply.html#')[1].split('.');
  assert.equal(docKey, k); assert.match(link.text, /Saathi never asks/);
  const v = (await post({ action: 'apply-get', token })).body;
  assert.equal(v.kind, 'online'); assert.match(v.url, /^https:\/\/pmsvanidhi\.mohua\.gov\.in\//); assert.ok(v.form.some(x => x.label === 'Applicant name' && x.value === 'RAVI T'));
  assert.ok(!JSON.stringify(v).includes('1234') && !JSON.stringify(v).includes(k), 'no ID digits and no document key in what the server sends');
  assert.equal((await post({ action: 'apply-pdf', token, part: 0 })).body.data, 'QUJD'); assert.equal((await post({ action: 'apply-pdf', token, part: 1 })).status, 404);
  assert.equal((await post({ action: 'apply-done', token, ref: '' })).status, 400);
  const other = 'f'.repeat(40); for (const action of ['apply-get', 'apply-pdf', 'apply-done']) assert.equal((await post({ action, token: other, part: 0, ref: 'X1' })).status, 404);

  assert.equal((await post({ action: 'apply-done', token, ref: 'PMS<b>-77', bank: '' })).status, 200);
  const find = async () => (await call({ action: 'village', villageId: village.id }, { cookie: cOp })).body.apps.find(a => a.name === 'Ravi T');
  const id = (await find()).id, get = async () => (await call({ action: 'app', id }, { cookie: cOp })).body;
  let r = await get();
  assert.equal(r.app.stage, 'applied'); assert.equal(r.app.stageData.ref, 'PMSb-77'); assert.equal(r.app.stageData.bank, 'PM SVANidhi portal'); assert.ok(r.app.history.some(h => h.by === 'The applicant' && /PMSb-77/.test(h.what)));
  assert.match(r.chat[r.chat.length - 1].text, /Saved: you applied.*PMSb-77/); assert.ok(!JSON.stringify(r).includes(token), 'the private link is not shown to the village');
  await post({ action: 'apply-done', token, ref: 'PMS-78', bank: 'Canara Bank' }); r = await get();
  assert.equal(r.app.stageData.ref, 'PMS-78'); assert.equal(r.app.stageData.bank, 'Canara Bank');
  assert.match((await t('status'))[0].text, /Canara Bank/); assert.equal((await get()).app.stage, 'applied');

  await call({ action: 'app-stage', id, stage: 'sanctioned', sanctioned: 15000 }, { cookie: cOp });
  assert.equal((await post({ action: 'apply-done', token, ref: 'LATE-1' })).status, 409, 'not after the bank has answered');
  assert.equal((await get()).app.stageData.ref, 'PMS-78');
  assert.equal((await t('apply'))[0].url.split('#')[1], `${token}.${k}`, 'asking again gives the same link');
  await t('stop'); assert.equal((await post({ action: 'apply-get', token })).status, 404, '"stop" ends the link');
  await t('delete'); await c('del:yes');
});

test('Apply link without a village: a CSC scheme, and status shows the saved number', async () => {
  const st = bot.newState('sim:apply-csc-owner-0001', null);
  Object.assign(st, { lang: 'en', step: 'post', schemeId: 'vishwakarma', approvedAt: 'x', profile: { ...st.profile, name: 'LATA', activity: 'Tailoring', vishwakarmaTrade: true, loanAmount: 50000, monthlyIncome: 20000, bankAccountMonths: 24 } });
  await channel.saveState('sim:apply-csc-owner-0001', st);
  const t = text => channel.receive('sim:apply-csc-owner-0001', null, { kind: 'text', text }, ctx, { deliverNow: false });
  const link = (await t('apply'))[0]; assert.match(link.text, /CSC/);
  const token = link.url.split('#')[1], found = await channel.applyFor(token), v = bot.applyView(found.st);
  assert.equal(v.kind, 'csc'); assert.equal(v.url, null);
  assert.ok((await channel.applied(found.key, token, { ref: null, bank: null })).applied, 'a number is optional at a CSC');
  assert.match((await t('status'))[0].text, /Common Service Centre/);
});
