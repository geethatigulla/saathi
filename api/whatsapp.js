// WhatsApp webhook (Meta WhatsApp Cloud API).
//   GET  /api/whatsapp  -> Meta's one-time check (hub.verify_token must equal WHATSAPP_VERIFY_TOKEN)
//   POST /api/whatsapp  -> incoming messages; the bot replies through the Cloud API
// Document photos sent here are not downloaded or kept: the owner is asked to use the safe photo link instead.
import * as channel from '../server/bot/channel.js';
import * as bot from '../server/bot/bot.js';
import { signatureOk, download, markRead, WA_READY } from '../server/whatsapp/meta.js';
import { transcribe, CAN_HEAR, MOCK } from '../server/ai/transcribe.js';
import * as store from '../server/core/store.js';

async function rawBody(req) {
  if (typeof req.rawBody === 'string') return req.rawBody;
  const chunks = []; for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}
const end = (res, status, text = '') => { res.statusCode = status; res.setHeader('Content-Type', 'text/plain'); res.end(text); };

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const q = new URL(req.url, 'http://x').searchParams;
    if (q.get('hub.mode') === 'subscribe' && q.get('hub.verify_token') && q.get('hub.verify_token') === process.env.WHATSAPP_VERIFY_TOKEN) return end(res, 200, q.get('hub.challenge') || '');
    return end(res, 403, 'Forbidden');
  }
  if (req.method !== 'POST') return end(res, 405);
  const raw = await rawBody(req);
  if (!signatureOk(raw, req.headers['x-hub-signature-256'])) return end(res, 401, 'Bad signature');
  let body; try { body = JSON.parse(raw || '{}'); } catch { return end(res, 400); }
  if (!WA_READY) { console.warn('WhatsApp message received but WHATSAPP_TOKEN / WHATSAPP_PHONE_ID are not set.'); return end(res, 200); }
  const ctx = { baseUrl: channel.publicUrl(req) };
  try {
    for (const entry of body.entry || []) for (const ch of entry.changes || []) {
      for (const m of ch.value?.messages || []) {
        // Meta may deliver the same message more than once: handle each id once.
        const seen = `saathi:wamid:${m.id}`;
        if (await store.get(seen)) continue;
        await store.set(seen, '1', 24 * 3600);
        markRead(m.id);
        const phone = m.from, key = channel.waKey(phone);
        let input;
        if (m.type === 'text') input = { kind: 'text', text: m.text?.body || '' };
        else if (m.type === 'interactive') { const r = m.interactive?.button_reply || m.interactive?.list_reply || {}; input = { kind: 'choice', id: r.id, text: r.title }; }
        else if (m.type === 'button') input = { kind: 'text', text: m.button?.text || '' };
        else if (m.type === 'image' || m.type === 'document' || m.type === 'sticker' || m.type === 'video') input = { kind: 'image' };
        else if (m.type === 'audio') {
          const st = (await channel.loadState(key)) || bot.newState(key, phone);
          try {
            if (MOCK || !CAN_HEAR) throw new Error('no speech-to-text');
            const { buf, mime } = await download(m.audio.id); // the voice note is held in memory only, never stored
            const heard = await transcribe(buf, mime, st.lang); if (!heard) throw new Error('nothing heard');
            input = { kind: 'text', text: heard };
          } catch (e) { console.warn('Voice note not understood:', e.message); await channel.deliver(key, { ...st, phone }, bot.VOICE_FAIL(st)); continue; }
        } else continue;
        await channel.receive(key, phone, input, ctx);
      }
    }
  } catch (e) { console.error('WhatsApp webhook error:', e); }
  return end(res, 200); // always 200, or Meta keeps retrying
}
