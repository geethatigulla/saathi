// The PIN lock on the live store: the same rules when the count is kept in Redis (faked here). Run with: npm test
delete process.env.SAATHI_STORE;
for (const k of ['KV_REST_API_URL', 'KV_REST_API_TOKEN']) delete process.env[k];
Object.assign(process.env, { UPSTASH_REDIS_REST_URL: 'https://redis.test', UPSTASH_REDIS_REST_TOKEN: 'test' });
import test from 'node:test';
import assert from 'node:assert/strict';
const data = new Map();   // key -> { v, ttl }
const run = ([cmd, k, ...a]) => {
  const e = data.get(k);
  switch (cmd) {
    case 'SET': if (a.includes('NX') && e) return null; data.set(k, { v: a[0], ttl: a.includes('EX') ? Number(a[a.indexOf('EX') + 1]) : -1 }); return 'OK';
    case 'INCR': { const n = Number(e?.v || 0) + 1; data.set(k, { v: String(n), ttl: e?.ttl ?? -1 }); return n; }
    case 'EXPIRE': if (!e) return 0; e.ttl = Number(a[0]); return 1;
    case 'GET': return e?.v ?? null;
    case 'DEL': return [k, ...a].filter(x => data.delete(x)).length;
    default: throw new Error('unexpected command ' + cmd);
  }
};
globalThis.fetch = async (url, o) => { await new Promise(r => setTimeout(r, Math.random() * 3)); return new Response(JSON.stringify({ result: run(JSON.parse(o.body)) }), { status: 200 }); };
const store = await import('../../server/core/store.js');
const { takeTry, wrongTry, rightTry } = await import('../../server/core/tries.js');

test('Redis: of 100 tries at once five are looked at, one locks it, and every count runs out', async () => {
  assert.equal(store.STORE_KIND, 'redis');
  const got = await Promise.all(Array.from({ length: 100 }, async () => { const t = await takeTry('f1'); return t.locked ? 'refused' : await wrongTry('f1', t.n) || 'wrong'; }));
  assert.equal(got.filter(x => x === 'wrong').length, 4); assert.equal(got.filter(x => x === '15 minutes').length, 1); assert.equal(got.filter(x => x === 'refused').length, 95);
  assert.equal(data.get('saathi:tries:f1').ttl, 900);
  assert.ok([...data.values()].every(e => e.ttl > 0), 'nobody is locked out for good');
  await rightTry('f1'); assert.deepEqual(await takeTry('f1'), { n: 1 });
});
