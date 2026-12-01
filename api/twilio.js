// WhatsApp through Twilio's sandbox (or a Twilio WhatsApp sender). Set the sandbox's "When a message comes in" URL to
// https://<your site>/api/twilio (method POST). Replies go back as TwiML in the same request.
import * as channel from '../lib/channel.js';
import * as bot from '../lib/bot.js';
import * as tw from '../lib/twilio.js';
import { transcribe, HAS_KEY, MOCK } from '../lib/ai.js';
import * as store from '../lib/store.js';

async function rawBody(req) {
  if (typeof req.rawBody === 'string') return req.rawBody;
  const chunks = []; for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}
function reply(res, parts) { res.statusCode = 200; res.setHeader('Content-Type', 'text/xml'); res.end(tw.twiml(parts)); }

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
  const params = Object.fromEntries(new URLSearchParams(await rawBody(req)));
  const base = channel.publicUrl(req);
  if (!tw.signatureOk(`${base}/api/twilio`, params, req.headers['x-twilio-signature'])) { res.statusCode = 401; return res.end('Bad signature'); }
  const phone = String(params.From || '');
  if (!phone.startsWith('whatsapp:')) return reply(res, []);
  if (params.MessageSid) { // Twilio may retry: handle each message once
    const seen = `saathi:twsid:${params.MessageSid}`;
    if (await store.get(seen)) return reply(res, []);
    await store.set(seen, '1', 24 * 3600);
  }
  const key = channel.twKey(phone);
  const ctx = { baseUrl: base };
  let input;
  const media = Number(params.NumMedia || 0) > 0 ? { url: params.MediaUrl0, type: String(params.MediaContentType0 || '') } : null;
  try {
    if (media && media.type.startsWith('audio/')) {
      const st = (await channel.loadState(key)) || bot.newState(key, phone);
      try {
        if (MOCK || !HAS_KEY) throw new Error('no speech-to-text');
        const { buf, mime } = await tw.download(media.url); // held in memory only
        input = { kind: 'text', text: await transcribe(buf, mime, st.lang) };
      } catch (e) { console.warn('Voice note not understood:', e.message); return reply(res, bot.VOICE_FAIL(st).map(m => tw.render(m, st.lang))); }
    } else if (media) input = { kind: 'image' }; // document photos sent here are not downloaded or kept
    else input = { kind: 'text', text: String(params.Body || '') };

    const out = await channel.receive(key, phone, input, ctx, { deliverNow: false });
    const st = (await channel.loadState(key)) || { lang: 'en' };
    const parts = [];
    for (const m of out) {
      if (m.kind === 'image' && m.link) m.mediaUrl = await channel.qrMediaUrl(m.link, base);
      parts.push(tw.render(m, st.lang));
    }
    return reply(res, parts);
  } catch (e) {
    console.error('Twilio webhook error:', e);
    return reply(res, [{ body: 'Sorry, something went wrong. Please send your message again.' }]);
  }
}
