// POST /api/session: the page a QR opens (/file.html), and complaints from the privacy page.
// The QR holds a private link; opening it also needs a 4-digit PIN the owner says out loud.
//   {action:'file-get', id, pin}         -> {file, createdAt, expiresAt}   (whoever fills the form; the owner is told)
//   {action:'file-pdf', id, pin, part}   -> {data}      (one part of the locked documents PDF; unlocked in the browser)
//   {action:'complain', text, contact}   -> {ref}       (grievance; kept 180 days for the grievance officer)
import * as store from '../server/core/store.js';
import { saveFile, pinHash, kF, FID, FILE_TTL, getPdfPart } from '../server/qr/files.js';
import { takeTry, wrongTry, rightTry } from '../server/core/tries.js';
import { notifyOwner } from '../server/bot/channel.js';
import { sendError, sendJson, body } from '../server/core/http.js';

const NOTIFY_GAP_MS = 10 * 60_000;

// A light per-device limit.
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
    if (b.action === 'file-get' || b.action === 'file-pdf') {
      if (!FID.test(String(b.id || ''))) return sendError(res, 400, 'This QR code is not valid.');
      const raw = await store.get(kF(b.id));
      if (!raw) return sendError(res, 404, 'This QR code has expired, or the owner stopped sharing it.');
      const rec = JSON.parse(raw); const now = Date.now();
      const ask = 'Wrong PIN. Ask the owner for the 4-digit PIN.', wait = t => `Too many wrong PINs. Try again in ${t}.`;
      if (!/^\d{4}$/.test(String(b.pin || ''))) return sendError(res, 401, ask);
      const t = await takeTry(b.id);
      if (t.locked) return sendError(res, 429, wait(t.locked));
      if (pinHash(b.id, b.pin) !== rec.pinHash) {
        const lock = await wrongTry(b.id, t.n);
        if (lock) { rec.log.push({ at: new Date(now).toISOString(), what: `Locked for ${lock} after 5 wrong PINs` }); rec.log = rec.log.slice(-50); await saveFile(b.id, rec); await notifyOwner(rec.sid, 'locked'); }
        return sendError(res, 401, lock ? wait(lock) : ask);
      }
      await rightTry(b.id);
      if (b.action === 'file-pdf') {
        const part = Number(b.part), meta = rec.file?.docsPdf;
        if (!meta || !Number.isInteger(part) || part < 0 || part >= meta.parts) return sendError(res, 404, 'No documents PDF in this file.');
        const data = await getPdfPart(rec.sid, part);
        if (!data) return sendError(res, 404, 'The documents PDF is no longer available.');
        if (part === 0) { rec.log.push({ at: new Date(now).toISOString(), what: 'Documents PDF downloaded' }); rec.log = rec.log.slice(-50); await saveFile(b.id, rec); }
        return sendJson(res, { data });
      }
      rec.log.push({ at: new Date(now).toISOString(), what: 'Opened with the PIN' }); rec.log = rec.log.slice(-50);
      if (!rec.notifiedAt || now - rec.notifiedAt > NOTIFY_GAP_MS) { rec.notifiedAt = now; await notifyOwner(rec.sid, 'viewed'); }
      if (!(await saveFile(b.id, rec))) return sendError(res, 404, 'This QR code has expired.');
      return sendJson(res, { file: rec.file, createdAt: rec.createdAt, expiresAt: new Date(Date.parse(rec.createdAt) + FILE_TTL * 1000).toISOString() });
    }
    if (b.action === 'complain') {
      const text = String(b.text || '').trim().slice(0, 1500);
      if (text.length < 5) return sendError(res, 400, 'Please describe the problem.');
      const ref = 'SA-' + Date.now().toString(36).toUpperCase().slice(-6);
      await store.push('saathi:complaints', JSON.stringify({ ref, at: new Date().toISOString(), text, contact: String(b.contact || '').slice(0, 120) }), 180 * 24 * 3600);
      return sendJson(res, { ref });
    }
    return sendError(res, 400, 'Unknown action.');
  } catch (e) {
    console.error(e);
    return sendError(res, 502, 'This is unavailable right now. Please try again in a minute.');
  }
}
