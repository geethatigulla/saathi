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
test('preview events are delivered once', async () => {
  await call({ action: 'event', sid, event: { type: 'visit' } });
  assert.equal((await call({ action: 'events', sid })).body.events[0].type, 'visit');
  assert.equal((await call({ action: 'events', sid })).body.events.length, 0);
});
test('unknown event types are refused', async () => assert.equal((await call({ action: 'event', sid, event: { type: 'pay' } })).status, 400));
test('photos cannot be stored', async () => assert.equal((await call({ action: 'photo-put', sid, doc: 'aadhaar', image: img })).status, 400));
test('delete removes the conversation', async () => {
  await call({ action: 'delete', sid });
  assert.deepEqual((await call({ action: 'load', sid })).body, {});
});

const file = { owner: { name: 'TEST' }, loan: { amount: 150000 }, pad: 'x'.repeat(60) };
test('QR file: needs the right PIN, and the owner is told it was opened', async () => {
  const s2 = 'test-session-0000000002';
  const pub = (await call({ action: 'publish', sid: s2, file })).body;
  assert.ok(pub.id.length >= 22); assert.match(pub.pin, /^\d{4}$/);
  assert.equal((await call({ action: 'file-get', id: pub.id })).status, 401, 'no PIN');
  const wrong = pub.pin === '0000' ? '1111' : '0000';
  assert.equal((await call({ action: 'file-get', id: pub.id, pin: wrong })).status, 401, 'wrong PIN');
  const got = await call({ action: 'file-get', id: pub.id, pin: pub.pin });
  assert.equal(got.status, 200); assert.equal(got.body.file.owner.name, 'TEST');
  assert.equal(got.body.file.sid, undefined, 'the session id is never shown');
  assert.equal(got.body.pinHash, undefined, 'the PIN hash is never shown');
  assert.deepEqual((await call({ action: 'events', sid: s2 })).body.events.map(e => e.type), ['viewed']);
  await call({ action: 'file-get', id: pub.id, pin: pub.pin });
  assert.equal((await call({ action: 'events', sid: s2 })).body.events.length, 0, 'not told twice within 10 minutes');
});
test('QR file locks after 5 wrong PINs, even for the right PIN', async () => {
  const s4 = 'test-session-0000000004';
  const pub = (await call({ action: 'publish', sid: s4, file })).body;
  const wrong = pub.pin === '0000' ? '1111' : '0000';
  for (let i = 0; i < 5; i++) await call({ action: 'file-get', id: pub.id, pin: wrong });
  assert.equal((await call({ action: 'file-get', id: pub.id, pin: pub.pin })).status, 429);
  assert.ok((await call({ action: 'events', sid: s4 })).body.events.some(e => e.type === 'locked'), 'owner is warned');
});
test('stop sharing makes the QR stop working', async () => {
  const s5 = 'test-session-0000000005';
  const pub = (await call({ action: 'publish', sid: s5, file })).body;
  await call({ action: 'unpublish', sid: s5 });
  assert.equal((await call({ action: 'file-get', id: pub.id, pin: pub.pin })).status, 404);
});
test('a new QR replaces the old one', async () => {
  const s6 = 'test-session-0000000006';
  const a = (await call({ action: 'publish', sid: s6, file })).body;
  const b = (await call({ action: 'publish', sid: s6, file })).body;
  assert.equal((await call({ action: 'file-get', id: a.id, pin: a.pin })).status, 404);
  assert.equal((await call({ action: 'file-get', id: b.id, pin: b.pin })).status, 200);
});
test('QR file is gone after the owner deletes their data', async () => {
  const s3 = 'test-session-0000000003';
  const pub = (await call({ action: 'publish', sid: s3, file })).body;
  await call({ action: 'delete', sid: s3 });
  assert.equal((await call({ action: 'file-get', id: pub.id, pin: pub.pin })).status, 404);
});
test('bad QR links are refused', async () => assert.equal((await call({ action: 'file-get', id: 'short', pin: '1234' })).status, 400));
test('complaint gets a reference', async () => assert.match((await call({ action: 'complain', sid, text: 'The app did not load' })).body.ref, /^SA-/));
