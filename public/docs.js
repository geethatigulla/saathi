// Safe document page opened from the Saathi WhatsApp chat.
// The photo is read ON THIS PHONE (Tesseract.js) and never uploaded. Saathi pulls out a few details (name, last 4 digits,
// year of birth, quotation seller and amount), the owner confirms or fixes them, and only that text is sent (/api/wa-docs).
import { readText, warmUp } from './mask.js';
import { READERS } from './docread.js';

const token = location.hash.slice(1);
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let lang = 'en', info = null;
const W = {
  title: { en: 'Your documents', kn: 'ನಿಮ್ಮ ದಾಖಲೆಗಳು', hi: 'आपके दस्तावेज़' },
  intro: { en: 'Your photos never leave this phone. Saathi reads them here and sends only the few details you confirm. Full Aadhaar and account numbers are never sent.', kn: 'ನಿಮ್ಮ ಫೋಟೋಗಳು ಈ ಫೋನ್‌ನಿಂದ ಹೊರಗೆ ಹೋಗುವುದಿಲ್ಲ. ಸಾಥಿ ಇಲ್ಲೇ ಓದಿ, ನೀವು ಖಚಿತಪಡಿಸುವ ಕೆಲವು ವಿವರಗಳನ್ನು ಮಾತ್ರ ಕಳಿಸುತ್ತೆ. ಪೂರ್ಣ ಆಧಾರ್ ಮತ್ತು ಖಾತೆ ಸಂಖ್ಯೆಯನ್ನು ಎಂದಿಗೂ ಕಳಿಸುವುದಿಲ್ಲ.', hi: 'आपकी फ़ोटो इस फ़ोन से बाहर नहीं जातीं। साथी इन्हें यहीं पढ़ता है और सिर्फ़ वे कुछ जानकारियाँ भेजता है जो आप पक्की करें। पूरा आधार और खाता नंबर कभी नहीं भेजा जाता।' },
  photo: { en: 'Take photo', kn: 'ಫೋಟೋ ತೆಗೆಯಿರಿ', hi: 'फ़ोटो लें' },
  upload: { en: 'Choose a photo or screenshot', kn: 'ಫೋಟೋ / ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಆರಿಸಿ', hi: 'फ़ोटो / स्क्रीनशॉट चुनें' },
  again: { en: 'Take again', kn: 'ಮತ್ತೆ ತೆಗೆಯಿರಿ', hi: 'फिर से लें' },
  sample: { en: 'Try with a sample instead', kn: 'ಬದಲಿಗೆ ಮಾದರಿ ಬಳಸಿ', hi: 'इसकी जगह नमूना आज़माएँ' },
  type: { en: 'Type the details instead', kn: 'ಬದಲಿಗೆ ವಿವರ ಟೈಪ್ ಮಾಡಿ', hi: 'इसकी जगह जानकारी लिखें' },
  reading: { en: 'Reading on your phone…', kn: 'ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೇ ಓದುತ್ತಿದ್ದೇನೆ…', hi: 'आपके फ़ोन पर ही पढ़ रहे हैं…' },
  check: { en: 'Check what I read. Fix anything that is wrong.', kn: 'ನಾನು ಓದಿದ್ದನ್ನು ನೋಡಿ. ತಪ್ಪಿದ್ದರೆ ಸರಿಪಡಿಸಿ.', hi: 'मैंने जो पढ़ा उसे देखिए। कुछ ग़लत हो तो ठीक कीजिए।' },
  manual: { en: 'Could not read it clearly on this phone. Please type the details, or take the photo again in good light.', kn: 'ಈ ಫೋನ್‌ನಲ್ಲಿ ಸ್ಪಷ್ಟವಾಗಿ ಓದಲು ಆಗಲಿಲ್ಲ. ವಿವರ ಟೈಪ್ ಮಾಡಿ, ಅಥವಾ ಬೆಳಕಿನಲ್ಲಿ ಮತ್ತೆ ಫೋಟೋ ತೆಗೆಯಿರಿ.', hi: 'इस फ़ोन पर साफ़ नहीं पढ़ पाए। जानकारी लिखिए, या अच्छी रोशनी में फिर से फ़ोटो लीजिए।' },
  save: { en: 'Correct, save', kn: 'ಸರಿ, ಉಳಿಸಿ', hi: 'सही है, सेव करें' },
  saved: { en: 'Saved', kn: 'ಉಳಿಸಲಾಗಿದೆ', hi: 'सेव हो गया' },
  need: { en: 'Please fill in the name.', kn: 'ದಯವಿಟ್ಟು ಹೆಸರು ತುಂಬಿ.', hi: 'कृपया नाम भरें।' },
  last4bad: { en: 'Last 4 should be 4 letters or digits.', kn: 'ಕೊನೆಯ 4 ಅಂದರೆ 4 ಅಕ್ಷರ ಅಥವಾ ಅಂಕಿ.', hi: 'आख़िरी 4 में 4 अक्षर या अंक होने चाहिए।' },
  maskedTip: { en: 'Tip: you can also use the masked Aadhaar from the myAadhaar app or website. UIDAI has already hidden the number there.', kn: 'ಸಲಹೆ: myAadhaar ಆಪ್/ವೆಬ್‌ಸೈಟ್‌ನ ಮಾಸ್ಕ್ಡ್ ಆಧಾರ್ ಕೂಡ ಬಳಸಬಹುದು. ಅಲ್ಲಿ UIDAI ಈಗಾಗಲೇ ಸಂಖ್ಯೆ ಮುಚ್ಚಿದೆ.', hi: 'सुझाव: myAadhaar ऐप/वेबसाइट का मास्क्ड आधार भी इस्तेमाल कर सकते हैं। वहाँ UIDAI ने नंबर पहले ही छिपा दिया है।' },
  finish: { en: 'Finish and go back to WhatsApp', kn: 'ಮುಗಿಸಿ, WhatsApp ಗೆ ಹಿಂತಿರುಗಿ', hi: 'पूरा करें और WhatsApp पर लौटें' },
  done: { en: 'Done! Go back to WhatsApp; Saathi has your details.', kn: 'ಆಯ್ತು! WhatsApp ಗೆ ಹಿಂತಿರುಗಿ; ಸಾಥಿಗೆ ನಿಮ್ಮ ವಿವರ ಸಿಕ್ಕಿದೆ.', hi: 'हो गया! WhatsApp पर लौटिए; साथी को आपकी जानकारी मिल गई है।' },
  optional: { en: 'You can skip any document; take the original when you apply.', kn: 'ಯಾವ ದಾಖಲೆಯನ್ನಾದರೂ ಬಿಡಬಹುದು; ಅರ್ಜಿ ಹಾಕುವಾಗ ಮೂಲ ತೆಗೆದುಕೊಂಡು ಹೋಗಿ.', hi: 'कोई भी दस्तावेज़ छोड़ सकते हैं; आवेदन के समय असली ले जाएँ।' },
  f_name: { en: 'Name as printed', kn: 'ಮುದ್ರಿತ ಹೆಸರು', hi: 'छपा हुआ नाम' },
  f_last4: { en: 'Last 4 digits only', kn: 'ಕೊನೆಯ 4 ಅಂಕಿ ಮಾತ್ರ', hi: 'सिर्फ़ आख़िरी 4 अंक' },
  f_year: { en: 'Year of birth', kn: 'ಹುಟ್ಟಿದ ವರ್ಷ', hi: 'जन्म का साल' },
  f_vendor: { en: 'Seller', kn: 'ಮಾರಾಟಗಾರ', hi: 'विक्रेता' },
  f_amount: { en: 'Total amount (₹)', kn: 'ಒಟ್ಟು ಮೊತ್ತ (₹)', hi: 'कुल रकम (₹)' }
};
const FIELDS = { aadhaar: ['name', 'idLast4', 'dobOrYear'], pan: ['name', 'idLast4'], passbook: ['name', 'idLast4'], quotation: ['vendor', 'amount'] };
const LABEL = { name: 'f_name', idLast4: 'f_last4', dobOrYear: 'f_year', vendor: 'f_vendor', amount: 'f_amount' };
const t = k => W[k][lang] || W[k].en;
const api = (path, payload) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; });

function pickFile(id) {
  const input = document.getElementById(id);
  return new Promise(res => { input.value = ''; input.onchange = () => res(input.files[0] || null); input.click(); });
}
/** A clearly marked sample card for trying the flow without real documents. The sample Aadhaar number starts with 1, which no real one does. */
async function sample(kind) {
  const cv = document.createElement('canvas'); cv.width = 960; cv.height = 600; const g = cv.getContext('2d'); const name = /^[A-Z .]+$/.test(info.name || '') ? info.name : 'LAKSHMAMMA B';
  g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, 960, 600); g.fillStyle = '#334155'; g.fillRect(0, 0, 960, 96);
  g.fillStyle = '#fff'; g.font = 'bold 38px Arial'; g.fillText({ aadhaar: 'AADHAAR (SAMPLE)', pan: 'PAN CARD (SAMPLE)', passbook: 'SAVINGS PASSBOOK (SAMPLE)', quotation: 'QUOTATION (SAMPLE)' }[kind], 36, 62);
  g.fillStyle = '#111'; const line = (s, y, b) => { g.font = (b ? 'bold ' : '') + '34px Arial'; g.fillText(s, 48, y); };
  if (kind === 'aadhaar') { line('Name: ' + name, 190, true); line('Year of Birth: 1988', 250); line('1234 5678 4821', 370, true); }
  if (kind === 'pan') { line('Name: ' + name, 190, true); line('ABCDE4821F', 370, true); }
  if (kind === 'passbook') { line('Account holder: ' + name, 190, true); line('Account no: 30981234567731', 310, true); }
  if (kind === 'quotation') { line('From: GANESH MACHINERY', 170, true); line('To: ' + name, 225); line('Total: Rs 260000', 345, true); }
  return new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92));
}

function confirmForm(doc, fields, note) {
  const box = document.querySelector(`[data-doc="${doc}"] .form`);
  box.innerHTML = `${note ? `<p class="dst bad">${esc(note)}</p>` : `<p class="dst">${esc(t('check'))}</p>`}
    ${FIELDS[doc].map(f => `<label class="fl">${esc(t(LABEL[f]))}<input data-f="${f}" value="${esc(fields[f] ?? '')}" ${f === 'idLast4' ? 'maxlength="4" autocomplete="off"' : ''} ${f === 'amount' || f === 'dobOrYear' ? 'inputmode="numeric"' : ''}></label>`).join('')}
    <div class="row"><button class="b p" type="button" data-act="save">${esc(t('save'))}</button></div>`;
  box.dataset.sample = fields.isSample ? '1' : '';
}
async function capture(doc, how) {
  const box = document.querySelector(`[data-doc="${doc}"]`), form = box.querySelector('.form');
  if (how === 'type') return confirmForm(doc, {});
  const blob = how === 'sample' ? await sample(doc) : await pickFile(how === 'upload' ? 'uploadInput' : 'photoInput');
  if (!blob) return;
  form.innerHTML = `<p class="dst">${esc(t('reading'))}</p>`;
  try {
    const fields = READERS[doc](await readText(blob)); // read here; the photo is not sent anywhere
    fields.isSample = how === 'sample';
    const found = FIELDS[doc].some(f => fields[f]);
    confirmForm(doc, fields, found ? '' : t('manual'));
  } catch { confirmForm(doc, {}, t('manual')); }
}
async function save(doc) {
  const box = document.querySelector(`[data-doc="${doc}"] .form`);
  const v = Object.fromEntries([...box.querySelectorAll('[data-f]')].map(i => [i.dataset.f, i.value.trim()]));
  const err = !v.name && doc !== 'quotation' ? t('need') : v.idLast4 && !/^[0-9A-Za-z]{4}$/.test(v.idLast4) ? t('last4bad') : '';
  if (err) { box.querySelector('.dst').className = 'dst bad'; box.querySelector('.dst').textContent = err; return; }
  const fields = { ...v, name: v.name ? v.name.toUpperCase() : null, amount: v.amount ? Number(String(v.amount).replace(/[^\d]/g, '')) : null, isSample: !!box.dataset.sample };
  try {
    await api('/api/wa-docs', { action: 'put', token, doc, fields });
    box.innerHTML = `<p class="dst ok">✓ ${esc(t('saved'))}: ${esc([fields.name, fields.idLast4 && '…' + fields.idLast4, fields.vendor, fields.amount && '₹' + fields.amount.toLocaleString('en-IN')].filter(Boolean).join(' · '))}</p>`;
  } catch (e) { box.querySelector('.dst').className = 'dst bad'; box.querySelector('.dst').textContent = e.message; }
}

function render() {
  document.documentElement.lang = lang;
  app.innerHTML = `<h1>${esc(t('title'))}</h1><p class="muted">${esc(t('intro'))}</p>
    ${info.need.map(d => `<section class="doc" data-doc="${d.id}"><h2>${esc(d.label)}</h2>
      ${d.id === 'aadhaar' ? `<p class="muted tip">${esc(t('maskedTip'))}</p>` : ''}
      <div class="form">${info.got.includes(d.id) ? `<p class="dst ok">✓ ${esc(t('saved'))}</p>` : ''}</div>
      <div class="row"><button class="b p" type="button" data-act="photo">${esc(t('photo'))}</button><button class="b" type="button" data-act="upload">${esc(t('upload'))}</button></div>
      <div class="row"><button class="link" type="button" data-act="type">${esc(t('type'))}</button><button class="link" type="button" data-act="sample">${esc(t('sample'))}</button></div></section>`).join('')}
    <p class="muted">${esc(t('optional'))}</p>
    <button class="b p" id="finish" type="button">${esc(t('finish'))}</button>`;
}
app.addEventListener('click', async e => {
  const act = e.target.closest('[data-act]')?.dataset.act; const doc = e.target.closest('[data-doc]')?.dataset.doc;
  if (act === 'save') return save(doc);
  if (act) return capture(doc, act);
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
