// POST /api/session — saves and restores an owner's conversation, carries bank actions to the owner, stores document photos.
// No login: each browser gets a random session id. Conversations expire after 7 days; document photos after 72 hours.
//   {action:'load', sid}                       -> {state, feed} or {}
//   {action:'save', sid, state, feed}          -> {ok}
//   {action:'event', sid, event:{type}}        -> {ok}        (bank -> owner: doc | visit | sanction)
//   {action:'events', sid}                     -> {events:[...]}   (owner collects pending bank actions)
//   {action:'photo-put', sid, doc, image}      -> {ok}        (base64 JPEG)
//   {action:'photo-get', sid, doc}             -> {image} or {}
//   {action:'delete', sid}                     -> {ok}        (owner's "delete my data")
//   {action:'complain', sid, text, contact}    -> {ref}       (grievance; kept 180 days for the grievance officer)
// The owner's approved file, shared with a bank branch by a private link (no login; the link is the key):
//   {action:'publish', sid, file}              -> {id}        (owner approved; file kept 30 days or until "delete my data")
//   {action:'file-get', id}                    -> {file, createdAt, log, photos}   (bank officer; first open tells the owner)
//   {action:'file-request', id, type, when?, note?} -> {ok}   (bank officer asks for a photo, books a visit, marks sanction)
//   {action:'file-photo', id, doc}             -> {image} or {}   (covered photo, while it is still stored)
import * as store from '../lib/store.js';
import { sendError, sendJson, body } from '../lib/ai.js';

const TTL = 7 * 24 * 3600;
export const PHOTO_TTL = 72 * 3600; // photos are kept only long enough for the bank to check them
const SID = /^[a-z0-9-]{16,64}$/i;
const DOC = /^[a-z_]{2,20}$/;
const kS = sid => `saathi:s:${sid}`, kE = sid => `saathi:ev:${sid}`, kP = (sid, d) => `saathi:p:${sid}:${d}`;
const kF = id => `saathi:f:${id}`, kFL = sid => `saathi:fl:${sid}`;
const FID = /^[A-Za-z0-9_-]{22,44}$/;
const FILE_TTL = 30 * 24 * 3600;
const EVENTS = ['doc', 'visit', 'sanction', 'opened'];
const PHOTO_DOCS = ['aadhaar', 'pan', 'passbook', 'quotation', 'income_proof', 'workplace'];
const newFileId = () => crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '').slice(0, 10);
const clean = (v, n) => String(v || '').replace(/[<>]/g, '').trim().slice(0, n);
async function pushEvent(sid, ev) { await store.push(kE(sid), JSON.stringify({ ...ev, at: new Date().toISOString() }), TTL); }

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
    // Bank officer actions use the private file link, not the owner's session id.
    if (String(b.action || '').startsWith('file-')) {
      if (!FID.test(String(b.id || ''))) return sendError(res, 400, 'Invalid file link.');
      const raw = await store.get(kF(b.id));
      if (!raw) return sendError(res, 404, 'This file link has expired or the owner deleted it.');
      const rec = JSON.parse(raw);
      if (b.action === 'file-get') {
        if (!rec.opened) { rec.opened = new Date().toISOString(); rec.log.push({ at: rec.opened, what: 'Bank opened the file' }); await store.set(kF(b.id), JSON.stringify(rec), FILE_TTL); await pushEvent(rec.sid, { type: 'opened' }); }
        const photos = [];
        for (const d of PHOTO_DOCS) if (await store.get(kP(rec.sid, d))) photos.push(d);
        return sendJson(res, { file: rec.file, createdAt: rec.createdAt, log: rec.log, photos });
      }
      if (b.action === 'file-request') {
        const type = String(b.type || '');
        if (!['doc', 'visit', 'sanction'].includes(type)) return sendError(res, 400, 'Unknown request.');
        const ev = { type, when: clean(b.when, 60), note: clean(b.note, 200) };
        await pushEvent(rec.sid, ev);
        rec.log.push({ at: new Date().toISOString(), what: type === 'doc' ? 'Bank asked for a workplace photo' : type === 'visit' ? `Bank booked a branch visit${ev.when ? ': ' + ev.when : ''}` : 'Bank marked the loan as sanctioned', note: ev.note });
        await store.set(kF(b.id), JSON.stringify(rec), FILE_TTL);
        return sendJson(res, { ok: true });
      }
      if (b.action === 'file-photo') {
        if (!PHOTO_DOCS.includes(String(b.doc))) return sendError(res, 400, 'Invalid document name.');
        const img = await store.get(kP(rec.sid, b.doc));
        return sendJson(res, img ? { image: img } : {});
      }
      return sendError(res, 400, 'Unknown action.');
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
      case 'photo-put': {
        if (!DOC.test(String(b.doc || ''))) return sendError(res, 400, 'Invalid document name.');
        const img = String(b.image || '');
        if (img.length < 1000 || img.length > 700_000) return sendError(res, 413, 'Photo is empty or too large.');
        await store.set(kP(sid, b.doc), img, PHOTO_TTL);
        return sendJson(res, { ok: true });
      }
      case 'photo-get': {
        if (!DOC.test(String(b.doc || ''))) return sendError(res, 400, 'Invalid document name.');
        const img = await store.get(kP(sid, b.doc));
        return sendJson(res, img ? { image: img } : {});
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
        const id = newFileId(); const at = new Date().toISOString();
        await store.set(kF(id), JSON.stringify({ sid, file: b.file, createdAt: at, opened: null, log: [{ at, what: 'Owner approved and shared the file' }] }), FILE_TTL);
        await store.push(kFL(sid), id, FILE_TTL);
        return sendJson(res, { id });
      }
      case 'delete': {
        const photos = await store.keys(`saathi:p:${sid}:`);
        const files = (await store.list(kFL(sid))).map(kF);
        await store.del(kS(sid), kE(sid), kFL(sid), ...photos, ...files);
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
