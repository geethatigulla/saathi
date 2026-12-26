// Small key-value store for saved conversations, bank events and document photos.
// Deployed: Upstash Redis over its REST API (UPSTASH_REDIS_REST_URL/TOKEN, or Vercel's KV_REST_API_URL/TOKEN).
// Local runs: a JSON file in .data/ (git-ignored). Deployed without Redis: memory only (lost on restart).
import fs from 'node:fs';
import path from 'node:path';

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
export const STORE_KIND = process.env.SAATHI_STORE === 'memory' ? 'memory' : URL_ && TOKEN ? 'redis' : process.env.VERCEL ? 'memory' : 'file';

/* ---------- Redis (Upstash REST) ---------- */
async function redis(cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error('Storage error: ' + (j.error || r.status));
  return j.result;
}

/* ---------- file / memory fallback ---------- */
const FILE = path.join(process.cwd(), '.data', 'store.json');
let mem = null;
function loadMem() {
  if (mem) return mem;
  mem = {};
  if (STORE_KIND === 'file') { try { mem = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { mem = {}; } }
  return mem;
}
function persist() {
  if (STORE_KIND !== 'file') return;
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(mem));
}
function live(k) {
  const m = loadMem(); const e = m[k];
  if (!e) return null;
  if (e.exp && e.exp < Date.now()) { delete m[k]; return null; }
  return e;
}

/* ---------- public API (values are strings) ---------- */
export async function get(key) {
  if (STORE_KIND === 'redis') return redis(['GET', key]);
  const e = live(key); return e ? e.v : null;
}
export async function set(key, value, ttlSec) {
  if (STORE_KIND === 'redis') return redis(['SET', key, value, 'EX', String(ttlSec)]);
  loadMem()[key] = { v: value, exp: Date.now() + ttlSec * 1000 }; persist();
}
/** Sets the key only if it does not exist yet. Returns true if it was set (one Redis call: SET NX EX). */
export async function setNX(key, value, ttlSec) {
  if (STORE_KIND === 'redis') return (await redis(['SET', key, value, 'EX', String(ttlSec), 'NX'])) === 'OK';
  if (live(key)) return false;
  loadMem()[key] = { v: value, exp: Date.now() + ttlSec * 1000 }; persist(); return true;
}
/** Adds one and returns the new count: two at the same moment never get the same number. The expiry is set when it starts. */
export async function incr(key, ttlSec) {
  if (STORE_KIND === 'redis') {
    await redis(['SET', key, '0', 'NX', 'EX', String(ttlSec)]);   // starts it with its expiry; does nothing if it is running
    const n = Number(await redis(['INCR', key]));
    if (n === 1) await redis(['EXPIRE', key, String(ttlSec)]);    // in case it ran out between the two
    return n;
  }
  const e = live(key), n = Number(e?.v || 0) + 1;
  loadMem()[key] = { v: String(n), exp: e?.exp || Date.now() + ttlSec * 1000 }; persist(); return n;
}
export async function expire(key, ttlSec) {
  if (STORE_KIND === 'redis') return redis(['EXPIRE', key, String(ttlSec)]);
  const e = live(key); if (e) { e.exp = Date.now() + ttlSec * 1000; persist(); }
}
/** Runs fn while nobody else holds this lock, so a read, a change and a save are not mixed with someone else's. If the lock
 *  is stuck for about 6 seconds it carries on, rather than leave the person without an answer. */
export async function withLock(key, fn, every = 150) {
  for (let i = 0; i < 6000 / every; i++) {
    if (await setNX(key, '1', 15)) { try { return await fn(); } finally { await del(key).catch(() => {}); } }
    await new Promise(r => setTimeout(r, every));
  }
  return fn();
}
export async function del(...keys) {
  if (!keys.length) return;
  if (STORE_KIND === 'redis') return redis(['DEL', ...keys]);
  const m = loadMem(); keys.forEach(k => delete m[k]); persist();
}
/** Append to a list and refresh its expiry. */
export async function push(key, value, ttlSec) {
  if (STORE_KIND === 'redis') { await redis(['RPUSH', key, value]); return redis(['EXPIRE', key, String(ttlSec)]); }
  const m = loadMem(); const e = live(key) || { v: [], exp: 0 };
  e.v = [...(Array.isArray(e.v) ? e.v : []), value]; e.exp = Date.now() + ttlSec * 1000; m[key] = e; persist();
}
/** Read the whole list and empty it. */
export async function drain(key) {
  if (STORE_KIND === 'redis') {
    const items = (await redis(['LRANGE', key, '0', '-1'])) || [];
    if (items.length) await redis(['LTRIM', key, String(items.length), '-1']);
    return items;
  }
  const e = live(key); if (!e || !Array.isArray(e.v)) return [];
  const items = e.v; e.v = []; persist(); return items;
}
/** Read a whole list without emptying it. */
export async function list(key) {
  if (STORE_KIND === 'redis') return (await redis(['LRANGE', key, '0', '-1'])) || [];
  const e = live(key); return e && Array.isArray(e.v) ? e.v : [];
}
/* ---------- records kept without a fixed expiry (the Saathi owner portal) ----------
   Portal records follow their own retention rule (server/portal/portal.js deletes closed applications after 180 days). */
export async function setKeep(key, value) {
  if (STORE_KIND === 'redis') return redis(['SET', key, value]);
  loadMem()[key] = { v: value, exp: 0 }; persist();
}
/** Append to a list that does not expire. */
export async function pushKeep(key, value) {
  if (STORE_KIND === 'redis') return redis(['RPUSH', key, value]);
  const m = loadMem(); const e = live(key) || { v: [], exp: 0 };
  e.v = [...(Array.isArray(e.v) ? e.v : []), value]; m[key] = e; persist();
}
/** Remove every copy of a value from a list. */
export async function pull(key, value) {
  if (STORE_KIND === 'redis') return redis(['LREM', key, '0', value]);
  const e = live(key); if (!e || !Array.isArray(e.v)) return;
  e.v = e.v.filter(x => x !== value); persist();
}
/** Read several keys at once (null for a missing key). */
export async function mget(keys) {
  if (!keys.length) return [];
  if (STORE_KIND === 'redis') return redis(['MGET', ...keys]);
  return keys.map(k => { const e = live(k); return e ? e.v : null; });
}
/** Keys matching a prefix (used to delete one person's photos). */
export async function keys(prefix) {
  if (STORE_KIND === 'redis') return (await redis(['KEYS', prefix + '*'])) || [];
  return Object.keys(loadMem()).filter(k => k.startsWith(prefix) && live(k));
}
