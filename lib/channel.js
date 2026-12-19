// Connects the bot to its channels: real WhatsApp (key "wa:<hash of phone>") and the local simulator (key "sim:<random>").
// Each owner's conversation state is stored for 30 days; "delete" removes it.
import * as store from './store.js';
import * as bot from './bot.js';
import * as wa from './wa.js';
import * as tw from './twilio.js';
import { syncLive, dropLive, ownerApplied } from './portal.js';
import { randomUUID } from 'node:crypto';

const STATE_TTL = 30 * 24 * 3600, TOKEN_TTL = 24 * 3600;
const kB = key => `saathi:bot:${key}`, kOut = key => `saathi:out:${key}`, kDT = t => `saathi:dt:${t}`, kAT = t => `saathi:at:${t}`, kChat = key => `saathi:chat:${key}`;
export { twKey, waKey } from './keys.js';

export async function loadState(key) { const raw = await store.get(kB(key)); return raw ? JSON.parse(raw) : null; }
export async function saveState(key, st) {
  if (!st) { await store.del(kB(key)); return; }
  if (st.village) { try { await syncLive(key, st, bot.liveDetails(st)); } catch (e) { console.error('Village dashboard update failed:', e.message); } }
  await store.set(kB(key), JSON.stringify(st), STATE_TTL);
  if (st.docToken && st.step === 'docs') await store.set(kDT(st.docToken), key, TOKEN_TTL);
  if (st.applyToken) await store.set(kAT(st.applyToken), key, STATE_TTL);
}
export async function keyForDocToken(token) { return /^[a-f0-9]{40}$/.test(token) ? store.get(kDT(token)) : null; }

/** The owner's Apply link -> { key, st }, or null once it has ended (7 days, "stop", "delete", a new application). */
export async function applyFor(token) {
  const key = /^[a-f0-9]{40}$/.test(token) ? await store.get(kAT(token)) : null, st = key && await loadState(key);
  return bot.applyOpen(st, token) ? { key, st } : null;
}
/** The owner applied on the official site and saved their number: their chat, and the village dashboard, show it. */
export function applied(key, token, input) {
  return withOwnerLock(key, async () => {
    const st = await loadState(key); if (!bot.applyOpen(st, token)) return { error: 'gone' };
    const r = bot.applyDone(st, input); if (r.error) return r;
    await ownerApplied(key, st.appId, st.applied);   // first: the village record decides whether it can still change
    await saveState(key, st);
    await logOut(key, r.out);
    if (canPush(key)) await deliver(key, st, r.out);
    return { applied: st.applied };
  });
}

/* ---------- the conversation itself, for the village Saathi the applicant joined (30 days; "delete" removes it) ----------
   The QR PIN and the private document link are left out. */
export const chatLine = m => ({ who: 'saathi', at: new Date().toISOString(), text: String(m.text || m.caption || '').replace(/PIN: [\d ]+/g, 'PIN: ••••'), ...(m.kind === 'image' ? { qr: true } : {}), ...(m.buttons || m.rows ? { options: (m.buttons || m.rows).map(o => o.title) } : {}) });
export async function logChat(key, rows) { if (rows.length) await store.push(kChat(key), JSON.stringify(rows), STATE_TTL).catch(e => console.error('Chat log failed:', e.message)); }
export const logOut = (key, msgs) => logChat(key, msgs.map(chatLine));
export async function setChat(key, rows) { await store.del(kChat(key)); await logChat(key, rows); }
export async function chatOf(key) { return (await store.list(kChat(key))).flatMap(s => { try { return JSON.parse(s); } catch { return []; } }); }

/** Sends bot messages to the owner on their channel. */
export async function deliver(key, st, msgs) {
  if (key.startsWith('wa:')) {
    for (const m of msgs) { try { await wa.send(st.phone, m); } catch (e) { console.error('WhatsApp send failed:', e.message); } }
    return;
  }
  if (key.startsWith('tw:')) {
    for (const part of tw.combine(msgs.map(m => tw.render(m, st.lang)))) { try { await tw.sendRest(st.phone, part); } catch (e) { console.error('Twilio send failed:', e.message); } }
    return;
  }
  for (const m of msgs) await store.push(kOut(key), JSON.stringify(m.kind === 'image' ? { ...m, png: undefined, src: 'data:image/png;base64,' + m.png.toString('base64') } : m), 3600);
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
async function withOwnerLock(key, fn) {
  const lock = `saathi:lock:${key}`;
  for (let i = 0; i < 40; i++) { // up to about 6 seconds
    if (await store.setNX(lock, '1', 15)) { try { return await fn(); } finally { await store.del(lock).catch(() => {}); } }
    await new Promise(r => setTimeout(r, 150));
  }
  return fn(); // the lock expired or is stuck: carry on rather than leave the owner without a reply
}
/** One incoming message -> bot reply. Returns the reply messages (already delivered for WhatsApp). */
export function receive(key, phone, input, ctx, opts = {}) { return withOwnerLock(key, () => receiveNow(key, phone, input, ctx, opts)); }
async function receiveNow(key, phone, input, ctx, { deliverNow = true } = {}) {
  const st = (await loadState(key)) || bot.newState(key, phone);
  if (phone) st.phone = phone;
  // On text-only channels options are numbered: "2" means the second option offered last time.
  const n = input.kind === 'text' ? Number(String(input.text).trim()) : NaN;
  if (Number.isInteger(n) && n >= 1 && st.lastOpts?.[n - 1]) input = { kind: 'choice', id: st.lastOpts[n - 1], text: String(n) };
  const said = input.kind === 'image' ? '📷 Photo' : input.kind === 'choice' ? st.lastTitles?.[input.id] || input.text : input.text;
  const heardAt = new Date().toISOString(), hadApp = st.appId;
  const { state, out } = await bot.handle(st, input, ctx);
  if (state) { const withOpts = [...out].reverse().find(m => m.kind === 'buttons' || m.kind === 'list'); state.lastOpts = withOpts ? (withOpts.buttons || withOpts.rows).map(o => o.id) : []; state.lastTitles = withOpts ? Object.fromEntries((withOpts.buttons || withOpts.rows).map(o => [o.id, o.title])) : {}; }
  if (state) await logChat(key, [{ who: 'applicant', at: heardAt, text: String(said || '').slice(0, 500) }, ...out.map(chatLine)]);
  else { await store.del(kChat(key)); if (hadApp) await dropLive(hadApp); }  // "delete my data"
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
