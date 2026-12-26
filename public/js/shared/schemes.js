// Saathi's scheme catalog: which live central and state schemes an owner may be eligible for, what they get,
// where to apply, and the documents each one needs. Fixed rules only, no AI. Every scheme lists its sources.
// "paused" and "closed" schemes are shown but not offered. The Saathi team's own changes to status, last date, where to
// apply, links and note (Admin > Schemes, server/core/schemes.js) are laid over this list by withChanges, below.

import { TE } from './telugu.js';

const L = (en, kn, hi, te) => ({ en, kn: kn || en, hi: hi || en, te: te || TE[en] || en });
/** The day every scheme below was last checked by hand. Move it only after checking all of them. */
export const CHECKED_DAY = '2026-12-01';

/** The 18 PM Vishwakarma trades, as plain words owners might use. */
export const VISHWAKARMA_TRADES = ['tailor', 'carpenter', 'boat maker', 'armourer', 'blacksmith', 'hammer and tool kit maker', 'locksmith', 'sculptor', 'stone carver', 'stone breaker', 'goldsmith', 'potter', 'cobbler', 'mason', 'basket, mat or broom maker', 'doll and toy maker', 'barber', 'garland maker', 'washerman', 'fishing net maker'];

// Documents the owner photographs on the safe page (read on the phone), and documents they carry when applying.
const PHOTO = { aadhaar: 'aadhaar', pan: 'pan', passbook: 'passbook', quotation: 'quotation' };
const D = {
  photos2: L('2 passport photos', '2 ಪಾಸ್‌ಪೋರ್ಟ್ ಫೋಟೋ', '2 पासपोर्ट फ़ोटो'),
  address: L('Address proof', 'ವಿಳಾಸ ಪುರಾವೆ', 'पते का सबूत'),
  bizProof: L('Business licence or Udyam (if any)', 'ವ್ಯಾಪಾರ ಪರವಾನಗಿ ಅಥವಾ ಉದ್ಯಮ್ (ಇದ್ದರೆ)', 'कारोबार लाइसेंस या उद्यम (अगर हो)'),
  statement6: L('Bank statement, last 6 months', 'ಕಳೆದ 6 ತಿಂಗಳ ಬ್ಯಾಂಕ್ ಸ್ಟೇಟ್‌ಮೆಂಟ್', 'पिछले 6 महीने का बैंक स्टेटमेंट'),
  project: L('Project report', 'ಯೋಜನಾ ವರದಿ', 'प्रोजेक्ट रिपोर्ट'),
  caste: L('Caste certificate', 'ಜಾತಿ ಪ್ರಮಾಣಪತ್ರ', 'जाति प्रमाणपत्र'),
  income: L('Income certificate', 'ಆದಾಯ ಪ್ರಮಾಣಪತ್ರ', 'आय प्रमाणपत्र'),
  vendorId: L('Vending certificate or Letter of Recommendation from your town office', 'ಪಟ್ಟಣ ಕಚೇರಿಯ ವ್ಯಾಪಾರ ಪ್ರಮಾಣಪತ್ರ ಅಥವಾ ಶಿಫಾರಸು ಪತ್ರ', 'नगर कार्यालय का वेंडिंग प्रमाणपत्र या सिफ़ारिश पत्र'),
  upi: L('UPI ID linked to your bank account', 'ಬ್ಯಾಂಕ್ ಖಾತೆಗೆ ಜೋಡಿಸಿದ UPI ID', 'बैंक खाते से जुड़ा UPI ID'),
  mobileAadhaar: L('Mobile number linked to Aadhaar', 'ಆಧಾರ್‌ಗೆ ಜೋಡಿಸಿದ ಮೊಬೈಲ್', 'आधार से जुड़ा मोबाइल नंबर'),
  ration: L('Ration card (or Aadhaar of all family members)', 'ಪಡಿತರ ಚೀಟಿ (ಅಥವಾ ಕುಟುಂಬದವರ ಆಧಾರ್)', 'राशन कार्ड (या परिवार के सभी आधार)'),
  shgBooks: L('SHG account books (6 months)', 'SHG ಲೆಕ್ಕ ಪುಸ್ತಕ (6 ತಿಂಗಳು)', 'SHG खाता बही (6 महीने)'),
  shgForm: L('Bank loan form, filled with your SHG', 'SHG ಜೊತೆ ತುಂಬಿದ ಬ್ಯಾಂಕ್ ಸಾಲ ಅರ್ಜಿ', 'SHG के साथ भरा बैंक लोन फ़ॉर्म')
};

const fmtL = n => (n >= 100000 ? `₹${n % 100000 ? (n / 100000).toFixed(1) : n / 100000} lakh` : `₹${n.toLocaleString('en-IN')}`);
const loanOf = p => p.acceptedAmount || p.loanAmount || p.projectCost || 0;
const isSCST = p => ['SC', 'ST'].includes(p.socialCategory);

/**
 * Each scheme: { id, name, level, state?, status: 'live'|'paused', note?, applyAt, sources[], check(p) -> {status, why?},
 *   benefit(p) -> L, photos(p) -> [doc ids], carry(p) -> [L] }
 * cheapUpTo: the first loan of a scheme with cheaper interest than MUDRA; "suggest one" prefers it for amounts up to this.
 * check() statuses: 'eligible', 'check' (likely, one thing to confirm), 'not'.
 */
export const SCHEMES = [
  {
    id: 'mudra', name: 'MUDRA loan', level: 'central', status: 'live',
    applyAt: L('Any bank branch, or jansamarth.in', 'ಯಾವುದೇ ಬ್ಯಾಂಕ್ ಶಾಖೆ, ಅಥವಾ jansamarth.in', 'किसी भी बैंक शाखा में, या jansamarth.in'),
    sources: ['https://www.myscheme.gov.in/schemes/pmmy', 'https://www.mudra.org.in/'],
    check(p) {
      const n = loanOf(p);
      if (p.loanOverdue) return { status: 'not', why: 'a loan is overdue' };
      if (!n) return { status: 'check' };
      if (n > 2000000) return { status: 'not', why: 'above ₹20 lakh' };
      if (n > 1000000) return { status: 'check', why: 'Tarun Plus needs a repaid Tarun loan' };
      if (p.loanOverdue == null) return { status: 'check', why: 'no loan is overdue' };
      return { status: 'eligible' };
    },
    tier(p) { const n = loanOf(p); return n <= 50000 ? 'Shishu' : n <= 500000 ? 'Kishore' : n <= 1000000 ? 'Tarun' : 'Tarun Plus'; },
    benefit(p) {
      const t = this.tier(p), max = { Shishu: 50000, Kishore: 500000, Tarun: 1000000, 'Tarun Plus': 2000000 }[t];
      return L(`${t}: loan up to ${fmtL(max)}, no collateral (CGFMU guarantee)`, `${t}: ${fmtL(max)} ವರೆಗೆ ಸಾಲ, ಆಸ್ತಿ ಅಡಮಾನ ಬೇಡ (CGFMU ಖಾತರಿ)`, `${t}: ${fmtL(max)} तक लोन, कोई गिरवी नहीं (CGFMU गारंटी)`, `${t}: ${fmtL(max)} వరకు లోన్, తాకట్టు అవసరం లేదు (CGFMU హామీ)`);
    },
    photos(p) { return [PHOTO.aadhaar, PHOTO.pan, PHOTO.passbook, PHOTO.quotation]; },
    carry(p) { const big = loanOf(p) > 50000; return [D.photos2, D.address, D.bizProof, ...(big ? [D.statement6, D.project] : [])]; }
  },
  {
    id: 'svanidhi', name: 'PM SVANidhi', level: 'central', status: 'live', cheapUpTo: 15000,
    applyAt: L('pmsvanidhi.mohua.gov.in or a CSC', 'pmsvanidhi.mohua.gov.in ಅಥವಾ CSC', 'pmsvanidhi.mohua.gov.in या CSC'),
    sources: ['https://pmsvanidhi.mohua.gov.in/Home/PreApplication', 'https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/dec/doc20251220739401.pdf'],
    check(p) { return p.activityId === 'vending' ? { status: 'eligible' } : { status: 'not', why: 'only for street vendors' }; },
    benefit() { return L('₹15,000 first loan (then ₹25,000, ₹50,000), 7% interest subsidy, cashback on digital payments', '₹15,000 ಮೊದಲ ಸಾಲ (ನಂತರ ₹25,000, ₹50,000), 7% ಬಡ್ಡಿ ಸಹಾಯಧನ, ಡಿಜಿಟಲ್ ಪಾವತಿಗೆ ಕ್ಯಾಶ್‌ಬ್ಯಾಕ್', '₹15,000 पहला लोन (फिर ₹25,000, ₹50,000), 7% ब्याज सब्सिडी, डिजिटल भुगतान पर कैशबैक'); },
    photos() { return [PHOTO.aadhaar, PHOTO.passbook]; },
    carry() { return [D.vendorId, D.mobileAadhaar, D.upi]; }
  },
  {
    id: 'vishwakarma', name: 'PM Vishwakarma', level: 'central', status: 'live', cheapUpTo: 100000,
    note: L('New registrations may be limited: check at a CSC', 'ಹೊಸ ನೋಂದಣಿ ಸೀಮಿತವಿರಬಹುದು: CSC ಯಲ್ಲಿ ಕೇಳಿ', 'नए रजिस्ट्रेशन सीमित हो सकते हैं: CSC पर पूछें'),
    applyAt: L('A Common Service Centre (CSC), or pmvishwakarma.gov.in', 'CSC ಕೇಂದ್ರ, ಅಥವಾ pmvishwakarma.gov.in', 'CSC केंद्र, या pmvishwakarma.gov.in'),
    sources: ['https://pmvishwakarma.gov.in/', 'https://myscheme.gov.in/schemes/pmv'],
    check(p) {
      if (!p.vishwakarmaTrade) return { status: 'not', why: 'only for the 18 traditional trades' };
      if (p.schemeLoan5y) return { status: 'not', why: 'had a MUDRA, PMEGP or SVANidhi loan in 5 years' };
      if (p.age && p.age < 18) return { status: 'not', why: 'under 18' };
      return { status: 'check', why: 'registration through a CSC' };
    },
    benefit() { return L('₹1 lakh loan at 5% (then ₹2 lakh), ₹15,000 toolkit, paid training', '5% ಬಡ್ಡಿಯಲ್ಲಿ ₹1 ಲಕ್ಷ ಸಾಲ (ನಂತರ ₹2 ಲಕ್ಷ), ₹15,000 ಉಪಕರಣ, ಸಂಬಳ ಸಹಿತ ತರಬೇತಿ', '5% ब्याज पर ₹1 लाख लोन (फिर ₹2 लाख), ₹15,000 टूलकिट, भत्ते के साथ ट्रेनिंग'); },
    photos() { return [PHOTO.aadhaar, PHOTO.passbook]; },
    carry() { return [D.mobileAadhaar, D.ration]; }
  },
  {
    id: 'standup', name: 'Stand-Up India', level: 'central', status: 'live',
    note: L('Renewed in Nov 2026: confirm with your bank', 'ನವೆಂಬರ್ 2026 ರಲ್ಲಿ ನವೀಕರಿಸಲಾಗಿದೆ: ಬ್ಯಾಂಕ್ ಜೊತೆ ಖಚಿತಪಡಿಸಿ', 'नवंबर 2026 में फिर शुरू: बैंक से पक्का करें'),
    applyAt: L('Any bank branch, or standupmitra.in', 'ಯಾವುದೇ ಬ್ಯಾಂಕ್ ಶಾಖೆ, ಅಥವಾ standupmitra.in', 'किसी भी बैंक शाखा में, या standupmitra.in'),
    sources: ['https://www.standupmitra.in/Home/SUISchemes', 'https://www.pmindia.gov.in/en/news_updates/cabinet-approves-continuation-of-stand-up-india-scheme/'],
    check(p) {
      if (!(p.gender === 'F' || isSCST(p))) return { status: 'not', why: 'for women and SC/ST' };
      if (!p.isNewVenture) return { status: 'not', why: 'only for a first, new business' };
      if (p.loanOverdue) return { status: 'not', why: 'a loan is overdue' };
      const n = loanOf(p);
      if (n < 1000000 || n > 10000000) return { status: 'not', why: 'loan must be ₹10 lakh to ₹1 crore' };
      return { status: 'check', why: 'bank guidelines for the new phase' };
    },
    benefit() { return L('Loan of ₹10 lakh to ₹1 crore for a new business', 'ಹೊಸ ವ್ಯಾಪಾರಕ್ಕೆ ₹10 ಲಕ್ಷದಿಂದ ₹1 ಕೋಟಿ ಸಾಲ', 'नए कारोबार के लिए ₹10 लाख से ₹1 करोड़ का लोन'); },
    photos() { return [PHOTO.aadhaar, PHOTO.pan, PHOTO.passbook, PHOTO.quotation]; },
    carry(p) { return [D.address, D.photos2, D.project, ...(isSCST(p) ? [D.caste] : [])]; }
  },
  {
    id: 'shg', name: 'SHG bank loan (DAY-NRLM)', level: 'central', status: 'live',
    applyAt: L('Your SHG\'s bank branch', 'ನಿಮ್ಮ SHG ಯ ಬ್ಯಾಂಕ್ ಶಾಖೆ', 'आपके SHG की बैंक शाखा'),
    sources: ['https://www.rbi.org.in/Scripts/BS_ViewMasCirculardetails.aspx?id=12806'],
    check(p) { return p.shgMember ? { status: 'eligible' } : { status: 'not', why: 'for SHG members' }; },
    benefit() { return L('Loan through your SHG, no collateral up to ₹20 lakh; low interest for women SHGs', 'ನಿಮ್ಮ SHG ಮೂಲಕ ಸಾಲ, ₹20 ಲಕ್ಷದವರೆಗೆ ಅಡಮಾನ ಬೇಡ; ಮಹಿಳಾ SHG ಗೆ ಕಡಿಮೆ ಬಡ್ಡಿ', 'आपके SHG के ज़रिए लोन, ₹20 लाख तक गिरवी नहीं; महिला SHG को कम ब्याज'); },
    photos() { return [PHOTO.aadhaar, PHOTO.passbook]; },
    carry() { return [D.shgBooks, D.shgForm]; }
  },
  {
    id: 'pmegp', name: 'PMEGP', level: 'central', status: 'paused',
    note: L('New applications paused: scheme renewal pending', 'ಹೊಸ ಅರ್ಜಿ ಸ್ಥಗಿತ: ಯೋಜನೆ ನವೀಕರಣ ಬಾಕಿ', 'नए आवेदन रुके हैं: योजना का नवीनीकरण बाकी'),
    applyAt: L('pmegp.msme.gov.in (when it reopens)', 'pmegp.msme.gov.in (ಮತ್ತೆ ತೆರೆದಾಗ)', 'pmegp.msme.gov.in (फिर खुलने पर)'),
    sources: ['https://pmegp.msme.gov.in/Home/Notifications', 'https://dkvib.delhi.gov.in/sites/default/files/2022-11/salient-features-of-revised-ppmegp.pdf'],
    check(p) {
      if (!p.isNewVenture) return { status: 'not' };
      const cap = p.sector === 'manufacturing' ? 5000000 : 2000000;
      return (p.projectCost || loanOf(p)) <= cap ? { status: 'eligible' } : { status: 'not' };
    },
    benefit() { return L('15–35% subsidy on a new unit', 'ಹೊಸ ಘಟಕಕ್ಕೆ 15–35% ಸಹಾಯಧನ', 'नई यूनिट पर 15–35% सब्सिडी'); },
    photos() { return []; }, carry() { return []; }
  },
  {
    id: 'pmfme', name: 'PMFME', level: 'central', status: 'paused',
    note: L('New applications paused: next phase awaiting approval', 'ಹೊಸ ಅರ್ಜಿ ಸ್ಥಗಿತ: ಮುಂದಿನ ಹಂತದ ಅನುಮೋದನೆ ಬಾಕಿ', 'नए आवेदन रुके हैं: अगले चरण की मंज़ूरी बाकी'),
    applyAt: L('pmfme.mofpi.gov.in (when it reopens)', 'pmfme.mofpi.gov.in (ಮತ್ತೆ ತೆರೆದಾಗ)', 'pmfme.mofpi.gov.in (फिर खुलने पर)'),
    sources: ['https://pmfme.mofpi.gov.in/newsletters/docs/SchemeGuidelines.pdf'],
    check(p) { return p.activityId === 'food' && !p.isNewVenture ? { status: 'eligible' } : { status: 'not' }; },
    benefit() { return L('35% subsidy (up to ₹10 lakh) for food processing units', 'ಆಹಾರ ಸಂಸ್ಕರಣಾ ಘಟಕಕ್ಕೆ 35% ಸಹಾಯಧನ (₹10 ಲಕ್ಷದವರೆಗೆ)', 'फ़ूड प्रोसेसिंग यूनिट को 35% सब्सिडी (₹10 लाख तक)'); },
    photos() { return []; }, carry() { return []; }
  },
  {
    id: 'corp', name: 'National corporation loan', level: 'central', status: 'live',
    note: L('Income limits apply: check with your state corporation', 'ಆದಾಯ ಮಿತಿ ಇದೆ: ರಾಜ್ಯ ನಿಗಮದಲ್ಲಿ ಕೇಳಿ', 'आय सीमा लागू: राज्य निगम से पूछें'),
    applyAt: L('Your state SC/ST/OBC/minority development corporation', 'ರಾಜ್ಯದ SC/ST/OBC/ಅಲ್ಪಸಂಖ್ಯಾತ ಅಭಿವೃದ್ಧಿ ನಿಗಮ', 'राज्य का SC/ST/OBC/अल्पसंख्यक विकास निगम'),
    sources: ['https://nsfdc.nic.in/', 'https://nstfdc.tribal.gov.in/', 'https://nbcfdc.gov.in/', 'https://nmdfc.org/'],
    nameFor(p) { return { SC: 'NSFDC loan (SC)', ST: 'NSTFDC loan (ST)', OBC: 'NBCFDC loan (OBC)', Minority: 'NMDFC loan (minority)' }[p.socialCategory] || 'National corporation loan'; },
    check(p) { return ['SC', 'ST', 'OBC', 'Minority'].includes(p.socialCategory) ? { status: 'check', why: 'family income limit' } : { status: 'not', why: 'for SC, ST, OBC and minority' }; },
    benefit() { return L('Low-interest term loan for self-employment', 'ಸ್ವ ಉದ್ಯೋಗಕ್ಕೆ ಕಡಿಮೆ ಬಡ್ಡಿ ಸಾಲ', 'स्वरोज़गार के लिए कम ब्याज वाला लोन'); },
    photos() { return [PHOTO.aadhaar, PHOTO.passbook, PHOTO.quotation]; },
    carry() { return [D.caste, D.income, D.project, D.photos2]; }
  },
  // ---------- Karnataka (official pages; most open once a year, and the 2026-27 calls have closed) ----------
  {
    id: 'ka_udyogini', name: 'Udyogini (KSWDC)', level: 'state', state: 'KA', status: 'closed',
    note: L('2026-27 applications closed on 30 Nov. Watch for the next call', '2026-27 ಅರ್ಜಿ ನ.30 ಕ್ಕೆ ಮುಗಿದಿದೆ. ಮುಂದಿನ ಕರೆಗೆ ಕಾಯಿರಿ', '2026-27 के आवेदन 30 नवंबर को बंद। अगली सूचना का इंतज़ार करें'),
    applyAt: L('Seva Sindhu (Grama One, Karnataka One) or the district WCD office', 'ಸೇವಾ ಸಿಂಧು (ಗ್ರಾಮ ಒನ್, ಕರ್ನಾಟಕ ಒನ್) ಅಥವಾ ಜಿಲ್ಲಾ ಮಹಿಳಾ ಮತ್ತು ಮಕ್ಕಳ ಕಚೇರಿ', 'सेवा सिंधु (ग्राम वन, कर्नाटक वन) या ज़िला WCD कार्यालय'),
    sources: ['https://kswdc.karnataka.gov.in/21/udyogini/en'],
    check(p) {
      if (p.gender !== 'F') return { status: 'not', why: 'for women' };
      if (p.age && (p.age < 18 || p.age > 55)) return { status: 'not', why: 'age 18 to 55' };
      const cap = isSCST(p) ? 200000 : 150000;
      if (p.familyIncome == null) return { status: 'check', why: 'family income limit' };
      if (p.familyIncome >= cap) return { status: 'not', why: 'family income limit' };
      return { status: 'eligible' };
    },
    benefit(p) { const pc = isSCST(p) ? 50 : 30; return L(`Bank loan ₹1–3 lakh with ${pc}% subsidy`, `₹1–3 ಲಕ್ಷ ಬ್ಯಾಂಕ್ ಸಾಲ, ${pc}% ಸಹಾಯಧನ`, `₹1–3 लाख बैंक लोन, ${pc}% सब्सिडी`, `₹1–3 లక్షల బ్యాంకు లోన్, ${pc}% సబ్సిడీ`); },
    photos() { return [PHOTO.aadhaar, PHOTO.passbook, PHOTO.quotation]; },
    carry(p) { return [D.address, D.income, D.project, ...(isSCST(p) ? [D.caste] : [])]; }
  },
  {
    id: 'ka_shramashakthi', name: 'Shramashakthi (KMDC)', level: 'state', state: 'KA', status: 'closed',
    note: L('Applications open once a year. Watch for the next call', 'ವರ್ಷಕ್ಕೊಮ್ಮೆ ಅರ್ಜಿ. ಮುಂದಿನ ಕರೆಗೆ ಕಾಯಿರಿ', 'साल में एक बार आवेदन। अगली सूचना का इंतज़ार करें'),
    applyAt: L('kmdconline.karnataka.gov.in', 'kmdconline.karnataka.gov.in', 'kmdconline.karnataka.gov.in'),
    sources: ['https://kmdc.karnataka.gov.in/22/shrama-shakthi/en'],
    check(p) {
      if (p.socialCategory !== 'Minority') return { status: 'not', why: 'for religious minorities' };
      if (p.age && (p.age < 18 || p.age > 55)) return { status: 'not', why: 'age 18 to 55' };
      if (p.familyIncome != null && p.familyIncome > 600000) return { status: 'not', why: 'family income above ₹6 lakh' };
      return { status: p.familyIncome == null ? 'check' : 'eligible', why: 'no earlier KMDC loan; no government job in family' };
    },
    benefit() { return L('₹50,000 loan at 4%, half waived if you repay on time', '4% ಬಡ್ಡಿಯಲ್ಲಿ ₹50,000 ಸಾಲ, ಸಮಯಕ್ಕೆ ಕಟ್ಟಿದರೆ ಅರ್ಧ ಮನ್ನಾ', '4% पर ₹50,000 लोन, समय पर भरने पर आधा माफ़'); },
    photos() { return [PHOTO.aadhaar, PHOTO.passbook]; },
    carry() { return [D.caste, D.income, D.project, D.photos2]; }
  },
  {
    id: 'ka_adcl_direct', name: 'Ambedkar Corporation direct loan', level: 'state', state: 'KA', status: 'closed',
    note: L('Applications open once a year. Watch for the next call', 'ವರ್ಷಕ್ಕೊಮ್ಮೆ ಅರ್ಜಿ. ಮುಂದಿನ ಕರೆಗೆ ಕಾಯಿರಿ', 'साल में एक बार आवेदन। अगली सूचना का इंतज़ार करें'),
    applyAt: L('Seva One portal, or the ADCL district office', 'ಸೇವಾ ಒನ್ ಪೋರ್ಟಲ್, ಅಥವಾ ADCL ಜಿಲ್ಲಾ ಕಚೇರಿ', 'सेवा वन पोर्टल, या ADCL ज़िला कार्यालय'),
    sources: ['https://adcl.karnataka.gov.in/23/self-employment-scheme-%28direct-loan%29/en'],
    check(p) {
      if (p.socialCategory !== 'SC') return { status: 'not', why: 'for SC' };
      const ok = ['dairy', 'shop', 'tailoring', 'vending'].includes(p.activityId);
      return ok ? { status: 'check', why: 'income limit (latest published: ₹1.5 lakh rural, ₹2 lakh urban)' } : { status: 'not', why: 'listed activities only' };
    },
    benefit() { return L('₹1 lakh: half subsidy, half loan', '₹1 ಲಕ್ಷ: ಅರ್ಧ ಸಹಾಯಧನ, ಅರ್ಧ ಸಾಲ', '₹1 लाख: आधा अनुदान, आधा लोन'); },
    photos() { return [PHOTO.aadhaar, PHOTO.passbook]; },
    carry() { return [D.caste, D.income, D.photos2]; }
  },
  {
    id: 'ka_adcl_isb', name: 'Ambedkar Corporation entrepreneurship (ISB)', level: 'state', state: 'KA', status: 'closed',
    note: L('Applications open once a year. Watch for the next call', 'ವರ್ಷಕ್ಕೊಮ್ಮೆ ಅರ್ಜಿ. ಮುಂದಿನ ಕರೆಗೆ ಕಾಯಿರಿ', 'साल में एक बार आवेदन। अगली सूचना का इंतज़ार करें'),
    applyAt: L('Seva One portal, then your bank', 'ಸೇವಾ ಒನ್ ಪೋರ್ಟಲ್, ನಂತರ ಬ್ಯಾಂಕ್', 'सेवा वन पोर्टल, फिर बैंक'),
    sources: ['https://adcl.karnataka.gov.in/24/industrial-service-business-/en'],
    check(p) { return p.socialCategory === 'SC' ? { status: 'check', why: 'age and income limits for this year\'s call' } : { status: 'not', why: 'for SC' }; },
    benefit() { return L('70% subsidy, up to ₹2 lakh, on a bank loan', 'ಬ್ಯಾಂಕ್ ಸಾಲದ ಮೇಲೆ 70% ಸಹಾಯಧನ, ₹2 ಲಕ್ಷದವರೆಗೆ', 'बैंक लोन पर 70% सब्सिडी, ₹2 लाख तक'); },
    photos() { return [PHOTO.aadhaar, PHOTO.passbook, PHOTO.quotation]; },
    carry() { return [D.caste, D.income, D.project]; }
  },
  // ---------- Andhra Pradesh (policy incentives from official orders; corporation loans and Stree Nidhi from news only) ----------
  {
    id: 'ap_msme40', name: 'AP MSME Policy 4.0 subsidy', level: 'state', state: 'AP', status: 'live',
    note: L('Paid after the unit starts. Activity must be on the eligible list', 'ಘಟಕ ಶುರುವಾದ ನಂತರ ಪಾವತಿ. ಚಟುವಟಿಕೆ ಅರ್ಹ ಪಟ್ಟಿಯಲ್ಲಿರಬೇಕು', 'यूनिट शुरू होने के बाद भुगतान। गतिविधि पात्र सूची में होनी चाहिए'),
    applyAt: L('apindustries.gov.in (incentives), via your District Industries Centre', 'apindustries.gov.in, ಜಿಲ್ಲಾ ಕೈಗಾರಿಕಾ ಕೇಂದ್ರದ ಮೂಲಕ', 'apindustries.gov.in, ज़िला उद्योग केंद्र के ज़रिए'),
    sources: ['https://apmsmeone.ap.gov.in/BhargoUploadFiles/Bhargo_MSMEONE/Policies/Industrial_Development_Policy/Operational_Guidelines.pdf'],
    special(p) { return p.gender === 'F' || ['SC', 'ST', 'OBC', 'Minority'].includes(p.socialCategory); },
    check(p) {
      if (!p.isNewVenture) return { status: 'not', why: 'investment subsidy is for new units' };
      if (['shop', 'dairy', 'vending'].includes(p.activityId)) return { status: 'not', why: 'trading and dairy farming are excluded' };
      if (p.activityId === 'food') return { status: 'not', why: 'food units use the Food Processing Policy' };
      if (p.activityId === 'tailoring' && !isSCST(p)) return { status: 'not', why: 'plain tailoring is excluded' };
      return { status: 'check', why: 'the activity must be on the eligible list' };
    },
    benefit(p) { return this.special(p) ? L('45% investment subsidy (up to ₹45 lakh) for a new unit', 'ಹೊಸ ಘಟಕಕ್ಕೆ 45% ಹೂಡಿಕೆ ಸಹಾಯಧನ (₹45 ಲಕ್ಷದವರೆಗೆ)', 'नई यूनिट पर 45% निवेश सब्सिडी (₹45 लाख तक)') : L('25% investment subsidy (up to ₹25 lakh) for a new unit', 'ಹೊಸ ಘಟಕಕ್ಕೆ 25% ಹೂಡಿಕೆ ಸಹಾಯಧನ (₹25 ಲಕ್ಷದವರೆಗೆ)', 'नई यूनिट पर 25% निवेश सब्सिडी (₹25 लाख तक)'); },
    photos() { return [PHOTO.aadhaar, PHOTO.pan, PHOTO.quotation]; },
    carry(p) { return [L('Udyam registration', 'ಉದ್ಯಮ್ ನೋಂದಣಿ', 'उद्यम रजिस्ट्रेशन'), L('Professional Tax registration', 'ವೃತ್ತಿ ತೆರಿಗೆ ನೋಂದಣಿ', 'प्रोफ़ेशनल टैक्स रजिस्ट्रेशन'), L('Project cost approved by bank or CA', 'ಬ್ಯಾಂಕ್/CA ಅನುಮೋದಿತ ಯೋಜನಾ ವೆಚ್ಚ', 'बैंक/CA से मंज़ूर प्रोजेक्ट लागत'), L('Machinery bills, and sale or lease deed of the premises', 'ಯಂತ್ರ ಬಿಲ್, ಸ್ಥಳದ ಮಾರಾಟ/ಗುತ್ತಿಗೆ ಪತ್ರ', 'मशीन बिल, और जगह का बिक्री/लीज़ डीड'), ...(isSCST(p) || p.socialCategory === 'OBC' ? [D.caste] : [])]; }
  },
  {
    id: 'ap_food40', name: 'AP Food Processing Policy 4.0 subsidy', level: 'state', state: 'AP', status: 'live',
    note: L('Paid after the unit starts. Cannot be combined with MSME Policy', 'ಘಟಕ ಶುರುವಾದ ನಂತರ ಪಾವತಿ. MSME ನೀತಿಯ ಜೊತೆ ಸೇರಿಸಲು ಆಗಲ್ಲ', 'यूनिट शुरू होने के बाद भुगतान। MSME नीति के साथ नहीं'),
    applyAt: L('apindustries.gov.in, via your District Industries Centre', 'apindustries.gov.in, ಜಿಲ್ಲಾ ಕೈಗಾರಿಕಾ ಕೇಂದ್ರದ ಮೂಲಕ', 'apindustries.gov.in, ज़िला उद्योग केंद्र के ज़रिए'),
    sources: ['https://apmsmeone.ap.gov.in/BhargoUploadFiles/Bhargo_MSMEONE/Policies/Food_Processing_Policy/Operational_Guidelines.pdf'],
    check(p) {
      if (p.activityId !== 'food') return { status: 'not', why: 'for food processing units' };
      return p.isNewVenture ? { status: 'check', why: 'the product must be on the eligible list' } : { status: 'check', why: 'for existing units, only modernisation support' };
    },
    benefit(p) { const sp = p.gender === 'F' || ['SC', 'ST', 'OBC', 'Minority'].includes(p.socialCategory); return sp ? L('45% capital subsidy (up to ₹45 lakh) for pickles, millets, dairy products and more', 'ಉಪ್ಪಿನಕಾಯಿ, ಸಿರಿಧಾನ್ಯ, ಹಾಲಿನ ಉತ್ಪನ್ನ ಮುಂತಾದವಕ್ಕೆ 45% ಸಹಾಯಧನ (₹45 ಲಕ್ಷದವರೆಗೆ)', 'अचार, मिलेट, डेयरी उत्पाद आदि पर 45% सब्सिडी (₹45 लाख तक)') : L('35% capital subsidy (up to ₹35 lakh) for pickles, millets, dairy products and more', 'ಉಪ್ಪಿನಕಾಯಿ, ಸಿರಿಧಾನ್ಯ, ಹಾಲಿನ ಉತ್ಪನ್ನ ಮುಂತಾದವಕ್ಕೆ 35% ಸಹಾಯಧನ (₹35 ಲಕ್ಷದವರೆಗೆ)', 'अचार, मिलेट, डेयरी उत्पाद आदि पर 35% सब्सिडी (₹35 लाख तक)'); },
    photos() { return [PHOTO.aadhaar, PHOTO.pan, PHOTO.quotation]; },
    carry() { return [L('Udyam registration', 'ಉದ್ಯಮ್ ನೋಂದಣಿ', 'उद्यम रजिस्ट्रेशन'), L('Professional Tax registration', 'ವೃತ್ತಿ ತೆರಿಗೆ ನೋಂದಣಿ', 'प्रोफ़ेशनल टैक्स रजिस्ट्रेशन'), L('Project cost approved by bank or CA', 'ಬ್ಯಾಂಕ್/CA ಅನುಮೋದಿತ ಯೋಜನಾ ವೆಚ್ಚ', 'बैंक/CA से मंज़ूर प्रोजेक्ट लागत'), L('Machinery bills, and sale or lease deed of the premises', 'ಯಂತ್ರ ಬಿಲ್, ಸ್ಥಳದ ಮಾರಾಟ/ಗುತ್ತಿಗೆ ಪತ್ರ', 'मशीन बिल, और जगह का बिक्री/लीज़ डीड')]; }
  },
  {
    id: 'ap_sc_corp', name: 'AP SC Corporation self-employment', level: 'state', state: 'AP', status: 'closed',
    note: L('Opens in rounds. Watch for the next one', 'ಸುತ್ತುಗಳಲ್ಲಿ ತೆರೆಯುತ್ತೆ. ಮುಂದಿನ ಸುತ್ತಿಗೆ ಕಾಯಿರಿ', 'दौर में खुलता है। अगले दौर का इंतज़ार करें'),
    applyAt: L('apsccorporation.ap.gov.in or your village/ward secretariat', 'apsccorporation.ap.gov.in ಅಥವಾ ಗ್ರಾಮ/ವಾರ್ಡ್ ಸಚಿವಾಲಯ', 'apsccorporation.ap.gov.in या गाँव/वार्ड सचिवालय'),
    sources: ['https://apsccorporation.ap.gov.in'],
    check(p) {
      if (p.socialCategory !== 'SC') return { status: 'not', why: 'for SC' };
      if (p.age && (p.age < 21 || p.age > 40)) return { status: 'not', why: 'age 21 to 40' };
      if (p.familyIncome != null && p.familyIncome > 500000) return { status: 'not', why: 'family income above ₹5 lakh' };
      return { status: p.familyIncome == null ? 'check' : 'eligible' };
    },
    benefit() { return L('Subsidy with a bank or NSFDC loan for your business', 'ವ್ಯಾಪಾರಕ್ಕೆ ಬ್ಯಾಂಕ್/NSFDC ಸಾಲದ ಜೊತೆ ಸಹಾಯಧನ', 'कारोबार के लिए बैंक/NSFDC लोन के साथ सब्सिडी'); },
    photos() { return [PHOTO.aadhaar, PHOTO.passbook]; },
    carry() { return [D.caste, D.income, D.mobileAadhaar]; }
  },
  {
    id: 'ap_bc_corp', name: 'AP BC/EWS/Kapu Corporation subsidy loan', level: 'state', state: 'AP', status: 'live',
    note: L('Rules not officially published: confirm at apobmms.apcfss.in', 'ನಿಯಮ ಅಧಿಕೃತವಾಗಿ ಪ್ರಕಟವಾಗಿಲ್ಲ: apobmms.apcfss.in ನಲ್ಲಿ ಖಚಿತಪಡಿಸಿ', 'नियम आधिकारिक रूप से प्रकाशित नहीं: apobmms.apcfss.in पर पक्का करें'),
    applyAt: L('apobmms.apcfss.in or your village/ward secretariat', 'apobmms.apcfss.in ಅಥವಾ ಗ್ರಾಮ/ವಾರ್ಡ್ ಸಚಿವಾಲಯ', 'apobmms.apcfss.in या गाँव/वार्ड सचिवालय'),
    sources: ['https://apobmms.apcfss.in'],
    check(p) { return p.socialCategory === 'OBC' ? { status: 'check', why: 'current rules and application window' } : { status: 'not', why: 'for BC, EWS and Kapu' }; },
    benefit() { return L('About 50% subsidy on a bank loan for your unit (reported)', 'ಘಟಕಕ್ಕೆ ಬ್ಯಾಂಕ್ ಸಾಲದ ಮೇಲೆ ಸುಮಾರು 50% ಸಹಾಯಧನ (ವರದಿ)', 'यूनिट के बैंक लोन पर लगभग 50% सब्सिडी (रिपोर्ट के अनुसार)'); },
    photos() { return [PHOTO.aadhaar, PHOTO.passbook]; },
    carry() { return [L('White ration card', 'ಬಿಳಿ ಪಡಿತರ ಚೀಟಿ', 'सफ़ेद राशन कार्ड'), D.caste, D.income, D.photos2]; }
  },
  {
    id: 'ap_streenidhi', name: 'Stree Nidhi loan (SHG women)', level: 'state', state: 'AP', status: 'live',
    note: L('Terms reported in news: confirm through your SHG', 'ನಿಯಮ ಸುದ್ದಿಯಲ್ಲಿ ವರದಿ: ನಿಮ್ಮ SHG ಮೂಲಕ ಖಚಿತಪಡಿಸಿ', 'शर्तें खबरों में: अपने SHG से पक्का करें'),
    applyAt: L('Through your SHG and village organisation', 'ನಿಮ್ಮ SHG ಮತ್ತು ಗ್ರಾಮ ಸಂಸ್ಥೆ ಮೂಲಕ', 'अपने SHG और ग्राम संगठन के ज़रिए'),
    sources: ['https://www.deccanchronicle.com/southern-states/andhra-pradesh/streenidhi-to-offer-loans-of-up-to-rs-3-lakh-to-women-entrepreneurs-1995617'],
    check(p) { return p.gender === 'F' && p.shgMember ? { status: 'check', why: 'up to three members per SHG' } : { status: 'not', why: 'for women in SHGs' }; },
    benefit() { return L('Loan up to ₹3 lakh at 11%, sanctioned within 48 hours', '11% ಬಡ್ಡಿಯಲ್ಲಿ ₹3 ಲಕ್ಷದವರೆಗೆ ಸಾಲ, 48 ಗಂಟೆಯಲ್ಲಿ ಮಂಜೂರು', '11% पर ₹3 लाख तक लोन, 48 घंटे में मंज़ूरी'); },
    photos() { return [PHOTO.aadhaar, PHOTO.passbook]; },
    carry() { return [D.shgBooks]; }
  }
];

/* ---------- the team's checks and changes ---------- */
/** Days since the last check: from SOON the admin page asks for a new one, from OVERDUE the chat adds "please confirm it is
 *  still open", from STALE the chat stops offering the scheme until someone has checked it. */
export const SOON = 25, OVERDUE = 30, STALE = 60;
export const dayText = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** Notes the team can choose, ready in the three languages. */
export const NOTES = {
  confirm: L('Confirm with the bank or office before you apply', 'ಅರ್ಜಿ ಹಾಕುವ ಮೊದಲು ಬ್ಯಾಂಕ್ ಅಥವಾ ಕಚೇರಿಯಲ್ಲಿ ಖಚಿತಪಡಿಸಿ', 'आवेदन से पहले बैंक या कार्यालय से पक्का करें'),
  csc: L('New registrations may be limited: check at a CSC', 'ಹೊಸ ನೋಂದಣಿ ಸೀಮಿತವಿರಬಹುದು: CSC ಯಲ್ಲಿ ಕೇಳಿ', 'नए रजिस्ट्रेशन सीमित हो सकते हैं: CSC पर पूछें'),
  income: L('Income limits apply: ask at the office', 'ಆದಾಯ ಮಿತಿ ಇದೆ: ಕಚೇರಿಯಲ್ಲಿ ಕೇಳಿ', 'आय सीमा लागू: कार्यालय से पूछें'),
  yearly: L('Applications open once a year. Watch for the next call', 'ವರ್ಷಕ್ಕೊಮ್ಮೆ ಅರ್ಜಿ. ಮುಂದಿನ ಕರೆಗೆ ಕಾಯಿರಿ', 'साल में एक बार आवेदन। अगली सूचना का इंतज़ार करें'),
  rounds: L('Opens in rounds. Watch for the next one', 'ಸುತ್ತುಗಳಲ್ಲಿ ತೆರೆಯುತ್ತೆ. ಮುಂದಿನ ಸುತ್ತಿಗೆ ಕಾಯಿರಿ', 'दौर में खुलता है। अगले दौर का इंतज़ार करें'),
  paused: L('New applications are paused for now', 'ಹೊಸ ಅರ್ಜಿ ಸದ್ಯಕ್ಕೆ ಸ್ಥಗಿತ', 'नए आवेदन अभी रुके हैं')
};
/** Without a document list Saathi cannot prepare the application, so such a scheme cannot be offered. */
export const canOpen = s => s.photos({}).length > 0;
/** The catalog with the team's changes, as it stands on this day (YYYY-MM-DD). A last date that has passed closes a scheme. */
export function withChanges(items, today) {
  return SCHEMES.map(s => {
    const c = items[s.id] || {}, checkedOn = c.checkedOn > CHECKED_DAY ? c.checkedOn : CHECKED_DAY, age = Math.max(0, Math.round((Date.parse(today) - Date.parse(checkedOn)) / 86400_000));
    const status = c.status || s.status, closesOn = c.closesOn || null, dateClosed = status === 'live' && !!closesOn && closesOn < today;
    return { ...s, status: dateClosed ? 'closed' : status, dateClosed, closesOn, applyAt: !c.applyAt ? s.applyAt : c.applyAt.en === s.applyAt.en ? { ...c.applyAt, te: s.applyAt.te } : c.applyAt, sources: c.sources || s.sources, noteId: c.note || (s.note ? 'code' : 'none'),
      note: !c.note ? s.note : NOTES[c.note] || undefined, checkedOn, age, due: age >= STALE ? 'stale' : age >= OVERDUE ? 'overdue' : age >= SOON ? 'soon' : 'ok', ruleChanged: c.ruleChanged || null };
  });
}
/** What the rules above say, in words, for whoever compares them with the official page. Keep in step with check() and carry(). */
export const RULES = {
  mudra: 'Any business. Up to ₹50,000 Shishu, ₹5 lakh Kishore, ₹10 lakh Tarun, ₹20 lakh Tarun Plus (needs a repaid Tarun loan). No loan overdue. Bank statement and project report above ₹50,000.',
  svanidhi: 'Street vendors only. First loan ₹15,000, then ₹25,000, then ₹50,000. 7% interest subsidy.',
  vishwakarma: 'The 18 traditional trades, age 18 or more. No MUDRA, PMEGP or SVANidhi loan in the last 5 years. ₹1 lakh at 5%, then ₹2 lakh.',
  standup: 'Women, SC or ST. First, new business only. Loan of ₹10 lakh to ₹1 crore. No loan overdue. Caste certificate for SC and ST.',
  shg: 'Members of a self-help group. No collateral up to ₹20 lakh.',
  pmegp: 'New units only. Project cost up to ₹50 lakh for manufacturing, ₹20 lakh for services and trade. 15 to 35% subsidy.',
  pmfme: 'Food processing units that are already running. 35% subsidy, up to ₹10 lakh.',
  corp: 'SC, ST, OBC and minority owners, within a family income limit (the amount is not in Saathi).',
  ka_udyogini: 'Women aged 18 to 55. Family income below ₹1.5 lakh (₹2 lakh for SC and ST). Loan of ₹1 to 3 lakh, 30% subsidy (50% for SC and ST).',
  ka_shramashakthi: 'Religious minorities aged 18 to 55. Family income up to ₹6 lakh. ₹50,000 at 4%, half waived if repaid on time.',
  ka_adcl_direct: 'SC owners in dairy, shop, tailoring or vending. ₹1 lakh: half subsidy, half loan. Income limit ₹1.5 lakh rural, ₹2 lakh urban.',
  ka_adcl_isb: 'SC owners, within this year\'s age and income limits. 70% subsidy, up to ₹2 lakh.',
  ap_msme40: 'New units only. Not shops, dairy farming, vending or food units; plain tailoring only for SC and ST. 25% subsidy up to ₹25 lakh; women, SC, ST, BC and minority 45% up to ₹45 lakh.',
  ap_food40: 'Food processing units. New: 25% to 45% subsidy. Running units: only modernisation support.',
  ap_sc_corp: 'SC owners aged 21 to 40. Family income up to ₹5 lakh.',
  ap_bc_corp: 'Saathi offers it to BC (OBC) owners. About 50% subsidy, as reported; the rules are not officially published.',
  ap_streenidhi: 'Women in self-help groups, up to three members per group. Up to ₹3 lakh at 11%.'
};

/** Checks every scheme for this owner (central, plus their state's). stale: open, but not checked for too long to offer. */
export function checkAll(p, list = SCHEMES) {
  return list.filter(s => s.level === 'central' || s.state === p.state).map(s => {
    const r = p.age && p.age < 18 ? { status: 'not', why: 'under 18' } : s.check(p);
    return { id: s.id, name: s.nameFor ? s.nameFor(p) : s.name, level: s.level, state: s.state || null, status: s.status, stale: s.status === 'live' && s.due === 'stale', result: r.status, why: r.why || null, scheme: s };
  });
}
/** The reasons shown to the owner beside "confirm" (the bank's file keeps the English ones). */
const WHY = {
  'no loan is overdue': ['ಯಾವ ಸಾಲವೂ ಬಾಕಿ ಇಲ್ಲ', 'कोई लोन बकाया नहीं'],
  'Tarun Plus needs a repaid Tarun loan': ['Tarun Plus ಗೆ ತೀರಿಸಿದ Tarun ಸಾಲ ಬೇಕು', 'Tarun Plus के लिए चुकाया हुआ Tarun लोन चाहिए'],
  'registration through a CSC': ['CSC ಮೂಲಕ ನೋಂದಣಿ', 'CSC से रजिस्ट्रेशन'],
  'bank guidelines for the new phase': ['ಹೊಸ ಹಂತದ ಬ್ಯಾಂಕ್ ನಿಯಮ', 'नए चरण के बैंक नियम'],
  'family income limit': ['ಕುಟುಂಬದ ಆದಾಯ ಮಿತಿ', 'परिवार की आय सीमा'],
  'the activity must be on the eligible list': ['ಚಟುವಟಿಕೆ ಅರ್ಹ ಪಟ್ಟಿಯಲ್ಲಿರಬೇಕು', 'काम पात्र सूची में होना चाहिए'],
  'the product must be on the eligible list': ['ಉತ್ಪನ್ನ ಅರ್ಹ ಪಟ್ಟಿಯಲ್ಲಿರಬೇಕು', 'उत्पाद पात्र सूची में होना चाहिए'],
  'for existing units, only modernisation support': ['ಈಗಿರುವ ಘಟಕಕ್ಕೆ ಆಧುನೀಕರಣ ಸಹಾಯ ಮಾತ್ರ', 'मौजूदा यूनिट को सिर्फ़ आधुनिकीकरण की मदद'],
  'current rules and application window': ['ಈಗಿನ ನಿಯಮ ಮತ್ತು ಅರ್ಜಿ ಅವಧಿ', 'अभी के नियम और आवेदन की अवधि'],
  'up to three members per SHG': ['ಒಂದು SHG ಯಲ್ಲಿ ಮೂವರವರೆಗೆ', 'एक SHG में तीन सदस्यों तक']
};
export const whyIn = why => L(why, ...(WHY[why] || []));
export const byId = id => SCHEMES.find(s => s.id === id);
