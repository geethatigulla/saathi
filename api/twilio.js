// WhatsApp through Twilio's sandbox (or a Twilio WhatsApp sender). Set the sandbox's "When a message comes in" URL to
// https://<your site>/api/twilio (method POST). Replies go back as TwiML in the same request.
import * as channel from '../server/bot/channel.js';
import * as bot from '../server/bot/bot.js';
import * as tw from '../server/whatsapp/twilio.js';
import { transcribe, CAN_HEAR, MOCK } from '../server/ai/transcribe.js';
import * as store from '../server/core/store.js';

async function rawBody(req) {
  if (typeof req.rawBody === 'string') return req.rawBody;
  const chunks = []; for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}
const SLOW = 'Sorry, that took too long. Please send your last message again. / ಕ್ಷಮಿಸಿ, ತಡವಾಯಿತು. ದಯವಿಟ್ಟು ಮತ್ತೆ ಕಳಿಸಿ. / माफ़ कीजिए, देर हो गई। कृपया फिर से भेजें। / క్షమించండి, ఆలస్యమైంది. దయచేసి మళ్లీ పంపండి.';
function reply(res, parts) { res.statusCode = 200; res.setHeader('Content-Type', 'text/xml'); res.end(tw.twiml(parts)); }

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
  const params = Object.fromEntries(new URLSearchParams(await rawBody(req)));
  const base = channel.publicUrl(req);
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  const path = req.url || '/api/twilio';
  const urls = [...new Set([`${base}/api/twilio`, `${base}/api/twilio/`, `https://${host}${path}`, `https://${host}/api/twilio`,
    process.env.PUBLIC_URL ? `${process.env.PUBLIC_URL.replace(/\/$/, '')}/api/twilio` : null].filter(Boolean))];
  if (!tw.signatureOk(urls, params, req.headers['x-twilio-signature'])) {
    console.warn('Twilio signature did not match', JSON.stringify({ tried: urls, hasHeader: !!req.headers['x-twilio-signature'], token: tw.tokenInfo(), fields: Object.keys(params).length }));
    res.statusCode = 401; return res.end('Bad signature');
  }
  const phone = String(params.From || '');
  if (!phone.startsWith('whatsapp:')) return reply(res, []);
  if (params.MessageSid && !(await store.setNX(`saathi:twsid:${params.MessageSid}`, '1', 24 * 3600))) return reply(res, []); // each message once, even if Twilio retries
  const key = channel.twKey(phone);
  const ctx = { baseUrl: base };
  let input;
  // Twilio waits about 15 seconds for an answer; reply within 12 even if something is slow.
  const started = Date.now();
  const within = (ms, work) => { let timer; return Promise.race([work, new Promise(r => { timer = setTimeout(() => r(null), ms); })]).finally(() => clearTimeout(timer)); };
  const media = Number(params.NumMedia || 0) > 0 ? { url: params.MediaUrl0, type: String(params.MediaContentType0 || '') } : null;
  try {
    if (media && media.type.startsWith('audio/')) {
      const st = (await channel.loadState(key)) || bot.newState(key, phone);
      try {
        if (MOCK || !CAN_HEAR) throw new Error('no speech-to-text');
        const heard = await within(8000, tw.download(media.url).then(({ buf, mime }) => transcribe(buf, mime, st.lang))); // held in memory only
        if (!heard) throw new Error(heard === null ? 'took too long' : 'nothing heard');
        input = { kind: 'text', text: heard };
      } catch (e) { console.warn('Voice note not understood:', e.message); return reply(res, bot.VOICE_FAIL(st).map(m => tw.render(m, st.lang))); }
    } else if (media) input = { kind: 'image' }; // document photos sent here are not downloaded or kept
    else input = { kind: 'text', text: String(params.Body || '') };

    const out = await within(12000 - (Date.now() - started), channel.receive(key, phone, input, { ...ctx, until: started + 10500 }, { deliverNow: false }));
    if (!out) { console.warn('Twilio turn took too long'); return reply(res, [{ body: SLOW }]); }
    const parts = [];
    for (const m of out) {
      if (m.kind === 'image' && m.link) m.mediaUrl = await channel.qrMediaUrl(m.link, base, m.card);
      parts.push(tw.render(m, out.lang || 'en'));
    }
    const merged = tw.combine(parts);
    console.log(`twilio turn: ${Date.now() - started} ms, ${out.length} parts -> ${merged.length} message(s)`);
    return reply(res, merged);
  } catch (e) {
    console.error('Twilio webhook error:', e);
    return reply(res, [{ body: 'Sorry, something went wrong. Please send your message again.' }]);
  }
}
