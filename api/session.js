// POST /api/session — saves and restores an owner's conversation, and the owner's QR file.
// No login: each browser gets a random session id. Conversations expire after 7 days. Document photos are never stored.
//   {action:'load', sid}                       -> {state, feed} or {}
//   {action:'save', sid, state, feed}          -> {ok}
//   {action:'event', sid, event:{type}}        -> {ok}        (preview dashboard -> owner: doc | visit | sanction)
//   {action:'events', sid}                     -> {events:[...]}   (owner collects pending notices, e.g. "your file was opened")
//   {action:'delete', sid}                     -> {ok}        (owner's "delete my data": conversation and QR file)
//   {action:'complain', sid, text, contact}    -> {ref}       (grievance; kept 180 days for the grievance officer)
// The owner's QR file. The QR holds a private link; opening it also needs a 4-digit PIN the owner says out loud.
//   {action:'publish', sid, file}              -> {id, pin}   (owner approved; kept 30 days, or until stopped or deleted)
//   {action:'unpublish', sid}                  -> {ok}        (owner's "stop sharing")
//   {action:'file-get', id, pin}               -> {file, createdAt, expiresAt}   (whoever fills the form; the owner is told)
import { createHash, randomInt } from 'node:crypto';
import * as store from '../lib/store.js';
import { sendError, sendJson, body } from '../lib/ai.js';

const TTL = 7 * 24 * 3600;
const SID = /^[a-z0-9-]{16,64}$/i;
const kS = sid => `saathi:s:${sid}`, kE = sid => `saathi:ev:${sid}`;
const kF = id => `saathi:f:${id}`, kFL = sid => `saathi:fl:${sid}`;
const FID = /^[A-Za-z0-9_-]{22,44}$/;
const FILE_TTL = 30 * 24 * 3600;
const MAX_TRIES = 5, LOCK_MS = 15 * 60_000, NOTIFY_GAP_MS = 10 * 60_000;
const EVENTS = ['doc', 'visit', 'sanction'];
const newFileId = () => crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '').slice(0, 10);
const pinHash = (id, pin) => createHash('sha256').update(`${id}:${pin}`).digest('hex');
const clean = (v, n) => String(v || '').replace(/[<>]/g, '').trim().slice(0, n);
async function pushEvent(sid, ev) { await store.push(kE(sid), JSON.stringify({ ...ev, at: new Date().toISOString() }), TTL); }
/** Saves a file record without extending its 30-day life. Returns false if it has already expired. */
async function saveFile(id, rec) {
  const left = Math.floor(FILE_TTL - (Date.now() - Date.parse(rec.createdAt)) / 1000);
  if (left <= 0) { await store.del(kF(id)); return false; }
  await store.set(kF(id), JSON.stringify(rec), left);
  return true;
}

// Lighter per-device limit than the AI endpoints: saves and event checks are frequent but cheap.
const hits = new Map();
function limited(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim();
  const now = Date.now(); const h = hits.get(ip) || { n: 0, reset: now + 3600_000 };
  if (now > h.reset) { h.n = 0; h.reset = now + 3600_000; }
  h.n++; hits.set(ip, h); if (hits.size > 5000) hits.clear();
  return h.n > Number(process.env.SESSION_PER_IP_HOUR || 4000);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendError(res, 405, 'Use POST.');
  const allowed = process.env.ALLOWED_ORIGIN; const origin = req.headers.origin;
  if (allowed && origin && !allowed.split(',').map(s => s.trim()).includes(origin)) return sendError(res, 403, 'This origin is not allowed.');
  if (limited(req)) return sendError(res, 429, 'Too many requests from this device. Please wait a few minutes.');
  const b = body(req);
  try {
    // Opening a QR file: needs the link (from the QR) and the PIN (from the owner).
    if (b.action === 'file-get') {
      if (!FID.test(String(b.id || ''))) return sendError(res, 400, 'This QR code is not valid.');
      const raw = await store.get(kF(b.id));
      if (!raw) return sendError(res, 404, 'This QR code has expired, or the owner stopped sharing it.');
      const rec = JSON.parse(raw); const now = Date.now();
      if (rec.lockUntil && now < rec.lockUntil) return sendError(res, 429, 'Too many wrong PINs. Try again in 15 minutes.');
      if (!/^\d{4}$/.test(String(b.pin || '')) || pinHash(b.id, b.pin) !== rec.pinHash) {
        rec.fails = (rec.fails || 0) + 1;
        if (rec.fails >= MAX_TRIES) { rec.fails = 0; rec.lockUntil = now + LOCK_MS; rec.log.push({ at: new Date(now).toISOString(), what: 'Locked for 15 minutes after 5 wrong PINs' }); await pushEvent(rec.sid, { type: 'locked' }); }
        await saveFile(b.id, rec);
        return sendError(res, 401, rec.lockUntil > now ? 'Too many wrong PINs. Try again in 15 minutes.' : 'Wrong PIN. Ask the owner for the 4-digit PIN.');
      }
      rec.fails = 0; rec.log.push({ at: new Date(now).toISOString(), what: 'Opened with the PIN' }); rec.log = rec.log.slice(-50);
      if (!rec.notifiedAt || now - rec.notifiedAt > NOTIFY_GAP_MS) { rec.notifiedAt = now; await pushEvent(rec.sid, { type: 'viewed' }); }
      if (!(await saveFile(b.id, rec))) return sendError(res, 404, 'This QR code has expired.');
      return sendJson(res, { file: rec.file, createdAt: rec.createdAt, expiresAt: new Date(Date.parse(rec.createdAt) + FILE_TTL * 1000).toISOString() });
    }
    if (!SID.test(String(b.sid || ''))) return sendError(res, 400, 'Missing or invalid session id.');
    const sid = b.sid;
    switch (b.action) {
      case 'load': {
        const raw = await store.get(kS(sid));
        return sendJson(res, raw ? JSON.parse(raw) : {});
      }
      case 'save': {
        const doc = JSON.stringify({ state: b.state || {}, feed: String(b.feed || ''), savedAt: new Date().toISOString() });
        if (doc.length > 900_000) return sendError(res, 413, 'Conversation too large to save.');
        await store.set(kS(sid), doc, TTL);
        return sendJson(res, { ok: true });
      }
      case 'event': {
        const type = String(b.event?.type || '');
        if (!EVENTS.includes(type)) return sendError(res, 400, 'Unknown event.');
        await pushEvent(sid, { type, when: clean(b.event?.when, 60) });
        return sendJson(res, { ok: true });
      }
      case 'events': {
        const items = await store.drain(kE(sid));
        return sendJson(res, { events: items.map(s => { try { return JSON.parse(s); } catch { return null; } }).filter(Boolean) });
      }
      case 'complain': {
        const text = String(b.text || '').trim().slice(0, 1500);
        if (text.length < 5) return sendError(res, 400, 'Please describe the problem.');
        const ref = 'SA-' + Date.now().toString(36).toUpperCase().slice(-6);
        await store.push('saathi:complaints', JSON.stringify({ ref, at: new Date().toISOString(), sid, stage: String(b.stage || '').slice(0, 20), text, contact: String(b.contact || '').slice(0, 120) }), 180 * 24 * 3600);
        return sendJson(res, { ref });
      }
      case 'publish': {
        const file = JSON.stringify(b.file || {});
        if (file.length < 50 || file.length > 200_000) return sendError(res, 413, 'File is empty or too large.');
        // One live QR per owner: a new one replaces the old.
        const old = (await store.list(kFL(sid))).map(kF);
        if (old.length) await store.del(...old, kFL(sid));
        const id = newFileId(); const pin = String(randomInt(0, 10000)).padStart(4, '0'); const at = new Date().toISOString();
        await store.set(kF(id), JSON.stringify({ sid, file: b.file, pinHash: pinHash(id, pin), createdAt: at, log: [{ at, what: 'Owner approved the file and made the QR' }] }), FILE_TTL);
        await store.push(kFL(sid), id, FILE_TTL);
        return sendJson(res, { id, pin });
      }
      case 'unpublish': {
        const files = (await store.list(kFL(sid))).map(kF);
        await store.del(kFL(sid), ...files);
        return sendJson(res, { ok: true });
      }
      case 'delete': {
        const files = (await store.list(kFL(sid))).map(kF);
        const oldPhotos = await store.keys(`saathi:p:${sid}:`); // from earlier versions that stored photos
        await store.del(kS(sid), kE(sid), kFL(sid), ...files, ...oldPhotos);
        return sendJson(res, { ok: true });
      }
      default:
        return sendError(res, 400, 'Unknown action.');
    }
  } catch (e) {
    console.error(e);
    return sendError(res, 502, 'Saving is unavailable right now. The conversation still works; it just won’t be saved.');
  }
}
