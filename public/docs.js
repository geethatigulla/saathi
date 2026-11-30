// Safe photo page opened from the Saathi WhatsApp chat. For each document: take a photo, cover the ID number on this
// phone (mask.js), read the covered photo (/api/read-doc), and send only the details read (/api/wa-docs).
import { maskPhoto, warmUp } from './mask.js';

const token = location.hash.slice(1);
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let lang = 'en', info = null;
const W = {
  title: { en: 'Your documents', kn: 'ನಿಮ್ಮ ದಾಖಲೆಗಳು', hi: 'आपके दस्तावेज़' },
  intro: { en: 'Take a photo of each. Your Aadhaar and account numbers are covered on this phone before anything is sent. Photos are not kept.', kn: 'ಪ್ರತಿಯೊಂದರ ಫೋಟೋ ತೆಗೆಯಿರಿ. ಕಳಿಸುವ ಮೊದಲು ನಿಮ್ಮ ಆಧಾರ್ ಮತ್ತು ಖಾತೆ ಸಂಖ್ಯೆ ಈ ಫೋನ್‌ನಲ್ಲೇ ಮುಚ್ಚುತ್ತೆ. ಫೋಟೋಗಳನ್ನು ಇಡುವುದಿಲ್ಲ.', hi: 'हर एक की फ़ोटो लें। भेजने से पहले आधार और खाता नंबर इसी फ़ोन पर ढक दिए जाते हैं। फ़ोटो रखी नहीं जातीं।' },
  photo: { en: 'Take photo', kn: 'ಫೋಟೋ ತೆಗೆಯಿರಿ', hi: 'फ़ोटो लें' },
  again: { en: 'Take again', kn: 'ಮತ್ತೆ ತೆಗೆಯಿರಿ', hi: 'फिर से लें' },
  sample: { en: 'Try with a sample instead', kn: 'ಬದಲಿಗೆ ಮಾದರಿ ಬಳಸಿ', hi: 'इसकी जगह नमूना आज़माएँ' },
  reading: { en: 'Reading…', kn: 'ಓದುತ್ತಿದ್ದೇನೆ…', hi: 'पढ़ रहे हैं…' },
  unreadable: { en: 'Could not read it clearly. Please take it again in good light.', kn: 'ಸ್ಪಷ್ಟವಾಗಿ ಓದಲು ಆಗಲಿಲ್ಲ. ಬೆಳಕಿನಲ್ಲಿ ಮತ್ತೆ ತೆಗೆಯಿರಿ.', hi: 'साफ़ नहीं पढ़ पाए। अच्छी रोशनी में फिर से लें।' },
  failed: { en: 'Could not read it. Please try again.', kn: 'ಓದಲು ಆಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.', hi: 'पढ़ नहीं पाए। फिर कोशिश करें।' },
  finish: { en: 'Finish and go back to WhatsApp', kn: 'ಮುಗಿಸಿ, WhatsApp ಗೆ ಹಿಂತಿರುಗಿ', hi: 'पूरा करें और WhatsApp पर लौटें' },
  done: { en: 'Done! Go back to WhatsApp; Saathi has your details.', kn: 'ಆಯ್ತು! WhatsApp ಗೆ ಹಿಂತಿರುಗಿ; ಸಾಥಿಗೆ ನಿಮ್ಮ ವಿವರ ಸಿಕ್ಕಿದೆ.', hi: 'हो गया! WhatsApp पर लौटिए; साथी को आपकी जानकारी मिल गई है।' },
  optional: { en: 'You can skip any document; take the original when you apply.', kn: 'ಯಾವ ದಾಖಲೆಯನ್ನಾದರೂ ಬಿಡಬಹುದು; ಅರ್ಜಿ ಹಾಕುವಾಗ ಮೂಲ ತೆಗೆದುಕೊಂಡು ಹೋಗಿ.', hi: 'कोई भी दस्तावेज़ छोड़ सकते हैं; आवेदन के समय असली ले जाएँ।' }
};
const t = k => W[k][lang] || W[k].en;
const api = (path, payload) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; });

function pickFile() {
  const input = document.getElementById('photoInput');
  return new Promise(res => { input.value = ''; input.onchange = () => res(input.files[0] || null); input.click(); });
}
async function toJpeg(src, max = 1100) {
  const bmp = await createImageBitmap(src); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  return new Promise(r => cv.toBlob(r, 'image/jpeg', 0.86));
}
/** A clearly marked sample card for trying the flow without real documents. The sample Aadhaar number starts with 1, which no real one does. */
async function sample(kind) {
  const cv = document.createElement('canvas'); cv.width = 960; cv.height = 600; const g = cv.getContext('2d'); const name = info.name || 'LAKSHMAMMA B';
  g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, 960, 600); g.fillStyle = '#334155'; g.fillRect(0, 0, 960, 96);
  g.fillStyle = '#fff'; g.font = 'bold 38px Arial'; g.fillText({ aadhaar: 'AADHAAR (SAMPLE)', pan: 'PAN CARD (SAMPLE)', passbook: 'SAVINGS PASSBOOK (SAMPLE)', quotation: 'QUOTATION (SAMPLE)' }[kind], 36, 62);
  g.fillStyle = '#111'; const line = (s, y, b) => { g.font = (b ? 'bold ' : '') + '32px Arial'; g.fillText(s, 48, y); };
  if (kind === 'aadhaar') { line('Name: ' + name, 190, true); line('Year of birth: 1988', 250); line('Number: 1234 5678 4821', 370, true); }
  if (kind === 'pan') { line('Name: ' + name, 190, true); line('PAN: XXXXX4821X', 370, true); }
  if (kind === 'passbook') { line('Account holder: ' + name, 190, true); line('Account no: 30981234567731', 310, true); }
  if (kind === 'quotation') { line('From: GANESH MACHINERY', 170, true); line('To: ' + name, 225); line('Total (incl. GST): Rs 2,60,000', 345, true); }
  g.save(); g.translate(480, 360); g.rotate(-0.28); g.font = 'bold 110px Arial'; g.fillStyle = 'rgba(200,0,0,0.13)'; g.textAlign = 'center'; g.fillText('SAMPLE', 0, 0); g.restore();
  return new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9));
}
const b64 = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(blob); });

async function capture(doc, useSample) {
  const box = document.querySelector(`[data-doc="${doc}"]`), st = box.querySelector('.dst');
  let blob = useSample ? await sample(doc) : await pickFile().then(f => f && toJpeg(f));
  if (!blob) return;
  if (doc === 'aadhaar' || doc === 'passbook') { const m = await maskPhoto(blob, { lang, required: true }); if (!m) return; blob = m.blob; }
  st.className = 'dst'; st.textContent = t('reading');
  try {
    const r = await api('/api/read-doc', { image: await b64(blob), expected: doc }); // the covered photo is read and discarded
    if (!r.readable) { st.className = 'dst bad'; st.textContent = r.issue ? `${t('unreadable')} (${r.issue})` : t('unreadable'); return; }
    await api('/api/wa-docs', { action: 'put', token, doc, fields: r });
    st.className = 'dst ok'; st.textContent = `✓ ${r.name || ''}${r.idLast4 ? ` …${r.idLast4}` : ''}${r.vendor ? ` ${r.vendor}` : ''}`;
    box.querySelector('[data-act="photo"]').textContent = t('again');
  } catch (e) { st.className = 'dst bad'; st.textContent = e.message || t('failed'); }
}

function render() {
  document.documentElement.lang = lang;
  app.innerHTML = `<h1>${esc(t('title'))}</h1><p class="muted">${esc(t('intro'))}</p>
    ${info.need.map(d => `<section class="doc" data-doc="${d.id}"><h2>${esc(d.label)}</h2><div class="dst ${info.got.includes(d.id) ? 'ok' : ''}">${info.got.includes(d.id) ? '✓' : ''}</div>
      <div class="row"><button class="b p" type="button" data-act="photo">${esc(info.got.includes(d.id) ? t('again') : t('photo'))}</button></div>
      <button class="link" type="button" data-act="sample">${esc(t('sample'))}</button></section>`).join('')}
    <p class="muted">${esc(t('optional'))}</p>
    <button class="b p" id="finish" type="button">${esc(t('finish'))}</button>`;
}
app.addEventListener('click', async e => {
  const act = e.target.closest('[data-act]')?.dataset.act; const doc = e.target.closest('[data-doc]')?.dataset.doc;
  if (act === 'photo') capture(doc, false);
  if (act === 'sample') capture(doc, true);
  if (e.target.id === 'finish') {
    e.target.disabled = true;
    try { await api('/api/wa-docs', { action: 'done', token }); app.innerHTML = `<h1>${esc(t('title'))}</h1><p>${esc(t('done'))}</p>`; }
    catch (err) { e.target.disabled = false; alert(err.message); }
  }
});
(async () => {
  try { info = await api('/api/wa-docs', { action: 'get', token }); lang = info.lang || 'en'; render(); warmUp(); }
  catch (e) { app.innerHTML = `<h1>Saathi</h1><p>${esc(e.message)}</p>`; }
})();
