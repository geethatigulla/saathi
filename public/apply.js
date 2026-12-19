// The owner's own Apply page, opened from the Saathi chat: /apply.html#<token>.<document key>.
// Saathi does not submit anything. The owner copies the details into the official site, signs in there with their own
// OTP, and saves the application number here, so their chat and their village Saathi know where it stands.
// The document key stays after the #, so it never reaches a server; it unlocks the documents PDF in this browser.
const [token, docKey] = location.hash.slice(1).split('.');
const $ = id => document.getElementById(id), app = $('app'), dock = $('dock');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let lang = 'en', d = null;
const W = {
  apply: { en: 'Apply', kn: 'ಅರ್ಜಿ', hi: 'आवेदन' },
  lead: { en: 'Copy your details, apply on the official site, then save your number here.', kn: 'ವಿವರ ನಕಲಿಸಿ, ಅಧಿಕೃತ ಸೈಟ್‌ನಲ್ಲಿ ಅರ್ಜಿ ಹಾಕಿ, ನಂತರ ಸಂಖ್ಯೆ ಇಲ್ಲಿ ಉಳಿಸಿ.', hi: 'जानकारी कॉपी करें, सरकारी साइट पर आवेदन करें, फिर नंबर यहाँ सेव करें।' },
  leadOff: { en: 'Take this with you, then save your application number here.', kn: 'ಇದನ್ನು ಜೊತೆಗೆ ಒಯ್ಯಿರಿ, ನಂತರ ಅರ್ಜಿ ಸಂಖ್ಯೆ ಇಲ್ಲಿ ಉಳಿಸಿ.', hi: 'इसे साथ ले जाएँ, फिर आवेदन नंबर यहाँ सेव करें।' },
  details: { en: 'Your details', kn: 'ನಿಮ್ಮ ವಿವರಗಳು', hi: 'आपकी जानकारी' },
  tap: { en: 'Tap to copy. Type your full Aadhaar, PAN and account numbers yourself: Saathi does not keep them.', kn: 'ನಕಲಿಸಲು ಒತ್ತಿ. ಪೂರ್ಣ ಆಧಾರ್, PAN, ಖಾತೆ ಸಂಖ್ಯೆ ನೀವೇ ಟೈಪ್ ಮಾಡಿ: ಸಾಥಿ ಅವನ್ನು ಇಟ್ಟುಕೊಳ್ಳುವುದಿಲ್ಲ.', hi: 'कॉपी करने के लिए छुएँ। पूरा आधार, PAN और खाता नंबर ख़ुद लिखें: साथी इन्हें नहीं रखता।' },
  copied: { en: 'Copied', kn: 'ನಕಲಾಗಿದೆ', hi: 'कॉपी हो गया' },
  docs: { en: 'Your documents', kn: 'ನಿಮ್ಮ ದಾಖಲೆಗಳು', hi: 'आपके दस्तावेज़' },
  save: { en: 'Save PDF', kn: 'PDF ಉಳಿಸಿ', hi: 'PDF सेव करें' },
  masked: { en: 'Your Aadhaar number is covered in this PDF, except the last 4 digits. If the site needs the full card, upload it there yourself.', kn: 'ಈ PDF ನಲ್ಲಿ ಆಧಾರ್‌ನ ಕೊನೆಯ 4 ಅಂಕಿ ಮಾತ್ರ ಕಾಣುತ್ತದೆ. ಸೈಟ್‌ಗೆ ಪೂರ್ಣ ಕಾರ್ಡ್ ಬೇಕಿದ್ದರೆ ಅಲ್ಲಿ ನೀವೇ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.', hi: 'इस PDF में आधार के सिर्फ़ आख़िरी 4 अंक दिखते हैं। साइट को पूरा कार्ड चाहिए तो वहाँ ख़ुद अपलोड करें।' },
  noKey: { en: 'Your PDF opens from the first Apply link Saathi sent you.', kn: 'ಸಾಥಿ ಕಳಿಸಿದ ಮೊದಲ ಅರ್ಜಿ ಲಿಂಕ್‌ನಿಂದ PDF ತೆರೆಯುತ್ತದೆ.', hi: 'आपका PDF साथी के भेजे पहले आवेदन लिंक से खुलता है।' },
  noDocs: { en: 'No photos were added. Keep the originals with you.', kn: 'ಫೋಟೋ ಸೇರಿಸಿಲ್ಲ. ಮೂಲ ದಾಖಲೆ ಇಟ್ಟುಕೊಳ್ಳಿ.', hi: 'फ़ोटो नहीं जोड़े गए। असली दस्तावेज़ साथ रखें।' },
  pdfBad: { en: 'Could not open the PDF. Please try again.', kn: 'PDF ತೆರೆಯಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.', hi: 'PDF नहीं खुला। फिर कोशिश करें।' },
  also: { en: 'Also keep ready', kn: 'ಇವನ್ನೂ ಸಿದ್ಧವಾಗಿಡಿ', hi: 'ये भी तैयार रखें' },
  official: { en: 'Apply on the official site', kn: 'ಅಧಿಕೃತ ಸೈಟ್‌ನಲ್ಲಿ ಅರ್ಜಿ ಹಾಕಿ', hi: 'सरकारी साइट पर आवेदन करें' },
  asks: { en: 'It starts with {asks}.', kn: 'ಮೊದಲು ಕೇಳುವುದು: {asks}.', hi: 'पहले माँगेगी: {asks}।' },
  otp: { en: 'Type an OTP only on {site}. Saathi never asks for it.', kn: 'OTP ಯನ್ನು {site} ನಲ್ಲಿ ಮಾತ್ರ ಟೈಪ್ ಮಾಡಿ. ಸಾಥಿ ಎಂದಿಗೂ ಕೇಳುವುದಿಲ್ಲ.', hi: 'OTP सिर्फ़ {site} पर लिखें। साथी कभी नहीं माँगता।' },
  open: { en: 'Open {site}', kn: '{site} ತೆರೆಯಿರಿ', hi: '{site} खोलें' },
  orAt: { en: 'Where you can apply: {where}', kn: 'ಎಲ್ಲಿ ಅರ್ಜಿ ಹಾಕಬಹುದು: {where}', hi: 'कहाँ आवेदन कर सकते हैं: {where}' },
  csc: { en: 'Go to a Common Service Centre', kn: 'CSC ಕೇಂದ್ರಕ್ಕೆ ಹೋಗಿ', hi: 'CSC केंद्र पर जाएँ' },
  cscText: { en: 'This scheme checks your fingerprint or other Aadhaar biometric at the centre, so it cannot be finished on your phone. Show your Saathi QR and tell them its PIN.', kn: 'ಈ ಯೋಜನೆಗೆ ಕೇಂದ್ರದಲ್ಲಿ ಬೆರಳಚ್ಚು ಅಥವಾ ಇತರ ಆಧಾರ್ ಬಯೋಮೆಟ್ರಿಕ್ ಬೇಕು, ಆದ್ದರಿಂದ ಫೋನ್‌ನಲ್ಲಿ ಮುಗಿಸಲು ಆಗುವುದಿಲ್ಲ. ಸಾಥಿ QR ತೋರಿಸಿ, PIN ಹೇಳಿ.', hi: 'इस योजना में केंद्र पर उँगली का निशान या दूसरा आधार बायोमेट्रिक होता है, इसलिए फ़ोन पर पूरा नहीं हो सकता। साथी QR दिखाएँ और PIN बताएँ।' },
  office: { en: 'Give it at the office', kn: 'ಕಚೇರಿಯಲ್ಲಿ ಕೊಡಿ', hi: 'कार्यालय में दें' },
  officeText: { en: 'Show your Saathi QR there and tell them its PIN.', kn: 'ಅಲ್ಲಿ ಸಾಥಿ QR ತೋರಿಸಿ, PIN ಹೇಳಿ.', hi: 'वहाँ साथी QR दिखाएँ और PIN बताएँ।' },
  number: { en: 'Save your application number', kn: 'ಅರ್ಜಿ ಸಂಖ್ಯೆ ಉಳಿಸಿ', hi: 'आवेदन नंबर सेव करें' },
  numberText: { en: 'Save it only after you have submitted.', kn: 'ಅರ್ಜಿ ಸಲ್ಲಿಸಿದ ನಂತರ ಮಾತ್ರ ಉಳಿಸಿ.', hi: 'आवेदन जमा करने के बाद ही सेव करें।' },
  f_ref: { en: 'Application number', kn: 'ಅರ್ಜಿ ಸಂಖ್ಯೆ', hi: 'आवेदन नंबर' }, opt: { en: ' (if you got one)', kn: ' (ಸಿಕ್ಕಿದ್ದರೆ)', hi: ' (अगर मिला हो)' },
  f_bank: { en: 'Bank you chose (if any)', kn: 'ಆರಿಸಿದ ಬ್ಯಾಂಕ್ (ಇದ್ದರೆ)', hi: 'चुना हुआ बैंक (अगर हो)' }, f_office: { en: 'Bank or office', kn: 'ಬ್ಯಾಂಕ್ ಅಥವಾ ಕಚೇರಿ', hi: 'बैंक या कार्यालय' },
  done: { en: 'I have applied', kn: 'ನಾನು ಅರ್ಜಿ ಹಾಕಿದ್ದೇನೆ', hi: 'मैंने आवेदन कर दिया' },
  saved: { en: 'Applied', kn: 'ಅರ್ಜಿ ಹಾಕಲಾಗಿದೆ', hi: 'आवेदन हो गया' },
  savedText: { en: 'Saved in your Saathi chat. The bank or scheme office decides.', kn: 'ನಿಮ್ಮ ಸಾಥಿ ಚಾಟ್‌ನಲ್ಲಿ ಉಳಿಸಿದೆ. ಬ್ಯಾಂಕ್ ಅಥವಾ ಯೋಜನಾ ಕಚೇರಿ ನಿರ್ಧರಿಸುತ್ತದೆ.', hi: 'आपकी साथी चैट में सेव हो गया। फ़ैसला बैंक या योजना कार्यालय करेगा।' },
  savedVillage: { en: 'Your village Saathi in {v} can see it too.', kn: '{v} ಗ್ರಾಮದ ಸಾಥಿಗೂ ಕಾಣುತ್ತದೆ.', hi: '{v} के गाँव के साथी को भी दिखेगा।' },
  fix: { en: 'Change the number', kn: 'ಸಂಖ್ಯೆ ಬದಲಿಸಿ', hi: 'नंबर बदलें' },
  foot: { en: 'Saathi does not apply for you and is not the government or a bank. It never asks for money, an OTP or a PIN for your bank.', kn: 'ಸಾಥಿ ನಿಮ್ಮ ಪರವಾಗಿ ಅರ್ಜಿ ಹಾಕುವುದಿಲ್ಲ; ಸರ್ಕಾರ ಅಥವಾ ಬ್ಯಾಂಕ್ ಅಲ್ಲ. ಹಣ, OTP, ಬ್ಯಾಂಕ್ PIN ಎಂದಿಗೂ ಕೇಳುವುದಿಲ್ಲ.', hi: 'साथी आपकी जगह आवेदन नहीं करता; यह सरकार या बैंक नहीं है। पैसे, OTP या बैंक PIN कभी नहीं माँगता।' }
};
const t = (k, v = {}) => (W[k][lang] || W[k].en).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
const ICON = { copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>', check: '<path d="M5 12.5l4.5 4.5L19 7"/>', down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', out: '<path d="M14 5h5v5M19 5l-9 9M18 14v5H5V6h5"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>' };
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const api = p => fetch('/api/wa-docs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, ...p }) })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Please try again.'), { status: r.status }); return j; });
/** Number boxes on the official forms take digits only: "₹1,20,000" is copied as 120000, "36 months" as 36. */
const plain = v => (/^₹[\d,]+$/.test(v) ? v.replace(/\D/g, '') : v.replace(/^(\d+) months$/, '$1'));

const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function savePdf(btn) {
  const err = $('pdfErr'), label = btn.innerHTML; err.textContent = ''; btn.disabled = true; btn.innerHTML = '<span class="spin" aria-hidden="true"></span>';
  try {
    const parts = []; for (let i = 0; i < d.pdf.parts; i++) parts.push(b64((await api({ action: 'apply-pdf', part: i })).data));   // each part was encoded on its own
    const key = await crypto.subtle.importKey('raw', b64(docKey), 'AES-GCM', false, ['decrypt']);
    const pdf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(d.pdf.iv) }, key, await new Blob(parts).arrayBuffer());
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
    a.download = `${(d.name || 'Saathi').replace(/[^A-Za-z0-9]+/g, '_')}_documents.pdf`; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
  } catch { err.textContent = t('pdfBad'); }
  finally { btn.disabled = false; btn.innerHTML = label; }
}

const step = (n, title, inner) => `<section class="card"><h2><span class="num" aria-hidden="true">${n}</span>${title}</h2>${inner}</section>`;
function draw(editing = false) {
  document.documentElement.lang = lang; $('sub').textContent = t('apply'); document.title = `Saathi · ${t('apply')}`;
  const on = d.kind === 'online', saved = d.applied && !editing;
  const where = `<p class="lead">${esc(t('orAt', { where: d.where }))}</p>`;
  const go = on ? step(3, t('official'), `<p class="lead">${esc(t('asks', { asks: d.asks }))}</p><div class="note">${ic('lock')}<span>${esc(t('otp', { site: d.site }))}</span></div>
      <p style="margin:14px 0"><a class="btn accent block" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer" data-go>${esc(t('open', { site: d.site }))} ${ic('out')}</a></p>${where}`)
    : step(3, t(d.kind === 'csc' ? 'csc' : 'office'), `<p class="lead">${esc(t(d.kind === 'csc' ? 'cscText' : 'officeText'))}</p><div style="margin-top:10px">${where}</div>`);
  app.innerHTML = `<section class="cover"><span class="eyebrow">${t('apply')}</span><h2>${esc(d.scheme)}</h2><div class="sub">${esc([d.name, d.amount && '₹' + Math.round(d.amount).toLocaleString('en-IN')].filter(Boolean).join(' · '))}</div>
      ${saved ? '' : `<p style="margin:12px 0 0">${t(on ? 'lead' : 'leadOff')}</p>`}</section>
    ${saved ? `<section class="card" role="status"><h2>${ic('check')}${t('saved')}</h2><p style="margin:8px 0 0"><b>${esc(d.applied.bank)}</b>${d.applied.ref ? `<br><span class="refno">${esc(d.applied.ref)}</span>` : ''}</p>
      <p class="lead" style="margin-top:8px">${t('savedText')}${d.village ? ' ' + esc(t('savedVillage', { v: d.village })) : ''}</p><button class="linkbtn" type="button" id="fix">${t('fix')}</button></section>` : ''}
    ${step(1, t('details'), `<p class="lead">${t('tap')}</p><div class="formgrid" style="margin-top:12px">${d.form.map((x, i) => `<div class="fitem"><div><span>${esc(x.label)}</span><b>${esc(x.value)}</b></div><button class="copy" type="button" data-copy="${i}" aria-label="Copy ${esc(x.label)}">${ic('copy')}</button></div>`).join('')}</div>`)}
    ${step(2, t('docs'), (d.pdf ? `<p class="lead">${esc(d.pdf.pages.join(' · '))}</p>${docKey ? `<p style="margin:12px 0 0"><button class="btn" type="button" id="pdf">${ic('down')}${t('save')}</button></p><p class="err" id="pdfErr" role="alert"></p>${d.pdf.masked ? `<p class="small muted" style="margin:0">${t('masked')}</p>` : ''}` : `<p class="lead" style="margin-top:8px">${t('noKey')}</p>`}` : `<p class="lead">${t('noDocs')}</p>`)
      + (d.carry.length ? `<h3>${t('also')}</h3><ul class="keep">${d.carry.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''))}
    ${go}
    ${saved ? '' : step(4, t('number'), `<p class="lead">${t('numberText')}</p><form id="nf" class="fields" autocomplete="off">
      ${on || d.kind === 'csc' ? '' : `<div class="field"><label for="bank">${t('f_office')}</label><input id="bank" name="bank" maxlength="80" required value="${esc(d.applied?.bank || '')}"></div>`}
      <div class="field"><label for="ref">${t('f_ref')}${on ? '' : t('opt')}</label><input id="ref" name="ref" maxlength="40" ${on ? 'required' : ''} value="${esc(d.applied?.ref || '')}"></div>
      ${on ? `<div class="field"><label for="bank">${t('f_bank')}</label><input id="bank" name="bank" maxlength="80" value="${esc(d.applied && d.applied.bank !== d.siteName ? d.applied.bank : '')}"></div>` : ''}
      <p class="err" id="nErr" role="alert"></p><button class="btn primary block" type="submit">${ic('check')}${t('done')}</button></form>`)}
    <p class="small muted" style="margin:18px 2px 0">${t('foot')}</p>`;
  dock.hidden = saved || !on;
  const bar = label => { dock.firstElementChild.innerHTML = label; };
  const toNumber = () => { bar(`<button class="btn primary block" type="button">${t('done')}</button>`); dock.querySelector('button').onclick = () => { $('nf').scrollIntoView({ behavior: 'smooth', block: 'center' }); $('ref').focus({ preventScroll: true }); dock.hidden = true; }; };
  if (on && !saved) { bar(`<a class="btn accent block" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer" data-go>${esc(t('open', { site: d.site }))} ${ic('out')}</a>`); if (editing) dock.hidden = true; }
  document.querySelectorAll('[data-go]').forEach(a => a.addEventListener('click', () => setTimeout(toNumber, 300)));   // back from the site, the next thing is the number
  document.querySelectorAll('[data-copy]').forEach(b => { b.onclick = async () => {
    const v = plain(d.form[Number(b.dataset.copy)].value);
    try { await navigator.clipboard.writeText(v); } catch { const r = document.createRange(); r.selectNodeContents(b.parentElement.querySelector('b')); getSelection().removeAllRanges(); getSelection().addRange(r); return; }
    b.classList.add('done'); b.innerHTML = ic('check'); $('say').textContent = `${t('copied')}: ${v}`; setTimeout(() => { b.classList.remove('done'); b.innerHTML = ic('copy'); }, 1400);
  }; });
  if ($('pdf')) $('pdf').onclick = e => savePdf(e.currentTarget);
  if ($('fix')) $('fix').onclick = () => { draw(true); $('nf').scrollIntoView({ block: 'center' }); $('ref').focus({ preventScroll: true }); };
  if ($('nf')) $('nf').onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('[type=submit]'), f = Object.fromEntries(new FormData(e.target)); b.disabled = true; $('nErr').textContent = '';
    try { d.applied = (await api({ action: 'apply-done', ref: f.ref.trim(), bank: (f.bank || '').trim() })).applied; draw(); scrollTo({ top: 0, behavior: 'smooth' }); }
    catch (x) { b.disabled = false; $('nErr').textContent = x.message; }
  };
}
(async () => {
  try { d = await api({ action: 'apply-get' }); lang = d.lang || 'en'; draw(); }
  catch (e) { app.innerHTML = `<div class="card"><h2>${esc(W.apply.en)}</h2><p class="lead">${esc(e.message)}</p></div>`; }
})();
