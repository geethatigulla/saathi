// Session API checks against the in-memory store. Run with: npm test
process.env.SAATHI_STORE = 'memory';
import test from 'node:test';
import assert from 'node:assert/strict';
const { default: handler } = await import('../api/session.js');

function call(payload) {
  return new Promise(resolve => {
    const req = { method: 'POST', headers: {}, body: payload, socket: { remoteAddress: '127.0.0.1' } };
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b) }); } };
    handler(req, res);
  });
}
const sid = 'test-session-0000000001';
const img = 'x'.repeat(2000);

test('rejects a bad session id', async () => assert.equal((await call({ action: 'load', sid: 'bad' })).status, 400));
test('save then load returns the same state', async () => {
  await call({ action: 'save', sid, state: { stage: 'docs', lang: 'kn' }, feed: '<p>hi</p>' });
  const r = await call({ action: 'load', sid });
  assert.equal(r.body.state.stage, 'docs');
  assert.equal(r.body.feed, '<p>hi</p>');
});
test('bank events are delivered once', async () => {
  await call({ action: 'event', sid, event: { type: 'visit' } });
  assert.equal((await call({ action: 'events', sid })).body.events[0].type, 'visit');
  assert.equal((await call({ action: 'events', sid })).body.events.length, 0);
});
test('unknown event types are refused', async () => assert.equal((await call({ action: 'event', sid, event: { type: 'pay' } })).status, 400));
test('photo put and get', async () => {
  await call({ action: 'photo-put', sid, doc: 'aadhaar', image: img });
  assert.equal((await call({ action: 'photo-get', sid, doc: 'aadhaar' })).body.image, img);
});
test('delete removes conversation and photos', async () => {
  await call({ action: 'delete', sid });
  assert.deepEqual((await call({ action: 'load', sid })).body, {});
  assert.deepEqual((await call({ action: 'photo-get', sid, doc: 'aadhaar' })).body, {});
});

test('shared file: publish, officer opens, owner is told, officer requests reach the owner', async () => {
  const s2 = 'test-session-0000000002';
  const pub = await call({ action: 'publish', sid: s2, file: { owner: { name: 'TEST' }, loan: { amount: 150000 }, pad: 'x'.repeat(60) } });
  assert.ok(pub.body.id && pub.body.id.length >= 22);
  const got = await call({ action: 'file-get', id: pub.body.id });
  assert.equal(got.body.file.owner.name, 'TEST');
  assert.equal(got.body.file.sid, undefined, 'the session id is never shown to the bank');
  await call({ action: 'file-request', id: pub.body.id, type: 'visit', when: 'Monday 11 am' });
  const ev = (await call({ action: 'events', sid: s2 })).body.events;
  assert.deepEqual(ev.map(e => e.type), ['opened', 'visit']);
  assert.equal(ev[1].when, 'Monday 11 am');
  await call({ action: 'file-get', id: pub.body.id });
  assert.equal((await call({ action: 'events', sid: s2 })).body.events.length, 0, 'opened is sent only once');
});
test('shared file is gone after the owner deletes their data', async () => {
  const s3 = 'test-session-0000000003';
  const pub = await call({ action: 'publish', sid: s3, file: { owner: { name: 'TEST' }, pad: 'x'.repeat(60) } });
  await call({ action: 'delete', sid: s3 });
  assert.equal((await call({ action: 'file-get', id: pub.body.id })).status, 404);
});
test('bad file links are refused', async () => assert.equal((await call({ action: 'file-get', id: 'short' })).status, 400));
test('complaint gets a reference', async () => assert.match((await call({ action: 'complain', sid, text: 'The app did not load' })).body.ref, /^SA-/));
