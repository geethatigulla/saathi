// Local WhatsApp simulator: the same bot as the real WhatsApp number, in a browser page (/wa-sim.html).
//   {action:'send', sid, input} -> {messages}     input: {kind:'text', text} | {kind:'choice', id, text}
//   {action:'poll', sid}        -> {messages}     (notices sent outside a turn: documents received, QR opened)
import * as channel from '../lib/channel.js';
import { sendError, sendJson, body } from '../lib/ai.js';

const SID = /^[a-z0-9-]{16,64}$/i;
const hits = new Map();
function limited(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim();
  const now = Date.now(); const h = hits.get(ip) || { n: 0, reset: now + 3600_000 };
  if (now > h.reset) { h.n = 0; h.reset = now + 3600_000; }
  h.n++; hits.set(ip, h); if (hits.size > 5000) hits.clear();
  return h.n > 3000;
}
const view = m => (m.kind === 'image' && m.png ? { kind: 'image', caption: m.caption, src: 'data:image/png;base64,' + m.png.toString('base64') } : m);

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendError(res, 405, 'Use POST.');
  if (limited(req)) return sendError(res, 429, 'Too many requests. Please wait a few minutes.');
  const b = body(req);
  if (!SID.test(String(b.sid || ''))) return sendError(res, 400, 'Missing or invalid session id.');
  const key = 'sim:' + b.sid;
  try {
    if (b.action === 'poll') return sendJson(res, { messages: await channel.drainOutbox(key) });
    if (b.action === 'send') {
      const i = b.input || {};
      const input = i.kind === 'choice' ? { kind: 'choice', id: String(i.id || '').slice(0, 60), text: String(i.text || '').slice(0, 60) } : { kind: 'text', text: String(i.text || '').slice(0, 500) };
      const out = await channel.receive(key, null, input, { baseUrl: channel.publicUrl(req) }, { deliverNow: false });
      return sendJson(res, { messages: out.map(view) });
    }
    return sendError(res, 400, 'Unknown action.');
  } catch (e) { console.error(e); return sendError(res, 502, 'Something went wrong. Try again.'); }
}
