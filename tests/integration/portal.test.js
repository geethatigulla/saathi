// Saathi owner portal checks against the in-memory store. Run with: npm test
process.env.SAATHI_STORE = 'memory';
process.env.ADMIN_KEY = 'test-admin-key-123';
import test from 'node:test';
import assert from 'node:assert/strict';
const { default: handler } = await import('../../api/portal.js');
const { publish } = await import('../../server/qr/files.js');
const { totals } = await import('../../server/portal/portal.js');

let ip = 1;
function call(payload, { cookie = '', admin = '', host = 'saathi.test', origin } = {}) {
  return new Promise(resolve => {
    const headers = { host, cookie };
    if (admin) headers['x-admin-key'] = admin;
    if (origin) headers.origin = origin;
    const req = { method: 'POST', headers, body: payload, socket: { remoteAddress: `10.0.0.${ip}` } };
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b), cookie: (String(this.headers['Set-Cookie'] || '').match(/saathi_op=([^;]*)/) || [])[1] }); } };
    handler(req, res);
  });
}
const admin = p => call(p, { admin: process.env.ADMIN_KEY });
async function loginAs(phone, password) {
  const r = await call({ action: 'login', phone, password });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return `saathi_op=${r.cookie}`;
}

let vA, vB, cA, cB;
test('admin: wrong key refused, villages and Saathi owners created', async () => {
  assert.equal((await call({ action: 'admin-list' }, { admin: 'nope' })).status, 401);
  vA = (await admin({ action: 'admin-village', state: 'KA', district: 'Mandya', block: 'Mandya', name: 'Village A', lgd: '111111' })).body.village;
  vB = (await admin({ action: 'admin-village', state: 'AP', district: 'Kurnool', block: 'Kurnool', name: 'Village B', lgd: '222222' })).body.village;
  assert.equal(vA.id, 'lgd111111');
  assert.equal((await admin({ action: 'admin-village', state: 'KA', district: 'Mandya', name: 'Dup', lgd: '111111' })).status, 409);
  assert.equal((await admin({ action: 'admin-operator', phone: '9876543210', name: 'Op A', password: 'short', villages: [vA.id] })).status, 400);
  assert.equal((await admin({ action: 'admin-operator', phone: '+91 98765 43210', name: 'Op A', password: 'password-a1', villages: [vA.id] })).status, 200);
  assert.equal((await admin({ action: 'admin-operator', phone: '9123456780', name: 'Op B', password: 'password-b1', villages: [vB.id] })).status, 200);
  const list = (await admin({ action: 'admin-list' })).body;
  assert.equal(list.villages.length, 2); assert.equal(list.operators.length, 2);
  assert.ok(!JSON.stringify(list).includes('hash'), 'password hashes are never sent');
});

test('login: wrong password refused, then locked after 5 tries', async () => {
  ip = 2;
  assert.equal((await call({ action: 'me' })).body.op, null);
  for (let i = 0; i < 4; i++) assert.equal((await call({ action: 'login', phone: '9123456780', password: 'wrong-pass' })).status, 401);
  assert.equal((await call({ action: 'login', phone: '9123456780', password: 'wrong-pass' })).status, 429);
  assert.equal((await call({ action: 'login', phone: '9123456780', password: 'password-b1' })).status, 429, 'locked even with the right password');
});

test('portal refuses calls from another site', async () => {
  assert.equal((await call({ action: 'me' }, { origin: 'https://evil.example' })).status, 403);
});

test('a Saathi owner sees only their own village', async () => {
  ip = 3;
  cA = await loginAs('9876543210', 'password-a1');
  await admin({ action: 'admin-operator', phone: '9123456780', password: 'password-b2' }); // reset clears the lock
  cB = await loginAs('9123456780', 'password-b2');
  const me = (await call({ action: 'me' }, { cookie: cA })).body;
  assert.equal(me.op.name, 'Op A'); assert.equal(me.villages[0].name, 'Village A');
  const a = (await call({ action: 'app-add', villageId: vA.id, name: 'Lakshmi', phone: '9000000001', schemeId: 'mudra', schemeName: 'MUDRA loan', amount: '1,50,000' }, { cookie: cA })).body.app;
  assert.equal(a.amount, 150000);
  assert.equal((await call({ action: 'village', villageId: vA.id }, { cookie: cB })).status, 403);
  assert.equal((await call({ action: 'app', id: a.id }, { cookie: cB })).status, 403);
  assert.equal((await call({ action: 'app-stage', id: a.id, stage: 'applied', bank: 'X' }, { cookie: cB })).status, 403);
  assert.equal((await call({ action: 'app-add', villageId: vA.id, name: 'Sneak' }, { cookie: cB })).status, 403);
  assert.equal((await call({ action: 'village', villageId: vA.id })).status, 401, 'no cookie, no data');
});

test('stages: each asks for what it needs; no disbursal without a sanction', async () => {
  const a = (await call({ action: 'app-add', villageId: vA.id, name: 'Ravi', amount: 200000 }, { cookie: cA })).body.app;
  const st = (stage, f = {}) => call({ action: 'app-stage', id: a.id, stage, ...f }, { cookie: cA });
  assert.equal((await st('applied')).status, 400, 'needs the bank');
  assert.equal((await st('disbursed', { bank: 'Canara Bank', disbursed: 100000, disbursedOn: '2026-12-20' })).status, 400, 'no sanction yet');
  assert.equal((await st('applied', { bank: 'Canara Bank', branch: 'Mandya', ref: 'AB12' })).status, 200);
  assert.equal((await st('sanctioned')).status, 400, 'needs the amount');
  assert.equal((await st('sanctioned', { sanctioned: 180000 })).status, 200);
  assert.equal((await st('disbursed', { disbursed: 200000, disbursedOn: '2026-12-20' })).status, 400, 'more than sanctioned');
  const done = (await st('disbursed', { disbursed: 180000, disbursedOn: '2026-12-20' })).body.app;
  assert.equal(done.stage, 'disbursed'); assert.ok(done.closedAt);
  assert.ok(done.history.some(h => /Moved to Sanctioned: ₹1,80,000/.test(h.what)));
  assert.equal((await st('not_approved')).status, 400, 'needs a reason');
  const v = (await call({ action: 'village', villageId: vA.id }, { cookie: cA })).body;
  assert.equal(v.totals.byStage.disbursed, 1); assert.equal(v.totals.disbursed, 180000); assert.equal(v.totals.sanctioned, 180000);
});

test('track from QR: wrong PIN refused, right PIN copies the file once', async () => {
  const file = { owner: { name: 'Gowramma', activity: 'Pickle unit', place: 'Village A', loanPurpose: 'Grinder' }, loan: { amount: 150000, scheme: 'MUDRA loan' },
    chosen: { id: 'mudra', name: 'MUDRA loan (Kishore)', applyAt: 'Any bank branch' }, documents: [{ id: 'aadhaar' }, { id: 'pan', skipped: true }], pad: 'x'.repeat(60) };
  const { id, pin } = await publish('tw:abc123', file);
  const wrong = String((Number(pin) + 1) % 10000).padStart(4, '0');
  assert.equal((await call({ action: 'app-track', villageId: vA.id, fileId: id, pin: wrong }, { cookie: cA })).status, 401);
  const r = (await call({ action: 'app-track', villageId: vA.id, fileId: id, pin }, { cookie: cA })).body;
  assert.equal(r.already, false); assert.equal(r.app.applicant.name, 'Gowramma'); assert.equal(r.app.stage, 'docs_ready');
  assert.equal(r.app.scheme.id, 'mudra'); assert.equal(r.app.scheme.name, 'MUDRA loan'); assert.equal(r.app.qr.sid, 'tw:abc123');
  assert.equal((await call({ action: 'app-track', villageId: vA.id, fileId: id, pin }, { cookie: cA })).body.already, true);
  assert.equal((await call({ action: 'app-track', villageId: vB.id, fileId: id, pin }, { cookie: cA })).status, 403, 'not their village');
});

test('follow-up, notes and delete', async () => {
  const a = (await call({ action: 'app-add', villageId: vA.id, name: 'Suma' }, { cookie: cA })).body.app;
  const u = (await call({ action: 'app-update', id: a.id, followUp: '2026-01-01', note: 'Bring passbook' }, { cookie: cA })).body.app;
  assert.equal(u.followUp, '2026-01-01'); assert.equal(u.notes[0].text, 'Bring passbook');
  const v = (await call({ action: 'village', villageId: vA.id }, { cookie: cA })).body;
  assert.ok(v.totals.due.includes(a.id));
  assert.equal((await call({ action: 'app-delete', id: a.id }, { cookie: cA })).status, 200);
  assert.equal((await call({ action: 'app', id: a.id }, { cookie: cA })).status, 404);
});

test('logout ends the session', async () => {
  await call({ action: 'logout' }, { cookie: cA });
  assert.equal((await call({ action: 'me' }, { cookie: cA })).body.op, null);
});

test('totals: money counts only sanctioned and disbursed applications', () => {
  const t = totals([
    { id: '1', stage: 'applied', scheme: { name: 'MUDRA loan' }, stageData: { sanctioned: 5 } },
    { id: '2', stage: 'sanctioned', scheme: { name: 'MUDRA loan' }, stageData: { sanctioned: 100 } },
    { id: '3', stage: 'disbursed', scheme: { name: 'PM SVANidhi' }, stageData: { sanctioned: 50, disbursed: 40 } }
  ]);
  assert.equal(t.sanctioned, 150); assert.equal(t.disbursed, 40); assert.equal(t.byScheme['MUDRA loan'], 2); assert.equal(t.open, 2);
});
