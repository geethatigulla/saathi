// The Saathi portal API. One POST endpoint with actions, like api/session.js. Four logins (see server/portal/portal.js):
//   {action:'login', role:'operator'|'bank'|'govt', phone, password} or {action:'login', role:'owner', phone, pin}
//                                                     -> {op} or {actor} (sets an HttpOnly session cookie, 12 hours)
//   {action:'logout'}                                 -> {ok}
//   {action:'me'}                                     -> {op|null, villages}
//   {action:'village', villageId}                     -> {village, totals, apps}
//   {action:'loan-terms', id, rate, months, emi?, firstEmi?} · {action:'loan-paid', id, amount, on, seen} · {action:'loan-undo', id, pay} -> {app}   (also for a bank officer)
//   {action:'app-ask', id, ask} sends a bank's request to the applicant again; with reply it answers the bank -> {app}
//   {action:'app', id}                                -> {app, chat, banks}  (chat: the WhatsApp conversation, if they joined with the village code)
//   {action:'app-pdf', id, part}                      -> {data, iv, key} (the documents PDF, unlocked in the browser)
//   {action:'app-add', villageId, name, phone, ...}   -> {app}        (walk-in applicant, typed by hand)
//   {action:'app-track', villageId, fileId, pin}      -> {app, already} (from the applicant's QR and PIN)
//   {action:'app-stage', id, stage, ...fields}        -> {app}
//   {action:'app-update', id, followUp?, phone?, note?} -> {app}
//   {action:'app-delete', id}                         -> {ok}
//   {action:'app-send', id, bank, branch?}            -> {app}        (the full file to a bank on Saathi; needs the applicant's yes in the chat)
// Bank officer:       bank-view · bank-app {id} · bank-stage {id, stage, ...} · bank-note {id, note}
//                     bank-file {id} -> {file, key, expiresAt} · bank-pdf {id, part} -> {data}  (only a file sent to their bank)
// Government officer: govt-view {district?, scheme?}
// Business owner:     owner-view · owner-delete {id}
// Anyone logged in:   pipeline -> counts for "How WhatsApp and the portal connect"
// Sample data:        {action:'demo', role} -> logs in as a sample person of the sample village (no password). It shows only sample people
//                     and, with {sid} (this browser's /chat id), the visitor's own chat; it cannot add people or message a phone
// Saathi team admin (needs ADMIN_KEY, sent as the x-admin-key header):
//   {action:'admin-list'} -> {villages, operators} · {action:'admin-village', ...} · {action:'admin-operator', ...}
//   {action:'admin-schemes'} -> {rev, schemes, notes, log} · {action:'admin-scheme-ok'|'-save'|'-preview'|'-rule'|'-rule-done', id, rev, ...}
//   {action:'admin-scheme-undo', rev} -> undoes the latest change (server/core/schemes.js)
//   {action:'admin-business'} -> {rev, topics, log} · {action:'admin-business-mark', id, rev, what: ok|off|on} (server/core/business.js)
//   {action:'admin-official', ...} · {action:'admin-remove', role, phone} -> takes away a login; its sessions end at once
import { FROM } from '../server/whatsapp/twilio.js';
import * as P from '../server/portal/portal.js';
import * as C from '../server/core/schemes.js';
import * as B from '../server/core/business.js';
import { schemePreview } from '../server/bot/bot.js';
import { sendError, sendJson, body } from '../server/core/http.js';

const COOKIE = 'saathi_op';
const hits = new Map();
function limited(req, key, max) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim();
  const k = `${key}:${ip}`, t = Date.now(); const h = hits.get(k) || { n: 0, reset: t + 3600_000 };
  if (t > h.reset) { h.n = 0; h.reset = t + 3600_000; }
  h.n++; hits.set(k, h); if (hits.size > 5000) hits.clear();
  return h.n > max;
}
const cookieOf = req => (String(req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`)) || [])[1] || '';
function setCookie(req, res, token, maxAge) {
  const secure = req.headers['x-forwarded-proto'] === 'https' || process.env.VERCEL ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`);
}
/** Only this site's own pages may call the portal (the cookie is also SameSite=Strict). */
function sameSite(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendError(res, 405, 'Use POST.');
  if (!sameSite(req)) return sendError(res, 403, 'This origin is not allowed.');
  if (limited(req, 'all', Number(process.env.PORTAL_PER_IP_HOUR || 3000))) return sendError(res, 429, 'Too many requests from this device. Please wait a few minutes.');
  res.setHeader('Cache-Control', 'no-store');
  const b = body(req);
  try {
    if (String(b.action || '').startsWith('admin-')) {
      if (!process.env.ADMIN_KEY) return sendError(res, 503, 'The admin page is switched off: ADMIN_KEY is not set on the server.');
      if (limited(req, 'admin', 300) || !P.keyOk(req.headers['x-admin-key'], process.env.ADMIN_KEY)) return sendError(res, 401, 'Wrong admin key.');
      switch (b.action) {
        case 'admin-list': return sendJson(res, { villages: await P.listVillages(), operators: await P.listOperators(), officials: await P.listOfficials() });
        case 'admin-official': return sendJson(res, { official: await P.saveOfficial(b) });
        case 'admin-schemes': return sendJson(res, await C.adminSchemes());
        case 'admin-business': return sendJson(res, await B.adminTopics());
        case 'admin-business-mark': return sendJson(res, await B.markTopic(b));
        case 'admin-scheme-ok': return sendJson(res, await C.markChecked(b));
        case 'admin-scheme-preview': return sendJson(res, await C.previewScheme(b, schemePreview));
        case 'admin-scheme-save': return sendJson(res, await C.saveScheme(b));
        case 'admin-scheme-rule': return sendJson(res, await C.reportRule(b));
        case 'admin-scheme-rule-done': return sendJson(res, await C.ruleDone(b));
        case 'admin-scheme-undo': return sendJson(res, await C.undoScheme(b));
        case 'admin-remove': await P.removeLogin(b); return sendJson(res, { ok: true });
        case 'admin-village': return sendJson(res, { village: await P.addVillage(b) });
        case 'admin-operator': return sendJson(res, { op: await P.saveOperator(b) });
        default: return sendError(res, 400, 'Unknown action.');
      }
    }
    if (b.action === 'login') {
      if (limited(req, 'login', 60)) return sendError(res, 429, 'Too many login attempts from this device. Please wait an hour.');
      if (b.role === 'owner') {
        const { token, actor } = await P.ownerLogin(b.phone, b.pin);
        setCookie(req, res, token, P.SESSION_TTL);
        return sendJson(res, { actor });
      }
      const { token, op } = await P.login(b.phone, b.password, b.role || 'operator');
      setCookie(req, res, token, P.SESSION_TTL);
      return (b.role || 'operator') === 'operator' ? sendJson(res, { op, villages: await villagesOf(op) }) : sendJson(res, { actor: op });
    }
    if (b.action === 'demo') {
      if (limited(req, 'demo', 400)) return sendError(res, 429, 'Too many tries from this device. Please wait an hour.');
      const { token, op, actor } = await P.demoLogin(String(b.role || ''));
      setCookie(req, res, token, P.SESSION_TTL);
      return op ? sendJson(res, { op, villages: await villagesOf(op), actor }) : sendJson(res, { actor });
    }
    const token = cookieOf(req);
    if (b.action === 'logout') { await P.logout(token); setCookie(req, res, '', 0); return sendJson(res, { ok: true }); }
    const actor = await P.actorFor(token);
    if (actor) actor.mine = P.ownChat(b.sid);   // only the open demo uses it: the visitor's own browser chat
    const op = actor?.role === 'operator' ? actor : null;
    if (b.action === 'me') {
      await P.refreshDemo(op);
      if (op) return sendJson(res, { op: { phone: op.phone, name: op.name, villages: op.villages || [] }, villages: await villagesOf(op), actor: P.publicActor(op) });
      return sendJson(res, { op: null, actor: P.publicActor(actor) });
    }
    if (!actor) return sendError(res, 401, 'Please log in again.');
    if (b.action === 'pipeline') return sendJson(res, { role: actor.role, counts: await P.pipeline(actor) });
    if (actor.role === 'bank') {
      switch (b.action) {
        case 'bank-view': return sendJson(res, await P.bankView(actor));
        case 'bank-app': return sendJson(res, { app: await P.forBank(actor, await P.bankApp(actor, b.id)) });
        case 'bank-stage': return sendJson(res, { app: await P.forBank(actor, await P.setStage(actor, b.id, b.stage, b)) });
        case 'loan-terms': return sendJson(res, { app: await P.forBank(actor, await P.saveTerms(actor, b.id, b)) });
        case 'loan-paid': return sendJson(res, { app: await P.forBank(actor, await P.recordPayment(actor, b.id, b)) });
        case 'loan-undo': return sendJson(res, { app: await P.forBank(actor, await P.undoPayment(actor, b.id, b.pay)) });
        case 'bank-note': return sendJson(res, { app: await P.forBank(actor, await P.bankNote(actor, b.id, b.note)) });
        case 'bank-file': return sendJson(res, await P.bankFile(actor, b.id));
        case 'bank-pdf': return sendJson(res, await P.bankPdf(actor, b.id, b.part));
        default: return sendError(res, 403, 'A bank officer cannot do this.');
      }
    }
    if (actor.role === 'govt') {
      if (b.action === 'govt-view') return sendJson(res, await P.govtView(actor, { district: b.district, scheme: b.scheme }));
      return sendError(res, 403, 'A government officer can only view.');
    }
    if (actor.role === 'owner') {
      if (b.action === 'owner-view') return sendJson(res, await P.ownerView(actor));
      if (b.action === 'owner-delete') { await P.deleteApp(actor, b.id); return sendJson(res, { ok: true }); }
      return sendError(res, 403, 'Not available for an applicant.');
    }
    switch (b.action) {
      case 'village': return sendJson(res, { ...(await P.villageView(op, b.villageId)), wa: WA_NUMBER, waJoin: process.env.WHATSAPP_JOIN || null });   // for sharing: Saathi's WhatsApp number, and the message a new phone sends first on Twilio's sandbox
      case 'app': { const app = await P.getApp(op, b.id); return sendJson(res, { app: P.publicApp(app), chat: await P.chatFor(op, b.id), banks: await P.banksFor(await P.getVillage(app.villageId), op, app) }); }
      case 'app-send': return sendJson(res, { app: P.publicApp(await P.sendToBank(op, b.id, b)) });
      case 'loan-terms': return sendJson(res, { app: P.publicApp(await P.saveTerms(op, b.id, b)) });
      case 'loan-paid': return sendJson(res, { app: P.publicApp(await P.recordPayment(op, b.id, b)) });
      case 'loan-undo': return sendJson(res, { app: P.publicApp(await P.undoPayment(op, b.id, b.pay)) });
      case 'app-ask': return sendJson(res, { app: P.publicApp(b.reply === undefined ? await P.tellAsk(op, b.id, b.ask) : await P.answerAsk(op, b.id, b.ask, b.reply)) });
      case 'app-pdf': return sendJson(res, await P.pdfPart(op, b.id, b.part));
      case 'app-add': return sendJson(res, { app: await P.addApp(op, b) });
      case 'app-track': {
        if (limited(req, 'track', 120)) return sendError(res, 429, 'Too many tries from this device. Please wait.');
        return sendJson(res, await P.trackFromQr(op, b));
      }
      case 'app-stage': return sendJson(res, { app: P.publicApp(await P.setStage(op, b.id, b.stage, b)) });
      case 'app-update': return sendJson(res, { app: P.publicApp(await P.updateApp(op, b.id, b)) });
      case 'app-delete': await P.deleteApp(op, b.id); return sendJson(res, { ok: true });
      default: return sendError(res, 400, 'Unknown action.');
    }
  } catch (e) {
    if (e instanceof P.PortalError || e instanceof C.SchemeError) return sendError(res, e.status, e.message);
    console.error('portal', e);
    return sendError(res, 500, 'Something went wrong on the server. Please try again.');
  }
}
const WA_NUMBER = (process.env.WHATSAPP_NUMBER || FROM).replace(/\D/g, '');
async function villagesOf(op) {
  return (await Promise.all((op.villages || []).map(async id => P.ensureCode(await P.getVillage(id))))).filter(Boolean);
}
