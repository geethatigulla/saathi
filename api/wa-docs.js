// The safe document page opened from WhatsApp (/docs.html#<token>). The page reads each photo on the phone and sends
// only the details the owner confirms. Photos never reach Saathi's servers.
//   {action:'get', token}               -> {lang, name, need:[{id,label}], got:[ids]}
//   {action:'put', token, doc, fields}  -> {ok}
//   {action:'pdf-part', token, part, data}                  -> {ok}   (one part of the documents PDF, locked on the phone)
//   {action:'pdf-done', token, parts, size, iv, key, pages} -> {ok}   (the key is kept only until the QR link is made, then deleted)
//   {action:'done', token}              -> {ok}   (the WhatsApp chat continues)
// The owner's Apply page (/apply.html#<token>.<document key>) uses this endpoint too, with its own token:
//   {action:'apply-get', token}            -> the details to copy, the official site, and what was saved
//   {action:'apply-pdf', token, part}      -> {data}   (one part of the locked PDF; the page unlocks it in the browser)
//   {action:'apply-done', token, ref, bank} -> {applied}
import * as channel from '../lib/channel.js';
import { PHOTO_DOCS, DOC_LABEL, applyView } from '../lib/bot.js';
import { sendError, sendJson, body } from '../lib/ai.js';
import { savePdfPart, getPdfPart, dropPdf, PDF_PART, PDF_MAX_PARTS } from '../lib/files.js';

const B64 = /^[A-Za-z0-9+/_-]+=*$/;

const clean = (v, n) => (v == null ? null : String(v).replace(/[<>]/g, '').trim().slice(0, n) || null);

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendError(res, 405, 'Use POST.');
  const b = body(req);
  if (String(b.action || '').startsWith('apply-')) return apply(res, b);
  const key = await channel.keyForDocToken(String(b.token || ''));
  if (!key) return sendError(res, 404, 'This link has expired. Go back to WhatsApp and send "hi".');
  const st = await channel.loadState(key);
  if (!st || st.step !== 'docs') return sendError(res, 409, 'This step is already finished. Go back to WhatsApp.');
  const need = Array.isArray(st.photoDocs) && st.photoDocs.length ? st.photoDocs : PHOTO_DOCS; // the chosen scheme's documents
  try {
    if (b.action === 'get') return sendJson(res, { lang: st.lang, name: st.profile.name, village: st.village?.name || null, need: need.map(id => ({ id, label: DOC_LABEL[id][st.lang] || DOC_LABEL[id].en })), got: Object.keys(st.docs) });
    if (b.action === 'put') {
      const doc = String(b.doc || '');
      if (!need.includes(doc)) return sendError(res, 400, 'Unknown document.');
      const f = b.fields || {};
      st.docs[doc] = { name: clean(f.name, 60), idLast4: clean(String(f.idLast4 || '').replace(/[^0-9A-Za-z]/g, '').slice(-4), 4), dobOrYear: clean(f.dobOrYear, 12), vendor: clean(f.vendor, 60), amount: Number(f.amount) > 0 ? Math.round(Number(f.amount)) : null, isSample: !!f.isSample, nameCheck: ['match', 'variation', 'different', 'unknown'].includes(f.nameCheck) ? f.nameCheck : null, ownerConfirmed: !!f.ownerConfirmed, typed: !!f.typed, at: new Date().toISOString() };
      st.audit.push({ at: new Date().toISOString(), t: new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), text: `${doc}: ${f.typed ? 'details typed by the owner (no photo read)' : "read on the owner's phone and confirmed by the owner; the photo never left the phone"}${f.nameCheck === 'different' ? ` (name "${clean(f.name, 60)}" does not match the applicant; owner says it is theirs)` : ''}` });
      await channel.saveState(key, st);
      return sendJson(res, { ok: true });
    }
    if (b.action === 'pdf-part') {
      const i = Number(b.part), data = String(b.data || '');
      if (!Number.isInteger(i) || i < 0 || i >= PDF_MAX_PARTS) return sendError(res, 400, 'The documents PDF is too large.');
      if (!data || data.length > PDF_PART || !B64.test(data)) return sendError(res, 400, 'Bad PDF part.');
      await savePdfPart(key, i, data);
      return sendJson(res, { ok: true });
    }
    if (b.action === 'pdf-done') {
      const parts = Number(b.parts), size = Number(b.size);
      const pages = (Array.isArray(b.pages) ? b.pages : []).slice(0, 12).map(p => ({ id: clean(p.id, 20), label: clean(p.label, 60) }));
      if (!Number.isInteger(parts) || parts < 1 || parts > PDF_MAX_PARTS || !B64.test(String(b.iv || '')) || !/^[A-Za-z0-9_-]{43}$/.test(String(b.key || '')) || !pages.length) return sendError(res, 400, 'Bad PDF details.');
      st.pdf = { parts, size: Number.isFinite(size) ? size : 0, iv: String(b.iv), pages, masked: !!b.masked, at: new Date().toISOString() };
      st.pdfKey = String(b.key);
      st.audit.push({ at: new Date().toISOString(), t: new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), text: `Documents PDF (${pages.map(p => p.label).join(', ')}) locked on the owner's phone and stored locked${b.masked ? '; Aadhaar number hidden except the last 4 digits' : ''}` });
      await channel.saveState(key, st);
      return sendJson(res, { ok: true });
    }
    if (b.action === 'pdf-drop') { await dropPdf(key); st.pdf = null; st.pdfKey = null; await channel.saveState(key, st); return sendJson(res, { ok: true }); }
    if (b.action === 'done') { const pushed = await channel.finishDocs(key, { baseUrl: channel.publicUrl(req) }); return sendJson(res, { ok: true, pushed }); }
    return sendError(res, 400, 'Unknown action.');
  } catch (e) { console.error(e); return sendError(res, 502, 'Could not save. Please try again.'); }
}

async function apply(res, b) {
  const token = String(b.token || '');
  try {
    const own = await channel.applyFor(token);
    if (!own) return sendError(res, 404, 'This link has ended. Type "apply" in your Saathi chat for a new one.');
    if (b.action === 'apply-get') return sendJson(res, applyView(own.st));
    if (b.action === 'apply-pdf') {
      const i = Number(b.part), data = own.st.pdf && Number.isInteger(i) && i >= 0 && i < own.st.pdf.parts ? await getPdfPart(own.key, i) : null;
      return data ? sendJson(res, { data }) : sendError(res, 404, 'The documents are no longer kept.');
    }
    if (b.action === 'apply-done') {
      const r = await channel.applied(own.key, token, { ref: clean(String(b.ref || '').replace(/[^\w/ .-]/g, ''), 40), bank: clean(b.bank, 80) });
      if (r.error === 'ref') return sendError(res, 400, 'Enter your application number.');
      if (r.error === 'bank') return sendError(res, 400, 'Enter the bank or office.');
      if (r.error) return sendError(res, 404, 'This link has ended. Type "apply" in your Saathi chat for a new one.');
      return sendJson(res, r);
    }
    return sendError(res, 400, 'Unknown action.');
  } catch (e) {
    if (e.status) return sendError(res, e.status, e.message);
    console.error(e); return sendError(res, 502, 'Could not save. Please try again.');
  }
}
