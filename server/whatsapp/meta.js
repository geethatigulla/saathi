// WhatsApp Cloud API (Meta's official API). Sends the bot's messages and downloads voice notes.
// Needs: WHATSAPP_TOKEN, WHATSAPP_PHONE_ID. Optional: WHATSAPP_APP_SECRET (checks that webhooks really come from Meta),
// WHATSAPP_API_VERSION (Graph API version, default below).
import { createHmac, timingSafeEqual } from 'node:crypto';

const TOKEN = process.env.WHATSAPP_TOKEN || '';
const PHONE_ID = process.env.WHATSAPP_PHONE_ID || '';
const SECRET = process.env.WHATSAPP_APP_SECRET || '';
const VER = process.env.WHATSAPP_API_VERSION || 'v23.0';
const BASE = `https://graph.facebook.com/${VER}`;
export const WA_READY = !!(TOKEN && PHONE_ID);

const cut = (s, n) => { const a = [...String(s || '')]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };

async function graph(path, init) {
  const r = await fetch(BASE + path, { ...init, headers: { Authorization: `Bearer ${TOKEN}`, ...(init.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`WhatsApp ${r.status}: ${j.error?.message || ''}`), { status: r.status });
  return j;
}
const post = (path, body) => graph(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** True if the webhook body is signed with our app secret. Without a secret set, signatures are not checked. */
export function signatureOk(rawBody, header) {
  if (!SECRET) return true;
  const want = 'sha256=' + createHmac('sha256', SECRET).update(rawBody).digest('hex');
  const got = String(header || '');
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

async function uploadPng(buf) {
  const fd = new FormData();
  fd.append('messaging_product', 'whatsapp'); fd.append('type', 'image/png');
  fd.append('file', new Blob([buf], { type: 'image/png' }), 'qr.png');
  return (await graph(`/${PHONE_ID}/media`, { method: 'POST', body: fd })).id;
}

/** Sends one bot message. Kinds: text, buttons (max 3), list (max 10 rows), link (a button that opens a URL), image (PNG Buffer). */
export async function send(to, m) {
  const base = { messaging_product: 'whatsapp', recipient_type: 'individual', to };
  if (m.kind === 'text') return post(`/${PHONE_ID}/messages`, { ...base, type: 'text', text: { body: cut(m.text, 4096), preview_url: !!m.preview } });
  if (m.kind === 'buttons') return post(`/${PHONE_ID}/messages`, { ...base, type: 'interactive', interactive: { type: 'button', body: { text: cut(m.text, 1024) }, action: { buttons: m.buttons.slice(0, 3).map(b => ({ type: 'reply', reply: { id: b.id, title: cut(b.title, 20) } })) } } });
  if (m.kind === 'list' && m.rows.length > 10) return post(`/${PHONE_ID}/messages`, { ...base, type: 'text', text: { body: cut(`${m.text}\n\n${m.rows.map((r, i) => `*${i + 1}.* ${r.title}`).join('\n')}`, 4096) } });   // WhatsApp lists hold 10 rows: longer ones are numbered
  if (m.kind === 'list') return post(`/${PHONE_ID}/messages`, { ...base, type: 'interactive', interactive: { type: 'list', body: { text: cut(m.text, 1024) }, action: { button: cut(m.button, 20), sections: [{ title: cut(m.button, 24), rows: m.rows.slice(0, 10).map(r => ({ id: r.id, title: cut(r.title, 24), ...(r.description ? { description: cut(r.description, 72) } : {}) })) }] } } });
  if (m.kind === 'link') return post(`/${PHONE_ID}/messages`, { ...base, type: 'interactive', interactive: { type: 'cta_url', body: { text: cut(m.text, 1024) }, action: { name: 'cta_url', parameters: { display_text: cut(m.label, 20), url: m.url } } } });
  if (m.kind === 'image') { const id = await uploadPng(m.png); return post(`/${PHONE_ID}/messages`, { ...base, type: 'image', image: { id, caption: cut(m.caption || '', 1024) } }); }
  throw new Error('Unknown message kind ' + m.kind);
}

/** Downloads a voice note or other media by its WhatsApp media id. */
export async function download(mediaId) {
  const meta = await graph(`/${mediaId}`, { method: 'GET' });
  const r = await fetch(meta.url, { headers: { Authorization: `Bearer ${TOKEN}` } });
  if (!r.ok) throw new Error('Media download failed ' + r.status);
  return { buf: Buffer.from(await r.arrayBuffer()), mime: meta.mime_type || 'audio/ogg' };
}
/** Marks a message as read (blue ticks). Harmless if it fails. */
export function markRead(messageId) { return post(`/${PHONE_ID}/messages`, { messaging_product: 'whatsapp', status: 'read', message_id: messageId }).catch(() => {}); }
