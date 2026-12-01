// Saathi's conversation, used by the WhatsApp webhook and by the local WhatsApp simulator.
// It is a fixed sequence of questions with tap buttons. Fixed rules (public/engine.js) decide schemes and amounts;
// no AI is needed here. (The webhook uses AI only to turn voice notes into text.)
// handle(state, input, ctx) -> { state, out: [messages] }. Input: {kind:'text', text} or {kind:'choice', id, text}.
import * as E from '../public/engine.js';
import { publish, unpublish } from './files.js';
import { qrPng } from './qrpng.js';

/* ---------- words ---------- */
const L = (en, kn, hi) => ({ en, kn, hi });
const T = {
  greet: 'ನಮಸ್ಕಾರ! ನಾನು ಸಾಥಿ · नमस्ते! मैं साथी · Hi! I am Saathi\nಸಾಲ ಮತ್ತು ಯೋಜನೆಗಳಿಗೆ ಸಹಾಯ · लोन और योजनाओं में मदद · Help with loans and schemes\n\nಭಾಷೆ ಆರಿಸಿ · भाषा चुनें · Choose a language',
  trust: L('Before we start:\n• I am an AI, not the government or a bank.\n• Saathi is free. I never ask for money, OTP or PIN.\n• The bank decides your loan.\nType *help* anytime.',
    'ಶುರು ಮಾಡುವ ಮೊದಲು:\n• ನಾನು AI, ಸರ್ಕಾರ ಅಥವಾ ಬ್ಯಾಂಕ್ ಅಲ್ಲ.\n• ಸಾಥಿ ಉಚಿತ. ಹಣ, OTP, PIN ಎಂದಿಗೂ ಕೇಳುವುದಿಲ್ಲ.\n• ಸಾಲ ಬ್ಯಾಂಕ್ ನಿರ್ಧರಿಸುತ್ತೆ.\nಸಹಾಯಕ್ಕೆ *help* ಟೈಪ್ ಮಾಡಿ.',
    'पहले जान लें:\n• मैं AI हूँ, सरकार या बैंक नहीं।\n• साथी मुफ़्त है। पैसे, OTP, PIN कभी नहीं माँगता।\n• लोन का फ़ैसला बैंक करता है।\nमदद के लिए *help* लिखें।'),
  consent: L('I will ask a few questions and read your documents. Details are kept 30 days, only for your file. Type *delete* anytime.\nPrivacy: {url}/privacy.html\n\nStart?',
    'ಕೆಲವು ಪ್ರಶ್ನೆ ಕೇಳಿ, ದಾಖಲೆ ಓದುತ್ತೇನೆ. ವಿವರ 30 ದಿನ, ನಿಮ್ಮ ಫೈಲ್‌ಗೆ ಮಾತ್ರ. ಅಳಿಸಲು *delete* ಟೈಪ್ ಮಾಡಿ.\nಗೌಪ್ಯತೆ: {url}/privacy.html\n\nಶುರು ಮಾಡೋಣವಾ?',
    'कुछ सवाल पूछूँगा और दस्तावेज़ पढ़ूँगा। जानकारी 30 दिन, सिर्फ़ आपकी फ़ाइल के लिए। मिटाने के लिए *delete* लिखें।\nप्राइवेसी: {url}/privacy.html\n\nशुरू करें?'),
  start: L('Start', 'ಶುರು', 'शुरू करें'),
  notNow: L('Not now', 'ಈಗ ಬೇಡ', 'अभी नहीं'),
  later: L('Okay. Send *hi* when ready.', 'ಸರಿ. ಸಿದ್ಧವಾದಾಗ *hi* ಕಳಿಸಿ.', 'ठीक है। तैयार होने पर *hi* भेजें।'),
  tap: L('Please reply with a number.', 'ದಯವಿಟ್ಟು ಸಂಖ್ಯೆ ಕಳಿಸಿ.', 'कृपया नंबर भेजें।'),
  choose: L('Choose', 'ಆರಿಸಿ', 'चुनें'),
  numberPlease: L('Please send the amount, like 35000 or 35 thousand.', 'ಮೊತ್ತ ಕಳಿಸಿ, ಉದಾ: 35000 ಅಥವಾ 35 ಸಾವಿರ.', 'रकम अंकों में भेजें, जैसे 35000 या 35 हज़ार।'),
  heard: L('*{amt}* ({words}). Right?', '*{amt}* ({words}). ಸರಿಯಾ?', '*{amt}* ({words})। सही है?'),
  yesRight: L('Yes', 'ಹೌದು', 'हाँ'), noChange: L('Change', 'ಬದಲಿಸಿ', 'बदलें'),
  resume: L('Welcome back! Continue?', 'ಮತ್ತೆ ಸ್ವಾಗತ! ಮುಂದುವರಿಯೋಣವಾ?', 'फिर से स्वागत है! आगे चलें?'),
  cont: L('Continue', 'ಮುಂದುವರಿಸಿ', 'आगे चलें'), restart: L('Start again', 'ಮತ್ತೆ ಶುರು', 'फिर से शुरू'),
  summary: L('Please check:', 'ದಯವಿಟ್ಟು ನೋಡಿ:', 'कृपया जाँच लें:'),
  correct: L('Correct', 'ಸರಿ ಇದೆ', 'सही है'), change: L('Change', 'ಬದಲಿಸಿ', 'बदलें'),
  whichChange: L('What to change?', 'ಏನು ಬದಲಿಸಬೇಕು?', 'क्या बदलें?'),
  schemesHead: L('*Your schemes* (the bank decides):', '*ನಿಮ್ಮ ಯೋಜನೆಗಳು* (ಬ್ಯಾಂಕ್ ನಿರ್ಧರಿಸುತ್ತೆ):', '*आपकी योजनाएँ* (फ़ैसला बैंक का):'),
  mayBe: L('may be eligible', 'ಅರ್ಹರಾಗಿರಬಹುದು', 'पात्र हो सकते हैं'),
  confirmOne: L('bank to confirm', 'ಬ್ಯಾಂಕ್ ಖಚಿತಪಡಿಸಬೇಕು', 'बैंक पक्का करेगा'),
  notThis: L('not eligible', 'ಅರ್ಹರಲ್ಲ', 'पात्र नहीं'),
  rules: L('Rules', 'ನಿಯಮ', 'नियम'),
  estimate: L('_Based on what you told me. The bank will check your statement._', '_ನೀವು ಹೇಳಿದ್ದರ ಆಧಾರದ ಅಂದಾಜು. ಬ್ಯಾಂಕ್ ಸ್ಟೇಟ್‌ಮೆಂಟ್ ನೋಡುತ್ತೆ._', '_आपकी बताई बातों पर अंदाज़ा। बैंक स्टेटमेंट देखेगा।_'),
  affordOk: L('✅ *{amt}* is safe. EMI about *{emi}* a month, even in {month}.', '✅ *{amt}* ಸುರಕ್ಷಿತ. ಕಂತು ತಿಂಗಳಿಗೆ ಸುಮಾರು *{emi}*, {month} ನಲ್ಲೂ ಕಟ್ಟಬಹುದು.', '✅ *{amt}* सुरक्षित है। किस्त लगभग *{emi}* महीना, {month} में भी।'),
  affordReduce: L('⚠ EMI *{emi}* is hard in {month}.\nSafer: *{safe}* (EMI *{semi}*).', '⚠ {month} ನಲ್ಲಿ *{emi}* ಕಂತು ಕಷ್ಟ.\nಸುರಕ್ಷಿತ: *{safe}* (ಕಂತು *{semi}*).', '⚠ {month} में *{emi}* की किस्त मुश्किल।\nसुरक्षित: *{safe}* (किस्त *{semi}*)।'),
  affordUnknown: L('Not enough bank history to check the EMI. The bank will check.', 'ಕಂತು ನೋಡಲು ಸಾಕಷ್ಟು ಬ್ಯಾಂಕ್ ದಾಖಲೆ ಇಲ್ಲ. ಬ್ಯಾಂಕ್ ನೋಡುತ್ತೆ.', 'किस्त जाँचने लायक बैंक रिकॉर्ड नहीं। बैंक देखेगा।'),
  goodChoice: L('Good choice.', 'ಒಳ್ಳೆ ನಿರ್ಧಾರ.', 'अच्छा फ़ैसला।'),
  yourChoice: L('Okay, noted in your file.', 'ಸರಿ, ಫೈಲ್‌ನಲ್ಲಿ ಬರೆದಿದ್ದೇನೆ.', 'ठीक है, फ़ाइल में लिख दिया।'),
  docsHead: L('*Documents*\nPhotos stay on your phone. Only details you confirm are sent.', '*ದಾಖಲೆಗಳು*\nಫೋಟೋ ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೇ ಇರುತ್ತೆ. ನೀವು ಖಚಿತಪಡಿಸಿದ ವಿವರ ಮಾತ್ರ ಹೋಗುತ್ತೆ.', '*दस्तावेज़*\nफ़ोटो आपके फ़ोन पर ही रहती हैं। सिर्फ़ पक्की की गई जानकारी जाती है।'),
  bringHead: L('*Also carry:*', '*ಇವೂ ತೆಗೆದುಕೊಂಡು ಹೋಗಿ:*', '*ये भी साथ रखें:*'),
  openLink: L('Add your documents here:', 'ದಾಖಲೆಗಳನ್ನು ಇಲ್ಲಿ ಸೇರಿಸಿ:', 'दस्तावेज़ यहाँ जोड़ें:'),
  takePhotos: L('Add documents', 'ದಾಖಲೆ ಸೇರಿಸಿ', 'दस्तावेज़ जोड़ें'),
  docsWait: L('Finished on the page?', 'ಪುಟದಲ್ಲಿ ಮುಗಿಯಿತಾ?', 'पेज पर पूरा हुआ?'),
  cantOpen: L("Can't open", 'ತೆರೆಯುತ್ತಿಲ್ಲ', 'नहीं खुल रहा'), docsDoneBtn: L('Done', 'ಮುಗಿಸಿದೆ', 'पूरा हो गया'),
  noDocsYet: L('No documents yet. Open the link, or choose "Can\'t open".', 'ಇನ್ನೂ ದಾಖಲೆ ಬಂದಿಲ್ಲ. ಲಿಂಕ್ ತೆರೆಯಿರಿ, ಅಥವಾ "ತೆರೆಯುತ್ತಿಲ್ಲ" ಆರಿಸಿ.', 'अभी कोई दस्तावेज़ नहीं। लिंक खोलें, या "नहीं खुल रहा" चुनें।'),
  skipDocs: L('Okay, continuing without them. Carry the originals when you apply.', 'ಸರಿ, ಅವಿಲ್ಲದೆ ಮುಂದುವರಿಯೋಣ. ಅರ್ಜಿ ಹಾಕುವಾಗ ಮೂಲ ದಾಖಲೆ ಒಯ್ಯಿರಿ.', 'ठीक है, इनके बिना आगे चलते हैं। आवेदन के समय असली दस्तावेज़ ले जाएँ।'),
  docsGot: L('*Documents received:*', '*ದಾಖಲೆಗಳು ಬಂದಿವೆ:*', '*दस्तावेज़ मिल गए:*'),
  nameDiff: L('Note: {doc} has the name *{b}*. Added to your file.', 'ಸೂಚನೆ: {doc} ಮೇಲೆ ಹೆಸರು *{b}*. ಫೈಲ್‌ಗೆ ಸೇರಿಸಿದೆ.', 'ध्यान दें: {doc} पर नाम *{b}* है। फ़ाइल में जोड़ा।'),
  notYours: L('⚠ {doc} says *{b}*, but your name is *{you}*. Schemes need your own documents.', '⚠ {doc} ಮೇಲೆ *{b}*, ಆದರೆ ನಿಮ್ಮ ಹೆಸರು *{you}*. ಯೋಜನೆಗೆ ನಿಮ್ಮದೇ ದಾಖಲೆ ಬೇಕು.', '⚠ {doc} पर *{b}* है, पर आपका नाम *{you}* है। योजना के लिए अपने दस्तावेज़ चाहिए।'),
  mmDocs: L('Use my documents', 'ನನ್ನ ದಾಖಲೆ ಬಳಸುವೆ', 'अपने दस्तावेज़ दूँगा'),
  mmName: L('Fix my name', 'ಹೆಸರು ಸರಿಪಡಿಸಿ', 'नाम ठीक करें'),
  mmMine: L('They are mine', 'ಅವು ನನ್ನವೇ', 'ये मेरे ही हैं'),
  mmNoted: L('Noted. The bank will check the originals.', 'ಸರಿ, ಬರೆದಿದ್ದೇನೆ. ಬ್ಯಾಂಕ್ ಮೂಲ ದಾಖಲೆ ನೋಡುತ್ತೆ.', 'ठीक है, लिख दिया। बैंक असली दस्तावेज़ देखेगा।'),
  readback: L('*Your application*\n• {scheme}\n• {amt} · {n} months\n• EMI about {emi} a month\n• For: {purpose}\n\nApprove? Nothing is shared until you do.', '*ನಿಮ್ಮ ಅರ್ಜಿ*\n• {scheme}\n• {amt} · {n} ತಿಂಗಳು\n• ಕಂತು ತಿಂಗಳಿಗೆ ಸುಮಾರು {emi}\n• ಉದ್ದೇಶ: {purpose}\n\nಒಪ್ಪುತ್ತೀರಾ? ಒಪ್ಪುವವರೆಗೆ ಏನೂ ಹಂಚುವುದಿಲ್ಲ.', '*आपका आवेदन*\n• {scheme}\n• {amt} · {n} महीने\n• किस्त लगभग {emi} महीना\n• किसलिए: {purpose}\n\nमंज़ूर? आपकी मंज़ूरी तक कुछ साझा नहीं होगा।'),
  approve: L('Approve', 'ಒಪ್ಪುತ್ತೇನೆ', 'मंज़ूर'),
  qrCaption: L('Your Saathi QR ✅\nShow it where you apply.\n*PIN: {pin}* (tell only the person filling your form)\nValid till {until}.', 'ನಿಮ್ಮ ಸಾಥಿ QR ✅\nಅರ್ಜಿ ಹಾಕುವಲ್ಲಿ ತೋರಿಸಿ.\n*PIN: {pin}* (ಫಾರ್ಮ್ ತುಂಬುವವರಿಗೆ ಮಾತ್ರ)\n{until} ವರೆಗೆ.', 'आपका साथी QR ✅\nआवेदन की जगह दिखाएँ।\n*PIN: {pin}* (सिर्फ़ फ़ॉर्म भरने वाले को)\n{until} तक।'),
  menu: L('Type *qr*, *stop*, *details*, *delete* or *help*.', '*qr*, *stop*, *details*, *delete* ಅಥವಾ *help* ಟೈಪ್ ಮಾಡಿ.', '*qr*, *stop*, *details*, *delete* या *help* लिखें।'),
  stopped: L('Sharing stopped. Type *qr* for a new one.', 'ಹಂಚಿಕೆ ನಿಲ್ಲಿಸಿದೆ. ಹೊಸದಕ್ಕೆ *qr* ಟೈಪ್ ಮಾಡಿ.', 'शेयर बंद। नए के लिए *qr* लिखें।'),
  opened: L('Your file was just opened with your PIN. Not you? Type *stop*.', 'ನಿಮ್ಮ PIN ಬಳಸಿ ಫೈಲ್ ತೆರೆಯಲಾಯಿತು. ನೀವಲ್ಲವೇ? *stop* ಟೈಪ್ ಮಾಡಿ.', 'आपके PIN से फ़ाइल अभी खोली गई। आप नहीं? *stop* लिखें।'),
  locked: L('5 wrong PINs. File locked for 15 min. Not you? Type *stop*.', '5 ತಪ್ಪು PIN. ಫೈಲ್ 15 ನಿಮಿಷ ಲಾಕ್. ನೀವಲ್ಲವೇ? *stop* ಟೈಪ್ ಮಾಡಿ.', '5 ग़लत PIN। फ़ाइल 15 मिनट बंद। आप नहीं? *stop* लिखें।'),
  delAsk: L('Delete all your data and stop your QR? This cannot be undone.', 'ಎಲ್ಲಾ ಮಾಹಿತಿ ಅಳಿಸಿ QR ನಿಲ್ಲಿಸಬೇಕೇ? ಮತ್ತೆ ಪಡೆಯಲು ಆಗಲ್ಲ.', 'सारी जानकारी मिटाकर QR बंद करें? यह वापस नहीं होगा।'),
  yesDel: L('Yes, delete', 'ಹೌದು, ಅಳಿಸಿ', 'हाँ, मिटाओ'), noKeep: L('No', 'ಬೇಡ', 'नहीं'),
  deleted: L('Deleted. Send *hi* to start again.', 'ಅಳಿಸಲಾಗಿದೆ. ಮತ್ತೆ ಶುರು ಮಾಡಲು *hi* ಕಳಿಸಿ.', 'मिटा दिया। फिर शुरू करने के लिए *hi* भेजें।'),
  kept: L('Okay, nothing deleted.', 'ಸರಿ, ಏನೂ ಅಳಿಸಿಲ್ಲ.', 'ठीक है, कुछ नहीं मिटाया।'),
  help: L('*Help*\n• Talk to a person: your bank, bank mitra or JanAI Café.\n• Complaints: {url}/privacy.html · RBI: cms.rbi.org.in\n• Fake loan offers: sachet.rbi.org.in\nSaathi never asks for money, OTP or PIN.', '*ಸಹಾಯ*\n• ವ್ಯಕ್ತಿಯ ಜೊತೆ: ನಿಮ್ಮ ಬ್ಯಾಂಕ್, ಬ್ಯಾಂಕ್ ಮಿತ್ರ ಅಥವಾ JanAI ಕೆಫೆ.\n• ದೂರು: {url}/privacy.html · RBI: cms.rbi.org.in\n• ನಕಲಿ ಸಾಲ ಆಫರ್: sachet.rbi.org.in\nಸಾಥಿ ಹಣ, OTP, PIN ಎಂದಿಗೂ ಕೇಳುವುದಿಲ್ಲ.', '*मदद*\n• इंसान से बात: आपका बैंक, बैंक मित्र या JanAI कैफ़े।\n• शिकायत: {url}/privacy.html · RBI: cms.rbi.org.in\n• नक़ली लोन ऑफ़र: sachet.rbi.org.in\nसाथी कभी पैसे, OTP या PIN नहीं माँगता।'),
  under18: L('Schemes are for 18 and above. An adult must apply.', 'ಯೋಜನೆಗಳು 18 ವರ್ಷ ಮೇಲ್ಪಟ್ಟವರಿಗೆ. ವಯಸ್ಕರೇ ಅರ್ಜಿ ಹಾಕಬೇಕು.', 'योजनाएँ 18+ के लिए हैं। आवेदन बालिग़ करें।'),
  voiceFail: L('Could not hear that. Please type.', 'ಧ್ವನಿ ಅರ್ಥ ಆಗಲಿಲ್ಲ. ಟೈಪ್ ಮಾಡಿ.', 'आवाज़ समझ नहीं आई। लिखकर भेजें।'),
  photoHere: L('Please do not send documents here. Use the safe link. (Not saved.)', 'ದಾಖಲೆ ಇಲ್ಲಿ ಕಳಿಸಬೇಡಿ. ಸುರಕ್ಷಿತ ಲಿಂಕ್ ಬಳಸಿ. (ಉಳಿಸಿಲ್ಲ.)', 'दस्तावेज़ यहाँ न भेजें। सुरक्षित लिंक इस्तेमाल करें। (सेव नहीं किया।)')
};
export const REPLY_NUMBER = L('Reply with a number.', 'ಸಂಖ್ಯೆ ಕಳಿಸಿ.', 'नंबर भेजें।');
export const OPEN_LINK = L('Open', 'ತೆರೆಯಿರಿ', 'खोलें');
const MONTHS = { kn: E.MONTH_KN, hi: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'] };
const REASON = { // the engine's short English reasons, in the owner's language
  'Only for new businesses': L('Only for new businesses', 'ಹೊಸ ವ್ಯಾಪಾರಕ್ಕೆ ಮಾತ್ರ', 'सिर्फ़ नए कारोबार के लिए'),
  'Only for first-time businesses': L('Only for first-time businesses', 'ಮೊದಲ ವ್ಯಾಪಾರಕ್ಕೆ ಮಾತ್ರ', 'सिर्फ़ पहले कारोबार के लिए'),
  'Only for women and SC/ST founders': L('Only for women and SC/ST founders', 'ಮಹಿಳೆಯರು ಮತ್ತು SC/ST ಉದ್ಯಮಿಗಳಿಗೆ ಮಾತ್ರ', 'सिर्फ़ महिलाओं और SC/ST उद्यमियों के लिए'),
  'Only for loans of ₹10 lakh to ₹1 crore': L('Only for loans of ₹10 lakh to ₹1 crore', '₹10 ಲಕ್ಷದಿಂದ ₹1 ಕೋಟಿ ಸಾಲಕ್ಕೆ ಮಾತ್ರ', 'सिर्फ़ ₹10 लाख से ₹1 करोड़ के लोन के लिए'),
  'Project is above the PMEGP limit': L('Project is above the PMEGP limit', 'ಯೋಜನೆ PMEGP ಮಿತಿಗಿಂತ ಹೆಚ್ಚು', 'प्रोजेक्ट PMEGP सीमा से ज़्यादा है'),
  'Needs Class VIII pass for this project size': L('Needs Class 8 pass for this project size', 'ಈ ಗಾತ್ರದ ಯೋಜನೆಗೆ 8ನೇ ತರಗತಿ ಪಾಸ್ ಬೇಕು', 'इस आकार के प्रोजेक्ट के लिए 8वीं पास चाहिए'),
  'Only for applicants above 18': L('Only for applicants above 18', '18 ವರ್ಷ ಮೇಲ್ಪಟ್ಟವರಿಗೆ ಮಾತ್ರ', 'सिर्फ़ 18 साल से ऊपर वालों के लिए')
};

/* ---------- questions ---------- */
const opt = (id, en, kn, hi) => ({ id, label: L(en, kn, hi) });
const ACT = {
  tailoring: { activity: 'Tailoring', sector: 'manufacturing' }, dairy: { activity: 'Dairy', sector: 'agri_allied' },
  food: { activity: 'Food processing', sector: 'manufacturing' }, fabrication: { activity: 'Welding and fabrication', sector: 'manufacturing' },
  shop: { activity: 'Shop and trading', sector: 'trading' }, repair: { activity: 'Repair and service', sector: 'service' }
};
const needsEdu = p => p.isNewVenture && ((p.sector === 'manufacturing' && p.projectCost > 1000000) || (p.sector !== 'manufacturing' && p.projectCost > 500000));
const Q = [
  { key: 'name', type: 'text', ask: L('Your name?', 'ನಿಮ್ಮ ಹೆಸರು?', 'आपका नाम?'), set: (p, v) => { p.name = v.toUpperCase(); } },
  { key: 'activity', type: 'list', ask: L('Your business?', 'ನಿಮ್ಮ ವ್ಯಾಪಾರ?', 'आपका कारोबार?'),
    options: [opt('tailoring', 'Tailoring', 'ಟೈಲರಿಂಗ್', 'सिलाई'), opt('dairy', 'Dairy', 'ಹೈನುಗಾರಿಕೆ', 'डेयरी'), opt('food', 'Food processing', 'ಆಹಾರ ಸಂಸ್ಕರಣೆ', 'खाद्य प्रसंस्करण'), opt('fabrication', 'Welding, fabrication', 'ವೆಲ್ಡಿಂಗ್', 'वेल्डिंग, फ़ैब्रिकेशन'), opt('shop', 'Shop, trading', 'ಅಂಗಡಿ, ವ್ಯಾಪಾರ', 'दुकान, व्यापार'), opt('repair', 'Repair, service', 'ರಿಪೇರಿ, ಸೇವೆ', 'मरम्मत, सेवा'), opt('other', 'Something else', 'ಬೇರೆ', 'कुछ और')],
    set: (p, id, st) => { if (ACT[id]) Object.assign(p, ACT[id]); else st.askOther = true; }, freeText: (p, v, st) => { p.activity = v; st.askSector = true; } },
  { key: 'other', when: (p, st) => st.askOther, type: 'text', ask: L('Describe your business in a few words.', 'ವ್ಯಾಪಾರವನ್ನು ಕೆಲವು ಪದಗಳಲ್ಲಿ ಹೇಳಿ.', 'कारोबार कुछ शब्दों में बताएँ।'), set: (p, v, st) => { p.activity = v; st.askOther = false; st.askSector = true; } },
  { key: 'sector', when: (p, st) => st.askSector, type: 'buttons', ask: L('Do you make, sell, or give a service?', 'ತಯಾರಿಕೆ, ಮಾರಾಟ ಅಥವಾ ಸೇವೆ?', 'बनाते, बेचते या सेवा देते हैं?'),
    options: [opt('manufacturing', 'Make things', 'ತಯಾರಿಸುತ್ತೇನೆ', 'बनाता हूँ'), opt('trading', 'Sell things', 'ಮಾರುತ್ತೇನೆ', 'बेचता हूँ'), opt('service', 'Give a service', 'ಸೇವೆ', 'सेवा देता हूँ')], set: (p, id, st) => { p.sector = id; st.askSector = false; } },
  { key: 'stage', type: 'buttons', ask: L('Running now, or starting new?', 'ಈಗ ನಡೆಯುತ್ತಿದೆಯಾ, ಹೊಸದಾ?', 'अभी चल रहा है या नया?'),
    options: [opt('running', 'Running now', 'ನಡೆಯುತ್ತಿದೆ', 'चल रहा है'), opt('new', 'Starting new', 'ಹೊಸದು ಶುರು', 'नया शुरू')], set: (p, id) => { p.isNewVenture = id === 'new'; } },
  { key: 'years', when: p => !p.isNewVenture, type: 'list', ask: L('Running for how long?', 'ಎಷ್ಟು ವರ್ಷದಿಂದ?', 'कितने समय से?'),
    options: [opt('0.5', 'Under 1 year', '1 ವರ್ಷಕ್ಕಿಂತ ಕಡಿಮೆ', '1 साल से कम'), opt('1.5', '1 to 2 years', '1 ರಿಂದ 2 ವರ್ಷ', '1 से 2 साल'), opt('4', '3 to 5 years', '3 ರಿಂದ 5 ವರ್ಷ', '3 से 5 साल'), opt('7', 'More than 5 years', '5 ವರ್ಷಕ್ಕಿಂತ ಹೆಚ್ಚು', '5 साल से ज़्यादा')], set: (p, id) => { p.yearsInBusiness = Number(id); } },
  { key: 'place', type: 'text', ask: L('Village or town, and district?', 'ಊರು ಮತ್ತು ಜಿಲ್ಲೆ?', 'गाँव/शहर और ज़िला?'), set: (p, v) => { p.place = v; } },
  { key: 'area', type: 'buttons', ask: L('Village or town?', 'ಹಳ್ಳಿಯಾ, ಪಟ್ಟಣವಾ?', 'गाँव या शहर?'),
    options: [opt('rural', 'Village', 'ಹಳ್ಳಿ', 'गाँव'), opt('urban', 'Town or city', 'ಪಟ್ಟಣ/ನಗರ', 'शहर')], set: (p, id) => { p.area = id; } },
  { key: 'income', type: 'amount', ask: L('Monthly income? (e.g. 35000)', 'ತಿಂಗಳ ಆದಾಯ? (ಉದಾ: 35000)', 'महीने की आमदनी? (जैसे 35000)'), set: (p, v) => { p.monthlyIncome = v; } },
  { key: 'pay', type: 'buttons', ask: L('How do customers pay?', 'ಗ್ರಾಹಕರು ಹೇಗೆ ಪಾವತಿಸುತ್ತಾರೆ?', 'ग्राहक कैसे पैसे देते हैं?'),
    options: [opt('mostly_upi', 'Mostly UPI', 'ಹೆಚ್ಚಾಗಿ UPI', 'ज़्यादातर UPI'), opt('mixed', 'UPI and cash', 'UPI ಮತ್ತು ನಗದು', 'UPI और नकद'), opt('mostly_cash', 'Mostly cash', 'ಹೆಚ್ಚಾಗಿ ನಗದು', 'ज़्यादातर नकद')], set: (p, id) => { p.paymentMode = id; } },
  { key: 'bank', type: 'list', ask: L('Business bank account since?', 'ವ್ಯಾಪಾರದ ಬ್ಯಾಂಕ್ ಖಾತೆ ಎಷ್ಟು ಸಮಯದಿಂದ?', 'कारोबार का बैंक खाता कब से?'),
    options: [opt('0', 'No such account', 'ಅಂತಹ ಖಾತೆ ಇಲ್ಲ', 'ऐसा खाता नहीं है'), opt('3', 'Under 6 months', '6 ತಿಂಗಳಿಗಿಂತ ಕಡಿಮೆ', '6 महीने से कम'), opt('9', '6 to 12 months', '6 ರಿಂದ 12 ತಿಂಗಳು', '6 से 12 महीने'), opt('24', 'More than 1 year', '1 ವರ್ಷಕ್ಕಿಂತ ಹೆಚ್ಚು', '1 साल से ज़्यादा')], set: (p, id) => { p.bankAccountMonths = Number(id); } },
  { key: 'amount', type: 'amount', ask: L('Loan needed?', 'ಎಷ್ಟು ಸಾಲ ಬೇಕು?', 'कितना लोन चाहिए?'), askNew: L('Total cost of the new unit?', 'ಹೊಸ ಘಟಕದ ಒಟ್ಟು ವೆಚ್ಚ?', 'नई यूनिट की कुल लागत?'),
    set: (p, v) => { if (p.isNewVenture) { p.projectCost = v; p.loanAmount = null; } else { p.loanAmount = v; p.projectCost = null; } p.acceptedAmount = null; } },
  { key: 'purpose', type: 'text', ask: L('What is it for? (e.g. 2 sewing machines)', 'ಯಾವುದಕ್ಕೆ? (ಉದಾ: 2 ಹೊಲಿಗೆ ಯಂತ್ರ)', 'किसलिए? (जैसे 2 सिलाई मशीन)'), set: (p, v) => { p.loanPurpose = v; } },
  { key: 'loans', type: 'buttons', ask: L('Any loans now?', 'ಈಗ ಸಾಲ ಇದೆಯಾ?', 'अभी कोई लोन?'),
    options: [opt('none', 'No loans', 'ಸಾಲ ಇಲ್ಲ', 'कोई लोन नहीं'), opt('bank', 'Bank or SHG loan', 'ಬ್ಯಾಂಕ್/SHG ಸಾಲ', 'बैंक/SHG लोन'), opt('moneylender', 'Moneylender', 'ಬಡ್ಡಿ ವ್ಯಾಪಾರಿ', 'साहूकार')],
    set: (p, id, st) => { p.existingLoans = []; st.loanSource = id === 'none' ? null : id; } },
  { key: 'loanEmi', when: (p, st) => st.loanSource, type: 'amount', ask: L('Monthly instalment?', 'ತಿಂಗಳ ಕಂತು?', 'महीने की किस्त?'),
    set: (p, v, st) => { p.existingLoans = [{ source: st.loanSource, emi: v }]; } },
  { key: 'gender', type: 'buttons', ask: L('Some schemes are for women. You are:', 'ಕೆಲವು ಯೋಜನೆ ಮಹಿಳೆಯರಿಗೆ. ನೀವು:', 'कुछ योजनाएँ महिलाओं के लिए। आप:'),
    options: [opt('F', 'A woman', 'ಮಹಿಳೆ', 'महिला'), opt('M', 'A man', 'ಪುರುಷ', 'पुरुष'), opt('x', 'Skip', 'ಬಿಡಿ', 'छोड़ें')], set: (p, id) => { p.gender = id === 'x' ? null : id; } },
  { key: 'category', type: 'list', ask: L('Your category? (for PMEGP, Stand-Up India)', 'ನಿಮ್ಮ ವರ್ಗ? (PMEGP, Stand-Up India ಗೆ)', 'आपका वर्ग? (PMEGP, Stand-Up India के लिए)'),
    options: [opt('General', 'General', 'ಸಾಮಾನ್ಯ', 'सामान्य'), opt('OBC', 'OBC', 'OBC', 'OBC'), opt('SC', 'SC', 'SC', 'SC'), opt('ST', 'ST', 'ST', 'ST'), opt('Minority', 'Minority', 'ಅಲ್ಪಸಂಖ್ಯಾತ', 'अल्पसंख्यक'), opt('x', 'Prefer not to say', 'ಹೇಳಲು ಇಷ್ಟವಿಲ್ಲ', 'नहीं बताना')], set: (p, id) => { p.socialCategory = id === 'x' ? null : id; } },
  { key: 'age', type: 'number', min: 10, max: 100, ask: L('Your age?', 'ನಿಮ್ಮ ವಯಸ್ಸು?', 'आपकी उम्र?'), set: (p, v) => { p.age = v; } },
  { key: 'edu', when: p => needsEdu(p), type: 'buttons', ask: L('Passed Class 8? (PMEGP needs it at this size)', '8ನೇ ತರಗತಿ ಪಾಸ್? (ಈ ಗಾತ್ರಕ್ಕೆ PMEGP ಗೆ ಬೇಕು)', '8वीं पास? (इस आकार पर PMEGP के लिए ज़रूरी)'),
    options: [opt('8', 'Yes', 'ಹೌದು', 'हाँ'), opt('5', 'No', 'ಇಲ್ಲ', 'नहीं')], set: (p, id) => { p.educationClass = Number(id); } }
];
const QK = Object.fromEntries(Q.map(q => [q.key, q]));
const LABEL = {
  name: L('Name', 'ಹೆಸರು', 'नाम'), activity: L('Business', 'ವ್ಯಾಪಾರ', 'कारोबार'), stage: L('Stage', 'ಹಂತ', 'स्थिति'), place: L('Place', 'ಊರು', 'जगह'),
  income: L('Monthly income', 'ತಿಂಗಳ ಆದಾಯ', 'महीने की आमदनी'), amount: L('Loan or project cost', 'ಸಾಲ / ಯೋಜನೆ ವೆಚ್ಚ', 'लोन / प्रोजेक्ट लागत'), purpose: L('Purpose', 'ಉದ್ದೇಶ', 'किसलिए'),
  gender: L('Gender', 'ಲಿಂಗ', 'लिंग'), category: L('Category', 'ವರ್ಗ', 'वर्ग'), age: L('Age', 'ವಯಸ್ಸು', 'उम्र')
};
const CHANGEABLE = ['name', 'activity', 'stage', 'place', 'income', 'amount', 'purpose', 'gender', 'category', 'age'];

/* ---------- documents (photographed on the safe page) and what to also keep ready ---------- */
export const PHOTO_DOCS = ['aadhaar', 'pan', 'passbook', 'quotation'];
export const DOC_LABEL = { aadhaar: L('Aadhaar card', 'ಆಧಾರ್ ಕಾರ್ಡ್', 'आधार कार्ड'), pan: L('PAN card', 'PAN ಕಾರ್ಡ್', 'PAN कार्ड'), passbook: L('Bank passbook (first page)', 'ಬ್ಯಾಂಕ್ ಪಾಸ್‌ಬುಕ್ (ಮೊದಲ ಪುಟ)', 'बैंक पासबुक (पहला पन्ना)'), quotation: L('Quotation for what you will buy', 'ಖರೀದಿಸುವುದರ ಕೊಟೇಶನ್', 'जो ख़रीदेंगे उसका कोटेशन') };
// Sources: MUDRA, myScheme PMMY page (https://www.myscheme.gov.in/schemes/pmmy); PMEGP, state MSME scheme pages, e.g.
// https://msme.goa.gov.in/home/Scheme-Details/Prime-Minister's-Employment-Generation-Programme-(PMEGP). Banks may ask for more.
function bringList(p, a, lang) {
  const out = [];
  const add = (en, kn, hi) => out.push(L(en, kn, hi)[lang] || en);
  add('Original Aadhaar, PAN, address proof', 'ಮೂಲ ಆಧಾರ್, PAN, ವಿಳಾಸ ಪುರಾವೆ', 'असली आधार, PAN, पते का सबूत');
  add('Udyam or business licence (if any)', 'ಉದ್ಯಮ್ ಅಥವಾ ವ್ಯಾಪಾರ ಪರವಾನಗಿ (ಇದ್ದರೆ)', 'उद्यम या कारोबार लाइसेंस (अगर हो)');
  if (p.socialCategory && p.socialCategory !== 'General') add('Caste or category certificate', 'ಜಾತಿ/ವರ್ಗ ಪ್ರಮಾಣಪತ್ರ', 'जाति/वर्ग प्रमाणपत्र');
  const mudra = a.elig.find(s => s.id === 'mudra');
  if (mudra && mudra.cat && mudra.cat !== 'Shishu') add('Bank statement (6–12 months), ITR if filed', 'ಬ್ಯಾಂಕ್ ಸ್ಟೇಟ್‌ಮೆಂಟ್ (6–12 ತಿಂಗಳು), ITR ಇದ್ದರೆ', 'बैंक स्टेटमेंट (6–12 महीने), ITR अगर भरा हो');
  if (a.elig.find(s => s.id === 'pmegp' && s.status !== 'not')) {
    add('Project report', 'ಯೋಜನಾ ವರದಿ', 'प्रोजेक्ट रिपोर्ट');
    if (p.area === 'rural') add('Rural area certificate', 'ಗ್ರಾಮೀಣ ಪ್ರದೇಶ ಪ್ರಮಾಣಪತ್ರ', 'ग्रामीण क्षेत्र प्रमाणपत्र');
    if (needsEdu(p)) add('Class 8 pass certificate', '8ನೇ ತರಗತಿ ಪಾಸ್ ಪ್ರಮಾಣಪತ್ರ', '8वीं पास प्रमाणपत्र');
    add('EDP training certificate (after approval)', 'EDP ತರಬೇತಿ ಪ್ರಮಾಣಪತ್ರ (ಅನುಮೋದನೆ ನಂತರ)', 'EDP ट्रेनिंग प्रमाणपत्र (मंज़ूरी के बाद)');
  }
  return out;
}

/* ---------- amounts ---------- */
const DIG = { '०': 0, '१': 1, '२': 2, '३': 3, '४': 4, '५': 5, '६': 6, '७': 7, '८': 8, '९': 9, '೦': 0, '೧': 1, '೨': 2, '೩': 3, '೪': 4, '೫': 5, '೬': 6, '೭': 7, '೮': 8, '೯': 9 };
const UNIT = [[/^(crores?|cr|ಕೋಟಿ|करोड़|करोड)/, 1e7], [/^(lakhs?|lacs?|lakh|ಲಕ್ಷ|लाख)/, 1e5], [/^(thousand|k|ಸಾವಿರ|हज़ार|हजार)/, 1e3]];
/** "1.5 lakh", "1 lakh 50 thousand", "35k", "₹35,000", "೩೫ ಸಾವಿರ" -> number, or null. */
export function parseAmount(text) {
  const t = String(text || '').replace(/[०-९೦-೯]/g, d => DIG[d]).toLowerCase().replace(/(\d),(?=\d)/g, '$1').replace(/₹|rs\.?|rupees?|ರೂಪಾಯಿ|रुपये|रुपए/g, ' ');
  let total = 0, found = false; const re = /(\d+(?:\.\d+)?)\s*([^\d\s.,]*)/g; let m;
  while ((m = re.exec(t))) {
    const n = parseFloat(m[1]); const u = UNIT.find(([r]) => r.test(m[2] || ''));
    total += u ? n * u[1] : n; found = true;
  }
  return found && total > 0 ? Math.round(total) : null;
}
export function amountWords(n, lang) {
  const w = { en: ['lakh', 'thousand', 'rupees'], kn: ['ಲಕ್ಷ', 'ಸಾವಿರ', 'ರೂಪಾಯಿ'], hi: ['लाख', 'हज़ार', 'रुपये'] }[lang] || ['lakh', 'thousand', 'rupees'];
  const lakh = Math.floor(n / 1e5), th = Math.floor((n % 1e5) / 1e3), rest = n % 1e3;
  return [lakh && `${lakh} ${w[0]}`, th && `${th} ${w[1]}`, rest && String(rest)].filter(Boolean).join(' ') + ` ${w[2]}`;
}

/* ---------- message helpers ---------- */
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));
const msg = {
  text: text => ({ kind: 'text', text }),
  buttons: (text, buttons) => ({ kind: 'buttons', text, buttons }),
  list: (text, button, rows) => ({ kind: 'list', text, button, rows }),
  link: (text, label, url) => ({ kind: 'link', text, label, url }),
  image: (png, caption, link) => ({ kind: 'image', png, caption, link })
};
const tr = (st, o) => (typeof o === 'string' ? o : o[st.lang] || o.en);
const audit = (st, text) => { st.audit.push({ t: new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), text }); };
const fmt = E.fmt;

export function newState(key, phone) {
  return { v: 1, key, phone, lang: 'en', step: 'new', profile: E.emptyProfile(), docs: {}, audit: [], pending: null, editing: null };
}

function askQ(st, q) {
  const text = tr(st, q.key === 'amount' && st.profile.isNewVenture ? q.askNew : q.ask);
  st.step = 'q:' + q.key;
  if (q.type === 'buttons') return [msg.buttons(text, q.options.map(o => ({ id: `${q.key}:${o.id}`, title: tr(st, o.label) })))];
  if (q.type === 'list') return [msg.list(text, tr(st, T.choose), q.options.map(o => ({ id: `${q.key}:${o.id}`, title: tr(st, o.label) })))];
  return [msg.text(text)];
}
function nextQ(st, after) {
  if (st.editing && st.afterEdit === 'docs') { st.editing = null; st.afterEdit = null; st.step = 'docs'; return docsDone(st); }
  if (st.editing) { st.editing = null; return summary(st); }
  const i = after ? Q.findIndex(q => q.key === after) + 1 : 0;
  for (let j = i; j < Q.length; j++) { const q = Q[j]; if (!q.when || q.when(st.profile, st)) return askQ(st, q); }
  return summary(st);
}
function summaryText(st) {
  const p = st.profile, lines = [];
  const add = (k, v) => { if (v != null && v !== '') lines.push(`• ${tr(st, LABEL[k])}: ${v}`); };
  add('name', p.name); add('activity', p.activity);
  add('stage', p.isNewVenture ? tr(st, QK.stage.options[1].label) : p.yearsInBusiness != null ? `${tr(st, QK.stage.options[0].label)} (${tr(st, QK.years.options.find(o => Number(o.id) === p.yearsInBusiness)?.label || L('', '', ''))})` : null);
  add('place', p.place); add('income', p.monthlyIncome ? fmt(p.monthlyIncome) : null);
  add('amount', p.projectCost || p.loanAmount ? fmt(p.projectCost || p.loanAmount) : null); add('purpose', p.loanPurpose);
  add('gender', p.gender ? tr(st, QK.gender.options.find(o => o.id === p.gender).label) : null);
  add('category', p.socialCategory); add('age', p.age);
  return lines.join('\n');
}
function summary(st) {
  st.step = 'summary';
  return [msg.buttons(`${tr(st, T.summary)}\n\n${summaryText(st)}`, [{ id: 'sum:ok', title: tr(st, T.correct) }, { id: 'sum:change', title: tr(st, T.change) }])];
}

function analysis(st) {
  const cash = E.sandboxStatement(st.profile); cash.source = 'estimate';
  cash.note = 'Estimated from what the owner said. Not bank data: the bank should check the real statement.';
  st.cash = cash;
  return E.analyze(st.profile, cash);
}
function monthName(st, a) { const r = a.rows[a.leanI]; return r ? (MONTHS[st.lang]?.[r.m] || r.full) : ''; }
function results(st, base) {
  const a = analysis(st);
  const lines = [tr(st, T.schemesHead)];
  for (const s of a.elig) {
    const fail = s.checks.find(c => c.ok === false);
    const src = (E.DOCSRC[s.id]?.url || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    if (s.status === 'eligible') lines.push(`✅ *${s.name}*: ${tr(st, T.mayBe)}${src ? ` · ${src}` : ''}`);
    else if (s.status === 'check') lines.push(`❓ *${s.name}*: ${tr(st, T.confirmOne)}${src ? ` · ${src}` : ''}`);
  }
  const notEl = a.elig.filter(x => x.status !== 'eligible' && x.status !== 'check').map(x => x.name);
  if (notEl.length) lines.push(`✖ ${notEl.join(', ')}: ${tr(st, T.notThis)}`);
  audit(st, 'Schemes checked by fixed rules: ' + a.elig.map(s => `${s.name} ${s.status}`).join(', '));
  const out = [msg.text(lines.join('\n'))];
  const v = { amt: fmt(a.amount), emi: fmt(a.emi), month: monthName(st, a) };
  if (a.afford.status === 'reduce') {
    const safe = a.afford.recommended, semi = E.emiOf(safe, E.RATE, a.tenure);
    st.safeAmount = safe; st.step = 'afford';
    out.push(msg.buttons(fill(tr(st, T.affordReduce), { ...v, safe: fmt(safe), semi: fmt(semi) }) + '\n\n' + tr(st, T.estimate), [{ id: 'aff:safe', title: `OK, ${fmt(safe)}` }, { id: 'aff:keep', title: fmt(a.amount) }]));
    return out;
  }
  st.profile.acceptedAmount = a.amount;
  out.push(msg.text((a.afford.status === 'ok' ? fill(tr(st, T.affordOk), v) : tr(st, T.affordUnknown)) + '\n\n' + tr(st, T.estimate)));
  return out.concat(docsStep(st, base, a));
}
function docsStep(st, base, a = analysis(st)) {
  st.step = 'docs';
  st.docToken = st.docToken || cryptoToken();
  const photo = PHOTO_DOCS.map(d => `• ${tr(st, DOC_LABEL[d])}`).join('\n');
  const bring = bringList(st.profile, a, st.lang).map(x => `• ${x}`).join('\n');
  return [
    msg.text(`${tr(st, T.docsHead)}\n${photo}\n\n${tr(st, T.bringHead)}\n${bring}`),
    msg.link(tr(st, T.openLink), tr(st, T.takePhotos), `${base}/docs.html#${st.docToken}`),
    msg.buttons(tr(st, T.docsWait), [{ id: 'docs:done', title: tr(st, T.docsDoneBtn) }, { id: 'docs:skip', title: tr(st, T.cantOpen) }])
  ];
}
function cryptoToken() { return globalThis.crypto.randomUUID().replace(/-/g, '') + globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 8); }

/** Called when the owner finishes on the safe photo page (or taps "I have finished"). */
export function docsDone(st, { skipped = false } = {}) {
  const out = [];
  const got = Object.entries(st.docs).filter(([, d]) => d && !d.skipped);
  if (!got.length && !skipped) return [msg.buttons(tr(st, T.noDocsYet), [{ id: 'docs:skip', title: tr(st, T.cantOpen) }])];
  if (skipped && !got.length) { audit(st, 'Owner continued without document photos'); out.push(msg.text(tr(st, T.skipDocs))); }
  else {
    const lines = got.map(([id, d]) => `• ${tr(st, DOC_LABEL[id] || L(id, id, id))}${d.name ? `: ${d.name}` : ''}${d.idLast4 ? ` (…${d.idLast4})` : ''}`);
    out.push(msg.text(`${tr(st, T.docsGot)}\n${lines.join('\n')}`));
    // Every document should carry the applicant's own name. A typed name in Kannada or Hindi script cannot be compared
    // with English letters, so then the documents are compared with each other.
    const you = st.profile.name, comparable = you && E.compareNames(you, 'A') !== 'unknown';
    const base = comparable ? you : st.docs.aadhaar?.name || st.docs.pan?.name;
    const clash = [];
    for (const id of ['aadhaar', 'pan', 'passbook']) {
      const d = st.docs[id]; if (!d?.name || !base) continue;
      if (!comparable && d.name === base) continue; // the document the others are compared with
      const c = E.compareNames(base, d.name);
      if (c === 'different') { d.flag = 'different'; if (!d.ownerConfirmed) clash.push(id); else { out.push(msg.text(fill(tr(st, T.nameDiff), { doc: tr(st, DOC_LABEL[id]), b: d.name }))); audit(st, `${id}: name "${d.name}" does not match "${base}"; owner confirmed it is theirs`); } }
      else if (c === 'variation') { d.flag = 'variation'; out.push(msg.text(fill(tr(st, T.nameDiff), { doc: tr(st, DOC_LABEL[id]), b: d.name }))); audit(st, `${id}: name "${d.name}" is written differently from "${base}"; note added`); }
    }
    if (clash.length) {
      const d = st.docs[clash[0]]; st.step = 'mismatch'; st.clash = clash;
      audit(st, `Document name check failed: ${clash.map(id => `${id} "${st.docs[id].name}"`).join(', ')} vs "${base}"`);
      return out.concat([msg.buttons(fill(tr(st, T.notYours), { doc: tr(st, DOC_LABEL[clash[0]]), b: d.name, you: base }), [{ id: 'mm:docs', title: tr(st, T.mmDocs) }, { id: 'mm:name', title: tr(st, T.mmName) }, { id: 'mm:mine', title: tr(st, T.mmMine) }])]);
    }
  }
  return out.concat(readback(st));
}
function readback(st) {
  const a = E.analyze(st.profile, st.cash || analysis(st));
  st.step = 'approve';
  return [msg.buttons(fill(tr(st, T.readback), { scheme: a.rec?.name || 'MUDRA', amt: fmt(a.amount), n: a.tenure, emi: fmt(a.emi), purpose: st.profile.loanPurpose || '—' }), [{ id: 'app:yes', title: tr(st, T.approve) }, { id: 'app:change', title: tr(st, T.change) }])];
}

/* ---------- the file behind the QR (same shape as the web app's) ---------- */
const SECTOR = { manufacturing: 'Manufacturing', service: 'Services', trading: 'Trading', agri_allied: 'Agri-allied' };
function buildFile(st) {
  const p = st.profile, d = st.docs, a = E.analyze(p, st.cash || analysis(st));
  const src = id => { const x = E.SRC[id]; const dd = x && E.DOCSRC[x.doc]; return x ? { id, section: x.sec, text: String(x.text).replace(/<[^>]+>/g, ''), title: dd?.title, url: dd?.url } : null; };
  const form = [
    ['Applicant name', p.name || d.aadhaar?.name], ['Gender', p.gender === 'F' ? 'Female' : p.gender === 'M' ? 'Male' : null], ['Social category', p.socialCategory],
    ['Age', p.age], ['Year of birth (from Aadhaar)', d.aadhaar?.dobOrYear], ['Education (class passed)', p.educationClass],
    ['Place', p.place], ['Area', p.area === 'urban' ? 'Urban' : p.area === 'rural' ? 'Rural' : null],
    ['Business activity', p.activity], ['Sector', SECTOR[p.sector]], ['New unit', p.isNewVenture == null ? null : p.isNewVenture ? 'Yes' : 'No'], ['Years in business', p.yearsInBusiness],
    ['Monthly income (said by owner)', p.monthlyIncome ? fmt(p.monthlyIncome) : null], ['Loan amount', fmt(a.amount)], ['Loan purpose', p.loanPurpose],
    ['Project cost', p.projectCost ? fmt(p.projectCost) : null], ['Repayment period', `${a.tenure} months`], ['Scheme that fits', a.rec?.name],
    ['Quotation from', d.quotation?.vendor], ['Quotation amount', d.quotation?.amount ? fmt(d.quotation.amount) : null],
    ['Aadhaar, last 4 digits', d.aadhaar?.idLast4], ['PAN, last 4 characters', d.pan?.idLast4], ['Bank account, last 4 digits', d.passbook?.idLast4]
  ].filter(([, v]) => v != null && v !== '').map(([label, value]) => ({ label, value: String(value) }));
  return {
    v: 1, madeWith: 'Saathi (WhatsApp)', lang: st.lang,
    owner: { name: p.name, activity: p.activity, place: p.place, isNewVenture: p.isNewVenture, yearsInBusiness: p.yearsInBusiness, loanPurpose: p.loanPurpose },
    loan: { amount: a.amount, tenureMonths: a.tenure, emi: Math.round(a.emi), indicativeRate: E.RATE, scheme: a.rec?.name || null, asked: a.request, keptAfterWarning: !!st.keptRisk, afford: a.afford, slowestMonth: a.rows[a.leanI]?.full || null },
    readiness: { score: a.score, band: a.band.label, label: 'Readiness aid, not a credit decision', provisional: true },
    schemes: a.elig.map(s => ({ name: s.name, status: s.status, checks: s.checks.map(c => ({ text: c.t, ok: c.ok, info: !!c.info, source: src(c.src) })) })),
    income: { source: 'estimate', note: st.cash?.note, months: a.rows.map((r, i) => ({ month: r.full || r.m, in: a.inflow[i] == null ? null : Math.round(a.inflow[i]), out: Math.round(a.outflow[i] || 0) })) },
    documents: Object.entries(d).map(([id, x]) => ({ id, skipped: !!x.skipped, name: x.name || null, idLast4: x.idLast4 || null, vendor: x.vendor || null, amount: x.amount || null, flag: x.flag || null, ownerConfirmed: !!x.ownerConfirmed, typed: !!x.typed, sample: !!x.isSample })),
    form, consentAt: st.consentAt, approvedAt: st.approvedAt, trail: st.audit
  };
}
async function sendQr(st, base) {
  const f = await publish(st.key, buildFile(st));
  st.fileId = f.id; st.fileUntil = new Date(f.until).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  audit(st, "QR made for the application (opens only with the owner's PIN; 30 days)");
  const pin = [...f.pin].join(' ');
  const link = `${base}/file.html#${f.id}`;
  return [msg.image(qrPng(link), fill(tr(st, T.qrCaption), { pin, until: st.fileUntil }), link), msg.text(tr(st, T.menu))];
}

/* ---------- main ---------- */
const GREET = /^(hi+|hey|hello|helo|namaste|namaskara|namaskar|start|menu|ನಮಸ್ಕಾರ|ಹಾಯ್|नमस्ते|हाय|हेलो)[\s!.]*$/i;
/** Matches typed text to a button: the option number ("1"), its id, or the start of its label in any language. */
function pickOption(q, text) {
  const t = String(text || '').trim().toLowerCase(); if (!t) return null;
  const n = Number(t); if (Number.isInteger(n) && n >= 1 && n <= q.options.length) return q.options[n - 1];
  return q.options.find(o => o.id.toLowerCase() === t || Object.values(o.label).some(l => l.toLowerCase() === t || (t.length >= 3 && l.toLowerCase().startsWith(t)))) || null;
}

export async function handle(st, input, ctx = {}) {
  const base = ctx.baseUrl || '';
  const out = [];
  const text = String(input.text || '').trim();
  const id = input.kind === 'choice' ? String(input.id || '') : '';
  const word = text.toLowerCase();

  if (input.kind === 'image') return { state: st, out: [msg.text(tr(st, T.photoHere))] };

  // Commands that work at any time
  if (st.step !== 'new' && st.step !== 'lang') {
    if (word === 'help' || word === 'ಸಹಾಯ' || word === 'मदद') return { state: st, out: [msg.text(fill(tr(st, T.help), { url: base }))] };
    if (['delete', 'delete my data', 'ಅಳಿಸಿ', 'मिटाओ'].includes(word)) { st.back = st.step; st.step = 'delete'; return { state: st, out: [msg.buttons(tr(st, T.delAsk), [{ id: 'del:yes', title: tr(st, T.yesDel) }, { id: 'del:no', title: tr(st, T.noKeep) }])] }; }
    if (word === 'stop' && st.fileId) { await unpublish(st.key); st.fileId = null; audit(st, 'Owner stopped sharing the QR'); return { state: st, out: [msg.text(tr(st, T.stopped))] }; }
    if (word === 'qr' && st.approvedAt) return { state: st, out: await sendQr(st, base) };
    if (word === 'details' && st.step === 'post') return { state: st, out: [msg.text(summaryText(st)), msg.text(tr(st, T.menu))] };
  }
  if (id === 'del:yes') { await unpublish(st.key); return { state: null, out: [msg.text(tr(st, T.deleted))] }; }
  if (id === 'del:no') { st.step = st.back || 'post'; return { state: st, out: [msg.text(tr(st, T.kept))] }; }

  // Greeting
  if (st.step === 'new' || (GREET.test(text) && ['lang', 'consent'].includes(st.step))) {
    st.step = 'lang';
    return { state: st, out: [msg.buttons(T.greet, [{ id: 'lang:kn', title: 'ಕನ್ನಡ' }, { id: 'lang:hi', title: 'हिन्दी' }, { id: 'lang:en', title: 'English' }])] };
  }
  if (GREET.test(text) && st.step === 'post') return { state: st, out: [msg.text(tr(st, T.menu))] };
  if (GREET.test(text) && !['resume'].includes(st.step)) {
    st.back = st.step; st.step = 'resume';
    return { state: st, out: [msg.buttons(tr(st, T.resume), [{ id: 'res:cont', title: tr(st, T.cont) }, { id: 'res:new', title: tr(st, T.restart) }])] };
  }

  const step = st.step;
  if (step === 'resume') {
    if (id === 'res:new' || word === tr(st, T.restart).toLowerCase()) { await unpublish(st.key); const fresh = newState(st.key, st.phone); fresh.lang = st.lang; fresh.step = 'consent'; return handle(fresh, { kind: 'choice', id: 'lang:' + st.lang }, ctx); }
    st.step = st.back; return { state: st, out: reprompt(st, base) };
  }
  if (step === 'lang') {
    const l = id.startsWith('lang:') ? id.slice(5) : /ಕನ್ನಡ|kannada/i.test(text) ? 'kn' : /हिन्दी|हिंदी|hindi/i.test(text) ? 'hi' : /english/i.test(text) ? 'en' : null;
    if (!l) return { state: st, out: [msg.buttons(T.greet, [{ id: 'lang:kn', title: 'ಕನ್ನಡ' }, { id: 'lang:hi', title: 'हिन्दी' }, { id: 'lang:en', title: 'English' }])] };
    st.lang = l; st.step = 'consent';
    return { state: st, out: [msg.text(tr(st, T.trust)), msg.buttons(fill(tr(st, T.consent), { url: base }), [{ id: 'con:yes', title: tr(st, T.start) }, { id: 'con:no', title: tr(st, T.notNow) }])] };
  }
  if (step === 'consent') {
    if (id === 'con:no') return { state: st, out: [msg.text(tr(st, T.later))] };
    if (id === 'con:yes' || /^(yes|ok|haan|ha|ಹೌದು|हाँ)/i.test(word)) { st.consentAt = new Date().toLocaleString('en-IN'); audit(st, 'Owner agreed: details used only for this file, kept 30 days'); return { state: st, out: nextQ(st) }; }
    return { state: st, out: [msg.buttons(fill(tr(st, T.consent), { url: base }), [{ id: 'con:yes', title: tr(st, T.start) }, { id: 'con:no', title: tr(st, T.notNow) }])] };
  }
  if (step.startsWith('q:')) {
    const q = QK[step.slice(2)];
    if (q.type === 'buttons' || q.type === 'list') {
      let o = id.startsWith(q.key + ':') ? q.options.find(x => x.id === id.slice(q.key.length + 1)) : pickOption(q, text);
      if (!o && q.freeText && text.length >= 2) { q.freeText(st.profile, text, st); return { state: st, out: nextQ(st, q.key) }; }
      if (!o) return { state: st, out: [msg.text(tr(st, T.tap)), ...askQ(st, q)] };
      q.set(st.profile, o.id, st);
      return { state: st, out: nextQ(st, q.key) };
    }
    if (q.type === 'amount') {
      const v = parseAmount(text);
      if (!v) return { state: st, out: [msg.text(tr(st, T.numberPlease))] };
      st.pending = { key: q.key, value: v }; st.step = 'confirm';
      return { state: st, out: [msg.buttons(fill(tr(st, T.heard), { amt: fmt(v), words: amountWords(v, st.lang) }), [{ id: 'amt:yes', title: tr(st, T.yesRight) }, { id: 'amt:no', title: tr(st, T.noChange) }])] };
    }
    if (q.type === 'number') {
      const v = parseInt(String(text).replace(/[०-९೦-೯]/g, d => DIG[d]), 10);
      if (!v || v < q.min || v > q.max) return { state: st, out: [msg.text(tr(st, q.ask))] };
      q.set(st.profile, v, st);
      const extra = q.key === 'age' && v < 18 ? [msg.text(tr(st, T.under18))] : [];
      return { state: st, out: extra.concat(nextQ(st, q.key)) };
    }
    if (text.length < 2) return { state: st, out: [msg.text(tr(st, q.ask))] };
    q.set(st.profile, text.slice(0, 120), st);
    return { state: st, out: nextQ(st, q.key) };
  }
  if (step === 'confirm') {
    const q = QK[st.pending?.key];
    if (id === 'amt:yes' || /^(yes|ok|haan|ಹೌದು|हाँ)/i.test(word)) { q.set(st.profile, st.pending.value, st); audit(st, `${q.key === 'income' ? 'Monthly income' : q.key === 'amount' ? 'Amount' : 'Monthly instalment'} confirmed after read-back: ${fmt(st.pending.value)}`); st.pending = null; return { state: st, out: nextQ(st, q.key) }; }
    st.pending = null; return { state: st, out: askQ(st, q) };
  }
  if (step === 'summary') {
    if (id === 'sum:ok' || /^(yes|ok|correct|ಹೌದು|हाँ)/i.test(word)) { audit(st, 'Owner confirmed the details'); return { state: st, out: results(st, base) }; }
    if (id === 'sum:change' || /change|ಬದಲ|बदल/i.test(word)) { st.step = 'pickchange'; return { state: st, out: [msg.list(tr(st, T.whichChange), tr(st, T.choose), CHANGEABLE.map(k => ({ id: 'chg:' + k, title: tr(st, LABEL[k]) })))] }; }
    return { state: st, out: summary(st) };
  }
  if (step === 'pickchange') {
    const k = id.startsWith('chg:') ? id.slice(4) : null;
    if (!k || !QK[k]) return { state: st, out: [msg.text(tr(st, T.tap))] };
    st.editing = k; return { state: st, out: askQ(st, QK[k]) };
  }
  if (step === 'afford') {
    const a = analysis(st);
    if (id === 'aff:safe') { st.profile.acceptedAmount = st.safeAmount; audit(st, `Owner chose the safer amount ${fmt(st.safeAmount)} (asked for ${fmt(a.request)})`); out.push(msg.text(tr(st, T.goodChoice))); }
    else if (id === 'aff:keep') { st.profile.acceptedAmount = a.request; st.keptRisk = true; audit(st, `Owner kept ${fmt(a.request)} after the affordability warning`); out.push(msg.text(tr(st, T.yourChoice))); }
    else return { state: st, out: [msg.text(tr(st, T.tap))] };
    return { state: st, out: out.concat(docsStep(st, base)) };
  }
  if (step === 'docs') {
    if (id === 'docs:skip') return { state: st, out: docsDone(st, { skipped: true }) };
    if (id === 'docs:done' || /done|finished|ಮುಗಿ|हो गया/i.test(word)) return { state: st, out: docsDone(st) };
    return { state: st, out: docsStep(st, base) };
  }
  if (step === 'mismatch') {
    if (id === 'mm:docs') { for (const k of st.clash || []) delete st.docs[k]; st.clash = null; audit(st, 'Owner will use their own documents'); return { state: st, out: docsStep(st, base) }; }
    if (id === 'mm:name') { st.editing = 'name'; st.afterEdit = 'docs'; return { state: st, out: askQ(st, QK.name) }; }
    if (id === 'mm:mine') { for (const k of st.clash || []) { st.docs[k].ownerConfirmed = true; } audit(st, `Owner confirmed ${ (st.clash || []).join(', ') } belong to them despite the name difference`); st.clash = null; return { state: st, out: [msg.text(tr(st, T.mmNoted)), ...readback(st)] }; }
    return { state: st, out: [msg.text(tr(st, T.tap))] };
  }
  if (step === 'approve') {
    if (id === 'app:yes' || /^(yes|approve|ಹೌದು|ಒಪ್ಪು|हाँ|मंज़ूर)/i.test(word)) {
      st.approvedAt = new Date().toLocaleString('en-IN'); audit(st, 'Owner heard the full application read back and approved it');
      st.step = 'post'; return { state: st, out: await sendQr(st, base) };
    }
    if (id === 'app:change' || /change|ಬದಲ|बदल/i.test(word)) { st.step = 'pickchange'; return { state: st, out: [msg.list(tr(st, T.whichChange), tr(st, T.choose), CHANGEABLE.map(k => ({ id: 'chg:' + k, title: tr(st, LABEL[k]) })))] }; }
    return { state: st, out: readback(st) };
  }
  if (step === 'post') return { state: st, out: [msg.text(tr(st, T.menu))] };
  return { state: st, out: reprompt(st, base) };
}
/** Repeats the current question (after "continue"). */
function reprompt(st, base) {
  const s = st.step;
  if (s.startsWith('q:')) return askQ(st, QK[s.slice(2)]);
  if (s === 'summary' || s === 'pickchange') return summary(st);
  if (s === 'afford') return results(st, base);
  if (s === 'docs') return docsStep(st, base);
  if (s === 'approve') return readback(st);
  if (s === 'consent') return [msg.buttons(fill(tr(st, T.consent), { url: base }), [{ id: 'con:yes', title: tr(st, T.start) }, { id: 'con:no', title: tr(st, T.notNow) }])];
  return [msg.text(tr(st, T.menu))];
}
/** Short notices sent outside a conversation turn (file opened, wrong PINs). */
export function notice(st, type) { return [msg.text(tr(st, type === 'locked' ? T.locked : T.opened))]; }
export const VOICE_FAIL = st => [msg.text(tr(st, T.voiceFail))];
