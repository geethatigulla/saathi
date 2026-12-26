// Connects the bot to its channels: real WhatsApp (key "wa:<hash of phone>") and the local simulator (key "sim:<random>").
// Each owner's conversation state is stored for 30 days; "delete" removes it.
import * as store from '../core/store.js';
import * as bot from './bot.js';
import * as wa from '../whatsapp/meta.js';
import * as tw from '../whatsapp/twilio.js';
import { syncLive, dropLive, dropAll, takeMissed } from '../portal/portal.js';
import { randomUUID } from 'node:crypto';

const STATE_TTL = 30 * 24 * 3600, TOKEN_TTL = 24 * 3600;
const kB = key => `saathi:bot:${key}`, kOut = key => `saathi:out:${key}`, kDT = t => `saathi:dt:${t}`, kChat = key => `saathi:chat:${key}`;
export { twKey, waKey } from '../core/keys.js';

export async function loadState(key) { const raw = await store.get(kB(key)); return raw ? JSON.parse(raw) : null; }
export async function saveState(key, st) {
  if (!st) { await store.del(kB(key)); return; }
  if (st.village) { try { await bot.useSchemes(st); await syncLive(key, st, bot.liveDetails(st)); } catch (e) { console.error('Village dashboard update failed:', e.message); } }
  await store.set(kB(key), JSON.stringify(st), STATE_TTL);
  if (st.docToken && st.step === 'docs') await store.set(kDT(st.docToken), key, TOKEN_TTL);
}
export async function keyForDocToken(token) { return /^[a-f0-9]{40}$/.test(token) ? store.get(kDT(token)) : null; }

/* ---------- the conversation itself, for the village Saathi the applicant joined (30 days; "delete" removes it) ----------
   The QR PIN, the private document link and questions about their business (GST, prices, a late buyer) are left out. */
export const chatLine = m => ({ who: 'saathi', at: new Date().toISOString(), text: String(m.text || m.caption || '').replace(/PIN: [\d ]+/g, 'PIN: ••••'), ...(m.kind === 'image' ? { qr: true } : {}), ...(m.buttons || m.rows ? { options: (m.buttons || m.rows).map(o => o.title) } : {}) });
export async function logChat(key, rows) { if (rows.length) await store.push(kChat(key), JSON.stringify(rows), STATE_TTL).catch(e => console.error('Chat log failed:', e.message)); }
export const logOut = (key, msgs) => logChat(key, msgs.map(chatLine));
export async function setChat(key, rows) { await store.del(kChat(key)); await logChat(key, rows); }
export async function chatOf(key) { return (await store.list(kChat(key))).flatMap(s => { try { return JSON.parse(s); } catch { return []; } }); }

/** When this person last wrote to Saathi (milliseconds), or 0. */
export async function lastHeard(key) { return Math.max(Date.parse((await loadState(key))?.heardAt || '') || 0, Date.parse((await chatOf(key)).findLast(m => m.who === 'applicant')?.at || '') || 0); }

/** Sends bot messages to the owner on their channel. Returns true if every one was accepted. */
export async function deliver(key, st, msgs) {
  if (key.startsWith('wa:')) {
    let ok = true;
    for (const m of msgs) { try { await wa.send(st.phone, m); } catch (e) { ok = false; console.error('WhatsApp send failed:', e.message); } }
    return ok;
  }
  if (key.startsWith('tw:')) {
    let ok = true;
    for (const part of tw.combine(msgs.map(m => tw.render(m, st.lang)))) { try { await tw.sendRest(st.phone, part); } catch (e) { ok = false; console.error('Twilio send failed:', e.message); } }
    return ok;
  }
  for (const m of msgs) await store.push(kOut(key), JSON.stringify(m.kind === 'image' ? { ...m, png: undefined, src: 'data:image/png;base64,' + m.png.toString('base64') } : m), 3600);
  return true;
}
/** A short-lived public address for the QR image (Twilio fetches images by URL). The QR itself still needs the PIN. */
export async function qrMediaUrl(link, base, card = {}) {
  const t = randomUUID().replace(/-/g, '');
  await store.set(`saathi:qrimg:${t}`, JSON.stringify({ link, name: card.name || '', scheme: card.scheme || '' }), 24 * 3600);
  return `${base}/api/qr?t=${t}`;
}
/** -> {link, name, scheme} or null */
export async function qrLinkForToken(t) {
  const v = /^[a-f0-9]{32}$/.test(t) ? await store.get(`saathi:qrimg:${t}`) : null;
  if (!v) return null;
  try { return JSON.parse(v); } catch { return { link: v }; }
}
/** Simulator: messages that arrived outside a turn (e.g. "your file was opened"). */
export async function drainOutbox(key) { return (await store.drain(kOut(key))).map(s => JSON.parse(s)); }

/** One owner at a time: if a second message arrives while the first is being handled (quick double taps),
 *  wait for the first to finish so both see the same, up-to-date conversation. */
const withOwnerLock = (key, fn) => store.withLock(`saathi:lock:${key}`, fn);
/** One incoming message -> bot reply. Returns the reply messages (already delivered for WhatsApp). */
export function receive(key, phone, input, ctx, opts = {}) { return withOwnerLock(key, () => receiveNow(key, phone, input, ctx, opts)); }
async function receiveNow(key, phone, input, ctx, { deliverNow = true } = {}) {
  const known = await loadState(key), st = known || bot.newState(key, phone);
  if (phone) st.phone = phone;
  // On text-only channels options are numbered: "2" means the second option offered last time.
  const n = input.kind === 'text' ? Number(String(input.text).trim()) : NaN;
  if (Number.isInteger(n) && n >= 1 && st.lastOpts?.[n - 1]) input = { kind: 'choice', id: st.lastOpts[n - 1], text: String(n) };
  const said = input.kind === 'image' ? '📷 Photo' : input.kind === 'choice' ? st.lastTitles?.[input.id] || input.text : input.text;
  const heardAt = new Date().toISOString(), hadApp = st.appId;
  const turn = { ...ctx, private: false };
  const { state, out, forget } = await bot.handle(st, input, turn);
  if (state) { const withOpts = [...out].reverse().find(m => m.kind === 'buttons' || m.kind === 'list'); state.lastOpts = withOpts ? (withOpts.buttons || withOpts.rows).map(o => o.id) : []; state.lastTitles = withOpts ? Object.fromEntries((withOpts.buttons || withOpts.rows).map(o => [o.id, o.title])) : {}; }
  // Updates that could not be sent before (WhatsApp allows them only for 24 hours after their last message) come first now.
  if (state) try {
    const missed = await takeMissed(key, state.phone, known ? state.lang : null);
    if (missed.length) { const first = { kind: 'text', text: [bot.missedHead(state, known), ...missed].join('\n\n') }; if (turn.private) await logOut(key, [first]); out.unshift(first); }
  } catch (e) { console.error('Waiting updates failed:', e.message); }
  if (state && turn.private) state.heardAt = heardAt;   // a question about their business: not in the chat the village Saathi reads, only when they wrote
  else if (state) await logChat(key, [{ who: 'applicant', at: heardAt, text: String(said || '').slice(0, 500) }, ...out.map(chatLine)]);
  else { await store.del(kChat(key)); if (forget) await dropAll(key); else if (hadApp) await dropLive(hadApp); }  // "delete my data", or "not now" at the consent question
  await saveState(key, state);
  if (deliverNow) await deliver(key, state || st, out);
  out.lang = (state || st).lang;
  return out;
}

/** Called by the QR page when a file is opened or locked. */
export async function notifyOwner(key, type) {
  const st = await loadState(key); if (!st) return;
  const out = bot.notice(st, type);
  await logOut(key, out);
  await deliver(key, st, out);
}
/** Called by the safe photo page when the owner finishes. */
/** Can Saathi message this owner by itself (outside a reply)? Twilio needs its keys set; Meta needs its token. */
export function canPush(key) { return key.startsWith('sim:') || (key.startsWith('tw:') && tw.TW_REST) || (key.startsWith('wa:') && wa.WA_READY); }
/** Called by the safe photo page when the owner finishes. Returns false if the owner must nudge the chat themselves. */
export async function finishDocs(key, ctx) {
  if (!canPush(key)) return false; // the owner replies "I have finished" in WhatsApp, and the chat continues from there
  return withOwnerLock(key, async () => {
    const st = await loadState(key); if (!st || st.step !== 'docs') return true;
    const out = bot.docsDone(st);
    await logOut(key, out);
    await saveState(key, st);
    await deliver(key, st, out);
    return true;
  });
}
export function publicUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  const proto = req.headers['x-forwarded-proto'] || (/^localhost|^127\./.test(host) ? 'http' : 'https');
  return `${proto}://${host}`;
}
