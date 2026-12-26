// The QR file and complaints API, with the in-memory store. Run with: npm test
process.env.SAATHI_STORE = 'memory';
import test from 'node:test';
import assert from 'node:assert/strict';
const { default: handler } = await import('../../api/session.js');
const { publish, unpublish } = await import('../../server/qr/files.js');
const { saveState, drainOutbox } = await import('../../server/bot/channel.js');
const { newState } = await import('../../server/bot/bot.js');

function call(payload) {
  return new Promise(resolve => {
    const req = { method: 'POST', headers: {}, body: payload, socket: { remoteAddress: '127.0.0.1' } };
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b) }); } };
    handler(req, res);
  });
}
const file = { owner: { name: 'TEST' }, loan: { amount: 150000 }, pad: 'x'.repeat(60) };
/** An owner with a chat (so they can be told things) and a QR. */
async function owner(n) {
  const key = `sim:test-session-000000000${n}`;
  await saveState(key, { ...newState(key, null), lang: 'en' });
  return { key, ...(await publish(key, file)) };
}
const wrongPin = pin => (pin === '0000' ? '1111' : '0000');

test('QR file: needs the right PIN, and the owner is told it was opened', async () => {
  const o = await owner(2);
  assert.ok(o.id.length >= 22); assert.match(o.pin, /^\d{4}$/);
  assert.equal((await call({ action: 'file-get', id: o.id })).status, 401, 'no PIN');
  assert.equal((await call({ action: 'file-get', id: o.id, pin: wrongPin(o.pin) })).status, 401, 'wrong PIN');
  assert.equal((await drainOutbox(o.key)).length, 0);
  const got = await call({ action: 'file-get', id: o.id, pin: o.pin });
  assert.equal(got.status, 200); assert.equal(got.body.file.owner.name, 'TEST');
  assert.equal(got.body.file.sid, undefined, 'the session id is never shown');
  assert.equal(got.body.pinHash, undefined, 'the PIN hash is never shown');
  assert.equal((await drainOutbox(o.key)).length, 1, 'the owner is told');
  await call({ action: 'file-get', id: o.id, pin: o.pin });
  assert.equal((await drainOutbox(o.key)).length, 0, 'not told twice within 10 minutes');
});
test('QR file locks after 5 wrong PINs, even for the right PIN', async () => {
  const o = await owner(4);
  for (let i = 0; i < 5; i++) await call({ action: 'file-get', id: o.id, pin: wrongPin(o.pin) });
  assert.equal((await call({ action: 'file-get', id: o.id, pin: o.pin })).status, 429);
  assert.equal((await drainOutbox(o.key)).length, 1, 'owner is warned');
});
test('stop sharing makes the QR stop working', async () => {
  const o = await owner(5); await unpublish(o.key);
  assert.equal((await call({ action: 'file-get', id: o.id, pin: o.pin })).status, 404);
});
test('a new QR replaces the old one', async () => {
  const a = await owner(6), b = await publish(a.key, file);
  assert.equal((await call({ action: 'file-get', id: a.id, pin: a.pin })).status, 404);
  assert.equal((await call({ action: 'file-get', id: b.id, pin: b.pin })).status, 200);
});
test('bad QR links are refused', async () => assert.equal((await call({ action: 'file-get', id: 'short', pin: '1234' })).status, 400));
test('files cannot be published, and photos cannot be stored, from the browser', async () => {
  for (const action of ['publish', 'photo-put', 'save']) assert.equal((await call({ action, sid: 'test-session-0000000001', file })).status, 400, action);
});
test('complaint gets a reference; an empty one is refused', async () => {
  assert.match((await call({ action: 'complain', text: 'The app did not load' })).body.ref, /^SA-/);
  assert.equal((await call({ action: 'complain', text: ' ' })).status, 400);
});

test('PINs tried all at once: only five are looked at, the owner is told once, and the lock grows', async () => {
  const store = await import('../../server/core/store.js'), o = await owner(7), wrong = wrongPin(o.pin), at = pin => call({ action: 'file-get', id: o.id, pin });
  const got = await Promise.all(Array.from({ length: 300 }, () => at(wrong)));
  assert.equal(got.filter(r => r.status === 401).length, 5); assert.equal(got.filter(r => r.status === 429).length, 295);
  assert.equal((await at(o.pin)).status, 429); assert.equal((await drainOutbox(o.key)).length, 1);
  assert.ok(got.some(r => /15 minutes/.test(r.body.error)));
  await store.del(`saathi:tries:${o.id}`);   // the 15 minutes are over
  for (let i = 0; i < 5; i++) await at(wrong);
  assert.match((await at(o.pin)).body.error, /1 hour/);
  await store.del(`saathi:tries:${o.id}`);
  for (let i = 0; i < 4; i++) await at(wrong);
  assert.equal((await at(o.pin)).status, 200, 'the right PIN as the fifth try');
  for (let i = 0; i < 4; i++) await at(wrong);
  assert.equal((await at(o.pin)).status, 200, 'and it cleared the earlier mistakes');
});
