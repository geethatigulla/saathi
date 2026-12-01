// The safe document page opened from WhatsApp (/docs.html#<token>). The page reads each photo on the phone and sends
// only the details the owner confirms. Photos never reach Saathi's servers.
//   {action:'get', token}               -> {lang, name, need:[{id,label}], got:[ids]}
//   {action:'put', token, doc, fields}  -> {ok}
//   {action:'done', token}              -> {ok}   (the WhatsApp chat continues)
import * as channel from '../lib/channel.js';
import { PHOTO_DOCS, DOC_LABEL } from '../lib/bot.js';
import { sendError, sendJson, body } from '../lib/ai.js';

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
    if (b.action === 'get') return sendJson(res, { lang: st.lang, name: st.profile.name, need: need.map(id => ({ id, label: DOC_LABEL[id][st.lang] || DOC_LABEL[id].en })), got: Object.keys(st.docs) });
    if (b.action === 'put') {
      const doc = String(b.doc || '');
      if (!need.includes(doc)) return sendError(res, 400, 'Unknown document.');
      const f = b.fields || {};
      st.docs[doc] = { name: clean(f.name, 60), idLast4: clean(String(f.idLast4 || '').replace(/[^0-9A-Za-z]/g, '').slice(-4), 4), dobOrYear: clean(f.dobOrYear, 12), vendor: clean(f.vendor, 60), amount: Number(f.amount) > 0 ? Math.round(Number(f.amount)) : null, isSample: !!f.isSample, nameCheck: ['match', 'variation', 'different', 'unknown'].includes(f.nameCheck) ? f.nameCheck : null, ownerConfirmed: !!f.ownerConfirmed, typed: !!f.typed, at: new Date().toISOString() };
      st.audit.push({ t: new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), text: `${doc}: ${f.typed ? 'details typed by the owner (no photo read)' : "read on the owner's phone and confirmed by the owner; the photo never left the phone"}${f.nameCheck === 'different' ? ` (name "${clean(f.name, 60)}" does not match the applicant; owner says it is theirs)` : ''}` });
      await channel.saveState(key, st);
      return sendJson(res, { ok: true });
    }
    if (b.action === 'done') { const pushed = await channel.finishDocs(key, { baseUrl: channel.publicUrl(req) }); return sendJson(res, { ok: true, pushed }); }
    return sendError(res, 400, 'Unknown action.');
  } catch (e) { console.error(e); return sendError(res, 502, 'Could not save. Please try again.'); }
}
