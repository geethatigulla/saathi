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
  f_amount: { en: 'Total amount (₹)', kn: 'ಒಟ್ಟು ಮೊತ್ತ (₹)', hi: 'कुल रकम (₹)' },
  ready: { en: '{n} of {t} ready', kn: '{t} ರಲ್ಲಿ {n} ಸಿದ್ಧ', hi: '{t} में से {n} तैयार' },
  onPhone: { en: 'On this phone', kn: 'ಈ ಫೋನ್‌ನಲ್ಲೇ', hi: 'इसी फ़ोन पर' },
  onlySent: { en: 'Only these details are sent. The photo stays here.', kn: 'ಈ ವಿವರಗಳು ಮಾತ್ರ ಕಳಿಸಲಾಗುತ್ತೆ. ಫೋಟೋ ಇಲ್ಲೇ ಉಳಿಯುತ್ತೆ.', hi: 'सिर्फ़ यही जानकारी भेजी जाती है। फ़ोटो यहीं रहती है।' },
  notAdded: { en: 'Not added', kn: 'ಸೇರಿಸಿಲ್ಲ', hi: 'नहीं जोड़ा' },
  toCheck: { en: 'Check details', kn: 'ವಿವರ ನೋಡಿ', hi: 'जानकारी देखें' },
  retake: { en: 'Change', kn: 'ಬದಲಿಸಿ', hi: 'बदलें' },
  h_aadhaar: { en: 'Front side, with your name and number', kn: 'ಮುಂಭಾಗ, ಹೆಸರು ಮತ್ತು ಸಂಖ್ಯೆ ಕಾಣುವಂತೆ', hi: 'आगे का हिस्सा, नाम और नंबर के साथ' },
  h_pan: { en: 'The side with your name and PAN', kn: 'ಹೆಸರು ಮತ್ತು PAN ಇರುವ ಭಾಗ', hi: 'नाम और PAN वाला हिस्सा' },
  h_passbook: { en: 'First page, with account holder name', kn: 'ಮೊದಲ ಪುಟ, ಖಾತೆದಾರರ ಹೆಸರಿನೊಂದಿಗೆ', hi: 'पहला पन्ना, खाताधारक के नाम के साथ' },
  h_quotation: { en: 'The bill or quote for what you will buy', kn: 'ಖರೀದಿಸುವುದರ ಬಿಲ್ ಅಥವಾ ಕೊಟೇಶನ್', hi: 'जो ख़रीदेंगे उसका बिल या कोटेशन' }
};
const ICON = {
  aadhaar: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M6 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4M14 10h4M14 13h3"/>',
  pan: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h10M7 12h6M7 15h4"/>',
  passbook: '<path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><path d="M5 18a2 2 0 0 1 2-2h11M9 8h6"/>',
  quotation: '<path d="M6 3h9l3 3v15l-2.5-1.5L13 21l-2.5-1.5L8 21l-2-1.5z"/><path d="M9 9h6M9 12h6M9 15h3"/>',
  camera: '<path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const saved = new Set();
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

function confirmForm(doc, fields, note, thumb) {
  const card = document.querySelector(`[data-doc="${doc}"]`); const box = card.querySelector('.body');
  setChip(doc, 'warn', t('toCheck'));
  box.innerHTML = `${thumb ? `<div class="reading"><img class="thumb" src="${thumb}" alt=""><span class="small">${esc(note || t('check'))}</span></div>` : `<p class="small ${note ? 'err' : 'muted'}" style="margin:0">${esc(note || t('check'))}</p>`}
    <div class="fields">${FIELDS[doc].map(f => `<div class="field"><label for="f-${doc}-${f}">${esc(t(LABEL[f]))}</label><input id="f-${doc}-${f}" data-f="${f}" value="${esc(fields[f] ?? '')}" ${f === 'idLast4' ? 'class="mono" maxlength="4" autocomplete="off" inputmode="text"' : ''} ${f === 'amount' || f === 'dobOrYear' ? 'inputmode="numeric"' : ''} ${f === 'name' || f === 'vendor' ? 'autocapitalize="characters"' : ''}></div>`).join('')}</div>
    <p class="err" role="alert"></p>
    <div class="note">${ic('lock')}<span>${esc(t('onlySent'))}</span></div>
    <div class="row" style="margin-top:12px"><button class="btn primary" type="button" data-act="save">${ic('check')}${esc(t('save'))}</button><button class="linkbtn" type="button" data-act="reset">${esc(t('retake'))}</button></div>`;
  box.dataset.sample = fields.isSample ? '1' : '';
}
function setChip(doc, cls, text) { const c = document.querySelector(`[data-doc="${doc}"] .chip`); c.className = 'chip ' + cls; c.textContent = text; }
function actionsHtml() {
  return `<div class="row"><button class="btn primary" type="button" data-act="photo">${ic('camera')}${esc(t('photo'))}</button><button class="btn" type="button" data-act="upload">${ic('upload')}${esc(t('upload'))}</button></div>
    <div class="row"><button class="linkbtn" type="button" data-act="type">${esc(t('type'))}</button><button class="linkbtn" type="button" data-act="sample">${esc(t('sample'))}</button></div>`;
}
function progress() {
  const n = saved.size, total = info.need.length;
  document.getElementById('prog').innerHTML = `<div class="row" style="justify-content:space-between"><b>${esc(t('ready').replace('{n}', n).replace('{t}', total))}</b></div><div class="track"><div class="fill" style="width:${Math.round(n / total * 100)}%"></div></div>`;
}
async function capture(doc, how) {
  const box = document.querySelector(`[data-doc="${doc}"] .body`);
  if (how === 'reset') { box.innerHTML = actionsHtml(); setChip(doc, '', t('notAdded')); return; }
  if (how === 'type') return confirmForm(doc, {});
  const blob = how === 'sample' ? await sample(doc) : await pickFile(how === 'upload' ? 'uploadInput' : 'photoInput');
  if (!blob) return;
  const thumb = URL.createObjectURL(blob); // shown on this page only
  box.innerHTML = `<div class="reading"><img class="thumb" src="${thumb}" alt=""><div class="spin" aria-hidden="true"></div><span class="small">${esc(t('reading'))}</span></div>`;
  try {
    let fields = READERS[doc](await readText(blob)); // read here; the photo is not sent anywhere
    const found = f => FIELDS[doc].filter(k => f[k]).length;
    if (found(fields) < FIELDS[doc].length) { // cards photographed sideways: try a quarter turn
      const turned = READERS[doc](await readText(blob, 1));
      if (found(turned) > found(fields)) fields = turned;
    }
    fields.isSample = how === 'sample';
    confirmForm(doc, fields, found(fields) ? '' : t('manual'), thumb);
  } catch { confirmForm(doc, {}, t('manual'), thumb); }
}
async function save(doc) {
  const box = document.querySelector(`[data-doc="${doc}"] .body`);
  const v = Object.fromEntries([...box.querySelectorAll('[data-f]')].map(i => [i.dataset.f, i.value.trim()]));
  const err = !v.name && doc !== 'quotation' ? t('need') : v.idLast4 && !/^[0-9A-Za-z]{4}$/.test(v.idLast4) ? t('last4bad') : '';
  if (err) { box.querySelector('.err').textContent = err; return; }
  const fields = { ...v, name: v.name ? v.name.toUpperCase() : null, amount: v.amount ? Number(String(v.amount).replace(/[^\d]/g, '')) : null, isSample: !!box.dataset.sample };
  try {
    await api('/api/wa-docs', { action: 'put', token, doc, fields });
    box.innerHTML = `<div class="savedline">${ic('check')}<span>${esc([fields.name, fields.idLast4 && '…' + fields.idLast4, fields.vendor, fields.amount && '₹' + fields.amount.toLocaleString('en-IN')].filter(Boolean).join(' · '))}</span></div><div class="row"><button class="linkbtn" type="button" data-act="reset">${esc(t('retake'))}</button></div>`;
    setChip(doc, 'ok', t('saved')); saved.add(doc); document.querySelector(`[data-doc="${doc}"]`).classList.add('saved'); progress(); document.querySelector(`[data-doc="${doc}"] .head + .note`)?.remove();
  } catch (e) { box.querySelector('.err').textContent = e.message; }
}

function render() {
  document.documentElement.lang = lang;
  document.getElementById('sub').textContent = t('title');
  document.querySelector('#lockpill span').textContent = t('onPhone');
  info.got.forEach(d => saved.add(d));
  app.innerHTML = `<div class="card"><h2>${esc(t('title'))}</h2><p class="lead">${esc(t('intro'))}</p><div class="progress" id="prog"></div></div>
    ${info.need.map(d => `<section class="card doc ${saved.has(d.id) ? 'saved' : ''}" data-doc="${d.id}" aria-labelledby="t-${d.id}">
      <div class="head"><div class="icon">${ic(d.id)}</div><div class="title"><b id="t-${d.id}">${esc(d.label)}</b><span>${esc(t('h_' + d.id))}</span></div><span class="chip ${saved.has(d.id) ? 'ok' : ''}">${esc(saved.has(d.id) ? t('saved') : t('notAdded'))}</span></div>
      ${d.id === 'aadhaar' && !saved.has(d.id) ? `<div class="note">${ic('lock')}<span>${esc(t('maskedTip'))}</span></div>` : ''}
      <div class="body">${saved.has(d.id) ? `<div class="savedline">${ic('check')}<span>${esc(t('saved'))}</span></div><div class="row"><button class="linkbtn" type="button" data-act="reset">${esc(t('retake'))}</button></div>` : actionsHtml()}</div></section>`).join('')}
    <p class="muted small" style="margin:14px 4px">${esc(t('optional'))}</p>`;
  progress();
  const dock = document.getElementById('dock'); dock.hidden = false; document.getElementById('finish').textContent = t('finish');
}
app.addEventListener('click', async e => {
  const act = e.target.closest('[data-act]')?.dataset.act; const doc = e.target.closest('[data-doc]')?.dataset.doc;
  if (act === 'save') return save(doc);
  if (act) return capture(doc, act);
});
document.getElementById('finish').addEventListener('click', async e => {
  e.target.disabled = true;
  try {
    await api('/api/wa-docs', { action: 'done', token });
    document.getElementById('dock').hidden = true;
    app.innerHTML = `<div class="card" style="text-align:center;padding:32px 20px"><div class="lockbig">${ic('check')}</div><h2 style="justify-content:center">${esc(t('saved'))}</h2><p class="lead">${esc(t('done'))}</p></div>`;
  } catch (err) { e.target.disabled = false; alert(err.message); }
});
(async () => {
  try { info = await api('/api/wa-docs', { action: 'get', token }); lang = info.lang || 'en'; render(); warmUp(); }
  catch (e) { app.innerHTML = `<div class="card"><h2>Saathi</h2><p class="lead">${esc(e.message)}</p></div>`; }
})();
