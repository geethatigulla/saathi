// The safe document page opened from WhatsApp (/docs.html#<token>). The page reads each photo on the phone and sends
// only the details the owner confirms. Photos never reach Saathi's servers.
//   {action:'get', token}               -> {lang, name, need:[{id,label}], got:[ids]}
//   {action:'put', token, doc, fields}  -> {ok}   (409 if the name is another person's; replace:true removes the others)
//   {action:'pdf-part', token, part, data}                  -> {ok}   (one part of the documents PDF, locked on the phone)
//   {action:'pdf-done', token, parts, size, iv, key, pages} -> {ok}   (the key is kept only until the QR link is made, then deleted)
//   {action:'done', token}              -> {ok}   (the WhatsApp chat continues)
import * as channel from '../server/bot/channel.js';
import { PHOTO_DOCS, DOC_LABEL } from '../server/bot/bot.js';
import { sendError, sendJson, body } from '../server/core/http.js';
import { compareNames, otherPerson, ID_DOCS } from '../public/js/shared/engine.js';
import { savePdfPart, dropPdf, PDF_PART, PDF_MAX_PARTS } from '../server/qr/files.js';

const B64 = /^[A-Za-z0-9+/_-]+=*$/;

const clean = (v, n) => (v == null ? null : String(v).replace(/[<>]/g, '').trim().slice(0, n) || null);

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendError(res, 405, 'Use POST.');
  const b = body(req);
  const key = await channel.keyForDocToken(String(b.token || ''));
  if (!key) return sendError(res, 404, 'This link has expired. Go back to WhatsApp and send "hi".');
  const st = await channel.loadState(key);
  if (!st || st.step !== 'docs') return sendError(res, 409, 'This step is already finished. Go back to WhatsApp.');
  const need = Array.isArray(st.photoDocs) && st.photoDocs.length ? st.photoDocs : PHOTO_DOCS; // the chosen scheme's documents
  try {
    if (b.action === 'get') return sendJson(res, { lang: st.lang, name: st.profile.name, village: st.village?.name || null, need: need.map(id => ({ id, label: DOC_LABEL[id][st.lang] || DOC_LABEL[id].en })), got: Object.keys(st.docs), names: Object.fromEntries(ID_DOCS.filter(k => st.docs[k]?.name).map(k => [k, st.docs[k].name])) });
    if (b.action === 'put') {
      const doc = String(b.doc || '');
      if (!need.includes(doc)) return sendError(res, 400, 'Unknown document.');
      const f = b.fields || {}, name = clean(f.name, 60), read = clean(f.readName, 60);
      if (ID_DOCS.includes(doc)) { // one loan, one person: checked here too, so the page cannot be used to get round it
        if (compareNames(name, name) === 'unknown') return sendError(res, 400, 'Type the name in English letters, as printed.');
        let other = otherPerson(st.profile.name, st.docs, doc, name);
        if (other?.doc && b.replace) { // "use this one": the documents of the other person leave the file
          for (const k of ID_DOCS) if (k !== doc && st.docs[k]?.name && compareNames(st.docs[k].name, name) === 'different') delete st.docs[k];
          await dropPdf(key); st.pdf = null; st.pdfKey = null; other = null;
        }
        if (other) return sendError(res, 409, `This document says ${name}, but ${other.doc ? `the ${DOC_LABEL[other.doc].en} in this loan says` : 'this loan is for'} ${other.name}. One loan takes one person's documents.`);
      }
      const edited = !!read && compareNames(read, name) === 'different'; // the owner changed the name that was read from the photo
      st.docs[doc] = { name, idLast4: clean(String(f.idLast4 || '').replace(/[^0-9A-Za-z]/g, '').slice(-4), 4), dobOrYear: clean(f.dobOrYear, 12), vendor: clean(f.vendor, 60), amount: Number(f.amount) > 0 ? Math.round(Number(f.amount)) : null, isSample: !!f.isSample, ...(edited ? { flag: 'edited', readName: read } : {}), typed: !!f.typed, at: new Date().toISOString() };
      st.audit.push({ at: new Date().toISOString(), t: new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), text: `${doc}: ${f.typed ? 'details typed by the owner (no photo read)' : "read on the owner's phone and confirmed by the owner; the photo never left the phone"}${edited ? ` (read from the photo as "${read}", changed by the owner to "${name}")` : ''}` });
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
