// The owner's QR file, shared by the web chat and the WhatsApp bot.
// A file is stored under a random id (the QR holds a link with that id); opening it also needs a 4-digit PIN.
import { createHash, randomInt, randomUUID } from 'node:crypto';
import * as store from './store.js';

export const FILE_TTL = 30 * 24 * 3600;
export const FID = /^[A-Za-z0-9_-]{22,44}$/;
export const kF = id => `saathi:f:${id}`;
const kFL = owner => `saathi:fl:${owner}`;
export const pinHash = (id, pin) => createHash('sha256').update(`${id}:${pin}`).digest('hex');
const newFileId = () => randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '').slice(0, 10);

/** owner: the web session id, or "wa:<hash>" for a WhatsApp owner. One live QR per owner: a new one replaces the old. */
export async function publish(owner, file) {
  await unpublish(owner);
  const id = newFileId(); const pin = String(randomInt(0, 10000)).padStart(4, '0'); const at = new Date().toISOString();
  await store.set(kF(id), JSON.stringify({ sid: owner, file, pinHash: pinHash(id, pin), createdAt: at, log: [{ at, what: 'Owner approved the file and made the QR' }] }), FILE_TTL);
  await store.push(kFL(owner), id, FILE_TTL);
  return { id, pin, until: new Date(Date.now() + FILE_TTL * 1000).toISOString() };
}
/** The owner's QR file ids (normally one). */
export async function fileIdsOf(owner) { return store.list(kFL(owner)); }
export async function unpublish(owner) {
  const ids = await store.list(kFL(owner));
  await store.del(kFL(owner), ...ids.map(kF));
}
/** Saves a file record without extending its 30-day life. Returns false if it has already expired. */
export async function saveFile(id, rec) {
  const left = Math.floor(FILE_TTL - (Date.now() - Date.parse(rec.createdAt)) / 1000);
  if (left <= 0) { await store.del(kF(id)); return false; }
  await store.set(kF(id), JSON.stringify(rec), left);
  return true;
}

/* ---------- the owner's documents PDF, locked on the owner's phone (AES-GCM) before it is sent ----------
   Saathi stores only the locked bytes, in parts (each Redis value stays small), for as long as a QR file lives.
   The bot keeps the key only until it puts it into the QR link (after #, so the file page unlocks the PDF in the desk's
   browser), then deletes it. A later QR cannot open this PDF, so the locked copy is deleted when that QR goes. */
export const PDF_PART = 512 * 1024;   // characters of base64 per stored part
export const PDF_MAX_PARTS = 8;       // about 3 MB locked
export const kPdf = (owner, i) => `saathi:pdf:${owner}:${i}`;
export async function savePdfPart(owner, i, data) { await store.set(kPdf(owner, i), data, FILE_TTL); }
export async function getPdfPart(owner, i) { return store.get(kPdf(owner, i)); }
export async function dropPdf(owner) { await store.del(...Array.from({ length: PDF_MAX_PARTS }, (_, i) => kPdf(owner, i))); }
