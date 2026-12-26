// Masks ID and account numbers on a document photo, on the phone, before it is uploaded, stored or read by the AI.
// UIDAI rules allow an Aadhaar number to be kept only with the first 8 digits hidden; we hide every digit except the last 4
// of any long number (Aadhaar, VID, account number).
//   1. A text reader (Tesseract.js, Apache-2.0) runs on the phone and finds long numbers.
//   2. The owner sees the photo with black boxes placed, can draw more boxes or remove one, then taps Done.
//   3. Only the masked image leaves this function.
// findSensitive() is pure and has unit tests (tests/mask.test.js).
import { TE } from '../shared/telugu.js';

const TESSERACT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

/** Keep only digits from a word, if the word is mostly digits. */
function digitsOf(text) {
  const t = String(text || '').trim();
  const d = t.replace(/\D/g, '');
  return d.length && d.length / t.replace(/\s/g, '').length >= 0.7 ? d : '';
}
/** The digits of one word and where they are. The reader often joins a label to its number ("AccountNo:30981234567731"):
 *  then only the number counts. at(n): the x position just after the word's nth digit. */
function numberIn(word) {
  const t = String(word.text || '').trim(), b = word.bbox, all = digitsOf(t);
  const m = all ? null : t.match(/[:.#)](\d[\d-]*)$/) || t.match(/(\d{9,})/);
  if (!all && !m) return null;
  const from = all ? 0 : t.lastIndexOf(m[1]), part = all ? t : m[1], ends = [...part].flatMap((c, i) => (/\d/.test(c) ? [from + i + 1] : []));
  const x = chars => b.x0 + (b.x1 - b.x0) * chars / t.length;
  return { d: part.replace(/\D/g, ''), joined: !all, bbox: { ...b, x0: x(Math.max(0, from - 1)) }, at: n => x(ends[n - 1]) };
}

/**
 * lines: [{ words: [{ text, bbox: {x0,y0,x1,y1} }] }]  ->  boxes to black out [{x,y,w,h}].
 * A run of consecutive digit words on one line with 9 or more digits in total is treated as an ID or account number:
 * everything except the last 4 digits is covered.
 */
export function findSensitive(lines, pad = 3) {
  const boxes = [];
  for (const line of lines || []) {
    const words = line.words || [];
    let run = [];
    const flush = () => {
      const total = run.reduce((s, w) => s + w.d.length, 0);
      if (total >= 9) {
        run.forEach((w, i) => {
          const b = w.bbox; let x1 = b.x1;
          if (i === run.length - 1) {
            if (w.d.length <= 4) return; // the last group of 4 stays visible
            x1 = w.at(w.d.length - 4);
          }
          boxes.push({ x: b.x0 - pad, y: b.y0 - pad, w: x1 - b.x0 + pad * 2, h: b.y1 - b.y0 + pad * 2 });
        });
      }
      run = [];
    };
    for (const w of words) {
      const n = numberIn(w);
      if (!n || n.joined) flush();   // a label starts a new number
      if (n) run.push(n);
    }
    flush();
  }
  return boxes;
}

/* ---------- text reader (loaded only when a document is photographed) ---------- */
let workerP = null;
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.crossOrigin = 'anonymous'; s.onload = res; s.onerror = () => rej(new Error('Text reader could not load')); document.head.appendChild(s); });
}
function reader() {
  if (!workerP) {
    workerP = (async () => {
      if (!window.Tesseract) await loadScript(TESSERACT);
      // Full English reading (no digit whitelist, which would turn names into digits and hide them).
      return window.Tesseract.createWorker('eng');
    })().catch(e => { workerP = null; throw e; });
  }
  return workerP;
}
/** Start loading the text reader early (for example when the documents step begins). */
export function warmUp() { reader().catch(() => { /* manual masking still works */ }); }

async function detect(canvas, keep) {
  const w = await reader();
  const { data } = await w.recognize(canvas);
  if (keep) keep.text = data.text || '';
  return findSensitive(data.lines || []);
}
/** Prepares a phone photo for reading: right size, greyscale, stretched contrast, optional quarter turn. */
function prepare(bmp, turn = 0) {
  const longSide = Math.max(bmp.width, bmp.height);
  const k = longSide < 1400 ? 1400 / longSide : longSide > 2200 ? 2200 / longSide : 1; // small photos read badly; huge ones are slow
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const cv = document.createElement('canvas');
  cv.width = turn % 2 ? h : w; cv.height = turn % 2 ? w : h;
  const g = cv.getContext('2d');
  g.translate(cv.width / 2, cv.height / 2); g.rotate(turn * Math.PI / 2); g.drawImage(bmp, -w / 2, -h / 2, w, h);
  const img = g.getImageData(0, 0, cv.width, cv.height), d = img.data;
  let lo = 255, hi = 0; const grey = new Uint8ClampedArray(d.length / 4);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; grey[j] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
  const span = Math.max(40, hi - lo);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const v = Math.max(0, Math.min(255, (grey[j] - lo) * 255 / span)); d[i] = d[i + 1] = d[i + 2] = v; }
  g.setTransform(1, 0, 0, 1, 0, 0); g.putImageData(img, 0, 0);
  return cv;
}
/** Reads all the text on a photo, on the phone. Used to fill in details without sending the photo anywhere.
 *  turn: 0-3 quarter turns, for cards photographed sideways. */
export async function readText(blob, turn = 0) {
  const bmp = await createImageBitmap(blob);
  const w = await reader();
  const { data } = await w.recognize(prepare(bmp, turn));
  return data.text || '';
}

/* ---------- editor ---------- */
const TXT = {
  title: { en: 'Hide your ID number', kn: 'ನಿಮ್ಮ ಸಂಖ್ಯೆ ಮುಚ್ಚಿ', hi: 'अपना नंबर छिपाएँ' },
  account: { en: 'Hide your bank account number', kn: 'ನಿಮ್ಮ ಬ್ಯಾಂಕ್ ಖಾತೆ ಸಂಖ್ಯೆ ಮುಚ್ಚಿ', hi: 'अपना बैंक खाता नंबर छिपाएँ' },
  finding: { en: 'Looking for ID and account numbers…', kn: 'ಸಂಖ್ಯೆಗಳನ್ನು ಹುಡುಕುತ್ತಿದ್ದೇನೆ…', hi: 'नंबर ढूँढ रहे हैं…' },
  found: { en: 'I covered the number. Only the last 4 digits show. Check it, then tap Done.', kn: 'ಸಂಖ್ಯೆ ಮುಚ್ಚಿದ್ದೇನೆ. ಕೊನೆಯ 4 ಅಂಕಿ ಮಾತ್ರ ಕಾಣುತ್ತೆ. ನೋಡಿ, ನಂತರ "ಆಯ್ತು" ಒತ್ತಿ.', hi: 'नंबर ढक दिया। सिर्फ़ आख़िरी 4 अंक दिखते हैं। देखें, फिर "हो गया" दबाएँ।' },
  manual: { en: 'Draw a box over the number with your finger. Leave the last 4 digits showing.', kn: 'ಬೆರಳಿನಿಂದ ಸಂಖ್ಯೆಯ ಮೇಲೆ ಚೌಕ ಎಳೆಯಿರಿ. ಕೊನೆಯ 4 ಅಂಕಿ ಕಾಣಲಿ.', hi: 'उंगली से नंबर पर एक बॉक्स बनाइए। आख़िरी 4 अंक दिखने दें।' },
  need: { en: 'Cover the number first.', kn: 'ಮೊದಲು ಸಂಖ್ಯೆ ಮುಚ್ಚಿ.', hi: 'पहले नंबर ढकिए।' },
  more: { en: 'I found more digits and covered them too. Check again.', kn: 'ಇನ್ನಷ್ಟು ಅಂಕಿ ಸಿಕ್ಕಿತು, ಅದನ್ನೂ ಮುಚ್ಚಿದೆ. ಮತ್ತೆ ನೋಡಿ.', hi: 'और अंक मिले, उन्हें भी ढक दिया। फिर से देखें।' },
  clear: { en: 'Clear', kn: 'ಅಳಿಸಿ', hi: 'हटाएँ' },
  cancel: { en: 'Cancel', kn: 'ರದ್ದು', hi: 'रद्द' },
  done: { en: 'Done', kn: 'ಆಯ್ತು', hi: 'हो गया' },
  note: { en: 'Only this covered photo leaves your phone.', kn: 'ಮುಚ್ಚಿದ ಈ ಫೋಟೋ ಮಾತ್ರ ನಿಮ್ಮ ಫೋನ್‌ನಿಂದ ಹೋಗುತ್ತೆ.', hi: 'सिर्फ़ यह ढकी हुई फ़ोटो आपके फ़ोन से जाती है।' }
};

/**
 * Opens the masking editor. Resolves to {blob, url, boxes, auto, text} with the masked JPEG and the text read from the
 * original photo (on the phone), or null if cancelled.
 * required: the owner cannot finish without at least one box (Aadhaar, passbook). title: 'title' or 'account' (TXT above).
 */
export async function maskPhoto(blob, { lang = 'en', required = true, title = 'title' } = {}) {
  const t = k => TXT[k][lang] || (lang === 'te' && TE[TXT[k].en]) || TXT[k].en;
  const bmp = await createImageBitmap(blob);
  const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
  const g = cv.getContext('2d');
  let boxes = [], drag = null, auto = false; const seen = { text: '' };

  const ov = document.createElement('div');
  ov.className = 'mask-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', t(title));
  ov.innerHTML = `<div class="mask-box"><div class="mask-head"><b>${t(title)}</b></div>
    <div class="mask-stage"></div>
    <p class="mask-msg" aria-live="polite">${t('finding')}</p>
    <p class="mask-note">${t('note')}</p>
    <div class="mask-btns"><button type="button" class="mask-b ghost" data-m="cancel">${t('cancel')}</button><button type="button" class="mask-b ghost" data-m="clear">${t('clear')}</button><button type="button" class="mask-b" data-m="done">${t('done')}</button></div></div>`;
  ov.querySelector('.mask-stage').appendChild(cv);
  document.body.appendChild(ov);
  const msg = ov.querySelector('.mask-msg');

  const paint = () => {
    g.drawImage(bmp, 0, 0);
    g.fillStyle = '#000'; boxes.forEach(b => g.fillRect(b.x, b.y, b.w, b.h));
    if (drag && drag.w) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(drag.x, drag.y, drag.w, drag.h); }
  };
  const norm = b => ({ x: Math.min(b.x, b.x + b.w), y: Math.min(b.y, b.y + b.h), w: Math.abs(b.w), h: Math.abs(b.h) });
  const pt = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
  paint();

  cv.addEventListener('pointerdown', e => { e.preventDefault(); cv.setPointerCapture(e.pointerId); const p = pt(e); drag = { x: p.x, y: p.y, w: 0, h: 0, sx: p.x, sy: p.y }; });
  cv.addEventListener('pointermove', e => { if (!drag) return; const p = pt(e); drag.w = p.x - drag.sx; drag.h = p.y - drag.sy; paint(); });
  cv.addEventListener('pointerup', e => {
    if (!drag) return; const p = pt(e); const d = norm(drag); drag = null;
    if (d.w < 12 || d.h < 8) { // a tap: remove the box under the finger
      const i = boxes.findIndex(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
      if (i >= 0) boxes.splice(i, 1);
    } else boxes.push(d);
    paint();
  });

  // Find numbers automatically; if the reader is unavailable, the owner masks by hand.
  detect(cv, seen).then(found => {
    if (!ov.isConnected) return;
    if (found.length) { boxes.push(...found); auto = true; msg.textContent = t('found'); } else msg.textContent = t('manual');
    paint();
  }).catch(() => { if (ov.isConnected) msg.textContent = t('manual'); });

  return new Promise(resolve => {
    ov.addEventListener('click', async e => {
      const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return;
      if (m === 'cancel') { ov.remove(); resolve(null); return; }
      if (m === 'clear') { boxes = []; auto = false; paint(); msg.textContent = t('manual'); return; }
      if (required && !boxes.length) { msg.textContent = t('need'); return; }
      // Check once more: anything still readable as a long number gets covered, and the owner looks again.
      const btn = e.target; btn.disabled = true;
      try {
        paint();
        const left = await Promise.race([detect(cv), new Promise(r => setTimeout(() => r([]), 6000))]);
        if (left.length) { boxes.push(...left); paint(); msg.textContent = t('more'); btn.disabled = false; return; }
      } catch { /* reader unavailable: keep the owner's boxes */ }
      paint();
      const out = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.86));
      ov.remove();
      resolve({ blob: out, url: URL.createObjectURL(out), boxes: boxes.length, auto, text: seen.text });
    });
  });
}
