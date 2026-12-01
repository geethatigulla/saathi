// Pulls the few details Saathi needs out of text read on the phone (Tesseract), so no document photo has to leave it.
// Pure functions (no browser APIs), unit-tested in tests/docread.test.js. The owner always confirms or fixes the result.

const NOISE = /GOVERNMENT|GOVT|INDIA|INCOME\s*TAX|DEPARTMENT|PERMANENT|ACCOUNT\s*NUMBER|CARD|UNIQUE|IDENTIFICATION|AUTHORITY|AADHAAR|MALE|FEMALE|DOB|BIRTH|FATHER|SIGNATURE|BANK|BRANCH|IFSC|SAVINGS|PASSBOOK|QUOTATION|INVOICE|SAMPLE|SPECIMEN|ADDRESS|TOTAL|GST|DATE|VALID|MOBILE|PHONE|COLLEGE|UNIVERSITY|INSTITUTE|AUTONOMOUS|SCHOOL|ENGINEERING|TECHNOLOGY|STUDENT|IDENTITY|PRINCIPAL|REGISTRAR|AFFILIATED|ACCREDITED|LIMITED|PVT|COMPANY/i;
const clean = s => String(s || '').replace(/[|_~`'"“”‘’]/g, ' ').replace(/\s+/g, ' ').trim();
const linesOf = text => String(text || '').split(/\r?\n/).map(clean).filter(Boolean);
/** Phone cameras make OCR confuse letters and digits inside numbers (O/0, I/1, S/5, B/8). Fix them only in tokens that are at least half digits. */
export function fixDigits(text) {
  return String(text || '').replace(/[0-9OoIlSBZ|]{4,}/g, tok => ((tok.match(/\d/g) || []).length >= tok.length * 0.5
    ? tok.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2') : tok));
}
/** A plausible printed name: 2–40 letters and spaces, mostly capitals or title case, not a header word. */
function nameLike(s) {
  const t = clean(s).replace(/[^A-Za-z .]/g, '').replace(/\s+/g, ' ').trim();
  if (t.length < 3 || t.length > 40 || NOISE.test(t)) return null;
  const words = t.split(' ').filter(w => w.length >= 1);
  if (!words.length || words.length > 5) return null;
  if (!words.every(w => /^[A-Z][A-Za-z.]*$/.test(w))) return null;
  return t.toUpperCase();
}
/** Text after a label such as "Name:" on the same line, or on the next line. */
function afterLabel(lines, re) {
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(re);
    if (!m) continue;
    const rest = clean(lines[i].slice(m.index + m[0].length).replace(/^[:\-\s]+/, ''));
    if (rest) return rest;
    if (lines[i + 1]) return lines[i + 1];
  }
  return null;
}
function lastDigits(text, minLen) {
  const runs = (String(text).replace(/[ \-]/g, '').match(/\d{9,18}/g) || []).filter(r => r.length >= minLen);
  return runs.length ? runs.sort((a, b) => b.length - a.length)[0].slice(-4) : null;
}

export function readAadhaar(raw) {
  const text = fixDigits(raw), lines = linesOf(raw);
  // Full number (4 4 4), or UIDAI's masked form "XXXX XXXX 1234"
  const m = String(text).match(/\b\d{4} ?\d{4} ?(\d{4})\b/) || String(text).match(/[xX*]{4} ?[xX*]{4} ?(\d{4})\b/);
  const yob = (String(text).match(/(?:DOB|Date of Birth|Year of Birth|YOB|जन्म|ಜನ್ಮ)[^\d]{0,20}(?:\d{1,2}[\/\-.]\d{1,2}[\/\-.])?((?:19|20)\d{2})/i) || [])[1] || null;
  let name = nameLike(afterLabel(lines, /\bname\b/i) || '');
  if (!name) { // on real cards the English name is the line just above the DOB line
    const i = lines.findIndex(l => /DOB|Birth|YOB|जन्म|ಜನ್ಮ/i.test(l));
    for (let j = i - 1; j >= 0 && j >= i - 3 && !name; j--) name = nameLike(lines[j]);
  }
  if (!name) for (const l of lines) { name = nameLike(l); if (name) break; }
  return { name, idLast4: m ? m[1] : null, dobOrYear: yob };
}
export function readPan(text) {
  const lines = linesOf(text);
  const flat = String(text).toUpperCase().replace(/\s/g, '');
  const fixed = flat.replace(/([A-Z]{5})([0-9OISBZ]{4})([A-Z])/, (m, a, b, c) => a + b.replace(/O/g, '0').replace(/I/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2') + c);
  const pan = (flat.match(/[A-Z]{5}\d{4}[A-Z]/) || fixed.match(/[A-Z]{5}\d{4}[A-Z]/) || [])[0] || null;
  const masked = !pan && (String(text).toUpperCase().match(/[X*]{5}(\d{4})[A-Z]/) || [])[1];
  let name = nameLike(afterLabel(lines, /\bname\b(?!.*father)/i) || '');
  if (!name) for (const l of lines) { if (/father/i.test(l)) break; name = nameLike(l); if (name) break; }
  return { name, idLast4: pan ? pan.slice(5, 9) : masked || null };
}
export function readPassbook(raw) {
  const text = fixDigits(raw), lines = linesOf(raw);
  const name = nameLike(afterLabel(lines, /(account\s*holder|a\/?c\s*holder|customer\s*name|\bname\b)/i) || '') || lines.map(nameLike).find(Boolean) || null;
  return { name, idLast4: lastDigits(text, 9) };
}
export function readQuotation(raw) {
  const lines = linesOf(fixDigits(raw));
  const vendor = clean((afterLabel(lines, /\b(from|seller|supplier|vendor)\b/i) || lines.find(l => /[A-Z]{3,}/.test(l) && !/QUOTATION|INVOICE|SAMPLE/i.test(l)) || '').replace(/[,;].*$/, '')) || null;
  const amountOf = s => { const m = String(s).replace(/,/g, '').match(/(?:rs\.?|₹|inr)?\s*(\d{3,9}(?:\.\d{1,2})?)/i); return m ? Math.round(Number(m[1])) : null; };
  const totalLine = lines.find(l => /total|grand|amount/i.test(l));
  let amount = totalLine ? amountOf(totalLine.replace(/\(.*?\)/g, '')) : null;
  if (!amount) amount = Math.max(0, ...lines.filter(l => /rs|₹|inr/i.test(l)).map(amountOf).filter(Boolean)) || null;
  return { vendor, amount };
}
/** Does the text read from a photo look like the document asked for? Each type needs at least one strong sign,
 *  so a college ID, a ration card or a random photo is not accepted as an Aadhaar or PAN card. */
export function looksLike(doc, raw) {
  const t = fixDigits(raw), u = t.toUpperCase().replace(/\s+/g, ' ');
  const signs = {
    aadhaar: [/\b\d{4} ?\d{4} ?\d{4}\b/, /[X*]{4} ?[X*]{4} ?\d{4}/, /AADHAAR|AADHAR|UIDAI|UNIQUE IDENTIFICATION|आधार|ಆಧಾರ್|ఆధార్/, /\bVID\b ?:? ?\d{4}/],
    pan: [/\b[A-Z]{5}\d{4}[A-Z]\b/, /INCOME ?TAX|PERMANENT ACCOUNT|आयकर|ಆದಾಯ ತೆರಿಗೆ/],
    passbook: [/IFSC|\bA\/?C\b|ACCOUNT ?(NO|NUMBER|HOLDER)|SAVINGS|PASSBOOK|\bCIF\b|CUSTOMER ?ID|ಉಳಿತಾಯ|बचत|खाता/],
    quotation: [/QUOTATION|INVOICE|ESTIMATE|PROFORMA|\bBILL\b|GSTIN|GRAND TOTAL|\bTOTAL\b|\bAMOUNT\b/, /(RS\.?|₹|INR) ?\d/]
  }[doc] || [];
  const hits = signs.filter(re => re.test(u)).length;
  if (doc === 'passbook') return hits >= 1 && /\d{9,18}/.test(t.replace(/[ -]/g, ''));
  return hits >= 1;
}
export const READERS = { aadhaar: readAadhaar, pan: readPan, passbook: readPassbook, quotation: readQuotation };
