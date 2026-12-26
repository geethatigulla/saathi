// Admin > Schemes: the monthly check, what the team can change, undo, and what the chat and the village dashboard then show.
// Run with: npm test
process.env.SAATHI_STORE = 'memory';
process.env.ADMIN_KEY = 'test-admin-key-789';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
const { default: handler } = await import('../../api/portal.js');
const channel = await import('../../server/bot/channel.js');
const { SCHEMES, RULES, CHECKED_DAY, withChanges, canOpen } = await import('../../public/js/shared/schemes.js');

const day = n => new Date(Date.parse(CHECKED_DAY) + n * 86400_000).toISOString().slice(0, 10);
const goTo = n => mock.timers.setTime(Date.parse(CHECKED_DAY + 'T06:00:00Z') + n * 86400_000);
mock.timers.enable({ apis: ['Date'], now: Date.parse(CHECKED_DAY + 'T06:00:00Z') + 10 * 86400_000 });

let ip = 1, rev = 0, n = 0;
function call(payload, { cookie = '', admin = process.env.ADMIN_KEY } = {}) {
  return new Promise(resolve => {
    const req = { method: 'POST', headers: { host: 'saathi.test', cookie, 'x-admin-key': admin }, body: payload, socket: { remoteAddress: `10.3.0.${ip++ % 250}` } };
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b), cookie: (String(this.headers['Set-Cookie'] || '').match(/saathi_op=([^;]*)/) || [])[1] }); } };
    handler(req, res);
  });
}
const act = async (action, data = {}) => { const r = await call({ action, rev, ...data }); if (r.status === 200 && r.body.rev != null) rev = r.body.rev; return r; };
const list = async () => (await act('admin-schemes')).body, one = async id => (await list()).schemes.find(s => s.id === id);
const formOf = (s, x = {}) => ({ id: s.id, status: s.status, closesOn: s.closesOn || '', applyAt: s.applyAt, sources: s.sources, noteId: s.noteId, ...x });
/** A street vendor answers the questions. -> the scheme messages, and how to go on */
async function vendor(extra = {}) {
  const key = `sim:schemes-test-owner-${String(++n).padStart(4, '0')}`, go = i => channel.receive(key, null, i, { baseUrl: 'https://saathi.test' }, { deliverNow: false });
  const t = text => go({ kind: 'text', text }), c = id => go({ kind: 'choice', id });
  if (extra.code) await t(extra.code); else await t('hi');
  await c('lang:en'); if (!extra.code) await c('code:no'); await c('con:yes'); await t('Ravi K'); await c('activity:vending'); await c('stage:running'); await c('years:4');
  if (!extra.code) { await c('state:KA'); await c('place:Kolar'); await t('Vemgal'); }
  await t('15000'); await c('amt:yes'); await t('9000'); await c('amt:yes'); await c('pay:mixed'); await c('bank:24'); await t('15000'); await c('amt:yes'); await t('stock');
  await c('loans:none'); await c('overdue:n'); await c('gender:M'); await c('category:General'); await t('35'); await c('shg:n');
  const out = await c('sum:ok');
  return { key, t, c, out, text: out.map(m => m.text || '').join('\n'), picks: (out.at(-1).rows || []).map(r => r.id) };
}

test('every scheme has its rules in words, and 25, 30 and 60 days change its state', () => {
  assert.deepEqual(Object.keys(RULES).sort(), SCHEMES.map(s => s.id).sort());
  const at = d => withChanges({}, day(d))[0].due;
  assert.deepEqual([0, 24, 25, 29, 30, 59, 60].map(at), ['ok', 'ok', 'soon', 'soon', 'overdue', 'overdue', 'stale']);
  const closes = d => withChanges({ mudra: { closesOn: day(5) } }, day(d)).find(s => s.id === 'mudra').status;
  assert.deepEqual([closes(5), closes(6)], ['live', 'closed'], 'open on the last day itself');
});

test('only the admin sees or changes schemes', async () => {
  for (const action of ['admin-schemes', 'admin-scheme-ok', 'admin-scheme-save', 'admin-scheme-undo']) assert.equal((await call({ action, rev: 0, id: 'mudra' }, { admin: 'wrong' })).status, 401);
  const d = await list(); assert.equal(d.schemes.length, SCHEMES.length); assert.equal(d.rev, 0);
});

test('chat: normal, then "please confirm" after 30 days, then not offered after 60, and one check brings it back', async () => {
  let v = await vendor(); assert.deepEqual(v.picks, ['pick:mudra', 'pick:svanidhi', 'pick:best']); assert.doesNotMatch(v.text, /still open/);
  goTo(30); v = await vendor(); assert.equal(v.text.match(/Please confirm it is still open/g).length, 2);
  assert.match((await v.c('pick:svanidhi'))[0].text, /Please confirm it is still open/);
  goTo(60); v = await vendor(); assert.match(v.text, /no recently checked scheme/); assert.doesNotMatch(v.text, /SVANidhi|MUDRA/);
  const st = await channel.loadState(v.key); assert.equal(st.schemeId, null); assert.equal(st.checked.find(c => c.id === 'svanidhi').status, 'unchecked');
  assert.equal((await list()).schemes.every(s => s.due === 'stale'), true);
  await act('admin-scheme-ok', { id: 'svanidhi' }); assert.deepEqual([(await one('svanidhi')).due, (await one('svanidhi')).checkedOn], ['ok', day(60)]);
  v = await vendor(); assert.deepEqual(v.picks, ['pick:svanidhi', 'pick:best']);
  goTo(10); await act('admin-scheme-undo');
});

test('a change is shown first, then published, and the chat uses it at once', async () => {
  const s = await one('svanidhi'), last = day(20), f = formOf(s, { closesOn: last, noteId: 'csc', applyAt: { en: 'The town office', kn: 'ಪಟ್ಟಣ ಕಚೇರಿ', hi: 'नगर कार्यालय' }, sources: 'https://pmsvanidhi.mohua.gov.in/\nhttps://example.gov.in/new' });
  const p = (await act('admin-scheme-preview', f)).body, dmy = last.split('-').reverse().join('/');
  assert.equal(p.what.length, 4); assert.equal(p.warn, null); assert.ok(p.shown.en[0].includes(`Last date: ${dmy}`)); assert.match(p.shown.en[1], /town office[\s\S]*check at a CSC/); assert.match(p.shown.kn[1], /ಪಟ್ಟಣ ಕಚೇರಿ/); assert.match(p.shown.hi[1], /नगर कार्यालय/);
  assert.equal((await one('svanidhi')).applyAt.en, s.applyAt.en, 'looking keeps nothing');
  assert.match((await act('admin-scheme-preview', { ...f, applyAt: { ...s.applyAt, en: 'Only English' } })).body.warn, /not in both Kannada and Hindi/);
  assert.equal((await act('admin-scheme-save', f)).status, 200);
  const v = await vendor(); assert.ok(v.text.includes(`Last date: ${dmy}`));
  const said = (await v.c('pick:svanidhi'))[0].text; assert.equal(said, p.shown.en[1], 'exactly what the preview said');
  const now = await one('svanidhi'); assert.deepEqual([now.checkedOn, now.sources.length], [day(10), 2]);
  // the day after the last date it closes by itself; an application already started goes on
  goTo(21); const w = await vendor(); assert.deepEqual(w.picks, ['pick:mudra', 'pick:best']); assert.match(w.text, /⏳ PM SVANidhi/);
  assert.match((await v.t('status')).map(m => m.text).join(), /./); assert.equal((await channel.loadState(v.key)).schemeId, 'svanidhi');
  goTo(10);
});

test('someone who still has the old list on screen gets the new one', async () => {
  const v = await vendor(); await act('admin-scheme-save', formOf(await one('svanidhi'), { status: 'closed' }));
  const out = await v.c('pick:svanidhi'); assert.match(out[0].text, /cannot offer that scheme now/); assert.deepEqual(out.at(-1).rows.map(r => r.id), ['pick:mudra', 'pick:best']);
});

test('undo steps back one change at a time, and a second window cannot overwrite the first', async () => {
  let d = await list(); assert.equal(d.log.filter(e => e.canUndo).length, 1); assert.match(d.log[0].what[0], /Open to Closed/);
  assert.equal((await call({ action: 'admin-scheme-ok', id: 'mudra', rev: rev - 1 })).status, 409);
  await act('admin-scheme-undo'); assert.equal((await one('svanidhi')).status, 'live'); assert.equal((await one('svanidhi')).applyAt.en, 'The town office');
  await act('admin-scheme-undo'); assert.notEqual((await one('svanidhi')).applyAt.en, 'The town office');
  d = await list(); assert.ok(d.log.every(e => e.undone)); assert.equal((await act('admin-scheme-undo')).status, 400);
  const both = await Promise.all([1, 2].map(() => call({ action: 'admin-scheme-ok', id: 'mudra', rev }))); assert.deepEqual(both.map(r => r.status).sort(), [200, 409]);
  await list(); await act('admin-scheme-undo');
});

test('mistakes are refused, in words', async () => {
  const s = await one('mudra'), bad = async (x, re, id = s) => { const r = await act('admin-scheme-save', formOf(id, x)); assert.equal(r.status, 400, JSON.stringify(x)); assert.match(r.body.error, re); };
  await bad({}, /Nothing is different/); await bad({ status: 'open' }, /Choose open/); await bad({ closesOn: day(9) }, /has passed/); await bad({ closesOn: '2027-02-31' }, /not a real date/);
  await bad({ applyAt: { en: 'x', kn: '', hi: 'x' } }, /all three/); await bad({ sources: '' }, /at least one/); await bad({ sources: 'javascript:alert(1)' }, /not a web address/); await bad({ noteId: 'constructor' }, /note from the list/);
  await bad({ status: 'live' }, /The note still says/, await one('ka_udyogini'));
  const p = await one('pmegp'); assert.equal(p.canOpen, false); assert.equal(canOpen(SCHEMES.find(x => x.id === 'pmegp')), false); await bad({ status: 'live', noteId: 'none' }, /document list/, p);
  assert.equal((await act('admin-scheme-ok', { id: 'nope' })).status, 404); assert.deepEqual((await list()).log.filter(e => !e.undone), []);
});

test('a changed rule is written down, pauses the scheme if asked, and is cleared once the code has it', async () => {
  assert.equal((await act('admin-scheme-rule', { id: 'mudra', text: 'Limit is now ₹25 lakh' })).status, 400, 'needs the link');
  assert.equal((await act('admin-scheme-rule', { id: 'mudra', text: 'Limit is now ₹25 lakh', link: 'https://www.mudra.org.in/x', pause: true })).status, 200);
  let s = await one('mudra'); assert.deepEqual([s.status, s.ruleChanged.text], ['paused', 'Limit is now ₹25 lakh']);
  assert.deepEqual((await vendor()).picks, ['pick:svanidhi', 'pick:best']);
  await act('admin-scheme-rule-done', { id: 'mudra' }); s = await one('mudra'); assert.deepEqual([s.status, s.ruleChanged], ['paused', null]);
  assert.equal((await act('admin-scheme-save', formOf(s, { status: 'live' }))).status, 200); assert.equal((await one('mudra')).status, 'live');
});

test('the village dashboard gets the same list, and the open demo still builds when everything is closed', async () => {
  for (const id of ['mudra', 'svanidhi', 'vishwakarma', 'shg']) assert.equal((await act('admin-scheme-save', formOf(await one(id), { status: 'closed' }))).status, 200);
  const r = await call({ action: 'demo', role: 'operator' }); assert.equal(r.status, 200);
  const v = (await call({ action: 'village', villageId: r.body.villages[0].id }, { cookie: `saathi_op=${r.cookie}` })).body;
  assert.equal(v.schemes.find(s => s.id === 'mudra').status, 'closed'); assert.equal(v.apps.length, 9); assert.ok(v.apps.some(a => a.schemeId === 'mudra' && a.stage === 'disbursed'));
});
