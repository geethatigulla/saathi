// What a typed (or spoken) message is, when it is not an answer: a question, a request for a person, "stop", or, after the
// QR, one of a few things people often write. Fixed word lists, no AI. Unsure means "an answer", as before.
const plain = s => String(s || '').normalize('NFC').toLowerCase().replace(/[\u093C\u200C\u200D]/g, '').replace(/[’‘]/g, "'").replace(/[\s.!?।,]+$/, '').trim();
const wordsOf = s => plain(s).split(/[\s.,!?।]+/);
const has = (s, list) => { const w = wordsOf(s); return list.some(x => w.includes(plain(x))); };

const ASKS = /^(but |and |so )?(why|what|what's|whats|when|how|who|where|which|can (i|you|we)|could you|is (this|it|that|there)|are you|do (i|you|we)|does|did you|will (i|you|it|the|my)|should i)\b/;
const ASKS_LATER = /\b(should i|can i|could i|may i|will i|do i|is it|is this)\b/;   // "someone asked me 5000 rupees, should i pay"
const ASK_WORDS = ['ಯಾಕೆ', 'ಏಕೆ', 'ಏನು', 'ಯಾವಾಗ', 'ಹೇಗೆ', 'ಯಾರು', 'ಎಲ್ಲಿ', 'क्यों', 'क्या', 'कब', 'कैसे', 'कौन', 'कहाँ', 'कहां', 'ఎందుకు', 'ఏమిటి', 'ఏంటి', 'ఎప్పుడు', 'ఎలా', 'ఎవరు', 'ఎక్కడ'];
/** "Why do you need this?" is a question, not the name of a business. */
export function isQuestion(text) { return ASKS.test(plain(text)) || ASKS_LATER.test(plain(text)) || has(text, ASK_WORDS) || (/\?\s*$/.test(String(text)) && wordsOf(text).filter(Boolean).length >= 3); }

const BUSINESS = /\b(gst|gstin|tax|taxes|itr|tds|udyam|licen[cs]es?|fssai|trademark|salary|salaries|wages|staff|epf|esi|profits?|margins?|pricing|prices?|charge|invoices?|notice|audit|accounts?|accountant|compliance|penalty|cash ?flow|buyers?|suppliers?|customers?|landlord)\b|ಜಿಎಸ್‌?ಟಿ|ತೆರಿಗೆ|ಲಾಭ|ಸಂಬಳ|ಉದ್ಯಮ್|ನೋಟಿಸ್|ನೋಟೀಸ್|ಪರವಾನಗಿ|ಬೆಲೆ|ದಂಡ|ಗ್ರಾಹಕ|जीएसटी|टैक्स|मुनाफ|मार्जिन|वेतन|तनख्वाह|उद्यम|नोटिस|लाइसेंस|कीमत|जुर्मान|ग्राहक|జీఎస్‌?టీ|పన్ను|లాభ|మార్జిన్|జీతం|జీతాలు|ఉద్యమ్|ఉద్యం|నోటీసు|లైసెన్స్|ధర|జరిమానా|కస్టమర్/;
/** Is this about running the business or its rules, not the loan? Such messages are not shown to the village Saathi, even when
 *  the AI could not be asked, so a word too many here is better than one too few. */
export const aboutBusiness = text => BUSINESS.test(String(text || '').normalize('NFC').toLowerCase());

const LOAN_ASK = [
  /\b(loan|application|file|request)\b.*\b(status|update|updates|progress|reached|happened|happening)\b|\b(status|update|updates|progress)\b.*\b(loan|application|file|emi|repayment)\b|^(any )?(updates?|news|progress)\??$|\b(what|whats) (has |is )?(the )?(happened|happening|status|update)\b/,
  /\b(how much|how many|what|whats|when|total|show|tell)\b.*\b(emis?|instal?ments?|repay\w*|repaid|remaining|outstanding|left to pay|loan left|still owe|i owe|loan balance|balance amount)\b/, /\b(my|next|last|pending|remaining) (emis?|instal?ments?|interest|repayments?|loan balance|loan amount|dues?)\b/,
  /\b(remaining|pending|outstanding|balance)\b.*\b(loan|emis?|amount|money)\b/, /\b(emi|loan|kist|kisht)\b.*\b(paid|remaining|left|balance|baki|baaki|pending)\b/, /\b(kitna|kitni|kitne|eshtu|yeshtu|entha|enta|enni)\b.*\b(baki|baaki|bakaya|bacha|bachi|kist|kisht|emi|kantu|ulid\w*|migil\w*|vayida)\b/,
  /(कितना|कितनी|कितने).*(बाकी|बाक़ी|बचा|बची|किस्त|चुका)|(बाकी|किस्त).*(कितना|कितनी|कितने|कब)|अगली किस्त|(लोन|आवेदन).*(क्या हुआ|कहाँ|स्थिति|कितना बाकी)/,
  /ಎಷ್ಟು.*(ಬಾಕಿ|ಉಳಿದ|ಕಂತು|ಕಟ್ಟಿ)|(ಬಾಕಿ|ಉಳಿದ|ಕಂತು).*(ಎಷ್ಟು|ಯಾವಾಗ)|ಮುಂದಿನ ಕಂತು|(ಸಾಲ|ಅರ್ಜಿ).*(ಏನಾಯ್ತು|ಏನಾಯಿತು|ಎಲ್ಲಿ|ಸ್ಥಿತಿ)/,
  /(ఎంత|ఎన్ని).*(బాకీ|మిగిలి|వాయిదా|కట్టా)|(బాకీ|మిగిలిన|వాయిదా).*(ఎంత|ఎప్పుడు)|(తదుపరి|తర్వాతి) వాయిదా|(లోన్|దరఖాస్తు).*(ఏమైంది|ఎక్కడ|స్థితి)/
];
/** Do they ask where their own loan stands? "What is the EMI for 50000" is about a loan in general, and is not. */
export function asksLoan(text) {
  const t = String(text || '').normalize('NFC').toLowerCase().replace(/[’']/g, '').trim();
  return !/\d{4,}|\b(if|would|scheme|mudra|lakhs?|new loan|another loan)\b/.test(t) && !aboutBusiness(t) && LOAN_ASK.some(r => r.test(t));
}

const STOP = ['stop', 'stop it', 'please stop', 'ನಿಲ್ಲಿಸಿ', 'ನಿಲ್ಲಿಸು', 'ಸ್ಟಾಪ್', 'रुको', 'रुकिए', 'बंद करो', 'बंद करें', 'स्टॉप', 'ఆపండి', 'ఆపు', 'ఆపేయండి', 'స్టాప్'].map(plain);
export const isStop = text => STOP.includes(plain(text));

const PERSON = /\b(talk|speak|connect me|chat) (to|with) (a |an |the |some ?one|some|real |human|person|people|agent|officer|you|your)|\breal person\b|\bcall me\b|\b(complaint|complain|grievance)\b/;
const PERSON_ONLY = ['human', 'person', 'a person', 'real human'];
/** They want a person, or to complain. Whole words only: "travel agent" is a business. */
export function wantsPerson(text) {
  const t = plain(text);
  return PERSON_ONLY.includes(t) || PERSON.test(t) || has(t, ['ದೂರು', 'शिकायत', 'ఫిర్యాదు']) || /(ಜೊತೆ|ಹತ್ತಿರ) ಮಾತ|(इंसान|आदमी|किसी) से बात|(మనిషితో|ఎవరితోనైనా|వ్యక్తితో) మాట్లాడ/.test(t);
}

const LATER = [
  ['rejected', /\b(reject(ed|s)?|refused|denied|not approved|turned down|said no)\b|ತಿರಸ್ಕ|ರಿಜೆಕ್ಟ್|ಒಪ್ಪಲಿಲ್ಲ|रिजेक्ट|नामंजूर|अस्वीक|मना कर|తిరస్క|రిజెక్ట్|ఒప్పుకోలేదు|ఆమోదించలేదు/],
  ['another', /\b(another|new|second|one more|different) (loan|scheme|application)\b|\bapply again\b|(ಇನ್ನೊಂದು|ಹೊಸ|ಬೇರೆ) (ಸಾಲ|ಯೋಜನೆ|ಅರ್ಜಿ)|(दूसरा|नया|और एक|दूसरी|नई) (लोन|योजना|आवेदन)|(ఇంకో|కొత్త|మరో|వేరే) (లోన్|పథకం|దరఖాస్తు)/],
  ['documents', /\b(documents?|papers?|docs)\b|ದಾಖಲೆ|दस्तावेज|कागज|डॉक्यूमेंट|పత్రాలు|డాక్యుమెంట్/],
  ['when', /\b(when|how long|how many days|what happened|any update|money|sanction(ed)?)\b|ಯಾವಾಗ|ಎಷ್ಟು ದಿನ|ಹಣ|कब|कितने दिन|पैसा|पैसे|ఎప్పుడు|ఎన్ని రోజు|డబ్బు/],
  ['thanks', /^(ok |okay )?(thanks|thank you|thank u|thankyou|ok|okay)\b|ಧನ್ಯವಾದ|ಥ್ಯಾಂಕ್ಸ್|धन्यवाद|शुक्रिया|थैंक|ధన్యవాద|థాంక్స్/]
];
/** After the QR: 'rejected', 'another', 'documents', 'when', 'thanks', or null. */
export const afterQr = text => LATER.find(([, r]) => r.test(plain(text)))?.[0] || null;

/** "My name is Lakshmi, I run a tailoring shop" -> "Lakshmi". A plain name comes back as it was typed. */
export function nameIn(text) {
  const t = String(text).trim();
  const m = t.match(/^(?:hi[, ]+|hello[, ]+)?(?:my name is|my name's|name is|i am|i'm|this is|ನನ್ನ ಹೆಸರು|मेरा नाम|నా పేరు)\s+(.+)$/i);
  if (!m) return t;
  const name = m[1].split(/[,.;।]|\s+(?:and|i|from|मैं|और|ನಾನು|ಮತ್ತು|నేను|మరియు)\s+/i)[0].replace(/\s+(है|हूँ|हूं)$/, '').trim();
  return name.length >= 2 ? name : t;
}

/** "1000 per day" is not a month's income. */
export const notMonthly = text => /\b(per|a|every|each) (day|week|year)\b|\b(daily|weekly|yearly)\b|(ದಿನಕ್ಕೆ|ವಾರಕ್ಕೆ|ವರ್ಷಕ್ಕೆ)|रोज|प्रतिदिन|हर दिन|हफ्ते|साल में|दिन का|రోజుకు|రోజుకి|వారానికి|ఏడాదికి/.test(plain(text));

// Trades people name in a first message, the most telling first: "tailoring shop" is tailoring, not a shop.
const TRADES = [
  ['tailoring', /\b(tailor\w*|stitching|sewing)\b|ಟೈಲರ್|ಹೊಲಿಗೆ|दर्जी|सिलाई|టైలర్|కుట్టు/], ['dairy', /\b(dairy|milk|cows?|buffalo(es)?)\b|ಹೈನು|ಹಾಲಿನ|ಹಸು|डेयरी|दूध|పాడి|పాల వ్యాపారం|డైరీ/],
  ['fabrication', /\b(welding|welder|fabrication)\b|ವೆಲ್ಡಿಂಗ್|वेल्डिंग|వెల్డింగ్/], ['vending', /\b(street vend\w*|push ?cart|thela)\b|ಬೀದಿ ವ್ಯಾಪಾರ|ठेला|रेहड़ी|తోపుడు బండి|వీధి వ్యాపారం/],
  ['artisan', /\b(carpent\w*|potter\w*)\b|ಬಡಗಿ|ಕುಂಬಾರ|बढ़ई|कुम्हार|వడ్రంగి|కుమ్మరి/], ['food', /\b(pickles?|papads?|bakery|food processing|snacks)\b|ಉಪ್ಪಿನಕಾಯಿ|ಹಪ್ಪಳ|अचार|पापड़|పచ్చళ్లు|అప్పడాలు/],
  ['repair', /\b(repairs?|repairing|mechanic)\b|ರಿಪೇರಿ|रिपेयर|मरम्मत|రిపేర్|మెకానిక్/], ['shop', /\b(shop|store|kirana)\b|ಅಂಗಡಿ|दुकान|దుకాణం|కిరాణా/]
];
const LOAN = /\b(loan|need|want|borrow|lakhs?|lacs?)\b|\dl\b|₹|ಸಾಲ|ಲಕ್ಷ|लोन|कर्ज|ऋण|लाख|లోన్|అప్పు|రుణం|లక్ష/, INCOME = /\b(income|salary|earn\w*)\b|ಆದಾಯ|आमदनी|कमाई|कमाता|कमाती|ఆదాయం|సంపాది/;
/** What a first message already tells: "I need 2 lakh for my tailoring shop" -> { activity: 'tailoring', amount: 200000 }. Each is
 *  confirmed when its question comes. parse: the amount reader. */
export function firstMessage(text, parse) {
  const t = String(text || '').normalize('NFC').toLowerCase(), out = {};
  const trade = TRADES.find(([, r]) => r.test(t)); if (trade) out.activity = trade[0];
  const n = parse(text); if (n >= 1000 && n <= 5e7 && LOAN.test(t) && !INCOME.test(t)) out.amount = n;   // not a phone number, a PIN code or what they earn
  return out;
}
