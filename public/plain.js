// The web chat without AI: the same questions with tap buttons, and fixed wording for every message the AI would write.
// Used when the AI service cannot answer (out of credit, rate limit, outage), so an owner never gets stuck.
// Pure functions (no browser APIs), unit-tested in tests/plain.test.js. Eligibility and amounts still come from engine.js.
import * as E from './engine.js';

const L = (en, kn, hi) => ({ en, kn, hi });
const opt = (id, en, kn, hi, re) => ({ id, label: L(en, kn, hi), re });

/* ---------- the sample owners: facts exactly as their sample message states them ---------- */
export const SAMPLE_FACTS = {
  tailor: { name: 'LAKSHMAMMA B', activity: 'Tailoring, blouses and school uniforms', sector: 'manufacturing', isNewVenture: false, yearsInBusiness: 4, monthlyIncome: 37500, paymentMode: 'mostly_upi', loanPurpose: '2 industrial sewing machines and 1 embroidery machine', loanAmount: 300000, expectedExtraIncome: 12000, existingLoans: [{ source: 'moneylender', amount: 40000, monthlyRatePct: 3, emi: null }], place: 'Vemgal, Kolar' },
  welder: { name: 'MANJUNATH R', activity: 'Welding and fabrication, grills and gates', sector: 'manufacturing', isNewVenture: true, monthlyIncome: 25000, paymentMode: 'mostly_upi', loanPurpose: 'Own grill and gate unit', projectCost: 950000, expectedExtraIncome: 40000, existingLoans: [], age: 29, educationClass: 10, place: 'Malur' },
  shg: { name: 'GOWRAMMA S', activity: 'Millet snack making', sector: 'manufacturing', isNewVenture: true, monthlyIncome: 18000, paymentMode: 'mostly_upi', loanPurpose: 'New millet snack unit', projectCost: 1200000, expectedExtraIncome: 50000, existingLoans: [{ source: 'shg', amount: null, monthlyRatePct: null, emi: 1500 }], age: 34, educationClass: 10, socialCategory: 'OBC', place: 'Mulbagal' },
  dairy: { name: 'SHIVANNA K', activity: 'Dairy, 3 cows', sector: 'agri_allied', isNewVenture: false, yearsInBusiness: 7, monthlyIncome: 20000, paymentMode: 'mostly_cash', bankAccountMonths: 5, loanPurpose: '2 more cows', loanAmount: 150000, expectedExtraIncome: 7000, existingLoans: [{ source: 'moneylender', amount: 60000, monthlyRatePct: 5, emi: null }], place: 'Bangarpet' }
};

/* ---------- questions ---------- */
const ACT = {
  tailoring: ['Tailoring', 'manufacturing'], dairy: ['Dairy', 'agri_allied'], food: ['Food processing', 'manufacturing'], fabrication: ['Welding and fabrication', 'manufacturing'],
  artisan: ['Craft (carpentry, pottery and similar)', 'manufacturing'], shop: ['Shop and trading', 'trading'], vending: ['Street vending', 'trading'], repair: ['Repair and service', 'service']
};
const SKIP = opt('skip', 'Skip', 'ಬಿಡಿ', 'छोड़ें', /\bskip\b|ಬಿಡಿ|छोड़/i);
const empty = v => v === null || v === undefined || v === '';
const loan0 = p => (p.existingLoans || [])[0];
const setLoan = (p, upd) => { p.existingLoans = [{ ...loan0(p), ...upd }, ...p.existingLoans.slice(1)]; };

// need(p): is the answer still missing? Skippable questions offer a Skip button and are not asked again.
export const QUESTIONS = [
  { key: 'name', type: 'text', label: L('Name', 'ಹೆಸರು', 'नाम'), need: p => empty(p.name), ask: L('What is your name?', 'ನಿಮ್ಮ ಹೆಸರೇನು?', 'आपका नाम क्या है?'), set: (p, v) => { p.name = cleanName(v); } },
  { key: 'activity', type: 'choice', label: L('Business', 'ವ್ಯಾಪಾರ', 'कारोबार'), need: p => empty(p.activity),
    ask: L('What is your business? Tap one, or tell me in a few words.', 'ನಿಮ್ಮ ವ್ಯಾಪಾರ ಏನು? ಒಂದನ್ನು ಒತ್ತಿ, ಅಥವಾ ಕೆಲವು ಪದಗಳಲ್ಲಿ ಹೇಳಿ.', 'आपका कारोबार क्या है? एक चुनें, या कुछ शब्दों में बताएँ।'),
    options: [opt('tailoring', 'Tailoring', 'ಟೈಲರಿಂಗ್', 'सिलाई', /tailor|stitch|blouse/i), opt('dairy', 'Dairy', 'ಹೈನುಗಾರಿಕೆ', 'डेयरी', /dairy|milk|\bcows?\b|ಹಾಲು|ಹಸು|दूध|गाय/i), opt('food', 'Food processing', 'ಆಹಾರ ಸಂಸ್ಕರಣೆ', 'खाद्य प्रसंस्करण', /food|snack|pickle|papad|bakery/i), opt('fabrication', 'Welding, fabrication', 'ವೆಲ್ಡಿಂಗ್', 'वेल्डिंग', /weld|fabricat/i), opt('artisan', 'Carpenter, potter, craft', 'ಬಡಗಿ, ಕುಂಬಾರ, ಕರಕುಶಲ', 'बढ़ई, कुम्हार, शिल्प', /carpent|potter|\bcrafts?\b/i), opt('shop', 'Shop, trading', 'ಅಂಗಡಿ, ವ್ಯಾಪಾರ', 'दुकान, व्यापार', /\bshop\b|kirana|\bstore\b|ಅಂಗಡಿ|दुकान/i), opt('vending', 'Street vending', 'ಬೀದಿ ವ್ಯಾಪಾರ', 'रेहड़ी-पटरी', /vend(or|ing)/i), opt('repair', 'Repair, service', 'ರಿಪೇರಿ, ಸೇವೆ', 'मरम्मत, सेवा', /repair|salon|ರಿಪೇರಿ|मरम्मत/i)],
    set: (p, id) => { [p.activity, p.sector] = ACT[id]; },
    // Typed words are kept as the owner said them; the sector is filled only when a known business is named.
    free: (p, v, id) => { p.activity = v.slice(0, 80); p.sector = id ? ACT[id][1] : null; } },
  { key: 'sector', type: 'choice', need: p => empty(p.sector), ask: L('Do you make things, sell things, or give a service?', 'ನೀವು ತಯಾರಿಸುತ್ತೀರಾ, ಮಾರುತ್ತೀರಾ, ಅಥವಾ ಸೇವೆ ಕೊಡುತ್ತೀರಾ?', 'आप चीज़ें बनाते हैं, बेचते हैं, या सेवा देते हैं?'),
    options: [opt('manufacturing', 'Make things', 'ತಯಾರಿಸುತ್ತೇನೆ', 'बनाता हूँ', /\bmake|ತಯಾರ|बना/i), opt('trading', 'Sell things', 'ಮಾರುತ್ತೇನೆ', 'बेचता हूँ', /\bsell|ಮಾರ|बेच/i), opt('service', 'Give a service', 'ಸೇವೆ ಕೊಡುತ್ತೇನೆ', 'सेवा देता हूँ', /service|ಸೇವೆ|सेवा/i), opt('agri_allied', 'Animals or fish', 'ಪಶುಪಾಲನೆ, ಮೀನು', 'पशुपालन, मछली', /animal|poultry|goat|fish|sheep|ಕೋಳಿ|ಮೇಕೆ|मुर्गी|बकरी/i)], set: (p, id) => { p.sector = id; } },
  { key: 'stage', type: 'choice', label: L('Running or new', 'ನಡೆಯುತ್ತಿದೆ / ಹೊಸದು', 'चालू या नया'), need: p => empty(p.isNewVenture), ask: L('Is the business running now, or are you starting new?', 'ವ್ಯಾಪಾರ ಈಗ ನಡೆಯುತ್ತಿದೆಯಾ, ಅಥವಾ ಹೊಸದಾಗಿ ಶುರು ಮಾಡುತ್ತೀರಾ?', 'कारोबार अभी चल रहा है, या नया शुरू कर रहे हैं?'),
    options: [opt('running', 'Running now', 'ನಡೆಯುತ್ತಿದೆ', 'चल रहा है', /running|ನಡೆಯು|चल/i), opt('new', 'Starting new', 'ಹೊಸದು ಶುರು', 'नया शुरू', /\bnew\b|\bstart|ಹೊಸ|नया|शुरू/i)], set: (p, id) => { p.isNewVenture = id === 'new'; } },
  { key: 'years', type: 'number', min: 0, max: 70, need: p => p.isNewVenture === false && empty(p.yearsInBusiness), ask: L('For how many years?', 'ಎಷ್ಟು ವರ್ಷದಿಂದ?', 'कितने साल से?'),
    options: [opt('0.5', 'Under 1 year', '1 ವರ್ಷಕ್ಕಿಂತ ಕಡಿಮೆ', '1 साल से कम'), opt('1.5', '1 to 2 years', '1 ರಿಂದ 2 ವರ್ಷ', '1 से 2 साल'), opt('4', '3 to 5 years', '3 ರಿಂದ 5 ವರ್ಷ', '3 से 5 साल'), opt('7', 'More than 5 years', '5 ವರ್ಷಕ್ಕಿಂತ ಹೆಚ್ಚು', '5 साल से ज़्यादा')], set: (p, v) => { p.yearsInBusiness = Number(v); } },
  { key: 'income', type: 'amount', label: L('Monthly income', 'ತಿಂಗಳ ಆದಾಯ', 'महीने की आमदनी'), need: p => !p.monthlyIncome, ask: L('About how much do you earn in a month? For example 35000.', 'ತಿಂಗಳಿಗೆ ಸುಮಾರು ಎಷ್ಟು ಸಂಪಾದನೆ? ಉದಾ: 35000.', 'महीने में लगभग कितनी कमाई होती है? जैसे 35000।'), set: (p, v) => { p.monthlyIncome = v; } },
  { key: 'pay', type: 'choice', need: p => empty(p.paymentMode), ask: L('How do customers pay you?', 'ಗ್ರಾಹಕರು ಹೇಗೆ ಹಣ ಕೊಡುತ್ತಾರೆ?', 'ग्राहक आपको कैसे पैसे देते हैं?'),
    options: [opt('mixed', 'UPI and cash', 'UPI ಮತ್ತು ನಗದು', 'UPI और नकद', /(upi|phonepe|gpay|paytm).*(cash|ನಗದು|नकद)|(cash|ನಗದು|नकद).*(upi|phonepe|gpay|paytm)|\bboth\b|ಎರಡೂ|दोनों/i), opt('mostly_upi', 'Mostly UPI', 'ಹೆಚ್ಚಾಗಿ UPI', 'ज़्यादातर UPI', /upi|phonepe|gpay|google pay|paytm/i), opt('mostly_cash', 'Mostly cash', 'ಹೆಚ್ಚಾಗಿ ನಗದು', 'ज़्यादातर नकद', /cash|ನಗದು|नकद/i)], set: (p, id) => { p.paymentMode = id; } },
  { key: 'bank', type: 'choice', skip: true, need: p => empty(p.bankAccountMonths), ask: L('How long have you had a bank account for the business?', 'ವ್ಯಾಪಾರದ ಬ್ಯಾಂಕ್ ಖಾತೆ ಎಷ್ಟು ಸಮಯದಿಂದ ಇದೆ?', 'कारोबार का बैंक खाता कब से है?'),
    options: [opt('0', 'No such account', 'ಅಂತಹ ಖಾತೆ ಇಲ್ಲ', 'ऐसा खाता नहीं है'), opt('3', 'Under 6 months', '6 ತಿಂಗಳಿಗಿಂತ ಕಡಿಮೆ', '6 महीने से कम'), opt('9', '6 to 12 months', '6 ರಿಂದ 12 ತಿಂಗಳು', '6 से 12 महीने'), opt('24', 'More than 1 year', '1 ವರ್ಷಕ್ಕಿಂತ ಹೆಚ್ಚು', '1 साल से ज़्यादा')], set: (p, id) => { p.bankAccountMonths = Number(id); } },
  { key: 'amount', type: 'amount', label: L('Loan or project cost', 'ಸಾಲ / ಯೋಜನೆ ವೆಚ್ಚ', 'लोन / प्रोजेक्ट लागत'), need: p => !p.loanAmount && !p.projectCost, ask: L('How much loan do you need? For example 3 lakh.', 'ಎಷ್ಟು ಸಾಲ ಬೇಕು? ಉದಾ: 3 ಲಕ್ಷ.', 'कितना लोन चाहिए? जैसे 3 लाख।'), askNew: L('What is the total cost of the new unit? For example 9 lakh.', 'ಹೊಸ ಘಟಕದ ಒಟ್ಟು ವೆಚ್ಚ ಎಷ್ಟು? ಉದಾ: 9 ಲಕ್ಷ.', 'नई यूनिट की कुल लागत कितनी है? जैसे 9 लाख।'),
    set: (p, v) => { p.loanAmount = p.isNewVenture ? null : v; p.projectCost = p.isNewVenture ? v : null; } },
  { key: 'purpose', type: 'text', label: L('Purpose', 'ಉದ್ದೇಶ', 'किसलिए'), need: p => empty(p.loanPurpose), ask: L('What will you buy with it? For example 2 sewing machines.', 'ಅದರಿಂದ ಏನು ಖರೀದಿಸುತ್ತೀರಿ? ಉದಾ: 2 ಹೊಲಿಗೆ ಯಂತ್ರ.', 'उससे क्या ख़रीदेंगे? जैसे 2 सिलाई मशीन।'), set: (p, v) => { p.loanPurpose = v.slice(0, 120); } },
  { key: 'extra', type: 'amount', skip: true, need: p => empty(p.expectedExtraIncome), ask: L('After that, how much more could you earn in a month?', 'ಆಮೇಲೆ ತಿಂಗಳಿಗೆ ಎಷ್ಟು ಹೆಚ್ಚು ಸಂಪಾದನೆ ಆಗಬಹುದು?', 'उसके बाद महीने में कितनी ज़्यादा कमाई हो सकती है?'), set: (p, v) => { p.expectedExtraIncome = v; } },
  { key: 'loans', type: 'choice', label: L('Current loans', 'ಈಗಿನ ಸಾಲ', 'अभी के लोन'), need: p => !Array.isArray(p.existingLoans), ask: L('Do you have any loan now?', 'ಈಗ ಯಾವುದಾದರೂ ಸಾಲ ಇದೆಯಾ?', 'अभी कोई लोन है?'),
    options: [opt('moneylender', 'Moneylender', 'ಬಡ್ಡಿ ವ್ಯಾಪಾರಿ', 'साहूकार', /money ?lender|ಬಡ್ಡಿ|साहूकार|sahukar/i), opt('shg', 'SHG loan', 'ಸಂಘದ ಸಾಲ (SHG)', 'SHG लोन', /shg|self.?help|ಸಂಘ|समूह/i), opt('bank', 'Bank loan', 'ಬ್ಯಾಂಕ್ ಸಾಲ', 'बैंक लोन', /bank|ಬ್ಯಾಂಕ್|बैंक/i), opt('none', 'No loans', 'ಸಾಲ ಇಲ್ಲ', 'कोई लोन नहीं', /\bno\b|\bnone\b|\bnil\b|ಇಲ್ಲ|नहीं/i)],
    set: (p, id) => { p.existingLoans = id === 'none' ? [] : [{ source: id, amount: null, monthlyRatePct: null, emi: null }]; } },
  { key: 'loanOwed', type: 'amount', skip: true, need: p => loan0(p)?.source === 'moneylender' && !loan0(p).amount, ask: L('How much do you owe the moneylender?', 'ಬಡ್ಡಿ ವ್ಯಾಪಾರಿಗೆ ಎಷ್ಟು ಕೊಡಬೇಕು?', 'साहूकार का कितना देना है?'), set: (p, v) => setLoan(p, { amount: v }) },
  { key: 'loanRate', type: 'number', min: 0.1, max: 30, skip: true, need: p => loan0(p)?.source === 'moneylender' && !!loan0(p).amount && !loan0(p).monthlyRatePct, ask: L('What interest for every ₹100 in a month? For example 3.', 'ತಿಂಗಳಿಗೆ ನೂರು ರೂಪಾಯಿಗೆ ಎಷ್ಟು ಬಡ್ಡಿ? ಉದಾ: 3.', 'हर ₹100 पर महीने का कितना ब्याज? जैसे 3।'), set: (p, v) => setLoan(p, { monthlyRatePct: Number(v) }) },
  { key: 'loanEmi', type: 'amount', skip: true, need: p => ['bank', 'shg', 'other'].includes(loan0(p)?.source) && !loan0(p).emi, ask: L('What is the monthly instalment on that loan?', 'ಆ ಸಾಲದ ತಿಂಗಳ ಕಂತು ಎಷ್ಟು?', 'उस लोन की महीने की किस्त कितनी है?'), set: (p, v) => setLoan(p, { emi: v }) },
  { key: 'place', type: 'text', label: L('Place', 'ಊರು', 'जगह'), need: p => empty(p.place), ask: L('Which village or town are you in?', 'ನಿಮ್ಮ ಊರು ಯಾವುದು?', 'आप किस गाँव या शहर में हैं?'), set: (p, v) => { p.place = v.slice(0, 60); } },
  { key: 'area', type: 'choice', need: p => empty(p.area), ask: L('Is that a village, or a town?', 'ಅದು ಹಳ್ಳಿಯಾ, ಪಟ್ಟಣವಾ?', 'वह गाँव है या शहर?'),
    options: [opt('rural', 'Village', 'ಹಳ್ಳಿ', 'गाँव', /village|rural|ಹಳ್ಳಿ|गाँव|गांव/i), opt('urban', 'Town or city', 'ಪಟ್ಟಣ/ನಗರ', 'शहर', /town|city|urban|ಪಟ್ಟಣ|ನಗರ|शहर/i)], set: (p, id) => { p.area = id; } },
  { key: 'age', type: 'number', min: 10, max: 100, need: p => !!p.isNewVenture && empty(p.age), ask: L('How old are you?', 'ನಿಮ್ಮ ವಯಸ್ಸು ಎಷ್ಟು?', 'आपकी उम्र कितनी है?'), set: (p, v) => { p.age = Math.round(v); } },
  { key: 'education', type: 'choice', skip: true, need: p => !!p.isNewVenture && empty(p.educationClass), ask: L('Up to which class did you study? One scheme needs this.', 'ಯಾವ ತರಗತಿವರೆಗೆ ಓದಿದ್ದೀರಿ? ಒಂದು ಯೋಜನೆಗೆ ಇದು ಬೇಕು.', 'आप किस कक्षा तक पढ़े हैं? एक योजना के लिए यह ज़रूरी है।'),
    options: [opt('7', 'Below class 8', '8ನೇ ತರಗತಿಗಿಂತ ಕಡಿಮೆ', 'कक्षा 8 से कम'), opt('8', 'Class 8 or 9', '8 ಅಥವಾ 9ನೇ ತರಗತಿ', 'कक्षा 8 या 9'), opt('10', 'Class 10 or more', '10ನೇ ತರಗತಿ ಅಥವಾ ಹೆಚ್ಚು', 'कक्षा 10 या ज़्यादा')], set: (p, id) => { p.educationClass = Number(id); } },
  { key: 'gender', type: 'choice', skip: true, label: L('Gender', 'ಲಿಂಗ', 'लिंग'), need: p => empty(p.gender), ask: L('Some schemes are only for women. Would you like to tell me? You may skip.', 'ಕೆಲವು ಯೋಜನೆ ಮಹಿಳೆಯರಿಗೆ ಮಾತ್ರ. ಹೇಳಲು ಇಷ್ಟವಿದೆಯಾ? ಬೇಡವಾದರೆ ಬಿಡಿ.', 'कुछ योजनाएँ सिर्फ़ महिलाओं के लिए हैं। क्या बताना चाहेंगे? न चाहें तो छोड़ दें।'),
    options: [opt('F', 'A woman', 'ಮಹಿಳೆ', 'महिला', /woman|female|\blady\b|ಮಹಿಳೆ|ಹೆಂಗಸು|महिला|औरत/i), opt('M', 'A man', 'ಪುರುಷ', 'पुरुष', /\bman\b|\bmale\b|ಪುರುಷ|ಗಂಡಸು|पुरुष|आदमी/i)], set: (p, id) => { p.gender = id; } },
  { key: 'category', type: 'choice', skip: true, label: L('Category', 'ವರ್ಗ', 'वर्ग'), need: p => empty(p.socialCategory), ask: L('Some schemes depend on category. Would you like to tell me? You may skip.', 'ಕೆಲವು ಯೋಜನೆ ವರ್ಗದ ಮೇಲೆ ಇರುತ್ತೆ. ಹೇಳಲು ಇಷ್ಟವಿದೆಯಾ? ಬೇಡವಾದರೆ ಬಿಡಿ.', 'कुछ योजनाएँ वर्ग पर निर्भर हैं। क्या बताना चाहेंगे? न चाहें तो छोड़ दें।'),
    options: [opt('General', 'General', 'ಸಾಮಾನ್ಯ', 'सामान्य', /general|ಸಾಮಾನ್ಯ|सामान्य/i), opt('OBC', 'OBC', 'OBC', 'OBC', /\bobc\b/i), opt('SC', 'SC', 'SC', 'SC', /\bsc\b/i), opt('ST', 'ST', 'ST', 'ST', /\bst\b/i), opt('Minority', 'Minority', 'ಅಲ್ಪಸಂಖ್ಯಾತ', 'अल्पसंख्यक', /minority|ಅಲ್ಪಸಂಖ್ಯಾತ|अल्पसंख्यक/i)], set: (p, id) => { p.socialCategory = id; } }
];
const BY_KEY = Object.fromEntries(QUESTIONS.map(q => [q.key, q]));
export const question = key => BY_KEY[key];
/** The next fact still missing from the profile, or null when there is enough. */
export const nextQuestion = (p, skipped = []) => QUESTIONS.find(q => q.need(p) && !skipped.includes(q.key)) || null;
export const askText = (q, p) => (q.askNew && p.isNewVenture ? q.askNew : q.ask);
export const optionsOf = q => [...(q.options || []), ...(q.skip ? [SKIP] : [])];
/** What the owner can change on the summary card. */
export const CHANGEABLE = QUESTIONS.filter(q => q.label);
const FOLLOWS = { loans: ['loanOwed', 'loanRate', 'loanEmi'], activity: ['sector'] };

function cleanName(v) {
  const t = String(v).replace(/^\s*(hi|hello|namaste|namaskara)?[\s,.!]*(my name is|i am|i'm|this is|ನನ್ನ ಹೆಸರು|ನಾನು|मेरा नाम|मैं)\s+/i, '').split(/[,;।\n]|\.\s|\b(?:and|from)\b/)[0]
    .replace(/\s*(है|हूँ)\s*$/, '').trim();
  return (t || String(v).trim()).slice(0, 40).toUpperCase();
}
/** Puts one answer into the profile. answer: {id} for a tapped button, {text} for speech or typing. Returns 'ok', 'skip' or 'unclear'. */
export function applyAnswer(p, q, answer) {
  const text = String(answer.text || '').trim(), opts = optionsOf(q);
  const same = s => s.toLowerCase() === text.toLowerCase();
  const hit = answer.id ? opts.find(o => o.id === answer.id) : opts.find(o => Object.values(o.label).some(same)) || opts.find(o => o.re && o.re.test(text));
  if (hit === SKIP) return 'skip';
  if (q.free && !answer.id && text && !(hit && Object.values(hit.label).some(same))) { q.free(p, text, hit?.id); return 'ok'; }
  if (hit) { q.set(p, hit.id); return 'ok'; }
  if (!text || q.type === 'choice') return 'unclear';
  if (q.type === 'text') { q.set(p, text); return 'ok'; }
  if (q.type === 'amount') { const v = E.parseAmount(text); if (!v) return 'unclear'; q.set(p, v); return 'ok'; }
  const m = E.latinDigits(text).match(/\d+(\.\d+)?/), v = m ? Number(m[0]) : NaN;
  if (!(v >= q.min && v <= q.max)) return 'unclear';
  q.set(p, v); return 'ok';
}
/** Follow-up questions to ask again after the owner changes an answer. */
export const followUps = key => FOLLOWS[key] || [];

/* ---------- fixed wording for what the AI would have said ---------- */
export const W = {
  notice: L('The AI helper is not available right now. I will ask short questions with buttons instead. Everything else works the same.', 'AI ಸಹಾಯ ಈಗ ಲಭ್ಯವಿಲ್ಲ. ಬದಲಿಗೆ ಬಟನ್ ಇರುವ ಚಿಕ್ಕ ಪ್ರಶ್ನೆಗಳನ್ನು ಕೇಳುತ್ತೇನೆ. ಉಳಿದದ್ದೆಲ್ಲಾ ಹಾಗೆಯೇ ನಡೆಯುತ್ತೆ.', 'AI सहायक अभी उपलब्ध नहीं है। इसकी जगह मैं बटन वाले छोटे सवाल पूछूँगा। बाकी सब वैसे ही चलेगा।'),
  tapOne: L('Sorry, I did not get that. Please tap one of the buttons.', 'ಕ್ಷಮಿಸಿ, ಅರ್ಥ ಆಗಲಿಲ್ಲ. ಒಂದು ಬಟನ್ ಒತ್ತಿ.', 'माफ़ कीजिए, समझ नहीं आया। एक बटन दबाइए।'),
  numberPlease: L('Please tell me in numbers, for example 35000 or 3 lakh.', 'ಸಂಖ್ಯೆಯಲ್ಲಿ ಹೇಳಿ, ಉದಾ: 35000 ಅಥವಾ 3 ಲಕ್ಷ.', 'अंकों में बताइए, जैसे 35000 या 3 लाख।'),
  justNumber: L('Please tell me just the number.', 'ಸಂಖ್ಯೆ ಮಾತ್ರ ಹೇಳಿ.', 'सिर्फ़ संख्या बताइए।'),
  whichChange: L('What should I change?', 'ಏನು ಬದಲಾಯಿಸಬೇಕು?', 'क्या बदलना है?'),
  docName: L('Please type the name printed on it.', 'ಅದರಲ್ಲಿ ಮುದ್ರಿಸಿರುವ ಹೆಸರನ್ನು ಟೈಪ್ ಮಾಡಿ.', 'उस पर छपा नाम टाइप कीजिए।'),
  docAmount: L('Please type the total amount on it.', 'ಅದರಲ್ಲಿರುವ ಒಟ್ಟು ಮೊತ್ತ ಟೈಪ್ ಮಾಡಿ.', 'उस पर लिखी कुल रकम टाइप कीजिए।'),
  docMonths: L('How many months of income does it show?', 'ಅದರಲ್ಲಿ ಎಷ್ಟು ತಿಂಗಳ ಆದಾಯ ಇದೆ?', 'उसमें कितने महीने की आमदनी दिखती है?'),
  right: L('Correct', 'ಸರಿ ಇದೆ', 'सही है'),
  type: L('Type it', 'ಟೈಪ್ ಮಾಡುತ್ತೇನೆ', 'टाइप करूँगा')
};
export const docRead = v => L(`I read this on your phone: ${v}. Is it correct?`, `ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೇ ಓದಿದೆ: ${v}. ಸರಿ ಇದೆಯಾ?`, `आपके फ़ोन पर ही पढ़ा: ${v}। क्या यह सही है?`);

const GOOD = {
  history: L('long bank history', 'ದೀರ್ಘ ಬ್ಯಾಂಕ್ ಇತಿಹಾಸ', 'लंबा बैंक रिकॉर्ड'), regularity: L('steady income', 'ನಿಯಮಿತ ಆದಾಯ', 'नियमित आमदनी'), dscr: L('enough left over to pay the instalment', 'ಕಂತು ಕಟ್ಟಲು ಸಾಕಷ್ಟು ಉಳಿತಾಯ', 'किस्त भरने लायक बचत'),
  bounce: L('no bounced payments', 'ಯಾವ ಪಾವತಿಯೂ ಬೌನ್ಸ್ ಆಗಿಲ್ಲ', 'कोई भुगतान बाउंस नहीं'), digital: L('income that shows in the bank', 'ಬ್ಯಾಂಕ್‌ನಲ್ಲಿ ಕಾಣುವ ಆದಾಯ', 'बैंक में दिखने वाली आमदनी'), informal: L('little or no costly debt', 'ದುಬಾರಿ ಸಾಲ ಇಲ್ಲ ಅಥವಾ ಕಡಿಮೆ', 'महँगा कर्ज़ नहीं या कम')
};
const TIP = {
  history: L(E.TIPS.history, 'ವ್ಯಾಪಾರದ ಎಲ್ಲಾ ಹಣ ನಿಮ್ಮ ಬ್ಯಾಂಕ್ ಖಾತೆಗೆ ಬರಲಿ.', 'कारोबार का सारा पैसा अपने बैंक खाते में लें।'), regularity: L(E.TIPS.regularity, 'ವರ್ಷವಿಡೀ ಕೆಲಸ ಹಂಚಿಕೊಳ್ಳಲು ಪ್ರಯತ್ನಿಸಿ.', 'ऑर्डर पूरे साल में फैलाने की कोशिश करें।'),
  dscr: L(E.TIPS.dscr, 'ಕಡಿಮೆ ಸಾಲ ಅಥವಾ ಹೆಚ್ಚು ತಿಂಗಳು ಆದರೆ ಕಂತು ಸುರಕ್ಷಿತ.', 'कम लोन या ज़्यादा महीने से किस्त सुरक्षित रहती है।'), bounce: L(E.TIPS.bounce, 'ಕಂತಿನ ದಿನಕ್ಕೆ ಮೊದಲು ಖಾತೆಯಲ್ಲಿ ಸ್ವಲ್ಪ ಹಣ ಇಡಿ.', 'भुगतान की तारीख़ से पहले खाते में थोड़ा पैसा रखें।'),
  digital: L(E.TIPS.digital, 'ಹೆಚ್ಚು ಗ್ರಾಹಕರಿಗೆ UPI ಅಲ್ಲಿ ಕೊಡಲು ಹೇಳಿ. ನಿಮ್ಮ ನಿಜವಾದ ಆದಾಯ ಕಾಣುತ್ತೆ.', 'ज़्यादा ग्राहकों से UPI से पैसे लें। इससे असली आमदनी दिखती है।'), informal: L(E.TIPS.informal, 'ಬಡ್ಡಿ ವ್ಯಾಪಾರಿ ಸಾಲ ಕಡಿಮೆ ಮಾಡಿದರೆ ಪ್ರತಿ ತಿಂಗಳು ಹಣ ಉಳಿಯುತ್ತೆ.', 'साहूकार का कर्ज़ घटाने से हर महीने पैसा बचता है।')
};
const MONTH_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const join = (list, k) => list.map(o => o[k]).join(', ');

/** The message for a 'say' step. a: the engine's analysis. facts: the same facts the AI would have been given. */
export function say(kind, facts, a) {
  if (kind === 'result') {
    const of = st => a.elig.filter(s => s.status === st).map(s => s.name).join(', ');
    const yes = of('eligible'), maybe = of('check'), no = of('not');
    const all = (y, m, x) => [yes && y, maybe && m, no && x].filter(Boolean).join(' ');
    return L(all(`You fit the rules for: ${yes}.`, `One detail to confirm: ${maybe}.`, `Does not apply to you: ${no}.`) + ' The reasons are below. The bank decides.',
      all(`ಈ ಯೋಜನೆಗಳು ನಿಮಗೆ ಹೊಂದುತ್ತವೆ: ${yes}.`, `ಒಂದು ವಿವರ ಖಚಿತಪಡಿಸಬೇಕು: ${maybe}.`, `ನಿಮಗೆ ಅನ್ವಯಿಸುವುದಿಲ್ಲ: ${no}.`) + ' ಕಾರಣಗಳು ಕೆಳಗಿವೆ. ಸಾಲ ಬ್ಯಾಂಕ್ ನಿರ್ಧರಿಸುತ್ತೆ.',
      all(`ये योजनाएँ आप पर लागू होती हैं: ${yes}।`, `एक जानकारी पक्की करनी है: ${maybe}।`, `आप पर लागू नहीं: ${no}।`) + ' कारण नीचे हैं। फ़ैसला बैंक करता है।');
  }
  if (kind === 'reasons') {
    const good = a.reasons.pos.slice(0, 2).map(f => GOOD[f.id]), tip = a.reasons.neg[0] && TIP[a.reasons.neg[0].id];
    return L(`Your readiness is ${a.score} out of 100.${good.length ? ` Strong points: ${join(good, 'en')}.` : ''}${tip ? ` To improve: ${tip.en}` : ''}`,
      `ನಿಮ್ಮ ತಯಾರಿ ಅಂಕ 100ಕ್ಕೆ ${a.score}.${good.length ? ` ಒಳ್ಳೆಯ ಅಂಶಗಳು: ${join(good, 'kn')}.` : ''}${tip ? ` ಉತ್ತಮಪಡಿಸಲು: ${tip.kn}` : ''}`,
      `आपकी तैयारी का स्कोर 100 में से ${a.score} है।${good.length ? ` अच्छी बातें: ${join(good, 'hi')}।` : ''}${tip ? ` सुधार के लिए: ${tip.hi}` : ''}`);
  }
  if (kind === 'afford_reduce') {
    const m = a.rows[a.leanI].m;
    return L(`The instalment on ${facts.askedAmount} is about ${facts.askedInstalment}. That is hard to pay in ${facts.slowestMonth}, your slowest month. ${facts.saferAmount} is safer, at about ${facts.saferInstalment} a month. The choice is yours.`,
      `${facts.askedAmount} ಸಾಲಕ್ಕೆ ಕಂತು ಸುಮಾರು ${facts.askedInstalment}. ನಿಮ್ಮ ಕಡಿಮೆ ಸಂಪಾದನೆಯ ${E.MONTH_KN[m]} ತಿಂಗಳಲ್ಲಿ ಅದು ಕಷ್ಟ. ${facts.saferAmount} ಹೆಚ್ಚು ಸುರಕ್ಷಿತ, ಕಂತು ಸುಮಾರು ${facts.saferInstalment}. ನಿರ್ಧಾರ ನಿಮ್ಮದು.`,
      `${facts.askedAmount} पर किस्त लगभग ${facts.askedInstalment} है। सबसे कम कमाई वाले ${MONTH_HI[m]} में यह मुश्किल है। ${facts.saferAmount} ज़्यादा सुरक्षित है, किस्त लगभग ${facts.saferInstalment}। फ़ैसला आपका है।`);
  }
  // status: the owner typed something after the file was made
  const st = { sanctioned: L('The bank says your loan is sanctioned.', 'ನಿಮ್ಮ ಸಾಲ ಮಂಜೂರಾಗಿದೆ ಎಂದು ಬ್ಯಾಂಕ್ ತಿಳಿಸಿದೆ.', 'बैंक ने बताया है कि आपका लोन मंज़ूर हो गया है।'), 'with the bank': L('Your file has been opened with your PIN.', 'ನಿಮ್ಮ ಫೈಲ್ ಅನ್ನು PIN ಹಾಕಿ ತೆರೆಯಲಾಗಿದೆ.', 'आपकी फ़ाइल PIN डालकर खोली गई है।') }[facts.fileStatus]
    || L('Your file is ready and has not been opened yet.', 'ನಿಮ್ಮ ಫೈಲ್ ಸಿದ್ಧವಾಗಿದೆ; ಇನ್ನೂ ಯಾರೂ ತೆರೆದಿಲ್ಲ.', 'आपकी फ़ाइल तैयार है; अभी किसी ने नहीं खोली।');
  return L(st.en + ' Use the buttons below to see it or to delete your data.', st.kn + ' ಅದನ್ನು ನೋಡಲು ಅಥವಾ ನಿಮ್ಮ ಮಾಹಿತಿ ಅಳಿಸಲು ಕೆಳಗಿನ ಬಟನ್ ಬಳಸಿ.', st.hi + ' उसे देखने या अपना डेटा मिटाने के लिए नीचे के बटन दबाइए।');
}

/* ---------- practice interview ---------- */
export const IV_Q = [
  L('Why do you need this loan, and how will it grow your business?', 'ಈ ಸಾಲ ಯಾಕೆ ಬೇಕು, ಇದರಿಂದ ವ್ಯಾಪಾರ ಹೇಗೆ ಬೆಳೆಯುತ್ತೆ?', 'यह लोन क्यों चाहिए, और इससे कारोबार कैसे बढ़ेगा?'),
  L('How will you pay the instalment in your slow months?', 'ಕಡಿಮೆ ಸಂಪಾದನೆಯ ತಿಂಗಳಲ್ಲಿ ಕಂತು ಹೇಗೆ ಕಟ್ಟುತ್ತೀರಿ?', 'कम कमाई वाले महीनों में किस्त कैसे भरेंगे?'),
  L('Do you have any other loans or debts?', 'ನಿಮಗೆ ಬೇರೆ ಸಾಲ ಇದೆಯಾ?', 'क्या आपका कोई और लोन या कर्ज़ है?')
];
/** Coaching by simple checks on the answer: does it use a number, and does it match the loans already declared? */
export function coach(i, answer, facts) {
  const t = String(answer || ''), hasNumber = /\d/.test(E.latinDigits(t)), short = t.trim().split(/\s+/).length < 4;
  if (i === 2) {
    const owes = (facts.existingLoans || []).length > 0, denies = /\bno\b|\bnone\b|\bnot\b|ಇಲ್ಲ|नहीं/i.test(t);
    if (owes && denies) return { rating: 'weak', ...L('You told me you have a loan. Please tell the bank too: they can see loans in the credit record, and honesty builds trust.', 'ನಿಮಗೆ ಸಾಲ ಇದೆ ಎಂದು ನನಗೆ ಹೇಳಿದ್ದೀರಿ. ಬ್ಯಾಂಕ್‌ಗೂ ಹೇಳಿ: ಸಾಲದ ದಾಖಲೆ ಅವರಿಗೆ ಕಾಣುತ್ತೆ, ಪ್ರಾಮಾಣಿಕತೆ ನಂಬಿಕೆ ತರುತ್ತೆ.', 'आपने मुझे बताया था कि आपका लोन है। बैंक को भी बताइए: उन्हें क्रेडिट रिकॉर्ड में दिखता है, और ईमानदारी से भरोसा बनता है।') };
    return owes ? { rating: hasNumber ? 'good' : 'okay', ...L('Good that you are open about it. Say how much is left and what you pay each month.', 'ಮುಕ್ತವಾಗಿ ಹೇಳುವುದು ಒಳ್ಳೆಯದು. ಎಷ್ಟು ಬಾಕಿ ಇದೆ, ತಿಂಗಳಿಗೆ ಎಷ್ಟು ಕಟ್ಟುತ್ತೀರಿ ಎಂದೂ ಹೇಳಿ.', 'खुलकर बताना अच्छा है। यह भी बताइए कि कितना बाकी है और महीने में कितना भरते हैं।') }
      : { rating: 'good', ...L('Fine. The bank will check the credit record, so always mention every loan, even a small one.', 'ಸರಿ. ಬ್ಯಾಂಕ್ ಸಾಲದ ದಾಖಲೆ ನೋಡುತ್ತೆ, ಆದ್ದರಿಂದ ಚಿಕ್ಕ ಸಾಲವನ್ನೂ ಹೇಳಿ.', 'ठीक है। बैंक क्रेडिट रिकॉर्ड देखेगा, इसलिए छोटा लोन भी ज़रूर बताइए।') };
  }
  const rating = short ? 'weak' : hasNumber ? 'good' : 'okay';
  if (i === 0) return { rating, ...L(`Say what you will buy and the numbers: a loan of ${facts.loan}${facts.expectedExtraIncome ? `, and about ${facts.expectedExtraIncome} more income a month` : ''}.`, `ಏನು ಖರೀದಿಸುತ್ತೀರಿ ಮತ್ತು ಸಂಖ್ಯೆಗಳನ್ನು ಹೇಳಿ: ಸಾಲ ${facts.loan}${facts.expectedExtraIncome ? `, ತಿಂಗಳಿಗೆ ಸುಮಾರು ${facts.expectedExtraIncome} ಹೆಚ್ಚು ಆದಾಯ` : ''}.`, `बताइए क्या ख़रीदेंगे, और संख्याएँ: लोन ${facts.loan}${facts.expectedExtraIncome ? `, और महीने में लगभग ${facts.expectedExtraIncome} ज़्यादा आमदनी` : ''}।`) };
  return { rating, ...L(`Use your numbers: you earn about ${facts.monthlyIncome} a month and the instalment is about ${facts.instalment}. Say how you will save for the slow months.`, `ನಿಮ್ಮ ಸಂಖ್ಯೆ ಹೇಳಿ: ತಿಂಗಳಿಗೆ ಸುಮಾರು ${facts.monthlyIncome} ಆದಾಯ, ಕಂತು ಸುಮಾರು ${facts.instalment}. ಕಡಿಮೆ ಸಂಪಾದನೆಯ ತಿಂಗಳಿಗೆ ಹೇಗೆ ಉಳಿಸುತ್ತೀರಿ ಎಂದೂ ಹೇಳಿ.`, `अपनी संख्याएँ बताइए: महीने की आमदनी लगभग ${facts.monthlyIncome}, किस्त लगभग ${facts.instalment}। यह भी बताइए कि कम कमाई वाले महीनों के लिए कैसे बचाएँगे।`) };
}

/* ---------- project report (English, for the bank) ---------- */
export function report(f) {
  const loans = (f.existingLoans || []).map(l => `${l.source}${l.amount ? ' ' + E.fmt(l.amount) : ''}${l.monthlyRatePct ? ` at ${l.monthlyRatePct}% a month` : ''}${l.emi ? `, instalment ${E.fmt(l.emi)}` : ''}`).join('; ');
  const pays = { mostly_upi: 'mostly by UPI', mixed: 'by UPI and cash', mostly_cash: 'mostly in cash' }[f.paymentMode];
  return {
    plain: true,
    summary: `${f.owner || 'The applicant'} ${f.newUnit ? 'plans to start a new unit' : 'runs a business'}: ${f.business || 'activity to be confirmed'}${f.place ? `, in ${f.place}` : ''}. The loan of ${f.loan} is for: ${f.purpose || 'purpose to be confirmed'}.${f.projectCost ? ` Total project cost is ${f.projectCost}.` : ''}`,
    operations: `${f.newUnit ? 'This is a first unit.' : f.yearsRunning ? `The business has been running for about ${f.yearsRunning} years.` : 'The bank should confirm how long the business has been running.'} Average monthly income is ${f.averageMonthlyIncome}, with a surplus of about ${f.averageSurplus}.`,
    market: `${pays ? `Customers pay ${pays}. ` : ''}The owner expects about ${f.expectedExtraIncome} more income a month after the loan. Customers and orders were not recorded; the bank should confirm them at the visit.`,
    risks: `Income is lowest in ${f.slowestMonth || 'a month to be confirmed'}; the instalment is about ${f.instalment} a month. ${loans ? `Existing loans declared by the owner: ${loans}.` : 'The owner declared no existing loans; the bank should check the credit record.'}`,
    mitigation: `Saathi checked the loan of ${f.loan} over ${f.months} months against the slowest month; debt service cover is ${f.dscr}. The bank should verify the income against the actual statement.`
  };
}
