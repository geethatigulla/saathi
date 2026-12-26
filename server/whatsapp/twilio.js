// WhatsApp through Twilio (an official Meta partner). Works with Twilio's free WhatsApp sandbox: no Meta developer
// account and no business number needed. Twilio's WhatsApp sandbox has no tap buttons, so options are sent as a
// numbered list and the owner replies with the number.
// Env: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN (checks that webhooks really come from Twilio, and sends notices),
//      TWILIO_WHATSAPP_FROM (default: Twilio's sandbox number).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { REPLY_NUMBER } from '../bot/bot.js';

const SID = (process.env.TWILIO_ACCOUNT_SID || '').trim();
const TOKEN = (process.env.TWILIO_AUTH_TOKEN || '').trim(); // a pasted value can carry a stray space or line break
export const FROM = process.env.TWILIO_WHATSAPP_FROM || 'whatsapp:+14155238886';
export const TW_REST = !!(SID && TOKEN);

/** Twilio's request signature: HMAC-SHA1 of the full URL plus the sorted POST fields. Skipped if no auth token is set. */
export function signatureOk(urls, params, header) {
  if (!TOKEN) return true;
  const got = String(header || '');
  if (!got) return false;
  const tail = Object.keys(params).sort().map(k => k + params[k]).join('');
  // Twilio signs the exact address saved in its console, so accept the usual spellings of ours (with or without a
  // trailing slash, the request's own address, or PUBLIC_URL).
  for (const url of [].concat(urls)) {
    const want = createHmac('sha1', TOKEN).update(url + tail).digest('base64');
    if (got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want))) return true;
  }
  return false;
}
export const tokenInfo = () => ({ set: !!TOKEN, length: TOKEN.length, sid: SID ? SID.slice(0, 2) + '…' + SID.length : 'unset' });

/** One bot message -> {body, media?} for a text-only WhatsApp channel. Returns the option ids offered, in order. */
export function render(m, lang = 'en') {
  const tr = o => o[lang] || o.en;
  if (m.kind === 'text') return { body: m.text, ids: [] };
  if (m.kind === 'buttons' || m.kind === 'list') {
    const opts = m.kind === 'buttons' ? m.buttons : m.rows;
    return { body: `${m.text}\n\n${opts.map((o, i) => `*${i + 1}.* ${o.title}`).join('\n')}${opts.length > 1 ? `\n\n_${tr(REPLY_NUMBER)}_` : ''}`, ids: opts.map(o => o.id) };
  }
  if (m.kind === 'link') return { body: `${m.text}
${m.url}`, ids: [] };
  if (m.kind === 'image') return { body: m.caption || '', media: m.mediaUrl, ids: [] };
  return { body: '', ids: [] };
}

/** Joins a turn's messages into as few WhatsApp messages as possible (one, usually). Fewer messages arrive faster,
 *  in order, and stay inside the sandbox's sending limits. An image starts a new message (its text becomes the caption). */
/** WhatsApp through Twilio refuses a text over 1600 characters, and then nothing arrives: a longer one goes as several, cut at a line. */
function split(p, max) {
  if (!p.body || p.body.length <= max) return [p];
  const out = []; let rest = p.body;
  while (rest.length > max) { const cut = Math.max(rest.lastIndexOf('\n\n', max), 0) || Math.max(rest.lastIndexOf('\n', max), 0) || Math.max(rest.lastIndexOf(' ', max), 0) || max; out.push({ body: rest.slice(0, cut).trimEnd() }); rest = rest.slice(cut).trimStart(); }
  out.push({ body: rest }); out[0].media = p.media; return out;
}
export function combine(parts, max = 1500) {
  const out = [];
  for (const p of parts.flatMap(p => split(p, max))) {
    if (!p.body && !p.media) continue;
    const last = out[out.length - 1];
    if (last && !p.media && (last.body + '\n\n' + p.body).length <= max) last.body = last.body ? `${last.body}\n\n${p.body}` : p.body;
    else out.push({ body: p.body, media: p.media });
  }
  return out;
}
const x = s => String(s).replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
/** Reply to a webhook with TwiML: several messages, in order. */
export function twiml(parts) {
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${parts.map(p => `<Message><Body>${x(p.body)}</Body>${p.media ? `<Media>${x(p.media)}</Media>` : ''}</Message>`).join('')}</Response>`;
}

/** Sends a message outside a webhook reply (for example "your file was opened"). Needs TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN. */
export async function sendRest(to, part) {
  if (!TW_REST) throw new Error('Twilio credentials are not set');
  const form = new URLSearchParams({ From: FROM, To: to, Body: part.body });
  if (part.media) form.append('MediaUrl', part.media);
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${SID}/Messages.json`, {
    method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(`${SID}:${TOKEN}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: form
  });
  if (!r.ok) throw new Error('Twilio send failed ' + r.status);
}
/** Downloads a voice note Twilio received (held in memory only). */
export async function download(url) {
  const r = await fetch(url, { headers: TW_REST ? { Authorization: 'Basic ' + Buffer.from(`${SID}:${TOKEN}`).toString('base64') } : {} });
  if (!r.ok) throw new Error('Media download failed ' + r.status);
  return { buf: Buffer.from(await r.arrayBuffer()), mime: r.headers.get('content-type') || 'audio/ogg' };
}
