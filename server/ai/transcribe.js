// Turning a WhatsApp voice note into text. (AI also answers extra questions: answer.js. It decides nothing.) Works with OpenAI or Google Gemini.
// Keys live only on the server and never reach the browser.
//   AI_PROVIDER = openai | gemini   (which to try first; the other is the backup when it has a key)
const KEYS = { openai: process.env.OPENAI_API_KEY || '', gemini: process.env.GEMINI_API_KEY || '' };
export const MOCK = process.env.MOCK_AI === '1';
const chosen = (process.env.AI_PROVIDER || '').trim().toLowerCase();
/** Providers to try, in order: the chosen one, then the other if it has a key. */
const ORDER = Object.keys(KEYS).sort((a, b) => (b === chosen) - (a === chosen)).filter(pv => KEYS[pv]);
export const CAN_HEAR = ORDER.length > 0;
const MODELS = { openai: process.env.OPENAI_STT_MODEL || 'gpt-4o-transcribe', gemini: process.env.GEMINI_FAST_MODEL || 'gemini-3.5-flash-lite' };
const LANG_NAME = { kn: 'Kannada', hi: 'Hindi', te: 'Telugu', en: 'English' };

/** Without a hint in the owner's script, OpenAI often writes Kannada or Telugu in another script, and the amount is lost. */
const HINT = {
  en: 'A small business owner in India answers about a loan, in English.', hi: 'एक छोटे दुकानदार का जवाब, हिन्दी में: हज़ार, लाख, रुपये, लोन, कारोबार।',
  kn: 'ಒಬ್ಬ ಸಣ್ಣ ವ್ಯಾಪಾರಿಯ ಉತ್ತರ, ಕನ್ನಡದಲ್ಲಿ: ಸಾವಿರ, ಲಕ್ಷ, ರೂಪಾಯಿ, ಸಾಲ, ವ್ಯಾಪಾರ.', te: 'ఒక చిన్న వ్యాపారి జవాబు, తెలుగులో: వేలు, లక్ష, రూపాయలు, లోన్, వ్యాపారం.'
};
/** On a silent or unclear note the model may just repeat the hint. That is not the owner's answer. */
export function isHint(text, language) {
  const words = t => String(t || '').normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [], said = words(text);
  return said.length >= 3 && ` ${words(HINT[language]).join(' ')} `.includes(` ${said.join(' ')} `);
}

/* ---------- retries ----------
   A short rate limit (per minute) is retried after the wait the provider asks for, within the function's time limit.
   A daily limit or an out-of-credit error is returned at once. */
async function withRetry(doFetch, classify) {
  const started = Date.now();
  for (let attempt = 0; ; attempt++) {
    const r = await doFetch();
    if (r.ok) return r;
    let j = {}; try { j = await r.json(); } catch { /* ignore */ }
    const info = classify(r, j);
    if (r.status === 429 && !info.quota && !info.daily && attempt < 3) {
      // Per-minute limits refill gradually: wait at least 4 s, longer on each retry.
      const waitMs = Math.min(12000, Math.max(info.retryMs || 0, 4000 * (attempt + 1)) + 400);
      if (Date.now() - started + waitMs < 26000) { await new Promise(res => setTimeout(res, waitMs)); continue; }
    }
    throw Object.assign(new Error(info.message || `AI error ${r.status}`), { status: r.status });
  }
}

/* ---------- OpenAI ---------- */
/** An account with no credit left also answers 429, but waiting does not help. OpenAI has used several codes for it. */
export function outOfCredit(err) {
  return /insufficient_quota|credit_balance|billing/i.test(`${err?.type || ''} ${err?.code || ''}`) || /no credits remaining|exceeded your current quota|credit balance/i.test(err?.message || '');
}
async function withOpenAI(buffer, mime, language) {
  const ext = mime.includes('mp4') ? 'mp4' : mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : mime.includes('mpeg') ? 'mp3' : 'webm';
  const fd = new FormData();
  fd.append('file', new Blob([buffer], { type: mime }), `voice.${ext}`); fd.append('model', MODELS.openai); if (language) fd.append('language', language);
  if (HINT[language]) fd.append('prompt', HINT[language]);
  const r = await withRetry(
    () => fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${KEYS.openai}` }, body: fd }),
    (r, j) => {
      const detail = j.error?.message || '';
      const m = detail.match(/try again in ([\d.]+)\s*(ms|s)\b/i);
      return { message: `OpenAI ${r.status}: ${detail}`, quota: outOfCredit(j.error), daily: /requests per day|\(RPD\)|tokens per day/i.test(detail),
        retryMs: m ? Number(m[1]) * (m[2].toLowerCase() === 'ms' ? 1 : 1000) : Number(r.headers.get('retry-after')) * 1000 || 0 };
    });
  const text = ((await r.json()).text || '').trim();
  return isHint(text, language) ? '' : text;
}

/* ---------- Gemini ---------- */
async function withGemini(buffer, mime, language) {
  const lang = LANG_NAME[language] || 'the spoken language';
  const payload = { contents: [{ role: 'user', parts: [{ inlineData: { mimeType: mime, data: buffer.toString('base64') } }, { text: `Transcribe this voice note exactly as spoken, in ${lang} script. Reply with only the transcript, nothing else.` }] }], generationConfig: { temperature: 0, maxOutputTokens: 600 } };
  const r = await withRetry(
    () => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODELS.gemini)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEYS.gemini }, body: JSON.stringify(payload) }),
    (r, j) => {
      const detail = j.error?.message || ''; const raw = JSON.stringify(j.error?.details || []);
      const retry = (raw.match(/"retryDelay":"([\d.]+)s"/) || [])[1];
      return { message: `Gemini ${r.status}: ${detail}`, daily: /PerDay/i.test(raw + detail), retryMs: retry ? Number(retry) * 1000 : 0 };
    });
  const j = await r.json(), c = j.candidates?.[0];
  if (!c) throw Object.assign(new Error('Gemini returned no answer' + (j.promptFeedback?.blockReason ? ` (${j.promptFeedback.blockReason})` : '')), { status: 502 });
  return (c.content?.parts || []).map(p => p.text || '').join('').trim();
}

/** Voice note -> text. If one provider fails for any reason (limit, credit, bad key, outage), the other is tried. */
export async function transcribe(buffer, mime, language) {
  let err;
  for (const pv of ORDER) {
    try { return await (pv === 'gemini' ? withGemini : withOpenAI)(buffer, mime, language); }
    catch (e) { err ??= e; console.warn(`AI provider ${pv} failed: ${e.message}`); }
  }
  throw err || Object.assign(new Error('No speech-to-text key'), { status: 503 });
}
