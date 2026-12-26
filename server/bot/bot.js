// Saathi's conversation, used by the WhatsApp webhook and by the local WhatsApp simulator.
// It is a sequence of questions with tap buttons, and people can answer in their own words. Fixed rules (public/js/shared/engine.js)
// decide schemes and amounts. AI turns voice notes into text (the webhook), works out what a reply means when it is not a plain answer
// (server/ai/read.js, readReply below) and answers extra questions (server/ai/answer.js, aiReply below). Without AI, word lists do it.
// handle(state, input, ctx) -> { state, out: [messages] }. Input: {kind:'text', text} or {kind:'choice', id, text}.
import * as E from '../../public/js/shared/engine.js';
import * as S from '../../public/js/shared/schemes.js';
import { TE } from '../../public/js/shared/telugu.js';
import { publish, unpublish, dropPdf } from '../qr/files.js';
import { qrCard } from '../qr/card.js';
import { loadSchemes } from '../core/schemes.js';
import { istStamp, istShort, istDate, istDay } from '../core/time.js';
import { dayWords, joinFromWhatsApp, statusFor, villageByCode, listVillages, getVillage, operatorOf } from '../portal/portal.js';
import { wordsToDigits } from './number-words.js';
import { ask, withoutPersonal, CAN_ANSWER } from '../ai/answer.js';
import { read, CAN_READ } from '../ai/read.js';
import { loadTopics } from '../core/business.js';
import { aboutBusiness, isQuestion, isStop, wantsPerson, afterQr, asksLoan, nameIn, notMonthly, firstMessage } from './understand.js';
import { DISTRICTS } from '../../public/js/shared/districts.js';

/* ---------- words ---------- */
const L = (en, kn, hi) => ({ en, kn, hi, te: TE[en] || en });   // Telugu is kept in one file, by its English text
const T = {
  greet: 'ನಮಸ್ಕಾರ! ನಾನು ಸಾಥಿ · नमस्ते! मैं साथी · నమస్కారం! నేను సాథి · Hi! I am Saathi\nಸಾಲ ಮತ್ತು ಯೋಜನೆಗಳಿಗೆ ಸಹಾಯ · लोन और योजनाओं में मदद · లోన్, పథకాలకు సహాయం · Help with loans and schemes\n\nಭಾಷೆ ಆರಿಸಿ · भाषा चुनें · భాష ఎంచుకోండి · Choose a language',
  trust: L('Before we start:\n• I am an AI, not the government or a bank.\n• Saathi is free. I never ask for money, OTP or PIN.\n• The bank decides your loan.\nType *help* anytime.',
    'ಶುರು ಮಾಡುವ ಮೊದಲು:\n• ನಾನು AI, ಸರ್ಕಾರ ಅಥವಾ ಬ್ಯಾಂಕ್ ಅಲ್ಲ.\n• ಸಾಥಿ ಉಚಿತ. ಹಣ, OTP, PIN ಎಂದಿಗೂ ಕೇಳುವುದಿಲ್ಲ.\n• ಸಾಲ ಬ್ಯಾಂಕ್ ನಿರ್ಧರಿಸುತ್ತೆ.\nಸಹಾಯಕ್ಕೆ *help* ಟೈಪ್ ಮಾಡಿ.',
    'पहले जान लें:\n• मैं AI हूँ, सरकार या बैंक नहीं।\n• साथी मुफ़्त है। पैसे, OTP, PIN कभी नहीं माँगता।\n• लोन का फ़ैसला बैंक करता है।\nमदद के लिए *help* लिखें।'),
  consent: L('I will ask a few questions and read your documents. Details are kept 30 days, only for your file. Type *delete* anytime.\nAn AI service helps me understand your replies and answer your questions. I take out phone and ID numbers first, and your name when I can spot it.\nPrivacy: {url}/privacy.html\n\nStart?',
    'ಕೆಲವು ಪ್ರಶ್ನೆ ಕೇಳಿ, ದಾಖಲೆ ಓದುತ್ತೇನೆ. ವಿವರ 30 ದಿನ, ನಿಮ್ಮ ಫೈಲ್‌ಗೆ ಮಾತ್ರ. ಅಳಿಸಲು *delete* ಟೈಪ್ ಮಾಡಿ.\nನಿಮ್ಮ ಉತ್ತರ ಅರ್ಥ ಮಾಡಿಕೊಳ್ಳಲು, ಪ್ರಶ್ನೆಗೆ ಉತ್ತರಿಸಲು ಒಂದು AI ಸೇವೆ ಸಹಾಯ ಮಾಡುತ್ತದೆ. ಮೊದಲು ಫೋನ್ ಮತ್ತು ID ನಂಬರ್ ತೆಗೆಯುತ್ತೇನೆ, ಗುರುತಿಸಲು ಆದರೆ ಹೆಸರನ್ನೂ.\nಗೌಪ್ಯತೆ: {url}/privacy.html\n\nಶುರು ಮಾಡೋಣವಾ?',
    'कुछ सवाल पूछूँगा और दस्तावेज़ पढ़ूँगा। जानकारी 30 दिन, सिर्फ़ आपकी फ़ाइल के लिए। मिटाने के लिए *delete* लिखें।\nआपके जवाब समझने और सवालों के जवाब देने में एक AI सेवा मदद करती है। पहले फ़ोन और ID नंबर हटा देता हूँ, और पहचान में आए तो नाम भी।\nप्राइवेसी: {url}/privacy.html\n\nशुरू करें?'),
  want: L('What do you need?', 'ನಿಮಗೆ ಏನು ಬೇಕು?', 'आपको क्या चाहिए?'),
  wantLoan: L('Get a loan', 'ಸಾಲ ಬೇಕು', 'लोन चाहिए'),
  wantAsk: L('Ask a question', 'ಪ್ರಶ್ನೆ ಕೇಳಬೇಕು', 'सवाल पूछना है'),
  askIntro: L('Ask me about your business: prices, cash, GST, Udyam, or a buyer who pays late. Type it or send a voice note.\n• This is general guidance. Check before you act.\n• Do not send ID, bank or GST numbers.\n• Your village Saathi cannot see these questions.',
    'ನಿಮ್ಮ ವ್ಯಾಪಾರದ ಬಗ್ಗೆ ಕೇಳಿ: ಬೆಲೆ, ಹಣ, GST, Udyam, ಅಥವಾ ತಡವಾಗಿ ಹಣ ಕೊಡುವ ಗ್ರಾಹಕರು. ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ವಾಯ್ಸ್ ನೋಟ್ ಕಳಿಸಿ.\n• ಇದು ಸಾಮಾನ್ಯ ಮಾಹಿತಿ. ಮುಂದುವರಿಯುವ ಮೊದಲು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.\n• ID, ಬ್ಯಾಂಕ್ ಅಥವಾ GST ಸಂಖ್ಯೆ ಕಳಿಸಬೇಡಿ.\n• ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿಗೆ ಈ ಪ್ರಶ್ನೆಗಳು ಕಾಣುವುದಿಲ್ಲ.',
    'अपने कारोबार के बारे में पूछें: दाम, नकदी, GST, Udyam, या देर से पैसे देने वाला ग्राहक। लिखें या वॉइस नोट भेजें।\n• यह सामान्य जानकारी है। कदम उठाने से पहले पक्का करें।\n• ID, बैंक या GST नंबर न भेजें।\n• आपके गाँव के साथी ये सवाल नहीं देख सकते।'),
  askMore: L('Please type your question, like: Do I need GST?', 'ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಟೈಪ್ ಮಾಡಿ, ಉದಾ: ನನಗೆ GST ಬೇಕಾ?', 'अपना सवाल लिखें, जैसे: क्या मुझे GST चाहिए?'),
  askUnknown: L('I am not sure about this, so I will not guess.', 'ಇದರ ಬಗ್ಗೆ ನನಗೆ ಖಚಿತವಿಲ್ಲ, ಹಾಗಾಗಿ ಊಹಿಸಿ ಹೇಳುವುದಿಲ್ಲ.', 'मुझे इसकी पक्की जानकारी नहीं है, इसलिए अंदाज़े से नहीं बताऊँगा।'),
  askBusy: L('I cannot answer this right now. Please try again later.', 'ಈಗ ಇದಕ್ಕೆ ಉತ್ತರಿಸಲು ಆಗುತ್ತಿಲ್ಲ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಕೇಳಿ.', 'अभी इसका जवाब नहीं दे पा रहा हूँ। थोड़ी देर बाद फिर पूछें।'),
  askWhere: L('Where to check:\n• Tax and GST: a chartered accountant (CA), or gst.gov.in\n• Udyam: udyamregistration.gov.in\n• Buyer not paying: odr.msme.gov.in\n• Contracts and disputes: a lawyer',
    'ಎಲ್ಲಿ ಕೇಳಬಹುದು:\n• ತೆರಿಗೆ ಮತ್ತು GST: ಚಾರ್ಟರ್ಡ್ ಅಕೌಂಟೆಂಟ್ (CA), ಅಥವಾ gst.gov.in\n• Udyam: udyamregistration.gov.in\n• ಹಣ ಕೊಡದ ಗ್ರಾಹಕರು: odr.msme.gov.in\n• ಒಪ್ಪಂದ ಮತ್ತು ವಿವಾದ: ವಕೀಲರು',
    'कहाँ पूछें:\n• टैक्स और GST: चार्टर्ड अकाउंटेंट (CA), या gst.gov.in\n• Udyam: udyamregistration.gov.in\n• पैसे न देने वाला ग्राहक: odr.msme.gov.in\n• करार और विवाद: वकील'),
  toLoan: L('Go to my loan', 'ನನ್ನ ಸಾಲಕ್ಕೆ ಹೋಗಿ', 'मेरे लोन पर जाएँ'),
  start: L('Start', 'ಶುರು', 'शुरू करें'),
  notNow: L('Not now', 'ಈಗ ಬೇಡ', 'अभी नहीं'),
  later: L('Okay. Send *hi* when ready.', 'ಸರಿ. ಸಿದ್ಧವಾದಾಗ *hi* ಕಳಿಸಿ.', 'ठीक है। तैयार होने पर *hi* भेजें।'),
  tap: L('Please reply with a number.', 'ದಯವಿಟ್ಟು ಸಂಖ್ಯೆ ಕಳಿಸಿ.', 'कृपया नंबर भेजें।'),
  tapRange: L('Please send a number from 1 to {n}.', 'ದಯವಿಟ್ಟು 1 ರಿಂದ {n} ರವರೆಗಿನ ಸಂಖ್ಯೆ ಕಳಿಸಿ.', 'कृपया 1 से {n} तक का नंबर भेजें।'),
  choose: L('Choose', 'ಆರಿಸಿ', 'चुनें'),
  numberPlease: L('Please send the amount, like 35000 or 35 thousand.', 'ಮೊತ್ತ ಕಳಿಸಿ, ಉದಾ: 35000 ಅಥವಾ 35 ಸಾವಿರ.', 'रकम अंकों में भेजें, जैसे 35000 या 35 हज़ार।'),
  tooSmall: L('That is only {amt}. Please send the full amount, like 35000 or 35 thousand.', 'ಅದು ಕೇವಲ {amt}. ಪೂರ್ತಿ ಮೊತ್ತ ಕಳಿಸಿ, ಉದಾ: 35000 ಅಥವಾ 35 ಸಾವಿರ.', 'यह सिर्फ़ {amt} है। पूरी रकम भेजें, जैसे 35000 या 35 हज़ार।'),
  perMonth: L('Please send the total for one *month*, like 35000.', 'ಒಂದು *ತಿಂಗಳ* ಒಟ್ಟು ಮೊತ್ತ ಕಳಿಸಿ, ಉದಾ: 35000.', 'एक *महीने* की कुल रकम भेजें, जैसे 35000।'),
  whyAsk: L('I ask this only to find schemes that fit you and to fill your form. I cannot answer other questions here yet. For a person, type *help*.', 'ನಿಮಗೆ ಸರಿಯಾದ ಯೋಜನೆ ಹುಡುಕಲು ಮತ್ತು ನಿಮ್ಮ ಅರ್ಜಿ ತುಂಬಲು ಮಾತ್ರ ಇದನ್ನು ಕೇಳುತ್ತೇನೆ. ಬೇರೆ ಪ್ರಶ್ನೆಗಳಿಗೆ ಇಲ್ಲಿ ಇನ್ನೂ ಉತ್ತರಿಸಲು ಆಗಲ್ಲ. ವ್ಯಕ್ತಿಯ ಸಹಾಯಕ್ಕೆ *help* ಟೈಪ್ ಮಾಡಿ.', 'यह मैं सिर्फ़ आपके लिए सही योजना ढूँढने और आपका फ़ॉर्म भरने के लिए पूछता हूँ। बाक़ी सवालों के जवाब यहाँ अभी नहीं दे सकता। किसी इंसान से मदद के लिए *help* लिखें।'),
  notKnown: L('I do not have that information, so I will not guess. For loans and schemes, you can also ask your bank or a CSC.', 'ಆ ಮಾಹಿತಿ ನನ್ನ ಬಳಿ ಇಲ್ಲ, ಹಾಗಾಗಿ ಊಹಿಸಿ ಹೇಳುವುದಿಲ್ಲ. ಸಾಲ ಮತ್ತು ಯೋಜನೆಗಳ ಬಗ್ಗೆ ನಿಮ್ಮ ಬ್ಯಾಂಕ್ ಅಥವಾ CSC ಯಲ್ಲೂ ಕೇಳಬಹುದು.', 'यह जानकारी मेरे पास नहीं है, इसलिए अंदाज़े से नहीं बताऊँगा। लोन और योजनाओं के बारे में अपने बैंक या CSC में भी पूछ सकते हैं।'),
  youSaid: L('From what you told me:', 'ನೀವು ಹೇಳಿದ್ದರಿಂದ:', 'आपने जो बताया उससे:'),
  gotIt: L('Got it: *{what}*', 'ಸರಿ, ಬರೆದುಕೊಂಡೆ: *{what}*', 'ठीक है, लिख लिया: *{what}*'),
  fromFirst: L('From your first message:', 'ನಿಮ್ಮ ಮೊದಲ ಮೆಸೇಜ್‌ನಿಂದ:', 'आपके पहले मैसेज से:'),
  heardThis: L('*{what}*. Right?', '*{what}*. ಸರಿಯಾ?', '*{what}*। सही है?'),
  paused: L('Okay, I have stopped. Send *hi* to go on, or *delete* to erase your answers.', 'ಸರಿ, ನಿಲ್ಲಿಸಿದ್ದೇನೆ. ಮುಂದುವರಿಸಲು *hi* ಕಳಿಸಿ, ಉತ್ತರಗಳನ್ನು ಅಳಿಸಲು *delete* ಕಳಿಸಿ.', 'ठीक है, मैं रुक गया। आगे बढ़ने के लिए *hi* भेजें, जवाब मिटाने के लिए *delete* भेजें।'),
  yourSaathi: L('🏡 Your village Saathi owner: *{name}*, {phone}', '🏡 ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ ಮಾಲೀಕರು: *{name}*, {phone}', '🏡 आपके गाँव के साथी मालिक: *{name}*, {phone}'),
  ltRejected: L('I am sorry to hear that. What you can do:\n• Ask the bank for the reason, in writing.\n• Fix that one thing, then apply again.\n• If it seems unfair, complain to the bank first, then to RBI: cms.rbi.org.in', 'ಕೇಳಿ ಬೇಸರವಾಯಿತು. ನೀವು ಹೀಗೆ ಮಾಡಬಹುದು:\n• ಕಾರಣವನ್ನು ಬರವಣಿಗೆಯಲ್ಲಿ ಕೊಡಲು ಬ್ಯಾಂಕ್‌ಗೆ ಕೇಳಿ.\n• ಅದನ್ನು ಸರಿಪಡಿಸಿ, ಮತ್ತೆ ಅರ್ಜಿ ಹಾಕಿ.\n• ಅನ್ಯಾಯ ಎನಿಸಿದರೆ ಮೊದಲು ಬ್ಯಾಂಕ್‌ಗೆ, ನಂತರ RBI ಗೆ ದೂರು ಕೊಡಿ: cms.rbi.org.in', 'यह सुनकर दुख हुआ। आप यह कर सकते हैं:\n• बैंक से लिखित में कारण माँगें।\n• वह कमी ठीक करके फिर आवेदन करें।\n• ग़लत लगे तो पहले बैंक में, फिर RBI में शिकायत करें: cms.rbi.org.in'),
  ltWhen: L('The bank or scheme office decides when. This is what I know:', 'ಯಾವಾಗ ಎಂದು ಬ್ಯಾಂಕ್ ಅಥವಾ ಯೋಜನೆ ಕಚೇರಿ ನಿರ್ಧರಿಸುತ್ತೆ. ನನಗೆ ಗೊತ್ತಿರುವುದು:', 'कब मिलेगा, यह बैंक या योजना दफ़्तर तय करता है। मुझे इतना पता है:'),
  ltAnother: L('To apply for another loan I must start a new file. Your present QR will stop working and these answers will be cleared. Start again?', 'ಇನ್ನೊಂದು ಸಾಲಕ್ಕೆ ಹೊಸ ಫೈಲ್ ಮಾಡಬೇಕು. ಈಗಿನ QR ನಿಲ್ಲುತ್ತೆ, ಈ ಉತ್ತರಗಳು ಅಳಿಸಿಹೋಗುತ್ತವೆ. ಮತ್ತೆ ಶುರು ಮಾಡಲೇ?', 'दूसरे लोन के लिए नई फ़ाइल बनानी होगी। अभी वाला QR बंद हो जाएगा और ये जवाब मिट जाएँगे। फिर से शुरू करें?'),
  ltThanks: L('You are welcome. 🙏 Type *status* or *help* anytime.', 'ಸಂತೋಷ. 🙏 ಯಾವಾಗ ಬೇಕಾದರೂ *status* ಅಥವಾ *help* ಟೈಪ್ ಮಾಡಿ.', 'आपका स्वागत है। 🙏 कभी भी *status* या *help* लिखें।'),
  ltUnsure: L('I cannot answer that here. Your bank or village Saathi can help. You can also use these:', 'ಅದಕ್ಕೆ ಇಲ್ಲಿ ಉತ್ತರಿಸಲು ಆಗಲ್ಲ. ನಿಮ್ಮ ಬ್ಯಾಂಕ್ ಅಥವಾ ಗ್ರಾಮದ ಸಾಥಿ ಸಹಾಯ ಮಾಡುತ್ತಾರೆ. ಇವನ್ನೂ ಬಳಸಬಹುದು:', 'इसका जवाब यहाँ नहीं दे सकता। आपका बैंक या गाँव के साथी मदद करेंगे। ये भी लिख सकते हैं:'),
  heard: L('*{amt}* ({words}). Right?', '*{amt}* ({words}). ಸರಿಯಾ?', '*{amt}* ({words})। सही है?'),
  yesRight: L('Yes', 'ಹೌದು', 'हाँ'), noChange: L('Change', 'ಬದಲಿಸಿ', 'बदलें'),
  resume: L('Welcome back! Continue?', 'ಮತ್ತೆ ಸ್ವಾಗತ! ಮುಂದುವರಿಯೋಣವಾ?', 'फिर से स्वागत है! आगे चलें?'),
  cont: L('Continue', 'ಮುಂದುವರಿಸಿ', 'आगे चलें'), restart: L('Start again', 'ಮತ್ತೆ ಶುರು', 'फिर से शुरू'),
  summary: L('Please check:', 'ದಯವಿಟ್ಟು ನೋಡಿ:', 'कृपया जाँच लें:'),
  correct: L('Correct', 'ಸರಿ ಇದೆ', 'सही है'), change: L('Change', 'ಬದಲಿಸಿ', 'बदलें'),
  whichChange: L('What to change?', 'ಏನು ಬದಲಿಸಬೇಕು?', 'क्या बदलें?'),
  findBtn: L('Yes, find schemes', 'ಹೌದು, ಯೋಜನೆ ಹುಡುಕಿ', 'हाँ, योजनाएँ खोजें'),
  checked: L('🔎 I checked *{n} schemes* ({where}) for you. *{k} are open now* and fit you.', '🔎 ನಿಮಗಾಗಿ *{n} ಯೋಜನೆ* ({where}) ನೋಡಿದೆ. *{k} ಈಗ ತೆರೆದಿವೆ*, ನಿಮಗೆ ಹೊಂದುತ್ತವೆ.', '🔎 आपके लिए *{n} योजनाएँ* ({where}) देखीं। *{k} अभी खुली हैं* और आप पर लागू होती हैं।'),
  central: L('central', 'ಕೇಂದ್ರ', 'केंद्र'),
  openFit: L('*Open now, you may get:*', '*ಈಗ ತೆರೆದಿವೆ, ನಿಮಗೆ ಸಿಗಬಹುದು:*', '*अभी खुली, आपको मिल सकता है:*'),
  toConfirm: L('confirm', 'ಖಚಿತಪಡಿಸಿ', 'पक्का करें'),
  laterHead: L('*Opens later* (watch for the next call):', '*ನಂತರ ತೆರೆಯುತ್ತೆ* (ಮುಂದಿನ ಕರೆಗೆ ಕಾಯಿರಿ):', '*बाद में खुलेगी* (अगली सूचना देखें):'),
  pausedHead: L('*Paused now:*', '*ಈಗ ಸ್ಥಗಿತ:*', '*अभी रुकी हैं:*'),
  notHead: L('*Not for you:*', '*ನಿಮಗೆ ಅಲ್ಲ:*', '*आपके लिए नहीं:*'),
  agencyDecides: L('_The bank or scheme office decides._', '_ಬ್ಯಾಂಕ್ ಅಥವಾ ಯೋಜನಾ ಕಚೇರಿ ನಿರ್ಧರಿಸುತ್ತೆ._', '_फ़ैसला बैंक या योजना कार्यालय का।_'),
  pickAsk: L('Which scheme do you want to apply for?', 'ಯಾವ ಯೋಜನೆಗೆ ಅರ್ಜಿ ಹಾಕಬೇಕು?', 'किस योजना के लिए आवेदन करना है?'),
  suggest: L('Not sure, suggest one', 'ಗೊತ್ತಿಲ್ಲ, ನೀವೇ ಹೇಳಿ', 'पता नहीं, आप बताएँ'),
  noneOpen: L('No open scheme fits you right now. I will still make your file for a normal bank loan.', 'ಈಗ ತೆರೆದ ಯೋಜನೆ ಯಾವುದೂ ಹೊಂದುತ್ತಿಲ್ಲ. ಸಾಮಾನ್ಯ ಬ್ಯಾಂಕ್ ಸಾಲಕ್ಕೆ ಫೈಲ್ ಮಾಡುತ್ತೇನೆ.', 'अभी कोई खुली योजना लागू नहीं। सामान्य बैंक लोन के लिए फ़ाइल बनाऊँगा।'),
  chosen: L('*{name}*\n🎁 {benefit}\n📍 Apply at: {at}', '*{name}*\n🎁 {benefit}\n📍 ಅರ್ಜಿ: {at}', '*{name}*\n🎁 {benefit}\n📍 आवेदन: {at}'),
  overdueNote: L('⚠ MUDRA and Stand-Up India need every loan to be up to date. Clear the overdue loan, then check again.', '⚠ MUDRA ಮತ್ತು Stand-Up India ಗೆ ಯಾವ ಸಾಲವೂ ಬಾಕಿ ಇರಬಾರದು. ಬಾಕಿ ತೀರಿಸಿ, ಮತ್ತೆ ನೋಡಿ.', '⚠ MUDRA और Stand-Up India के लिए कोई लोन बकाया नहीं होना चाहिए। बकाया चुकाकर फिर देखें।'),
  suggestedLow: L('I suggest this one: lower interest, and it covers the amount you need.', 'ಇದನ್ನು ಸೂಚಿಸುತ್ತೇನೆ: ಬಡ್ಡಿ ಕಡಿಮೆ, ನಿಮಗೆ ಬೇಕಾದ ಮೊತ್ತಕ್ಕೆ ಸಾಕು.', 'मेरा सुझाव: ब्याज कम है और आपकी ज़रूरत की रकम मिल सकती है।'),
  stillOpen: L('Please confirm it is still open', 'ಇನ್ನೂ ತೆರೆದಿದೆಯೇ ಎಂದು ಖಚಿತಪಡಿಸಿ', 'पक्का करें कि यह अब भी खुली है'),
  lastDate: L('Last date: {d}', 'ಕೊನೆಯ ದಿನ: {d}', 'आख़िरी तारीख: {d}'),
  noneRecent: L('I have no recently checked scheme for you. Ask at your bank or a CSC which schemes are open. I will still make your file for a normal bank loan.', 'ಇತ್ತೀಚೆಗೆ ಪರಿಶೀಲಿಸಿದ ಯೋಜನೆ ನಿಮಗಾಗಿ ಇಲ್ಲ. ಯಾವ ಯೋಜನೆ ತೆರೆದಿದೆ ಎಂದು ಬ್ಯಾಂಕ್ ಅಥವಾ CSC ಯಲ್ಲಿ ಕೇಳಿ. ಸಾಮಾನ್ಯ ಬ್ಯಾಂಕ್ ಸಾಲಕ್ಕೆ ಫೈಲ್ ಮಾಡುತ್ತೇನೆ.', 'आपके लिए हाल में जाँची हुई कोई योजना नहीं है। कौन सी योजना खुली है, बैंक या CSC पर पूछें। सामान्य बैंक लोन के लिए फ़ाइल फिर भी बनाऊँगा।'),
  pickGone: L('I cannot offer that scheme now. Here is the latest list.', 'ಆ ಯೋಜನೆ ಈಗ ಲಭ್ಯವಿಲ್ಲ. ಹೊಸ ಪಟ್ಟಿ ಇಲ್ಲಿದೆ.', 'वह योजना अभी नहीं दे सकते। नई सूची यह है।'),
  suggested: L('I suggest this one:', 'ಇದನ್ನು ಸೂಚಿಸುತ್ತೇನೆ:', 'मेरा सुझाव:'),
  estimate: L('_Based on what you told me. The bank will check your statement._', '_ನೀವು ಹೇಳಿದ್ದರ ಆಧಾರದ ಅಂದಾಜು. ಬ್ಯಾಂಕ್ ಸ್ಟೇಟ್‌ಮೆಂಟ್ ನೋಡುತ್ತೆ._', '_आपकी बताई बातों पर अंदाज़ा। बैंक स्टेटमेंट देखेगा।_'),
  affordOk: L('✅ *{amt}* looks safe. EMI about *{emi}* a month.\nI assumed *{month}* is your slowest month. That is a guess from your type of work. If your slow months are worse, borrow less.', '✅ *{amt}* ಸುರಕ್ಷಿತ ಎನಿಸುತ್ತೆ. ಕಂತು ತಿಂಗಳಿಗೆ ಸುಮಾರು *{emi}*.\n*{month}* ನಿಮಗೆ ಕಡಿಮೆ ವ್ಯಾಪಾರದ ತಿಂಗಳು ಎಂದುಕೊಂಡಿದ್ದೇನೆ. ಇದು ನಿಮ್ಮ ಕೆಲಸ ನೋಡಿ ಮಾಡಿದ ಅಂದಾಜು. ವ್ಯಾಪಾರ ಇನ್ನೂ ಕಡಿಮೆ ಆಗುವುದಾದರೆ, ಕಡಿಮೆ ಸಾಲ ಪಡೆಯಿರಿ.', '✅ *{amt}* सुरक्षित लगता है। किस्त लगभग *{emi}* महीना।\nमैंने माना है कि *{month}* आपका सबसे कम कमाई वाला महीना है। यह आपके काम के हिसाब से अंदाज़ा है। अगर कमाई इससे भी कम होती है, तो कम लोन लें।'),
  affordReduce: L('⚠ EMI *{emi}* looks hard in a slow month. I assumed {month}, a guess from your type of work.\nSafer: *{safe}* (EMI *{semi}*).', '⚠ ವ್ಯಾಪಾರ ಕಡಿಮೆ ಇರುವ ತಿಂಗಳಲ್ಲಿ *{emi}* ಕಂತು ಕಷ್ಟ. ಆ ತಿಂಗಳು {month} ಎಂದುಕೊಂಡಿದ್ದೇನೆ; ಇದು ನಿಮ್ಮ ಕೆಲಸ ನೋಡಿ ಮಾಡಿದ ಅಂದಾಜು.\nಸುರಕ್ಷಿತ: *{safe}* (ಕಂತು *{semi}*).', '⚠ कम कमाई वाले महीने में *{emi}* की किस्त मुश्किल लगती है। मैंने {month} माना है, यह आपके काम के हिसाब से अंदाज़ा है।\nसुरक्षित: *{safe}* (किस्त *{semi}*)।'),
  affordNone: L('⚠ On these numbers a new loan is not safe. After your spending and instalments, EMI *{emi}* does not fit in a slow month. I assumed {month}, a guess from your type of work.\nTry a smaller amount, or pay off a loan first.', '⚠ ಈ ಲೆಕ್ಕದಲ್ಲಿ ಹೊಸ ಸಾಲ ಸುರಕ್ಷಿತವಲ್ಲ. ಖರ್ಚು ಮತ್ತು ಕಂತುಗಳ ನಂತರ, ವ್ಯಾಪಾರ ಕಡಿಮೆ ಇರುವ ತಿಂಗಳಲ್ಲಿ *{emi}* ಕಂತು ಕಟ್ಟಲು ಆಗಲ್ಲ. ಆ ತಿಂಗಳು {month} ಎಂದುಕೊಂಡಿದ್ದೇನೆ; ಇದು ಅಂದಾಜು.\nಕಡಿಮೆ ಮೊತ್ತ ನೋಡಿ, ಅಥವಾ ಮೊದಲು ಒಂದು ಸಾಲ ತೀರಿಸಿ.', '⚠ इस हिसाब से नया लोन सुरक्षित नहीं है। ख़र्च और किस्तों के बाद, कम कमाई वाले महीने में *{emi}* की किस्त नहीं दे पाएँगे। मैंने {month} माना है, यह अंदाज़ा है।\nकम रकम देखें, या पहले एक लोन चुका दें।'),
  smaller: L('Change amount', 'ಮೊತ್ತ ಬದಲಿಸಿ', 'रकम बदलें'),
  affordUnknown: L('Not enough bank history to check the EMI. The bank will check.', 'ಕಂತು ನೋಡಲು ಸಾಕಷ್ಟು ಬ್ಯಾಂಕ್ ದಾಖಲೆ ಇಲ್ಲ. ಬ್ಯಾಂಕ್ ನೋಡುತ್ತೆ.', 'किस्त जाँचने लायक बैंक रिकॉर्ड नहीं। बैंक देखेगा।'),
  goodChoice: L('Good choice.', 'ಒಳ್ಳೆ ನಿರ್ಧಾರ.', 'अच्छा फ़ैसला।'),
  yourChoice: L('Okay, noted in your file.', 'ಸರಿ, ಫೈಲ್‌ನಲ್ಲಿ ಬರೆದಿದ್ದೇನೆ.', 'ठीक है, फ़ाइल में लिख दिया।'),
  docsHeadVillage: L('*Documents for {scheme}*\n📷 Take photos of these (your village Saathi can see them):', '*{scheme} ಗೆ ದಾಖಲೆಗಳು*\n📷 ಇವುಗಳ ಫೋಟೋ ತೆಗೆಯಿರಿ (ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ ನೋಡಬಹುದು):', '*{scheme} के लिए दस्तावेज़*\n📷 इनकी फ़ोटो लें (आपके गाँव के साथी देख सकते हैं):'),
  docsHead: L('*Documents for {scheme}*\n📷 Take photos of these (photos stay on your phone):', '*{scheme} ಗೆ ದಾಖಲೆಗಳು*\n📷 ಇವುಗಳ ಫೋಟೋ ತೆಗೆಯಿರಿ (ಫೋಟೋ ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೇ):', '*{scheme} के लिए दस्तावेज़*\n📷 इनकी फ़ोटो लें (फ़ोटो आपके फ़ोन पर ही रहेंगी):'),
  bringHead: L('🎒 *Carry these when you apply:*', '🎒 *ಅರ್ಜಿ ಹಾಕುವಾಗ ಇವು ಒಯ್ಯಿರಿ:*', '🎒 *आवेदन के समय ये साथ रखें:*'),
  openLink: L('Add your documents here:', 'ದಾಖಲೆಗಳನ್ನು ಇಲ್ಲಿ ಸೇರಿಸಿ:', 'दस्तावेज़ यहाँ जोड़ें:'),
  takePhotos: L('Add documents', 'ದಾಖಲೆ ಸೇರಿಸಿ', 'दस्तावेज़ जोड़ें'),
  docsWait: L('Finished on the page?', 'ಪುಟದಲ್ಲಿ ಮುಗಿಯಿತಾ?', 'पेज पर पूरा हुआ?'),
  cantOpen: L("Can't open", 'ತೆರೆಯುತ್ತಿಲ್ಲ', 'नहीं खुल रहा'), docsDoneBtn: L('Done', 'ಮುಗಿಸಿದೆ', 'पूरा हो गया'),
  noDocsYet: L('No documents yet. Open the link, or choose "Can\'t open".', 'ಇನ್ನೂ ದಾಖಲೆ ಬಂದಿಲ್ಲ. ಲಿಂಕ್ ತೆರೆಯಿರಿ, ಅಥವಾ "ತೆರೆಯುತ್ತಿಲ್ಲ" ಆರಿಸಿ.', 'अभी कोई दस्तावेज़ नहीं। लिंक खोलें, या "नहीं खुल रहा" चुनें।'),
  skipDocs: L('Okay, continuing without them. Carry the originals when you apply.', 'ಸರಿ, ಅವಿಲ್ಲದೆ ಮುಂದುವರಿಯೋಣ. ಅರ್ಜಿ ಹಾಕುವಾಗ ಮೂಲ ದಾಖಲೆ ಒಯ್ಯಿರಿ.', 'ठीक है, इनके बिना आगे चलते हैं। आवेदन के समय असली दस्तावेज़ ले जाएँ।'),
  docsGot: L('*Documents received:*', '*ದಾಖಲೆಗಳು ಬಂದಿವೆ:*', '*दस्तावेज़ मिल गए:*'),
  nameDiff: L('Note: {doc} has the name *{b}*. Added to your file.', 'ಸೂಚನೆ: {doc} ಮೇಲೆ ಹೆಸರು *{b}*. ಫೈಲ್‌ಗೆ ಸೇರಿಸಿದೆ.', 'ध्यान दें: {doc} पर नाम *{b}* है। फ़ाइल में जोड़ा।'),
  quoteOver: L('⚠ Your quotation is *{q}*, but your loan is *{loan}*. The bank will ask how you will pay the other *{gap}*. You can change the loan amount before you approve.',
    '⚠ ನಿಮ್ಮ ಕೊಟೇಶನ್ *{q}*, ಆದರೆ ನಿಮ್ಮ ಸಾಲ *{loan}*. ಉಳಿದ *{gap}* ಹೇಗೆ ಕೊಡುತ್ತೀರಿ ಎಂದು ಬ್ಯಾಂಕ್ ಕೇಳುತ್ತದೆ. ಒಪ್ಪುವ ಮೊದಲು ಸಾಲದ ಮೊತ್ತ ಬದಲಿಸಬಹುದು.',
    '⚠ आपका कोटेशन *{q}* का है, पर आपका लोन *{loan}* है। बैंक पूछेगा कि बाकी *{gap}* कैसे देंगे। मंज़ूरी देने से पहले आप लोन की रकम बदल सकते हैं।'),
  quoteUnder: L('⚠ Your loan is *{loan}*, more than your quotation (*{q}*). Banks usually lend only up to the quotation. You can change the loan amount before you approve.',
    '⚠ ನಿಮ್ಮ ಸಾಲ *{loan}*, ನಿಮ್ಮ ಕೊಟೇಶನ್‌ಗಿಂತ (*{q}*) ಹೆಚ್ಚು. ಬ್ಯಾಂಕ್ ಸಾಮಾನ್ಯವಾಗಿ ಕೊಟೇಶನ್‌ನಷ್ಟೇ ಸಾಲ ಕೊಡುತ್ತದೆ. ಒಪ್ಪುವ ಮೊದಲು ಸಾಲದ ಮೊತ್ತ ಬದಲಿಸಬಹುದು.',
    '⚠ आपका लोन *{loan}* है, जो आपके कोटेशन (*{q}*) से ज़्यादा है। बैंक आमतौर पर कोटेशन जितना ही लोन देते हैं। मंज़ूरी देने से पहले आप लोन की रकम बदल सकते हैं।'),
  notYours: L('⛔ {doc} says *{b}*, but this loan is for *{you}*. One loan takes one person\'s documents, so I cannot use it.', '⛔ {doc} ಮೇಲೆ *{b}*, ಆದರೆ ಈ ಸಾಲ *{you}* ಅವರದು. ಒಂದು ಸಾಲಕ್ಕೆ ಒಬ್ಬರದೇ ದಾಖಲೆ ಬೇಕು, ಹಾಗಾಗಿ ಇದನ್ನು ಬಳಸಲಾಗದು.', '⛔ {doc} पर *{b}* है, पर यह लोन *{you}* का है। एक लोन में एक ही व्यक्ति के दस्तावेज़ चलते हैं, इसलिए यह नहीं चलेगा।'),
  notSame: L('⛔ {doc} says *{b}*, but your {other} says *{you}*. One loan takes one person\'s documents, so I cannot use both.', '⛔ {doc} ಮೇಲೆ *{b}*, ಆದರೆ ನಿಮ್ಮ {other} ಮೇಲೆ *{you}*. ಒಂದು ಸಾಲಕ್ಕೆ ಒಬ್ಬರದೇ ದಾಖಲೆ ಬೇಕು, ಹಾಗಾಗಿ ಎರಡನ್ನೂ ಬಳಸಲಾಗದು.', '⛔ {doc} पर *{b}* है, पर आपके {other} पर *{you}* है। एक लोन में एक ही व्यक्ति के दस्तावेज़ चलते हैं, इसलिए दोनों नहीं चलेंगे।'),
  mmDocs: L('Use my documents', 'ನನ್ನ ದಾಖಲೆ ಬಳಸುವೆ', 'अपने दस्तावेज़ दूँगा'),
  mmName: L('Fix my name', 'ಹೆಸರು ಸರಿಪಡಿಸಿ', 'नाम ठीक करें'),
  readback: L('*Your application*\n• {scheme}\n{loan}• For: {purpose}\n\nApprove? Nothing goes to the bank until you do.', '*ನಿಮ್ಮ ಅರ್ಜಿ*\n• {scheme}\n{loan}• ಉದ್ದೇಶ: {purpose}\n\nಒಪ್ಪುತ್ತೀರಾ? ಒಪ್ಪುವವರೆಗೆ ಬ್ಯಾಂಕ್‌ಗೆ ಏನೂ ಹೋಗುವುದಿಲ್ಲ.', '*आपका आवेदन*\n• {scheme}\n{loan}• किसलिए: {purpose}\n\nमंज़ूर? आपकी मंज़ूरी तक बैंक को कुछ नहीं जाएगा।'),
  loanLine: L('• {amt} · {n} months\n• EMI about {emi} a month\n', '• {amt} · {n} ತಿಂಗಳು\n• ಕಂತು ತಿಂಗಳಿಗೆ ಸುಮಾರು {emi}\n', '• {amt} · {n} महीने\n• किस्त लगभग {emi} महीना\n'),
  approve: L('Approve', 'ಒಪ್ಪುತ್ತೇನೆ', 'मंज़ूर'),
  qrCaption: L('Your Saathi QR ✅\nShow it where you apply.\n*PIN: {pin}* (tell only the person filling your form)\nValid till {until}.', 'ನಿಮ್ಮ ಸಾಥಿ QR ✅\nಅರ್ಜಿ ಹಾಕುವಲ್ಲಿ ತೋರಿಸಿ.\n*PIN: {pin}* (ಫಾರ್ಮ್ ತುಂಬುವವರಿಗೆ ಮಾತ್ರ)\n{until} ವರೆಗೆ.', 'आपका साथी QR ✅\nआवेदन की जगह दिखाएँ।\n*PIN: {pin}* (सिर्फ़ फ़ॉर्म भरने वाले को)\n{until} तक।'),
  menu: L('Type *qr*, *status*, *ask*, *stop*, *details*, *delete* or *help*.', '*qr*, *status*, *ask*, *stop*, *details*, *delete* ಅಥವಾ *help* ಟೈಪ್ ಮಾಡಿ.', '*qr*, *status*, *ask*, *stop*, *details*, *delete* या *help* लिखें।'),
  joinHow: L('🏡 Got a village code from your village Saathi owner? Send *village* and the code, like *village KOD123*. They will track your loan to the end.', '🏡 ಗ್ರಾಮದ ಸಾಥಿ ಮಾಲೀಕರಿಂದ ಕೋಡ್ ಸಿಕ್ಕಿದೆಯಾ? *village* ಮತ್ತು ಕೋಡ್ ಕಳಿಸಿ, ಉದಾ: *village KOD123*. ಸಾಲ ಮುಗಿಯುವವರೆಗೆ ಅವರು ನೋಡಿಕೊಳ್ಳುತ್ತಾರೆ.', '🏡 गाँव के साथी मालिक से कोड मिला? *village* और कोड भेजें, जैसे *village KOD123*। वे लोन पूरा होने तक साथ देंगे।'),
  joinOk: L('✅ Your application is now with *{village}*{op}. You will get updates here. Type *status* anytime.', '✅ ನಿಮ್ಮ ಅರ್ಜಿ ಈಗ *{village}* ಗ್ರಾಮದಲ್ಲಿದೆ{op}. ಮಾಹಿತಿ ಇಲ್ಲೇ ಬರುತ್ತೆ. ಯಾವಾಗ ಬೇಕಾದರೂ *status* ಟೈಪ್ ಮಾಡಿ.', '✅ आपका आवेदन अब *{village}* गाँव में है{op}। अपडेट यहीं आएँगे। कभी भी *status* लिखें।'),
  joinOp: L(' (Saathi owner: {name}, {phone})', ' (ಸಾಥಿ ಮಾಲೀಕರು: {name}, {phone})', ' (साथी मालिक: {name}, {phone})'),
  codeAsk: L('🏡 *Your village code?*\nType it here, like *KOD123*. Your village Saathi gives it to you.', '🏡 *ನಿಮ್ಮ ಗ್ರಾಮದ ಕೋಡ್?*\nಇಲ್ಲಿ ಟೈಪ್ ಮಾಡಿ, ಉದಾ: *KOD123*. ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ ಕೊಡುತ್ತಾರೆ.', '🏡 *आपके गाँव का कोड?*\nयहाँ लिखें, जैसे *KOD123*। यह आपके गाँव के साथी देते हैं।'),
  noCode: L('No code', 'ಕೋಡ್ ಇಲ್ಲ', 'कोड नहीं है'),
  joinNew: '🏡 *{village}* ✓\nYour village Saathi can see this chat and your documents, and will track your loan.\nನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ ಈ ಚಾಟ್ ಮತ್ತು ದಾಖಲೆ ನೋಡಬಹುದು, ಸಾಲ ಮುಗಿಯುವವರೆಗೆ ಸಹಾಯ ಮಾಡುತ್ತಾರೆ.\nआपके गाँव के साथी यह चैट और दस्तावेज़ देख सकते हैं और लोन पूरा होने तक साथ देंगे।\nమీ గ్రామ సాథి ఈ చాట్, మీ పత్రాలు చూడగలరు, లోన్ పూర్తయ్యే వరకు తోడుంటారు.',
  joinNow: L('🏡 Connected to *{village}*. Your village Saathi can see this chat and your documents, and will track your loan. Nothing goes to the bank until you approve.', '🏡 *{village}* ಗ್ರಾಮಕ್ಕೆ ಸೇರಿಸಿದೆ. ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ ಈ ಚಾಟ್ ಮತ್ತು ದಾಖಲೆ ನೋಡಬಹುದು. ನೀವು ಒಪ್ಪುವವರೆಗೆ ಬ್ಯಾಂಕ್‌ಗೆ ಏನೂ ಹೋಗುವುದಿಲ್ಲ.', '🏡 *{village}* गाँव से जुड़ गए। आपके गाँव के साथी यह चैट और दस्तावेज़ देख सकते हैं। आपकी मंज़ूरी तक बैंक को कुछ नहीं जाएगा।'),
  openDemo: L('⚠ This is a demo village: no one will follow up on your loan here. Other visitors cannot see you. Use sample documents.', '⚠ ಇದು ಡೆಮೊ ಗ್ರಾಮ: ಇಲ್ಲಿ ನಿಮ್ಮ ಸಾಲವನ್ನು ಯಾರೂ ನೋಡಿಕೊಳ್ಳುವುದಿಲ್ಲ. ಬೇರೆ ಸಂದರ್ಶಕರಿಗೆ ನಿಮ್ಮ ವಿವರ ಕಾಣುವುದಿಲ್ಲ. ಮಾದರಿ ದಾಖಲೆ ಬಳಸಿ.', '⚠ यह डेमो गाँव है: यहाँ आपके लोन को कोई आगे नहीं बढ़ाएगा। दूसरे विज़िटर आपकी जानकारी नहीं देख सकते। नमूना दस्तावेज़ इस्तेमाल करें।'),
  joinAlready: L('Your application is already with *{village}*. Type *status* to see where it is.', 'ನಿಮ್ಮ ಅರ್ಜಿ ಈಗಾಗಲೇ *{village}* ಗ್ರಾಮದಲ್ಲಿದೆ. ಎಲ್ಲಿದೆ ನೋಡಲು *status* ಟೈಪ್ ಮಾಡಿ.', 'आपका आवेदन पहले से *{village}* गाँव में है। कहाँ है देखने के लिए *status* लिखें।'),
  joinBad: L('I could not find that village code. Check it with your village Saathi owner (3 letters and 3 numbers).', 'ಆ ಗ್ರಾಮದ ಕೋಡ್ ಸಿಗಲಿಲ್ಲ. ಸಾಥಿ ಮಾಲೀಕರ ಜೊತೆ ಪರೀಕ್ಷಿಸಿ (3 ಅಕ್ಷರ, 3 ಸಂಖ್ಯೆ).', 'यह गाँव कोड नहीं मिला। अपने साथी मालिक से जाँच लें (3 अक्षर और 3 अंक)।'),
  joinNoFile: L('First finish your file and get your Saathi QR. Then send the village code again.', 'ಮೊದಲು ಫೈಲ್ ಮುಗಿಸಿ ಸಾಥಿ QR ಪಡೆಯಿರಿ. ನಂತರ ಗ್ರಾಮದ ಕೋಡ್ ಮತ್ತೆ ಕಳಿಸಿ.', 'पहले अपनी फ़ाइल पूरी करके साथी QR लें। फिर गाँव कोड दोबारा भेजें।'),
  statusNone: L('No village Saathi owner is tracking your application yet. Show your QR to them, or send *village* and their code.', 'ಇನ್ನೂ ಯಾವ ಗ್ರಾಮದ ಸಾಥಿ ಮಾಲೀಕರೂ ನಿಮ್ಮ ಅರ್ಜಿ ನೋಡುತ್ತಿಲ್ಲ. ಅವರಿಗೆ QR ತೋರಿಸಿ, ಅಥವಾ *village* ಮತ್ತು ಕೋಡ್ ಕಳಿಸಿ.', 'अभी कोई गाँव साथी मालिक आपका आवेदन नहीं देख रहा। उन्हें QR दिखाएँ, या *village* और उनका कोड भेजें।'),
  loan: L('loan', 'ಸಾಲ', 'लोन'),
  statusUnfinished: L('Your application is not finished yet. Answer the questions here to go on.', 'ನಿಮ್ಮ ಅರ್ಜಿ ಇನ್ನೂ ಮುಗಿದಿಲ್ಲ. ಮುಂದುವರಿಸಲು ಇಲ್ಲಿನ ಪ್ರಶ್ನೆಗಳಿಗೆ ಉತ್ತರಿಸಿ.', 'आपका आवेदन अभी पूरा नहीं हुआ। आगे बढ़ने के लिए यहाँ सवालों के जवाब दें।'),
  missedHead: L('📬 *Updates while you were away*', '📬 *ನೀವು ಇಲ್ಲದಾಗ ಬಂದ ಮಾಹಿತಿ*', '📬 *आपके पीछे आए अपडेट*'),
  stNext: L('⏳ Next: {step}', '⏳ ಮುಂದೆ: {step}', '⏳ आगे: {step}'), stDecision: L('Bank decision', 'ಬ್ಯಾಂಕ್ ನಿರ್ಧಾರ', 'बैंक का फ़ैसला'), stChanged: L('Last change: {when}', 'ಕೊನೆಯ ಬದಲಾವಣೆ: {when}', 'पिछला बदलाव: {when}'),
  stAsk: L('📝 {bank} asks: {note}\nTell your village Saathi owner when it is ready.', '📝 {bank} ಕೇಳಿದೆ: {note}\nಸಿದ್ಧವಾದಾಗ ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ ಮಾಲೀಕರಿಗೆ ಹೇಳಿ.', '📝 {bank} ने माँगा है: {note}\nतैयार होने पर अपने गाँव के साथी मालिक को बताएँ।'),
  lnHead: L('💰 *Repayment*', '💰 *ಮರುಪಾವತಿ*', '💰 *लोन चुकाना*'), lnEmi: L('EMI: {emi} a month, {n} months, {rate}% interest a year', 'ಕಂತು: ತಿಂಗಳಿಗೆ {emi}, {n} ತಿಂಗಳು, ವರ್ಷಕ್ಕೆ {rate}% ಬಡ್ಡಿ', 'किस्त: {emi} महीना, {n} महीने, {rate}% सालाना ब्याज'),
  lnTotal: L('In all: {total} (interest {interest})', 'ಒಟ್ಟು: {total} (ಬಡ್ಡಿ {interest})', 'कुल: {total} (ब्याज {interest})'), lnPaid: L('✅ Paid: {count} of {n} EMIs ({paid})', '✅ ಕಟ್ಟಿದ್ದು: {n} ರಲ್ಲಿ {count} ಕಂತು ({paid})', '✅ चुकाई: {n} में से {count} किस्तें ({paid})'),
  lnLeft: L('Left to pay: *{left}* ({more} EMIs)', 'ಬಾಕಿ: *{left}* ({more} ಕಂತು)', 'बाकी: *{left}* ({more} किस्तें)'), lnNext: L('Next EMI: {next}', 'ಮುಂದಿನ ಕಂತು: {next}', 'अगली किस्त: {next}'), lnEnd: L('Last EMI: {last}', 'ಕೊನೆಯ ಕಂತು: {last}', 'आख़िरी किस्त: {last}'),
  lnLate: L('⚠ Not recorded as paid yet: {late} EMI ({lateAmount}). If you have paid, tell your bank or village Saathi owner.', '⚠ ಇನ್ನೂ ಕಟ್ಟಿದ್ದು ದಾಖಲಾಗಿಲ್ಲ: {late} ಕಂತು ({lateAmount}). ಕಟ್ಟಿದ್ದರೆ ಬ್ಯಾಂಕ್ ಅಥವಾ ಗ್ರಾಮದ ಸಾಥಿ ಮಾಲೀಕರಿಗೆ ಹೇಳಿ.', '⚠ अभी भुगतान दर्ज नहीं: {late} किस्त ({lateAmount})। चुका दिया है तो बैंक या गाँव के साथी मालिक को बताएँ।'),
  lnDone: L('🎉 Fully repaid on {doneOn}. Total paid: {paid}.', '🎉 {doneOn} ರಂದು ಪೂರ್ತಿ ತೀರಿದೆ. ಒಟ್ಟು ಕಟ್ಟಿದ್ದು: {paid}.', '🎉 {doneOn} को पूरा चुक गया। कुल चुकाया: {paid}।'), lnNone: L('💰 The EMI details are not recorded yet. Your bank or village Saathi owner can add them.', '💰 ಕಂತಿನ ವಿವರ ಇನ್ನೂ ದಾಖಲಾಗಿಲ್ಲ. ಬ್ಯಾಂಕ್ ಅಥವಾ ಗ್ರಾಮದ ಸಾಥಿ ಮಾಲೀಕರು ಸೇರಿಸಬಹುದು.', '💰 किस्त की जानकारी अभी दर्ज नहीं है। बैंक या गाँव के साथी मालिक जोड़ सकते हैं।'),
  lnNote: L('This is what was recorded in Saathi. The bank statement is final.', 'ಇದು ಸಾಥಿಯಲ್ಲಿ ದಾಖಲಾದ ಮಾಹಿತಿ. ಬ್ಯಾಂಕ್ ಸ್ಟೇಟ್‌ಮೆಂಟ್ ಅಂತಿಮ.', 'यह साथी में दर्ज जानकारी है। बैंक का स्टेटमेंट ही अंतिम है।'),
  statusHead: L('*Your applications*', '*ನಿಮ್ಮ ಅರ್ಜಿಗಳು*', '*आपके आवेदन*'),
  stInterested: L('Interested', 'ಆಸಕ್ತಿ', 'रुचि'), stDocs: L('Documents ready', 'ದಾಖಲೆ ಸಿದ್ಧ', 'दस्तावेज़ तैयार'), stApplied: L('Given to the bank', 'ಬ್ಯಾಂಕ್‌ಗೆ ಕೊಟ್ಟಿದೆ', 'बैंक को दिया'),
  stReview: L('Bank is checking', 'ಬ್ಯಾಂಕ್ ಪರಿಶೀಲನೆ', 'बैंक जाँच रहा है'), stSanctioned: L('Sanctioned', 'ಮಂಜೂರು', 'मंज़ूर'), stDisbursed: L('Money paid out', 'ಹಣ ಬಂದಿದೆ', 'पैसा मिल गया'), stNot: L('Not approved', 'ಒಪ್ಪಿಲ್ಲ', 'मंज़ूर नहीं'),
  bankAsk: L('🏦 *Send your file to the bank?*\nYour village Saathi can send it, so the bank can start without your QR.\n• The bank sees your answers and your documents PDF.\n• One bank only. Type *status* to see which.\n• Only until the loan is decided.\nThe bank may still ask you to come with original papers.',
    '🏦 *ನಿಮ್ಮ ಫೈಲ್ ಬ್ಯಾಂಕ್‌ಗೆ ಕಳಿಸಬಹುದಾ?*\nನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ ಕಳಿಸುತ್ತಾರೆ. ಆಗ ಬ್ಯಾಂಕ್ ನಿಮ್ಮ QR ಇಲ್ಲದೆ ಕೆಲಸ ಶುರು ಮಾಡಬಹುದು.\n• ಬ್ಯಾಂಕ್ ನಿಮ್ಮ ಉತ್ತರಗಳು ಮತ್ತು ದಾಖಲೆಗಳ PDF ನೋಡುತ್ತೆ.\n• ಒಂದೇ ಬ್ಯಾಂಕ್‌ಗೆ ಮಾತ್ರ. ಯಾವುದು ಎಂದು ನೋಡಲು *status* ಟೈಪ್ ಮಾಡಿ.\n• ಸಾಲದ ನಿರ್ಧಾರ ಆಗುವವರೆಗೆ ಮಾತ್ರ.\nಮೂಲ ದಾಖಲೆಗಳೊಂದಿಗೆ ಬರಲು ಬ್ಯಾಂಕ್ ಕೇಳಬಹುದು.',
    '🏦 *आपकी फ़ाइल बैंक को भेजें?*\nआपके गाँव के साथी भेज सकते हैं, ताकि बैंक आपके QR के बिना काम शुरू कर सके।\n• बैंक आपके जवाब और दस्तावेज़ों की PDF देखेगा।\n• सिर्फ़ एक बैंक को। कौन सा, यह देखने के लिए *status* लिखें।\n• सिर्फ़ लोन का फ़ैसला होने तक।\nबैंक फिर भी असली कागज़ों के साथ बुला सकता है।'),
  bankYesBtn: L('Yes, allow', 'ಹೌದು, ಕಳಿಸಿ', 'हाँ, भेजें'), bankNoBtn: L('No, use my QR', 'ಬೇಡ, QR ಸಾಕು', 'नहीं, QR काफ़ी है'),
  bankYes: L('✅ Allowed. Your village Saathi can now send your file to one bank.\nTo end this, type *bank* and choose No. *stop* ends this and your QR.', '✅ ಸರಿ. ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ ಈಗ ನಿಮ್ಮ ಫೈಲ್ ಅನ್ನು ಒಂದು ಬ್ಯಾಂಕ್‌ಗೆ ಕಳಿಸಬಹುದು.\nನಿಲ್ಲಿಸಲು *bank* ಟೈಪ್ ಮಾಡಿ, ಬೇಡ ಆರಿಸಿ. *stop* ಇದನ್ನೂ ನಿಮ್ಮ QR ಅನ್ನೂ ನಿಲ್ಲಿಸುತ್ತೆ.', '✅ ठीक है। आपके गाँव के साथी अब आपकी फ़ाइल एक बैंक को भेज सकते हैं।\nइसे बंद करने के लिए *bank* लिखें और नहीं चुनें। *stop* इसे और आपके QR दोनों को बंद करता है।'),
  bankNo: L('Okay. The bank cannot open your file in Saathi. Use your QR and PIN there. To change this, type *bank*.', 'ಸರಿ. ಬ್ಯಾಂಕ್ ನಿಮ್ಮ ಫೈಲ್ ಅನ್ನು ಸಾಥಿಯಲ್ಲಿ ತೆರೆಯಲು ಆಗಲ್ಲ. ಅಲ್ಲಿ ನಿಮ್ಮ QR ಮತ್ತು PIN ಬಳಸಿ. ಬದಲಿಸಲು *bank* ಟೈಪ್ ಮಾಡಿ.', 'ठीक है। बैंक आपकी फ़ाइल साथी में नहीं खोल सकता। वहाँ अपना QR और PIN दिखाएँ। बदलने के लिए *bank* लिखें।'),
  bankNoVillage: L('Only a village Saathi can send your file to a bank. Send *village* and their code first, or use your QR.', 'ನಿಮ್ಮ ಫೈಲ್ ಅನ್ನು ಬ್ಯಾಂಕ್‌ಗೆ ಗ್ರಾಮದ ಸಾಥಿ ಮಾತ್ರ ಕಳಿಸಬಹುದು. ಮೊದಲು *village* ಮತ್ತು ಅವರ ಕೋಡ್ ಕಳಿಸಿ, ಅಥವಾ QR ಬಳಸಿ.', 'आपकी फ़ाइल बैंक को सिर्फ़ गाँव के साथी भेज सकते हैं। पहले *village* और उनका कोड भेजें, या अपना QR दिखाएँ।'),
  bankNoFile: L('There is no live file to send. Type *qr* first, then *bank*.', 'ಕಳಿಸಲು ಫೈಲ್ ಇಲ್ಲ. ಮೊದಲು *qr*, ನಂತರ *bank* ಟೈಪ್ ಮಾಡಿ.', 'भेजने के लिए कोई चालू फ़ाइल नहीं है। पहले *qr*, फिर *bank* लिखें।'),
  bankStopped: L('The bank can no longer open your file in Saathi.', 'ಬ್ಯಾಂಕ್ ಇನ್ನು ನಿಮ್ಮ ಫೈಲ್ ಅನ್ನು ಸಾಥಿಯಲ್ಲಿ ತೆರೆಯಲು ಆಗಲ್ಲ.', 'बैंक अब आपकी फ़ाइल साथी में नहीं खोल सकता।'),
  stopped: L('Sharing stopped. Type *qr* for a new one.', 'ಹಂಚಿಕೆ ನಿಲ್ಲಿಸಿದೆ. ಹೊಸದಕ್ಕೆ *qr* ಟೈಪ್ ಮಾಡಿ.', 'शेयर बंद। नए के लिए *qr* लिखें।'),
  qrKeepAsk: L('⚠ Your QR above works till {until} and has your documents PDF. Only that QR has the key to the PDF, so a new QR will not have it: the desk will check your original documents. Make a new QR?', '⚠ ಮೇಲಿನ ನಿಮ್ಮ QR {until} ವರೆಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ, ಅದರಲ್ಲಿ ನಿಮ್ಮ ದಾಖಲೆಗಳ PDF ಇದೆ. PDF ತೆರೆಯುವ ಕೀ ಆ QR ನಲ್ಲಿ ಮಾತ್ರ ಇದೆ, ಆದ್ದರಿಂದ ಹೊಸ QR ನಲ್ಲಿ PDF ಇರುವುದಿಲ್ಲ; ಕೌಂಟರ್‌ನವರು ನಿಮ್ಮ ಮೂಲ ದಾಖಲೆಗಳನ್ನು ನೋಡುತ್ತಾರೆ. ಹೊಸ QR ಮಾಡಲೇ?', '⚠ ऊपर वाला आपका QR {until} तक चलेगा और उसमें आपके दस्तावेज़ों की PDF है। PDF खोलने की चाबी सिर्फ़ उसी QR में है, इसलिए नए QR में PDF नहीं होगी; काउंटर वाले आपके असली दस्तावेज़ देखेंगे। नया QR बनाएँ?'),
  keepQr: L('Keep my QR', 'ನನ್ನ QR ಇರಲಿ', 'मेरा QR रखें'),
  newQr: L('Make new QR', 'ಹೊಸ QR ಮಾಡಿ', 'नया QR बनाएँ'),
  qrKept: L('OK. Use the QR I sent before. Its PIN is in the same message.', 'ಸರಿ. ಮೊದಲು ಕಳಿಸಿದ QR ಬಳಸಿ. ಅದರ PIN ಅದೇ ಸಂದೇಶದಲ್ಲಿದೆ.', 'ठीक है। पहले भेजा QR ही इस्तेमाल करें। उसका PIN उसी मैसेज में है।'),
  qrNoPdf: L('This QR has your details but not your documents PDF: its key was only in your earlier QR. Take your original documents.', 'ಈ QR ನಲ್ಲಿ ನಿಮ್ಮ ವಿವರಗಳಿವೆ, ಆದರೆ ದಾಖಲೆಗಳ PDF ಇಲ್ಲ: ಅದರ ಕೀ ಹಿಂದಿನ QR ನಲ್ಲಿ ಮಾತ್ರ ಇತ್ತು. ಮೂಲ ದಾಖಲೆಗಳನ್ನು ತೆಗೆದುಕೊಂಡು ಹೋಗಿ.', 'इस QR में आपकी जानकारी है, पर दस्तावेज़ों की PDF नहीं: उसकी चाबी सिर्फ़ पिछले QR में थी। असली दस्तावेज़ साथ ले जाएँ।'),
  opened: L('Your file was just opened with your PIN. Not you? Type *stop*.', 'ನಿಮ್ಮ PIN ಬಳಸಿ ಫೈಲ್ ತೆರೆಯಲಾಯಿತು. ನೀವಲ್ಲವೇ? *stop* ಟೈಪ್ ಮಾಡಿ.', 'आपके PIN से फ़ाइल अभी खोली गई। आप नहीं? *stop* लिखें।'),
  locked: L('5 wrong PINs. File locked for now. Not you? Type *stop*.', '5 ತಪ್ಪು PIN. ಫೈಲ್ ಸದ್ಯಕ್ಕೆ ಲಾಕ್. ನೀವಲ್ಲವೇ? *stop* ಟೈಪ್ ಮಾಡಿ.', '5 ग़लत PIN। फ़ाइल अभी के लिए बंद। आप नहीं? *stop* लिखें।'),
  delAsk: L('Delete all your data and stop your QR? This cannot be undone.', 'ಎಲ್ಲಾ ಮಾಹಿತಿ ಅಳಿಸಿ QR ನಿಲ್ಲಿಸಬೇಕೇ? ಮತ್ತೆ ಪಡೆಯಲು ಆಗಲ್ಲ.', 'सारी जानकारी मिटाकर QR बंद करें? यह वापस नहीं होगा।'),
  yesDel: L('Yes, delete', 'ಹೌದು, ಅಳಿಸಿ', 'हाँ, मिटाओ'), noKeep: L('No', 'ಬೇಡ', 'नहीं'),
  deleted: L('Deleted. Send *hi* to start again.', 'ಅಳಿಸಲಾಗಿದೆ. ಮತ್ತೆ ಶುರು ಮಾಡಲು *hi* ಕಳಿಸಿ.', 'मिटा दिया। फिर शुरू करने के लिए *hi* भेजें।'),
  kept: L('Okay, nothing deleted.', 'ಸರಿ, ಏನೂ ಅಳಿಸಿಲ್ಲ.', 'ठीक है, कुछ नहीं मिटाया।'),
  help: L('*Help*\n• Talk to a person: your bank, bank mitra or JanAI Café.\n• Complaints: {url}/privacy.html · RBI: cms.rbi.org.in\n• Fake loan offers: sachet.rbi.org.in\n• GST, prices, late payment: type *ask*\nSaathi never asks for money, OTP or PIN.', '*ಸಹಾಯ*\n• ವ್ಯಕ್ತಿಯ ಜೊತೆ: ನಿಮ್ಮ ಬ್ಯಾಂಕ್, ಬ್ಯಾಂಕ್ ಮಿತ್ರ ಅಥವಾ JanAI ಕೆಫೆ.\n• ದೂರು: {url}/privacy.html · RBI: cms.rbi.org.in\n• ನಕಲಿ ಸಾಲ ಆಫರ್: sachet.rbi.org.in\n• GST, ಬೆಲೆ, ತಡವಾದ ಪಾವತಿ: *ask* ಟೈಪ್ ಮಾಡಿ\nಸಾಥಿ ಹಣ, OTP, PIN ಎಂದಿಗೂ ಕೇಳುವುದಿಲ್ಲ.', '*मदद*\n• इंसान से बात: आपका बैंक, बैंक मित्र या JanAI कैफ़े।\n• शिकायत: {url}/privacy.html · RBI: cms.rbi.org.in\n• नक़ली लोन ऑफ़र: sachet.rbi.org.in\n• GST, दाम, देर से भुगतान: *ask* लिखें\nसाथी कभी पैसे, OTP या PIN नहीं माँगता।'),
  under18: L('Loans are for 18 and above. An adult must apply, with their own details. If the age is wrong, send it again.', 'ಸಾಲ 18 ವರ್ಷ ಮೇಲ್ಪಟ್ಟವರಿಗೆ. ವಯಸ್ಕರೇ ತಮ್ಮ ವಿವರ ಕೊಟ್ಟು ಅರ್ಜಿ ಹಾಕಬೇಕು. ವಯಸ್ಸು ತಪ್ಪಾಗಿದ್ದರೆ ಮತ್ತೆ ಕಳಿಸಿ.', 'लोन 18+ के लिए है। कोई बालिग़ अपनी जानकारी देकर आवेदन करे। उम्र ग़लत हो तो फिर भेजें।'),
  voiceFail: L('Could not hear that. Please type.', 'ಧ್ವನಿ ಅರ್ಥ ಆಗಲಿಲ್ಲ. ಟೈಪ್ ಮಾಡಿ.', 'आवाज़ समझ नहीं आई। लिखकर भेजें।'),
  photoHere: L('Please do not send documents here. Use the safe link. (Not saved.)', 'ದಾಖಲೆ ಇಲ್ಲಿ ಕಳಿಸಬೇಡಿ. ಸುರಕ್ಷಿತ ಲಿಂಕ್ ಬಳಸಿ. (ಉಳಿಸಿಲ್ಲ.)', 'दस्तावेज़ यहाँ न भेजें। सुरक्षित लिंक इस्तेमाल करें। (सेव नहीं किया।)')
};
export const REPLY_NUMBER = L('Reply with a number.', 'ಸಂಖ್ಯೆ ಕಳಿಸಿ.', 'नंबर भेजें।');
const MONTHS = { kn: E.MONTH_KN, te: ['జనవరి', 'ఫిబ్రవరి', 'మార్చి', 'ఏప్రిల్', 'మే', 'జూన్', 'జులై', 'ఆగస్టు', 'సెప్టెంబర్', 'అక్టోబర్', 'నవంబర్', 'డిసెంబర్'], hi: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'] };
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
  shop: { activity: 'Shop and trading', sector: 'trading' }, repair: { activity: 'Repair and service', sector: 'service' },
  vending: { activity: 'Street vending', sector: 'trading' }, artisan: { activity: 'Craft (carpentry, pottery and similar)', sector: 'manufacturing' }
};
/** PM Vishwakarma covers 18 traditional trades: tailoring and crafts from the list, or a typed trade that names one. */
const tradeWord = v => S.VISHWAKARMA_TRADES.some(w => String(v).toLowerCase().includes(w.split(/[ ,]/)[0]));
const same = name => opt(name, name, name, name);
const askPlace = (p, st) => !st.placed;   // no village code has said where they are
const PLACE = ['state', 'place', 'village', 'villageName', 'area'];
const optionsOf = (q, st) => (typeof q.options === 'function' ? q.options(st) : q.options || []);
/** The village code says the state, district and village, and the village record says if it is rural or urban. */
function placeFrom(st, v) { Object.assign(st.profile, { state: v.state, place: v.district, village: v.name, area: v.area || 'rural' }); st.placed = true; }
const Q = [
  { key: 'name', type: 'text', ask: L('Your name?', 'ನಿಮ್ಮ ಹೆಸರು?', 'आपका नाम?'), set: (p, v) => { p.name = nameIn(v).toUpperCase(); } },
  { key: 'activity', type: 'list', ask: L('Your business?', 'ನಿಮ್ಮ ವ್ಯಾಪಾರ?', 'आपका कारोबार?'),
    options: [opt('tailoring', 'Tailoring', 'ಟೈಲರಿಂಗ್', 'सिलाई'), opt('dairy', 'Dairy', 'ಹೈನುಗಾರಿಕೆ', 'डेयरी'), opt('food', 'Food processing', 'ಆಹಾರ ಸಂಸ್ಕರಣೆ', 'खाद्य प्रसंस्करण'), opt('fabrication', 'Welding, fabrication', 'ವೆಲ್ಡಿಂಗ್', 'वेल्डिंग, फ़ैब्रिकेशन'), opt('shop', 'Shop, trading', 'ಅಂಗಡಿ, ವ್ಯಾಪಾರ', 'दुकान, व्यापार'), opt('vending', 'Street vending', 'ಬೀದಿ ವ್ಯಾಪಾರ', 'रेहड़ी-पटरी'), opt('artisan', 'Carpenter, potter, craft', 'ಬಡಗಿ, ಕುಂಬಾರ, ಕರಕುಶಲ', 'बढ़ई, कुम्हार, शिल्प'), opt('repair', 'Repair, service', 'ರಿಪೇರಿ, ಸೇವೆ', 'मरम्मत, सेवा'), opt('other', 'Something else', 'ಬೇರೆ', 'कुछ और')],
    set: (p, id, st) => { p.activityId = id; p.vishwakarmaTrade = ['tailoring', 'artisan'].includes(id); if (ACT[id]) Object.assign(p, ACT[id]); else st.askOther = true; },
    freeText: (p, v, st) => { p.activity = v; p.activityId = 'other'; p.vishwakarmaTrade = tradeWord(v); st.askSector = true; } },
  { key: 'other', when: (p, st) => st.askOther, type: 'text', ask: L('Describe your business in a few words.', 'ವ್ಯಾಪಾರವನ್ನು ಕೆಲವು ಪದಗಳಲ್ಲಿ ಹೇಳಿ.', 'कारोबार कुछ शब्दों में बताएँ।'), set: (p, v, st) => { p.activity = v; p.vishwakarmaTrade = tradeWord(v); st.askOther = false; st.askSector = true; } },
  { key: 'sector', when: (p, st) => st.askSector, type: 'buttons', ask: L('Do you make, sell, or give a service?', 'ತಯಾರಿಕೆ, ಮಾರಾಟ ಅಥವಾ ಸೇವೆ?', 'बनाते, बेचते या सेवा देते हैं?'),
    options: [opt('manufacturing', 'Make things', 'ತಯಾರಿಸುತ್ತೇನೆ', 'बनाता हूँ'), opt('trading', 'Sell things', 'ಮಾರುತ್ತೇನೆ', 'बेचता हूँ'), opt('service', 'Give a service', 'ಸೇವೆ', 'सेवा देता हूँ')], set: (p, id, st) => { p.sector = id; st.askSector = false; } },
  { key: 'stage', type: 'buttons', ask: L('Running now, or starting new?', 'ಈಗ ನಡೆಯುತ್ತಿದೆಯಾ, ಹೊಸದಾ?', 'अभी चल रहा है या नया?'),
    options: [opt('running', 'Running now', 'ನಡೆಯುತ್ತಿದೆ', 'चल रहा है'), opt('new', 'Starting new', 'ಹೊಸದು ಶುರು', 'नया शुरू')], set: (p, id) => { p.isNewVenture = id === 'new'; } },
  { key: 'years', when: p => !p.isNewVenture, type: 'list', ask: L('Running for how long?', 'ಎಷ್ಟು ವರ್ಷದಿಂದ?', 'कितने समय से?'),
    options: [opt('0.5', 'Under 1 year', '1 ವರ್ಷಕ್ಕಿಂತ ಕಡಿಮೆ', '1 साल से कम'), opt('1.5', '1 to 2 years', '1 ರಿಂದ 2 ವರ್ಷ', '1 से 2 साल'), opt('4', '3 to 5 years', '3 ರಿಂದ 5 ವರ್ಷ', '3 से 5 साल'), opt('7', 'More than 5 years', '5 ವರ್ಷಕ್ಕಿಂತ ಹೆಚ್ಚು', '5 साल से ज़्यादा')], set: (p, id) => { p.yearsInBusiness = Number(id); } },
  // State, then a district in it, then a village in that. A village code answers all of them (placeFrom, above).
  { key: 'state', when: askPlace, type: 'list', ask: L('Which state? (for state schemes)', 'ಯಾವ ರಾಜ್ಯ? (ರಾಜ್ಯ ಯೋಜನೆಗಳಿಗೆ)', 'कौन सा राज्य? (राज्य योजनाओं के लिए)'),
    options: [opt('KA', 'Karnataka', 'ಕರ್ನಾಟಕ', 'कर्नाटक'), opt('AP', 'Andhra Pradesh', 'ಆಂಧ್ರ ಪ್ರದೇಶ', 'आंध्र प्रदेश'), opt('TG', 'Telangana', 'ತೆಲಂಗಾಣ', 'तेलंगाना'), opt('x', 'Other state', 'ಬೇರೆ ರಾಜ್ಯ', 'दूसरा राज्य')], set: (p, id, st) => { p.state = id === 'x' ? null : id; p.place = p.village = p.area = null; st.near = []; st.askVillage = false; } },
  { key: 'place', when: askPlace, type: 'list', ask: L('Which district?', 'ಯಾವ ಜಿಲ್ಲೆ?', 'कौन सा ज़िला?'), options: st => (DISTRICTS[st.profile.state] || []).map(same),
    set: (p, id, st) => { p.place = id; p.village = p.area = null; st.askVillage = false; } },
  { key: 'village', when: (p, st) => askPlace(p, st) && st.near?.length, type: 'list', ask: L('Which village?', 'ಯಾವ ಗ್ರಾಮ?', 'कौन सा गाँव?'),
    options: st => [...(st.near || []).map(v => same(v.name)), opt('x', 'Not in this list', 'ಈ ಪಟ್ಟಿಯಲ್ಲಿ ಇಲ್ಲ', 'इस सूची में नहीं')],
    set: (p, id, st) => { st.askVillage = id === 'x'; if (id !== 'x') { p.village = id; p.area = st.near.find(v => v.name === id)?.area || null; } } },
  { key: 'villageName', when: (p, st) => askPlace(p, st) && (st.askVillage || !st.near?.length), type: 'text', ask: L('Name of your village or town?', 'ನಿಮ್ಮ ಊರಿನ ಹೆಸರು?', 'आपके गाँव या शहर का नाम?'), set: (p, v) => { p.village = v; } },
  // Only PMEGP (new units) needs this: its subsidy differs between villages and towns
  { key: 'area', when: (p, st) => askPlace(p, st) && p.isNewVenture && !p.area, type: 'buttons', ask: L('Is it a village or a town?', 'ಅದು ಹಳ್ಳಿಯಾ, ಪಟ್ಟಣವಾ?', 'वह गाँव है या शहर?'),
    options: [opt('rural', 'Village', 'ಹಳ್ಳಿ', 'गाँव'), opt('urban', 'Town or city', 'ಪಟ್ಟಣ/ನಗರ', 'शहर')], set: (p, id) => { p.area = id; } },
  { key: 'income', type: 'amount', ask: L('Monthly income? (e.g. 35000)', 'ತಿಂಗಳ ಆದಾಯ? (ಉದಾ: 35000)', 'महीने की आमदनी? (जैसे 35000)'), set: (p, v) => { p.monthlyIncome = v; } },
  { key: 'expenses', type: 'amount', ask: L('Monthly spending, business and home together? Leave out loan instalments. (e.g. 22000)', 'ತಿಂಗಳ ಖರ್ಚು? ವ್ಯಾಪಾರ ಮತ್ತು ಮನೆ ಸೇರಿ, ಸಾಲದ ಕಂತು ಬಿಟ್ಟು. (ಉದಾ: 22000)', 'महीने का ख़र्च? कारोबार और घर मिलाकर, लोन की किस्त छोड़कर। (जैसे 22000)'), set: (p, v) => { p.monthlyExpenses = v; } },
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
  { key: 'overdue', type: 'buttons', ask: L('Is any loan overdue or unpaid now?', 'ಯಾವುದಾದರೂ ಸಾಲದ ಕಂತು ಬಾಕಿ ಇದೆಯಾ?', 'क्या किसी लोन की किस्त अभी बाकी है?'),
    options: [opt('n', 'No', 'ಇಲ್ಲ', 'नहीं'), opt('y', 'Yes', 'ಹೌದು', 'हाँ'), opt('x', 'Not sure', 'ಗೊತ್ತಿಲ್ಲ', 'पता नहीं')], set: (p, id) => { p.loanOverdue = id === 'x' ? null : id === 'y'; } },
  { key: 'gender', type: 'buttons', ask: L('Some schemes are for women. You are:', 'ಕೆಲವು ಯೋಜನೆ ಮಹಿಳೆಯರಿಗೆ. ನೀವು:', 'कुछ योजनाएँ महिलाओं के लिए। आप:'),
    options: [opt('F', 'A woman', 'ಮಹಿಳೆ', 'महिला'), opt('M', 'A man', 'ಪುರುಷ', 'पुरुष'), opt('x', 'Skip', 'ಬಿಡಿ', 'छोड़ें')], set: (p, id) => { p.gender = id === 'x' ? null : id; } },
  { key: 'category', type: 'list', ask: L('Your category? (some schemes depend on it)', 'ನಿಮ್ಮ ವರ್ಗ? (ಕೆಲವು ಯೋಜನೆಗೆ ಬೇಕು)', 'आपका वर्ग? (कुछ योजनाओं के लिए ज़रूरी)'),
    options: [opt('General', 'General', 'ಸಾಮಾನ್ಯ', 'सामान्य'), opt('OBC', 'OBC', 'OBC', 'OBC'), opt('SC', 'SC', 'SC', 'SC'), opt('ST', 'ST', 'ST', 'ST'), opt('Minority', 'Minority', 'ಅಲ್ಪಸಂಖ್ಯಾತ', 'अल्पसंख्यक'), opt('x', 'Prefer not to say', 'ಹೇಳಲು ಇಷ್ಟವಿಲ್ಲ', 'नहीं बताना')], set: (p, id) => { p.socialCategory = id === 'x' ? null : id; } },
  { key: 'age', type: 'number', min: 10, max: 100, ask: L('Your age?', 'ನಿಮ್ಮ ವಯಸ್ಸು?', 'आपकी उम्र?'), set: (p, v) => { p.age = v; } },
  { key: 'shg', type: 'buttons', ask: L('Are you in a Self-Help Group (SHG)?', 'ನೀವು ಸ್ವಸಹಾಯ ಗುಂಪಿನ (SHG) ಸದಸ್ಯರಾ?', 'क्या आप स्वयं सहायता समूह (SHG) में हैं?'),
    options: [opt('y', 'Yes', 'ಹೌದು', 'हाँ'), opt('n', 'No', 'ಇಲ್ಲ', 'नहीं')], set: (p, id) => { p.shgMember = id === 'y'; } },
  { key: 'scheme5y', when: p => p.vishwakarmaTrade, type: 'buttons', ask: L('Any MUDRA, PMEGP or SVANidhi loan in the last 5 years?', 'ಕಳೆದ 5 ವರ್ಷದಲ್ಲಿ MUDRA, PMEGP ಅಥವಾ SVANidhi ಸಾಲ ಪಡೆದಿದ್ದೀರಾ?', 'पिछले 5 साल में MUDRA, PMEGP या SVANidhi लोन लिया?'),
    options: [opt('y', 'Yes', 'ಹೌದು', 'हाँ'), opt('n', 'No', 'ಇಲ್ಲ', 'नहीं')], set: (p, id) => { p.schemeLoan5y = id === 'y'; } },
  // Only asked where a state scheme has a family income limit (Udyogini for women, KMDC for minorities, AP SC Corporation)
  { key: 'familyIncome', when: p => ['KA', 'AP'].includes(p.state) && (p.gender === 'F' || ['SC', 'Minority'].includes(p.socialCategory)), type: 'list',
    ask: L("Whole family's yearly income?", 'ಇಡೀ ಕುಟುಂಬದ ವಾರ್ಷಿಕ ಆದಾಯ?', 'पूरे परिवार की सालाना आमदनी?'),
    options: [opt('120000', 'Under ₹1.5 lakh', '₹1.5 ಲಕ್ಷಕ್ಕಿಂತ ಕಡಿಮೆ', '₹1.5 लाख से कम'), opt('175000', '₹1.5 to 2 lakh', '₹1.5 ರಿಂದ 2 ಲಕ್ಷ', '₹1.5 से 2 लाख'), opt('350000', '₹2 to 5 lakh', '₹2 ರಿಂದ 5 ಲಕ್ಷ', '₹2 से 5 लाख'), opt('550000', '₹5 to 6 lakh', '₹5 ರಿಂದ 6 ಲಕ್ಷ', '₹5 से 6 लाख'), opt('800000', 'Over ₹6 lakh', '₹6 ಲಕ್ಷಕ್ಕಿಂತ ಹೆಚ್ಚು', '₹6 लाख से ज़्यादा'), opt('x', "Don't know", 'ಗೊತ್ತಿಲ್ಲ', 'पता नहीं')],
    set: (p, id) => { p.familyIncome = id === 'x' ? null : Number(id); } }
];
const QK = Object.fromEntries(Q.map(q => [q.key, q]));
const LABEL = {
  name: L('Name', 'ಹೆಸರು', 'नाम'), activity: L('Business', 'ವ್ಯಾಪಾರ', 'कारोबार'), stage: L('Stage', 'ಹಂತ', 'स्थिति'), place: L('District', 'ಜಿಲ್ಲೆ', 'ज़िला'),
  income: L('Monthly income', 'ತಿಂಗಳ ಆದಾಯ', 'महीने की आमदनी'), amount: L('Loan or project cost', 'ಸಾಲ / ಯೋಜನೆ ವೆಚ್ಚ', 'लोन / प्रोजेक्ट लागत'), purpose: L('Purpose', 'ಉದ್ದೇಶ', 'किसलिए'),
  gender: L('Gender', 'ಲಿಂಗ', 'लिंग'), category: L('Category', 'ವರ್ಗ', 'वर्ग'), age: L('Age', 'ವಯಸ್ಸು', 'उम्र'),
  expenses: L('Monthly spending', 'ತಿಂಗಳ ಖರ್ಚು', 'महीने का ख़र्च'), overdue: L('Overdue loan', 'ಬಾಕಿ ಸಾಲ', 'बकाया लोन'),
  village: L('Village', 'ಊರು', 'गाँव'), state: L('State', 'ರಾಜ್ಯ', 'राज्य'), shg: L('In an SHG', 'SHG ಸದಸ್ಯ', 'SHG सदस्य')
};
const CHANGEABLE = ['name', 'activity', 'stage', 'state', 'income', 'expenses', 'amount', 'purpose', 'overdue', 'gender', 'category', 'age', 'shg'];
const CHANGE_PLACE = L('State, district, village', 'ರಾಜ್ಯ, ಜಿಲ್ಲೆ, ಊರು', 'राज्य, ज़िला, गाँव');
const changeList = st => msg.list(tr(st, T.whichChange), tr(st, T.choose), CHANGEABLE.filter(k => k !== 'state' || !st.placed).map(k => ({ id: 'chg:' + k, title: tr(st, k === 'state' ? CHANGE_PLACE : LABEL[k]) })));

/* ---------- documents (photographed on the safe page) and what to also keep ready ---------- */
export const PHOTO_DOCS = ['aadhaar', 'pan', 'passbook', 'quotation'];
export const DOC_LABEL = { aadhaar: L('Aadhaar card', 'ಆಧಾರ್ ಕಾರ್ಡ್', 'आधार कार्ड'), pan: L('PAN card', 'PAN ಕಾರ್ಡ್', 'PAN कार्ड'), passbook: L('Bank passbook (first page)', 'ಬ್ಯಾಂಕ್ ಪಾಸ್‌ಬುಕ್ (ಮೊದಲ ಪುಟ)', 'बैंक पासबुक (पहला पन्ना)'), quotation: L('Quotation for what you will buy', 'ಖರೀದಿಸುವುದರ ಕೊಟೇಶನ್', 'जो ख़रीदेंगे उसका कोटेशन') };

/* ---------- amounts ---------- */
export const parseAmount = text => E.parseAmount(wordsToDigits(text));
const LEAST = { income: 500, expenses: 500, amount: 1000, loanEmi: 50 };   // less than this is a slip ("1", "35" for 35 thousand), so it is asked again
export function amountWords(n, lang) {
  const w = { en: ['lakh', 'thousand', 'rupees'], kn: ['ಲಕ್ಷ', 'ಸಾವಿರ', 'ರೂಪಾಯಿ'], hi: ['लाख', 'हज़ार', 'रुपये'], te: [n < 2e5 ? 'లక్ష' : 'లక్షల', 'వేల', 'రూపాయలు'] }[lang] || ['lakh', 'thousand', 'rupees'];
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
  image: (png, caption, link, card) => ({ kind: 'image', png, caption, link, card })
};
const tr = (st, o) => (typeof o === 'string' ? o : o[st.lang] || o.en);
const audit = (st, text) => { st.audit.push({ at: new Date().toISOString(), t: istShort(), text }); };
const fmt = E.fmt;

export function newState(key, phone) {
  return { v: 1, key, phone, lang: 'en', step: 'new', profile: E.emptyProfile(), docs: {}, audit: [], pending: null, editing: null };
}

/** Steps that wait on top of another one, which they go back to. ask: questions about their business. */
const OVER = ['resume', 'delete', 'qrask', 'paused', 'ask'];
const park = (st, step) => { if (!OVER.includes(st.step)) st.back = st.step; st.step = step; };
/** Reads back an amount to confirm, or says what is wrong with it. */
function heardAmount(st, q, text) {
  const v = parseAmount(text);
  if (!v) return [msg.text(tr(st, isQuestion(text) ? T.whyAsk : T.numberPlease))];
  if (q.key !== 'amount' && notMonthly(text)) return [msg.text(tr(st, T.perMonth))];
  if (v < LEAST[q.key]) return [msg.text(fill(tr(st, T.tooSmall), { amt: fmt(v) }))];
  st.pending = { key: q.key, value: v }; st.step = 'confirm';
  return confirmAsk(st);
}
/** A value for a question, checked: a real option, a sensible number, or words. undefined if it is none of these. */
function clean(q, value, st) {
  const v = String(value ?? '').trim(), opts = optionsOf(q, st); if (!v) return undefined;
  if (q.type === 'amount') { const n = Number(v.replace(/[₹,\s]/g, '')); return n >= LEAST[q.key] && n <= 1e9 ? Math.round(n) : undefined; }
  if (q.type === 'number') { const n = Number(v); return Number.isInteger(n) && n >= q.min && n <= q.max ? n : undefined; }
  const o = opts.find(x => x.id === v) || opts.find(x => x.label.en.toLowerCase() === v.toLowerCase()); if (o) return o.id;
  if (q.type !== 'text' && !q.freeText && (opts.length || typeof q.options !== 'function')) return undefined;
  return v.length >= 2 && hasWords(v) ? v.slice(0, q.type === 'text' ? 120 : 60) : undefined;
}
/** The value in words, in their language. */
const whatOf = (st, q, v) => { const o = optionsOf(q, st).find(x => x.id === v); return q.type === 'amount' ? fmt(v) : o ? tr(st, o.label) : String(v); };
/** Saves an answer. */
async function setAnswer(st, q, v) {
  if (q.freeText && !optionsOf(q, st).some(o => o.id === v)) q.freeText(st.profile, v, st); else q.set(st.profile, v, st);
  if (q.key === 'place') st.near = (await listVillages()).filter(x => x.state === st.profile.state && x.district === v).slice(0, 30).map(x => ({ name: x.name, area: x.area }));
}
/** "₹35,000. Right?", or for a trade from the first message, "Tailoring. Right?" */
function confirmAsk(st) {
  const { key, value } = st.pending, q = QK[key];
  const text = q.type === 'amount' ? fill(tr(st, T.heard), { amt: fmt(value), words: amountWords(value, st.lang) }) : fill(tr(st, T.heardThis), { what: whatOf(st, q, value) });
  return [msg.buttons(text, [{ id: 'amt:yes', title: tr(st, T.yesRight) }, { id: 'amt:no', title: tr(st, T.noChange) }])];
}
/** Something their first message already said: read back, not asked. */
function fromFirst(st, q) {
  if (st.hint?.[q.key] === undefined) return null;
  const v = clean(q, st.hint[q.key], st); delete st.hint[q.key];
  if (v === undefined || (q.key === 'amount' && st.profile.isNewVenture)) return null;   // a new unit is asked its whole cost, not the loan
  st.pending = { key: q.key, value: v }; st.step = 'confirm';
  const [m] = confirmAsk(st); return [{ ...m, text: `${tr(st, st.said ? T.youSaid : T.fromFirst)}\n${m.text}` }];
}
function askQ(st, q) {
  const known = fromFirst(st, q); if (known) return known;
  const text = tr(st, q.key === 'amount' && st.profile.isNewVenture ? q.askNew : q.ask);
  st.step = 'q:' + q.key;
  if (q.type === 'buttons') return [msg.buttons(text, q.options.map(o => ({ id: `${q.key}:${o.id}`, title: tr(st, o.label) })))];
  const opts = optionsOf(q, st);
  if (q.type === 'list' && opts.length) return [msg.list(text, tr(st, T.choose), opts.map(o => ({ id: `${q.key}:${o.id}`, title: tr(st, o.label) })))];
  return [msg.text(text)];
}
/** Questions that hang on another answer, and must be asked again when that one changes: a new state needs a new district and village. */
const FOLLOW = { state: PLACE.slice(1), activity: ['other', 'sector'], stage: ['years', 'area', 'amount'], loans: ['loanEmi'] };
function followUp(st, root, after) {
  const p = st.profile, list = FOLLOW[root] || [], has = { years: p.yearsInBusiness != null, amount: (p.isNewVenture ? p.projectCost : p.loanAmount) != null };
  return list.slice(list.indexOf(after) + 1).map(k => QK[k]).find(q => (!q.when || q.when(p, st)) && !has[q.key]);
}
function nextQ(st, after) {
  if (st.editing && st.afterEdit === 'docs') { st.editing = null; st.afterEdit = null; st.step = 'docs'; return docsDone(st); }
  if (st.redo) {   // an earlier answer was corrected in the middle: ask what hangs on it, then go back to where they were
    const at = Q.findIndex(q => q.key === st.redo.at), q = followUp(st, st.redo.key, after); if (q && Q.indexOf(q) < at) return askQ(st, q);
    st.redo = null; if (st.editing) return askQ(st, Q[at]);
    for (let j = at; j < Q.length; j++) if (!Q[j].when || Q[j].when(st.profile, st)) return askQ(st, Q[j]);
    return summary(st);
  }
  if (st.editing) { const q = followUp(st, st.editing, after); if (q) return askQ(st, q); }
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
  add('state', p.state ? tr(st, QK.state.options.find(o => o.id === p.state).label) : null); add('place', p.place); add('village', p.village);
  add('income', p.monthlyIncome ? fmt(p.monthlyIncome) : null); add('expenses', p.monthlyExpenses ? fmt(p.monthlyExpenses) : null);
  add('amount', p.projectCost || p.loanAmount ? fmt(p.projectCost || p.loanAmount) : null); add('purpose', p.loanPurpose);
  add('overdue', p.loanOverdue === undefined ? null : tr(st, QK.overdue.options[p.loanOverdue == null ? 2 : p.loanOverdue ? 1 : 0].label));
  add('gender', p.gender ? tr(st, QK.gender.options.find(o => o.id === p.gender).label) : null);
  add('category', p.socialCategory); add('age', p.age);
  add('shg', p.shgMember == null ? null : tr(st, p.shgMember ? T.yesRight : L('No', 'ಇಲ್ಲ', 'नहीं')));
  return lines.join('\n');
}
function summary(st) {
  st.step = 'summary';
  return [msg.buttons(`${tr(st, T.summary)}\n\n${summaryText(st)}`, [{ id: 'sum:ok', title: tr(st, T.findBtn) }, { id: 'sum:change', title: tr(st, T.change) }])];
}

function analysis(st) {
  const cash = E.sandboxStatement(st.profile); cash.source = 'estimate';
  cash.note = 'Estimated from what the owner said. Not bank data: the bank should check the real statement.';
  st.cash = cash;
  return E.analyze(st.profile, cash);
}
/** The analysis, reusing the income estimate once it has been made. */
const analyzed = st => (st.cash ? E.analyze(st.profile, st.cash) : analysis(st));
function monthName(st, a) { const r = a.rows[a.leanI]; return r ? (MONTHS[st.lang]?.[r.m] || r.full) : ''; }
/* ---------- schemes: check them all, let the owner pick one, then ask only for that scheme's documents ---------- */
const AFFORD = new Set(['mudra', 'standup']); // loans sized by the owner's amount, so the EMI check applies
const STATE_NAME = { KA: L('Karnataka', 'ಕರ್ನಾಟಕ', 'कर्नाटक'), AP: L('Andhra Pradesh', 'ಆಂಧ್ರ ಪ್ರದೇಶ', 'आंध्र प्रदेश'), TG: L('Telangana', 'ತೆಲಂಗಾಣ', 'तेलंगाना') };
const STATE_SCHEMES = ['KA', 'AP'];   // states whose own schemes are in the catalog; elsewhere only central ones are checked
// The scheme list each conversation is using: the catalog with the Saathi team's changes, read again for every message.
const lists = new WeakMap(), listOf = st => lists.get(st) || S.SCHEMES;
export async function useSchemes(st, list) { if (list || !lists.has(st)) lists.set(st, list || await loadSchemes()); }
const oldest = list => S.dayText(list.map(s => s.checkedOn || S.CHECKED_DAY).sort()[0]);
const dmy = d => d.split('-').reverse().join('/');
/** What to know before choosing it: its last date, and that nobody has checked it for a month. */
const cautions = (st, s) => [s.closesOn && fill(tr(st, T.lastDate), { d: dmy(s.closesOn) }), s.due === 'overdue' && tr(st, T.stillOpen)].filter(Boolean);
const openLine = (st, r) => `${r.result === 'eligible' ? '✅' : '❓'} *${r.name}*: ${tr(st, r.scheme.benefit(st.profile))}${[r.result === 'check' && r.why ? `${tr(st, T.toConfirm)}: ${tr(st, S.whyIn(r.why))}` : '', ...cautions(st, r.scheme)].filter(Boolean).map(x => ` _(${x})_`).join('')}`;
const chosenText = (st, r) => { const s = r.scheme; return fill(tr(st, T.chosen), { name: r.name, benefit: tr(st, s.benefit(st.profile)), at: tr(st, s.applyAt) }) + [s.note && tr(st, s.note), ...cautions(st, s)].filter(Boolean).map(x => `\n⚠ ${x}`).join(''); };
/** Admin > Schemes: what an applicant who fits would read about this scheme, in each language. */
export function schemePreview(s) {
  return Object.fromEntries(['en', 'kn', 'hi'].map(lang => {
    const st = { lang, profile: { loanAmount: 50000 } }, r = { name: s.name, result: 'eligible', scheme: s };
    return [lang, s.status === 'live' ? [openLine(st, r), chosenText(st, r)] : [s.status === 'closed' ? `${tr(st, T.laterHead)}\n⏳ ${s.name}` : `${tr(st, T.pausedHead)} ${s.name}`]];
  }));
}
const openFits = all => all.filter(r => r.status === 'live' && r.result !== 'not').sort((a, b) => (a.result === 'eligible' ? 0 : 1) - (b.result === 'eligible' ? 0 : 1));
function results(st, base) {
  const p = st.profile, every = S.checkAll(p, listOf(st)), all = every.filter(r => !r.stale), open = openFits(all);
  const where = [tr(st, T.central), STATE_SCHEMES.includes(p.state) && tr(st, STATE_NAME[p.state])].filter(Boolean).join(' + ');
  const lines = [fill(tr(st, T.checked), { n: all.length, where, k: open.length })];
  if (open.length) {
    lines.push('', tr(st, T.openFit));
    for (const r of open) lines.push(openLine(st, r));
  }
  const later = all.filter(r => r.status === 'closed' && r.result !== 'not'), paused = all.filter(r => r.status === 'paused'), not = all.filter(r => r.status !== 'paused' && r.result === 'not');
  if (later.length) lines.push('', tr(st, T.laterHead), ...later.map(r => `⏳ ${r.name}`));
  if (paused.length) lines.push('', `${tr(st, T.pausedHead)} ${paused.map(r => r.name).join(', ')}`);
  if (not.length) lines.push(`${tr(st, T.notHead)} ${not.map(r => r.name).join(', ')}`);
  if (p.loanOverdue) lines.push('', tr(st, T.overdueNote));
  lines.push('', tr(st, T.agencyDecides));
  st.checked = every.map(r => ({ id: r.id, name: r.name, level: r.level, state: r.state, status: r.stale ? 'unchecked' : r.status, result: r.result, why: r.why }));
  st.checkedOn = oldest(every.map(r => r.scheme));
  audit(st, `Checked ${every.length} schemes (status as of ${st.checkedOn}): ` + every.map(r => `${r.name} ${r.stale ? 'not offered: not checked for 60 days' : r.status === 'live' ? r.result : r.status}`).join(', '));
  if (!open.length) { st.schemeId = null; return [msg.text(lines.join('\n')), msg.text(tr(st, every.some(r => r.stale && r.result !== 'not') ? T.noneRecent : T.noneOpen))].concat(afterPick(st, base)); }
  st.step = 'pick';
  const rows = open.slice(0, 9).map(r => ({ id: 'pick:' + r.id, title: r.name.length > 24 ? r.name.slice(0, 23) + '…' : r.name }));
  rows.push({ id: 'pick:best', title: tr(st, T.suggest) });
  return [msg.text(lines.join('\n')), msg.list(tr(st, T.pickAsk), tr(st, T.choose), rows)];
}
function chooseScheme(st, id, base) {
  const open = openFits(S.checkAll(st.profile, listOf(st)).filter(r => !r.stale));
  // "Suggest one": a cheaper scheme for their own trade, if its first loan covers what they need; else the first that fits.
  const need = st.profile.loanAmount || st.profile.projectCost || 0, low = open.find(x => x.scheme.cheapUpTo >= need && need > 0);
  const r = id === 'best' ? low || open[0] : open.find(x => x.id === id);
  if (!r) return null;
  st.schemeId = r.id;
  audit(st, `Owner chose ${r.name}${id !== 'best' ? '' : low ? ' (suggested by Saathi: lower interest, and it covers the amount asked)' : ' (suggested by Saathi: first open scheme that fits)'}`);
  const text = (id === 'best' ? tr(st, low ? T.suggestedLow : T.suggested) + '\n' : '') + chosenText(st, r);
  return [msg.text(text)].concat(afterPick(st, base));
}
/** After the scheme is chosen: the EMI check for amount-based loans, then the documents. */
function afterPick(st, base) {
  if (st.schemeId && !AFFORD.has(st.schemeId)) { st.profile.acceptedAmount = null; return docsStep(st, base); }
  const a = analysis(st), out = [];
  const v = { amt: fmt(a.amount), emi: fmt(a.emi), month: monthName(st, a) };
  if (a.afford.status === 'reduce') {
    const safe = a.afford.recommended, semi = E.emiOf(safe, E.RATE, a.tenure);
    st.safeAmount = safe; st.step = 'afford';
    if (!safe) return [msg.buttons(fill(tr(st, T.affordNone), v) + '\n\n' + tr(st, T.estimate), [{ id: 'aff:change', title: tr(st, T.smaller) }, { id: 'aff:keep', title: fmt(a.amount) }])];
    return [msg.buttons(fill(tr(st, T.affordReduce), { ...v, safe: fmt(safe), semi: fmt(semi) }) + '\n\n' + tr(st, T.estimate), [{ id: 'aff:safe', title: `OK, ${fmt(safe)}` }, { id: 'aff:keep', title: fmt(a.amount) }])];
  }
  st.profile.acceptedAmount = a.amount;
  out.push(msg.text((a.afford.status === 'ok' ? fill(tr(st, T.affordOk), v) : tr(st, T.affordUnknown)) + '\n\n' + tr(st, T.estimate)));
  return out.concat(docsStep(st, base));
}
const chosenScheme = st => (st.schemeId ? listOf(st).find(s => s.id === st.schemeId) || null : null);
const chosenName = st => { const s = chosenScheme(st); return s ? (s.nameFor ? s.nameFor(st.profile) : s.name) : tr(st, L('Bank loan', 'ಬ್ಯಾಂಕ್ ಸಾಲ', 'बैंक लोन')); };
/** Mandatory documents for the chosen scheme: the ones to photograph (read on the phone) and the ones to carry. */
function docsFor(st) {
  const s = chosenScheme(st), p = st.profile;
  const photos = s ? s.photos(p) : PHOTO_DOCS;
  const carry = s ? s.carry(p) : [L('Address proof', 'ವಿಳಾಸ ಪುರಾವೆ', 'पते का सबूत'), L('2 passport photos', '2 ಪಾಸ್‌ಪೋರ್ಟ್ ಫೋಟೋ', '2 पासपोर्ट फ़ोटो')];
  return { photos: photos.length ? photos : PHOTO_DOCS, carry };
}
function docsStep(st, base = '') {
  st.step = 'docs';
  st.docToken = st.docToken || cryptoToken();
  const { photos, carry } = docsFor(st);
  st.photoDocs = photos;
  const photo = photos.map(d => `• ${tr(st, DOC_LABEL[d])}`).join('\n');
  const bring = carry.map(x => `• ${tr(st, x)}`).join('\n');
  return [
    msg.text(`${fill(tr(st, st.village ? T.docsHeadVillage : T.docsHead), { scheme: chosenName(st) })}\n${photo}\n\n${tr(st, T.bringHead)}\n${bring}`),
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
    const lines = got.map(([id, d]) => `• ${tr(st, DOC_LABEL[id] || L(id, id, id))}${d.name || d.vendor ? `: ${d.name || d.vendor}` : ''}${d.idLast4 ? (id === 'pan' ? ` (${E.panMasked(d.idLast4)})` : ` (…${d.idLast4})`) : ''}${d.amount ? ` ${fmt(d.amount)}` : ''}`);
    out.push(msg.text(`${tr(st, T.docsGot)}\n${lines.join('\n')}`));
    const qc = quoteGap(st);
    if (qc) {
      out.push(msg.text(fill(tr(st, qc.kind === 'over' ? T.quoteOver : T.quoteUnder), { q: fmt(qc.quote), loan: fmt(qc.loan), gap: fmt(qc.gap) })));
      audit(st, `Quotation ${fmt(qc.quote)} vs loan ${fmt(qc.loan)}: ${qc.kind === 'over' ? `the owner must pay the other ${fmt(qc.gap)}` : 'the loan is more than the quotation'}; owner told`);
    }
    // One loan, one person: every document must match the applicant's name and the other documents. A typed name in
    // Kannada or Hindi script cannot be compared with English letters, so then the documents are compared with each other.
    const kept = {}, clash = [];
    for (const id of E.ID_DOCS) {
      const d = st.docs[id]; if (!d?.name) continue;
      const other = E.otherPerson(st.profile.name, kept, id, d.name);
      if (other) { clash.push({ id, ...other }); continue; }
      kept[id] = d;
      const base = [st.profile.name, st.docs.aadhaar?.name].find(n => E.compareNames(n, d.name) === 'variation');
      if (base) { d.flag = d.flag || 'variation'; out.push(msg.text(fill(tr(st, T.nameDiff), { doc: tr(st, DOC_LABEL[id]), b: d.name }))); audit(st, `${id}: name "${d.name}" is written differently from "${base}"; note added`); }
    }
    if (clash.length) {
      st.step = 'mismatch'; st.clash = clash;
      audit(st, `Stopped: ${clash.map(c => `${c.id} "${st.docs[c.id].name}" is not "${c.name}"`).join(', ')}. One loan takes one person's documents`);
      return out.concat(mismatchAsk(st));
    }
  }
  return out.concat(readback(st));
}
/** A document is someone else's. There is no "it is mine" here: they add their own, or correct the name they gave in the chat. */
function mismatchAsk(st) {
  const c = st.clash[0], d = { doc: tr(st, DOC_LABEL[c.id]), b: st.docs[c.id]?.name || '', you: c.name, other: c.doc ? tr(st, DOC_LABEL[c.doc]) : '' };
  return [msg.buttons(fill(tr(st, c.doc ? T.notSame : T.notYours), d), [{ id: 'mm:docs', title: tr(st, T.mmDocs) }, { id: 'mm:name', title: tr(st, T.mmName) }])];
}
/** The loan the file asks for: the EMI-checked amount for loans sized by the owner, else the amount asked. */
function loanOf(st) { const a = analyzed(st); return !st.schemeId || AFFORD.has(st.schemeId) ? a.amount : a.request; }
function quoteGap(st) { const q = st.docs.quotation; return q && !q.skipped ? E.quoteCheck(q.amount, loanOf(st), !!st.profile.isNewVenture) : null; }
function readback(st) {
  st.step = 'approve';
  let loan = '';
  if (!st.schemeId || AFFORD.has(st.schemeId)) { const a = analyzed(st); loan = fill(tr(st, T.loanLine), { amt: fmt(a.amount), n: a.tenure, emi: fmt(a.emi) }); }
  return [msg.buttons(fill(tr(st, T.readback), { scheme: chosenName(st), loan, purpose: st.profile.loanPurpose || '—' }), [{ id: 'app:yes', title: tr(st, T.approve) }, { id: 'app:change', title: tr(st, T.change) }])];
}

/* ---------- the file behind the QR (same shape as the web app's) ---------- */
const SECTOR = { manufacturing: 'Manufacturing', service: 'Services', trading: 'Trading', agri_allied: 'Agri-allied' };
function buildFile(st) {
  const p = st.profile, d = st.docs, a = analyzed(st), sch = chosenScheme(st), loanBased = !st.schemeId || AFFORD.has(st.schemeId);
  const src = id => { const x = E.SRC[id]; const dd = x && E.DOCSRC[x.doc]; return x ? { id, section: x.sec, text: String(x.text).replace(/<[^>]+>/g, ''), title: dd?.title, url: dd?.url } : null; };
  const form = [
    ['Applicant name', p.name || d.aadhaar?.name], ['Gender', p.gender === 'F' ? 'Female' : p.gender === 'M' ? 'Male' : null], ['Social category', p.socialCategory],
    ['Age', p.age], ['Year of birth (from Aadhaar)', d.aadhaar?.dobOrYear], ['Education (class passed)', p.educationClass],
    ['Village or town', p.village], ['District', p.place], ['Area', p.area === 'urban' ? 'Urban' : p.area === 'rural' ? 'Rural' : null],
    ['Business activity', p.activity], ['Sector', SECTOR[p.sector]], ['New unit', p.isNewVenture == null ? null : p.isNewVenture ? 'Yes' : 'No'], ['Years in business', p.yearsInBusiness],
    ['Monthly income (said by owner)', p.monthlyIncome ? fmt(p.monthlyIncome) : null], ['Monthly spending (said by owner)', p.monthlyExpenses ? fmt(p.monthlyExpenses) : null], ['Loan overdue now (said by owner)', p.loanOverdue === undefined ? null : p.loanOverdue == null ? 'Not sure' : p.loanOverdue ? 'Yes' : 'No'], ['Loan amount asked', loanBased ? fmt(a.amount) : fmt(a.request)], ['Loan purpose', p.loanPurpose],
    ['Project cost', p.projectCost ? fmt(p.projectCost) : null], ['Repayment period', loanBased ? `${a.tenure} months` : null], ['Scheme applying for', chosenName(st)], ['State', p.state ? STATE_NAME[p.state].en : null], ['SHG member', p.shgMember == null ? null : p.shgMember ? 'Yes' : 'No'],
    ['Quotation from', d.quotation?.vendor], ['Quotation amount', d.quotation?.amount ? fmt(d.quotation.amount) : null],
    ['Aadhaar, last 4 digits', d.aadhaar?.idLast4], ['PAN (only its 4 digits are kept)', E.panMasked(d.pan?.idLast4)], ['Bank account, last 4 digits', d.passbook?.idLast4]
  ].filter(([, v]) => v != null && v !== '').map(([label, value]) => ({ label, value: String(value) }));
  return {
    v: 1, madeWith: 'Saathi (WhatsApp)', lang: st.lang,
    owner: { name: p.name, activity: p.activity, place: p.place, isNewVenture: p.isNewVenture, yearsInBusiness: p.yearsInBusiness, loanPurpose: p.loanPurpose },
    loan: { amount: loanBased ? a.amount : a.request, tenureMonths: loanBased ? a.tenure : null, emi: loanBased ? Math.round(a.emi) : null, indicativeRate: E.RATE, scheme: chosenName(st), asked: a.request, keptAfterWarning: !!st.keptRisk, afford: loanBased ? a.afford : null, slowestMonth: loanBased ? a.rows[a.leanI]?.full || null : null },
    chosen: sch ? { id: sch.id, name: chosenName(st), level: sch.level, state: sch.state || null, benefit: sch.benefit(p).en, applyAt: sch.applyAt.en, note: sch.note?.en || null, sources: sch.sources, carry: sch.carry(p).map(x => x.en) } : null,
    catalog: { checkedOn: st.checkedOn || oldest(listOf(st)), state: p.state || null, results: st.checked || [] },
    readiness: { score: a.score, band: a.band.label, label: 'Readiness aid, not a credit decision', provisional: true },
    schemes: a.elig.filter(s => s.id !== 'pmegp').map(s => ({ name: s.name, status: s.status, checks: s.checks.map(c => ({ text: c.t, ok: c.ok, info: !!c.info, source: src(c.src) })) })),
    income: { source: 'estimate', note: st.cash?.note, months: a.rows.map((r, i) => ({ month: r.full || r.m, in: a.inflow[i] == null ? null : Math.round(a.inflow[i]), out: Math.round(a.outflow[i] || 0) })) },
    documents: Object.entries(d).map(([id, x]) => ({ id, skipped: !!x.skipped, name: x.name || null, idLast4: x.idLast4 || null, vendor: x.vendor || null, amount: x.amount || null, flag: x.flag || null, readName: x.readName || null, typed: !!x.typed, sample: !!x.isSample })),
    docsPdf: st.pdf && st.pdfKey ? { parts: st.pdf.parts, size: st.pdf.size, iv: st.pdf.iv, pages: st.pdf.pages, masked: !!st.pdf.masked, accountMasked: !!st.pdf.accountMasked } : null,
    form, consentAt: st.consentAt, approvedAt: st.approvedAt, trail: st.audit
  };
}
/** The PDF can no longer be opened (its key was only in a QR that is gone): delete the locked copy too. */
async function forgetPdf(st, why) {
  if (!st.pdf && !st.pdfKey) return;
  await dropPdf(st.key); st.pdf = null; st.pdfKey = null; st.pdfLost = true;
  audit(st, why);
}
/** True while the owner's live QR is the one that holds the documents PDF key. */
const qrAsk = st => [msg.buttons(fill(tr(st, T.qrKeepAsk), { until: st.fileUntil }), [{ id: 'qr:keep', title: tr(st, T.keepQr) }, { id: 'qr:new', title: tr(st, T.newQr) }])];
const qrHasPdf = st => !!(st.fileId && st.pdf && !st.pdfKey && st.pdf.fileId === st.fileId && !(Date.parse(st.fileExp) < Date.now()));
async function sendQr(st, base) {
  // The phone's PDF key goes into this one QR link (after #, so it never comes back in a server request) and is then
  // deleted: after this, Saathi holds only the locked PDF. A later QR cannot carry the PDF, so its locked copy goes too.
  const key = st.pdf && st.pdfKey;
  if (st.pdf && !key) await forgetPdf(st, 'Documents PDF deleted: its key was only in the earlier QR, so the new QR cannot open it');
  const f = await publish(st.key, buildFile(st));
  st.fileId = f.id; st.fileExp = f.until; st.fileUntil = istDate(f.until);
  audit(st, "QR made for the application (opens only with the owner's PIN; 30 days)");
  const out = [];
  if (key && st.village) { st.pdf.fileId = f.id; audit(st, 'The documents PDF opens with this QR, and in the village Saathi dashboard'); }
  else if (key) { st.pdf.fileId = f.id; st.pdfKey = null; audit(st, "The documents PDF key was put only into this QR link; Saathi no longer keeps it"); }
  else if (st.pdfLost) { st.pdfLost = false; out.push(msg.text(tr(st, T.qrNoPdf))); }
  const pin = [...f.pin].join(' ');
  const link = `${base}/file.html#${f.id}${key ? '.' + key : ''}`;
  const card = { name: st.profile.name || '', scheme: chosenName(st) };
  return [msg.image(qrCard(link, card), fill(tr(st, T.qrCaption), { pin, until: st.fileUntil }), link, card), ...out, msg.text((st.village ? '' : tr(st, T.joinHow) + '\n\n') + tr(st, T.menu))];
}

/* ---------- the village Saathi owner portal, from WhatsApp ---------- */
const STAGE_WORD = { interested: T.stInterested, docs_ready: T.stDocs, applied: T.stApplied, review: T.stReview, sanctioned: T.stSanctioned, disbursed: T.stDisbursed, not_approved: T.stNot };
export const missedHead = (st, known) => (known ? tr(st, T.missedHead) : '📬');
/** One application, step by step: what is done and when, what comes next, what the bank asks for, and the repayment. */
function statusOf(st, a) {
  const d = a.stageData || {}, l = a.loan, say = (t, v) => fill(tr(st, t), v), at = w => (w ? ` · ${dayWords(String(w).slice(0, 10))}` : ''), bank = d.bank ? ` · ${d.bank}` : '';
  const i = ['interested', 'docs_ready', 'applied', 'review', 'sanctioned', 'disbursed'].indexOf(a.stage), no = a.stage === 'not_approved', out = [`*${a.scheme?.name || tr(st, T.loan)}*${a.amount ? ` · ${fmt(a.amount)}` : ''}${a.village?.name ? ` · ${a.village.name}` : ''}`];
  const seen = a.history.findLast(h => /^Moved to Under review/.test(h.what))?.at;   // not every bank uses this step
  if (i === 0) out.push(`⏳ ${tr(st, T.statusUnfinished)}`);
  if (i >= 1 || no) out.push(`✅ ${tr(st, T.stDocs)}${at(a.approvedAt && istDay(new Date(a.approvedAt)))}`);
  if (i >= 2 || (no && d.appliedOn)) out.push(`✅ ${tr(st, T.stApplied)}${bank}${d.ref ? ` · ${d.ref}` : ''}${at(d.appliedOn)}`);
  if (a.stage === 'review' || (seen && (i > 3 || no))) out.push(`${i === 3 ? '🔎' : '✅'} ${tr(st, T.stReview)}${at(seen && istDay(new Date(seen)))}`);
  if (i >= 4) out.push(`✅ ${tr(st, T.stSanctioned)} ${fmt(d.sanctioned)}${bank}${at(d.sanctionedOn)}`);
  if (i >= 5) out.push(`✅ ${tr(st, T.stDisbursed)} ${fmt(d.disbursed)}${at(d.disbursedOn)}`);
  if (no) out.push(`❌ ${tr(st, T.stNot)}${bank}${at(a.closedAt && istDay(new Date(a.closedAt)))}${d.reason ? `\n${d.reason}` : ''}`);
  const next = [null, T.stApplied, T.stDecision, T.stDecision, T.stDisbursed][i]; if (next) out.push(say(T.stNext, { step: tr(st, next) }));
  for (const k of a.asks || []) out.push(k.done ? `💬 ${k.text}: ${k.done.reply}` : say(T.stAsk, { bank: d.bank || '🏦', note: k.text }));
  if (l) out.push('', ...loanLines(st, l), tr(st, T.lnNote));
  else if (i === 5) out.push('', tr(st, T.lnNone));
  const last = a.history.at(-1)?.at; if (last) out.push(say(T.stChanged, { when: istShort(new Date(last)) }));
  return out.join('\n');
}
function loanLines(st, l) {
  const v = { ...l, n: l.months, emi: fmt(l.emi), total: fmt(l.total), interest: fmt(l.interest), paid: fmt(l.paid), left: fmt(l.left), more: l.leftCount, next: dayWords(l.next), last: dayWords(l.last), lateAmount: fmt(l.lateAmount), doneOn: dayWords(l.doneOn) };
  return [T.lnHead, T.lnEmi, T.lnTotal, ...(l.done ? [T.lnDone] : l.first ? [T.lnPaid, T.lnLeft, T.lnNext, T.lnEnd, ...(l.late ? [T.lnLate] : [])] : [])].map(t => fill(tr(st, t), v));
}
async function statusText(st, apps = null) {
  apps ||= await statusFor(st.key, st.phone);
  if (!apps.length) return tr(st, st.approvedAt || ['new', 'lang', 'code', 'consent'].includes(st.step) ? T.statusNone : T.statusUnfinished);
  return [tr(st, T.statusHead), ...apps.slice(0, 5).map(a => statusOf(st, a))].join('\n\n');
}
async function joinText(st, code) {
  if (!st.fileId) return tr(st, T.joinNoFile);
  const r = await joinFromWhatsApp(st.key, code, st.phone);
  if (r.error === 'code') return tr(st, T.joinBad);
  if (r.error) return tr(st, T.joinNoFile);
  if (st.village?.id !== r.village.id) st.bankOk = null;   // they agreed with another village's Saathi
  st.village = { id: r.village.id, name: r.village.name }; st.appId = r.app.id;
  audit(st, `Application sent to the Saathi owner of ${r.village.name} (village code ${r.village.code})`);
  if (r.already) return fill(tr(st, T.joinAlready), { village: r.village.name });
  return fill(tr(st, T.joinOk), { village: r.village.name, op: r.operator ? fill(tr(st, T.joinOp), { name: r.operator.name, phone: r.operator.phone }) : '' });
}

/* ---------- "may the bank open my full file?" ----------
   Asked once the QR is made, and again with "bank". st.bankOk is when they said yes; portal.js copies it to the village's
   record, and without it nothing but the basics reaches a bank. */
const fileLive = st => !!st.fileId && !(Date.parse(st.fileExp) < Date.now());
function askBank(st) {
  if (!st.village) return [msg.text(tr(st, T.bankNoVillage))];
  if (!fileLive(st)) return [msg.text(tr(st, T.bankNoFile))];
  st.bankAsked = true;
  return [msg.buttons(tr(st, T.bankAsk), [{ id: 'bk:yes', title: tr(st, T.bankYesBtn) }, { id: 'bk:no', title: tr(st, T.bankNoBtn) }])];
}
function answerBank(st, yes) {
  if (!yes) { if (st.bankOk) audit(st, 'Owner stopped the bank from opening the full file'); st.bankOk = null; return [msg.text(tr(st, T.bankNo))]; }
  if (!st.village || !fileLive(st)) return askBank(st);   // an old button, tapped after "stop"
  st.bankOk = new Date().toISOString(); audit(st, 'Owner allowed the village Saathi to send the full file and documents PDF to one bank');
  return [msg.text(tr(st, T.bankYes))];
}
/** "stop": the QR, its file and the documents PDF go, so a bank cannot open them either. */
const stopText = st => { const had = st.bankOk; st.bankOk = null; return [msg.text([tr(st, T.stopped), had && tr(st, T.bankStopped)].filter(Boolean).join('\n'))]; };

/** Who to call in their village, if someone looks after it. */
async function saathiLine(st) {
  const op = st.village && await operatorOf(await getVillage(st.village.id));
  return op ? fill(tr(st, T.yourSaathi), { name: op.name, phone: op.phone }) : '';
}
/* ---------- questions in their own words ---------- */
// Not before they agreed to share details, and not while a yes or no about something else is open.
const NO_AI = ['new', 'lang', 'code', 'consent', 'want', ...OVER];   // 'want' and 'ask' have their own answers: askReply
const PLAIN_REPLY = /^(yes|no|ok|okay|correct|approve|haan|avunu|ಹೌದು|ಇಲ್ಲ|ಒಪ್ಪು|हाँ|नहीं|मंज़ूर|అవును|లేదు|సరే|ఆమోద)|change|done|finished|ಬದಲ|ಮುಗಿ|बदल|हो गया|మార్చ|అయింది|అయ్యింది|పూర్తి/i;
const ABOUT_LOANS = /\b(loan|interest|scheme|subsidy|mudra|emi|documents?)\b|ಸಾಲ|ಯೋಜನೆ|ಬಡ್ಡಿ|लोन|योजना|ब्याज|లోన్|పథకం|వడ్డీ/i;   // not part of a name
/** Could this be a question? Sure ones by their words; else several words that do not answer what was asked. The AI may still say it is not one. */
function maybeQuestion(st, text) {
  const n = text.split(/\s+/).length, q = st.step.startsWith('q:') ? QK[st.step.slice(2)] : null;
  if (isQuestion(text)) return n >= 2;
  if (n < 3 || st.step === 'post') return n >= 3;
  if (!q) return !PLAIN_REPLY.test(text) && !(st.step === 'confirm' && parseAmount(text));
  if (q.type === 'amount') return !parseAmount(text);
  if (q.type === 'number') return !parseInt(E.latinDigits(wordsToDigits(text)), 10);
  if (q.type === 'buttons' || q.type === 'list') return !q.freeText && !pickOption(q, text, st) && optionsOf(q, st).length > 0;
  return q.key === 'name' && nameIn(text) === text && ABOUT_LOANS.test(text);   // a long name is a name: it must not go to the AI
}
/** What the AI is told about this person: their kind of business, where they are and what the fixed rules found. No name, place, phone, age, income or category. */
async function aboutThem(st) {
  const p = st.profile, out = [], en = o => (typeof o === 'string' ? o : o.en), q = st.step.startsWith('q:') ? QK[st.step.slice(2)] : st.step === 'confirm' ? QK[st.pending?.key] : null;
  if (q) out.push(`Saathi has just asked them: ${en(q.ask)}`);
  if (p.state && STATE_NAME[p.state]) out.push(`State: ${en(STATE_NAME[p.state])}`);
  if (p.activity) out.push(`Business: ${withoutPersonal(p.activity, p.name).slice(0, 60)}${p.isNewVenture == null ? '' : p.isNewVenture ? ', starting new' : ', running'}`);
  if (st.checked) {
    const fit = S.checkAll(p, listOf(st)), line = r => `${r.name}: ${r.result === 'not' ? `does not fit them${r.why ? ` (${r.why})` : ''}` : `${r.result === 'check' ? 'may fit them' : 'fits them'}${r.why ? `, to confirm: ${r.why}` : ''}${r.status === 'live' ? '' : `, but it is ${r.status} now`}`}`;
    out.push('Result of the fixed rules for this person:', ...fit.map(line));
    if (st.schemeId || ['docs', 'approve', 'mismatch', 'post'].includes(st.step)) {
      const { photos, carry } = docsFor(st); out.push(`They chose: ${en(chosenScheme(st)?.name || 'an ordinary bank loan')}`, `Photos they add on Saathi's page: ${photos.map(d => en(DOC_LABEL[d])).join(', ')}`, `Originals they carry when applying (not added in Saathi): ${carry.map(en).join(', ')}`);
    }
    if (!st.schemeId || AFFORD.has(st.schemeId)) { const a = analyzed(st); if (a.amount) out.push(`Loan in their file: ${fmt(a.amount)} for ${a.tenure} months, instalment about ${fmt(a.emi)} a month (Saathi's estimate)`); }
  } else out.push('They have not finished the questions, so Saathi has not checked which schemes fit them yet.');
  out.push(st.approvedAt ? 'Their file is ready and they have a QR.' : 'Their file is not finished yet.');
  for (const a of (await statusFor(st.key, st.phone)).filter(a => st.approvedAt || a.stageData?.bank).slice(0, 3)) out.push(`Application for ${a.scheme?.name || 'a loan'}: ${en(STAGE_WORD[a.stage])}${a.stageData?.bank ? `, at ${a.stageData.bank}` : ''}`, ...(a.loan ? loanLines({ lang: 'en' }, a.loan).slice(1).map(x => x.replace(/\*/g, '')) : []));
  return out;
}
/** Asks the AI, and remembers the last two answers so that a follow-up question makes sense. */
async function askAI(st, text, name, ctx) {
  const r = await (ctx.ask || ask)({ question: text, lang: st.lang, name, who: st.key, list: listOf(st), topics: await loadTopics(), about: await aboutThem(st), before: st.asked, until: ctx.until });
  if (r?.kind === 'answer') st.asked = [...(st.asked || []), { q: withoutPersonal(text, name), a: r.reply, ...(r.topic ? { topic: r.topic } : {}) }].slice(-2);
  return r;
}
const answerText = async (st, r) => (r.kind === 'answer' ? r.reply : [...(r.topic === 'business' ? [tr(st, T.askUnknown), tr(st, T.askWhere)] : [tr(st, T.notKnown)]), await saathiLine(st)].filter(Boolean).join('\n\n'));
const canAsk = ctx => CAN_ANSWER || !!ctx.ask;
const wantAsk = st => { st.step = 'want'; return [msg.buttons(tr(st, T.want), [{ id: 'want:loan', title: tr(st, T.wantLoan) }, { id: 'want:ask', title: tr(st, T.wantAsk) }])]; };
/** They agreed. Someone whose first message already said "loan", or who is starting the next one, is not asked what they need. */
const afterConsent = (st, ctx) => (!canAsk(ctx) || st.forLoan || st.hint?.amount || st.hint?.activity ? nextQ(st) : wantAsk(st));
/** Questions about their business, on top of whatever step the loan is at. Nothing typed here goes into the chat the village sees. */
const openAsk = st => { park(st, 'ask'); return [withLoan(st, tr(st, T.askIntro))]; };
const withLoan = (st, text) => msg.buttons(text, [{ id: 'ask:loan', title: tr(st, st.back === 'want' ? T.wantLoan : T.toLoan) }]);
async function askReply(st, text, ctx) {
  const name = st.profile.name || (nameIn(text) !== text ? nameIn(text) : ''), r = await askAI(st, text, name, ctx);
  if (!r) return [withLoan(st, `${tr(st, T.askBusy)}\n\n${tr(st, T.askWhere)}`)];
  return [withLoan(st, r.kind === 'not_question' ? tr(st, T.askMore) : await answerText(st, r))];
}
/** Their question, answered by the AI from Saathi's own data, then the step they were on. null: the fixed replies take over. */
async function aiReply(st, text, base, ctx, asked = false) {
  if (NO_AI.includes(st.step) || !(asked || maybeQuestion(st, text)) || (st.step === 'post' && ['rejected', 'another', 'thanks'].includes(afterQr(text)))) return null;
  const name = st.profile.name || (nameIn(text) !== text ? nameIn(text) : '');   // "my name is Ravi, what is this?"
  const mine = aboutBusiness(text); if (mine) ctx.private = true;   // also when the AI cannot be asked
  const r = await askAI(st, text, name, ctx);
  if (r?.topic === 'business') ctx.private = true;
  if (!r && mine && isQuestion(text)) return [msg.text(`${tr(st, T.askBusy)}\n\n${tr(st, T.askWhere)}`), ...(st.step === 'post' ? [] : reprompt(st, base).slice(-1))];
  if (!r || r.kind === 'not_question') return null;
  if (st.step === 'post' && r.kind === 'unknown' && r.topic !== 'business' && afterQr(text)) return null;   // the fixed reply about dates or documents is better
  const say = msg.text(await answerText(st, r));
  if (st.step === 'post') return [say];
  const again = reprompt(st, base);
  return [say, ...(st.step.startsWith('q:') || st.step === 'confirm' ? again : again.slice(-1))];   // only the last part: not the whole scheme list or document list again
}
/* ---------- replies in their own words ---------- */
const READ_AT = /^(q:|(want|confirm|summary|pickchange|pick|afford|docs|mismatch|approve)$)/;
/** These need the person's own clear yes, or remove something: the AI never chooses them for anyone. */
const OWN_YES = /^(app:yes|del:|bk:|con:|res:|qr:)/;
/** Every question with its options, as the AI sees them: the same for everyone. */
const ALL_QUESTIONS = Q.map(q => `${q.key}: ${q.ask.en}${q.askNew ? ` (if starting new: ${q.askNew.en})` : ''} [${typeof q.options === 'function' ? 'the options are given with the message, if it has any' : q.options ? q.options.map(o => `${o.id} = ${o.label.en}`).join('; ') + (q.freeText ? '; or the business in words' : '') : { amount: 'an amount in rupees', number: 'a number', text: 'text' }[q.type]}]`).join('\n');
/** A reply the fixed rules read safely, so it is answered at once and goes to no AI. */
function plainAnswer(st, q, text) {
  const words = text.split(/\s+/).length;
  if (!st.step.startsWith('q:')) return words <= 2 && (PLAIN_REPLY.test(text) || (q?.type === 'amount' && parseAmount(text) >= LEAST[q.key]));
  if (q.type === 'amount') return parseAmount(text) >= LEAST[q.key] && !notMonthly(text) && /^(₹|rs\.?)?\s*[\d,.]+\s*[\p{L}\p{M}]*$/iu.test(E.latinDigits(wordsToDigits(text)).trim());
  if (q.type === 'number') return numberOnly(text) >= q.min && numberOnly(text) <= q.max;
  if (q.type !== 'text') return !!pickOption(q, text, st);
  if (['name', 'villageName'].includes(q.key)) return /^[\p{L}\p{M}\s.\u200c\u200d]+$/u.test(text) && words <= (q.key === 'name' ? 5 : 3) && text.length >= 2 && nameIn(text) === text && !ABOUT_LOANS.test(text) && numberOnly(text) === null && !firstMessage(text, () => 0).activity;
  return false;
}
/** Works out what they meant, and does it. null: the fixed rules take over. */
async function readReply(st, text, base, ctx) {
  const step = st.step, q = QK[step.startsWith('q:') ? step.slice(2) : step === 'confirm' ? st.pending?.key : ''] || null;
  if (!st.aiRead || !(CAN_READ || ctx.read) || !READ_AT.test(step)) return null;
  const titles = Object.entries(st.lastTitles || {}).filter(([id]) => !OWN_YES.test(id)), typed = titles.find(([, t]) => t.toLowerCase() === text.toLowerCase());
  if (typed && !q) return handle(st, { kind: 'choice', id: typed[0], text }, ctx);   // the words on a button
  if (step === 'want' ? isQuestion(text) || aboutBusiness(text) : plainAnswer(st, q, text)) return null;

  const p = st.profile, here = q && !st.editing ? Q.indexOf(q) : step === 'want' ? -1 : Q.length, asked = x => !x.when || x.when(p, st);
  const answered = Q.slice(0, Math.max(here, 0)).filter(asked).map(x => x.key), name = p.name || (nameIn(text) !== text ? nameIn(text) : '');
  const now = [q ? `The present question: ${q.key}` : `Where they are: ${{ want: 'choosing what they need', summary: 'checking whether their answers are right', approve: 'reading the finished application before approving it' }[step] || step}`,
    ...(step === 'confirm' ? [`Saathi just read back "${whatOf({ ...st, lang: 'en' }, q, st.pending.value)}" and asked if it is right`] : []),
    ...(q && typeof q.options === 'function' && optionsOf(q, st).length ? [`Its options: ${optionsOf(q, st).map(o => o.id).join('; ')}`] : []),
    ...(titles.length && !step.startsWith('q:') ? [`Buttons on screen (id = words): ${titles.map(([id, t]) => `${id} = ${t}`).join('; ')}`] : []),
    `Already answered, in order: ${answered.join(', ') || 'nothing yet'}`, ...(p.isNewVenture == null ? [] : [`Business: ${p.isNewVenture ? 'starting new' : 'running now'}`])];
  const r = await (ctx.read || read)({ text, lang: st.lang, name, who: st.key, questions: ALL_QUESTIONS, now, until: ctx.until });
  if (!r) return null;
  if (r.kind === 'question') {
    if (step === 'want') return null;   // answered there
    return { state: st, out: await aiReply(st, text, base, ctx, true) || [msg.text(tr(st, T.whyAsk)), ...reprompt(st, base).slice(-1)] };
  }
  const got = {}, later = {}, fix = {}; let redo = null, mine;
  if (r.kind !== 'unclear') for (const { key, value } of r.answers) {
    const x = QK[key]; if (!x || key in got || (st.placed && PLACE.includes(key))) continue;
    got[key] = true;
    const v = clean(x, value, st);
    if (x === q) mine = v;
    else if (answered.includes(key)) {
      if (!q && !CHANGEABLE.includes(key)) continue;
      if (v !== undefined && x.type !== 'amount' && !FOLLOW[key] && !PLACE.includes(key)) fix[key] = v;
      else redo ??= { key, v };   // read back, or asked again
    } else if (Q.indexOf(x) > here && String(value).trim() && !['x', 'other'].includes(value)) later[key] = value;
  }
  if (Object.keys(later).length) { st.hint = { ...st.hint, ...later }; st.said = true; }   // each is confirmed when its question comes
  if ((q?.key === 'age' ? mine : fix.age) < 18) return { state: st, out: [msg.text(tr(st, T.under18))] };
  const done = [], ack = () => (done.length ? [msg.text(fill(tr(st, T.gotIt), { what: done.join(', ') }))] : []);
  for (const [k, v] of Object.entries(fix)) { await setAnswer(st, QK[k], v); done.push(whatOf(st, QK[k], v)); }
  if (redo) {
    if (q) { if (mine !== undefined) st.hint = { ...st.hint, [q.key]: mine }; st.pending = null; st.redo = { key: redo.key, at: q.key }; } else st.editing = redo.key;
    if (redo.v !== undefined) { st.hint = { ...st.hint, [redo.key]: redo.v }; st.said = true; }
    return { state: st, out: [...ack(), ...askQ(st, QK[redo.key])] };
  }
  if (mine !== undefined) {
    if (q.type === 'amount') { st.pending = { key: q.key, value: mine }; st.step = 'confirm'; return { state: st, out: [...ack(), ...confirmAsk(st)] }; }
    st.pending = null; await setAnswer(st, q, mine); done.push(whatOf(st, q, mine));
    return { state: st, out: [...ack(), ...nextQ(st, q.key)] };
  }
  if (r.kind === 'choice' && titles.some(([id]) => id === r.choice)) return r.choice === 'want:ask' ? null : handle(st, { kind: 'choice', id: r.choice, text }, ctx);
  if (step === 'want' && Object.keys(later).length) return { state: st, out: nextQ(st) };   // they told about their business or a loan: go on with it
  if (done.length) return { state: st, out: [...ack(), ...(q ? reprompt(st, base) : summary(st))] };
  if (Object.keys(later).length) return { state: st, out: reprompt(st, base) };
  if (step === 'want') return null;
  const n = q ? optionsOf(q, st).length : 0;
  const again = r.reply || (n && numberOnly(text) !== null ? fill(tr(st, T.tapRange), { n }) : q?.type === 'amount' ? tr(st, T.numberPlease) : q && !n ? '' : tr(st, T.tap));
  return { state: st, out: [...(again ? [msg.text(again)] : []), ...(q ? reprompt(st, base) : reprompt(st, base).slice(-1))] };
}
/** The QR is made and they write something that is not a command. */
async function afterQrReply(st, text) {
  const about = afterQr(text), say = (...parts) => [msg.text(parts.filter(Boolean).join('\n\n'))];
  if (about === 'rejected') return say(tr(st, T.ltRejected), await saathiLine(st));
  if (about === 'when') return say(tr(st, T.ltWhen), await statusText(st), await saathiLine(st));
  if (about === 'thanks') return say(tr(st, T.ltThanks));
  if (about === 'documents') { const { photos, carry } = docsFor(st); return say(`${tr(st, T.bringHead)}\n${[...photos.map(d => DOC_LABEL[d]), ...carry].map(x => `• ${tr(st, x)}`).join('\n')}`); }
  if (about === 'another') { park(st, 'resume'); return [msg.buttons(tr(st, T.ltAnother), [{ id: 'res:new', title: tr(st, T.restart) }, { id: 'res:cont', title: tr(st, T.noKeep) }])]; }
  return say(tr(st, T.ltUnsure), await saathiLine(st), tr(st, T.menu));
}

const LANGS = [{ id: 'lang:kn', title: 'ಕನ್ನಡ' }, { id: 'lang:hi', title: 'हिन्दी' }, { id: 'lang:en', title: 'English' }, { id: 'lang:te', title: 'తెలుగు' }];
/** Four languages do not fit in WhatsApp's three buttons, so they are a list. */
const askLang = () => [msg.list(T.greet, 'ಭಾಷೆ भाषा భాష Lang', LANGS)];
const askCode = st => [msg.buttons(tr(st, T.codeAsk), [{ id: 'code:no', title: tr(st, T.noCode) }])];
/** The trust message and the consent question. */
const toConsent = (st, base) => { st.step = 'consent'; return [msg.text(tr(st, T.trust)), msg.buttons(fill(tr(st, T.consent), { url: base }), [{ id: 'con:yes', title: tr(st, T.start) }, { id: 'con:no', title: tr(st, T.notNow) }])]; };
/** "village KOD123" (or just the code) before the file is ready: the applicant appears in the village dashboard at once and
 *  the same conversation carries on. channel.saveState keeps the dashboard record up to date after every message. */
async function joinEarly(st, code, typed, base) {
  const v = await villageByCode(code);
  if (!v) return st.step === 'code' ? [msg.text(tr(st, T.joinBad)), ...askCode(st)] : typed ? [msg.text(tr(st, T.joinBad))] : null;
  const same = st.village?.id === v.id;
  if (/^(new|lang|code|consent|want|q:|confirm|summary|pickchange)/.test(st.step === 'ask' ? st.back : st.step)) placeFrom(st, v);   // later, the schemes are already checked for the answers given
  if (!same) { st.village = { id: v.id, name: v.name }; st.appId = null; audit(st, `Joined the village ${v.name} (code ${v.code}); the village Saathi can see the chat and documents`); }
  const warn = v.sample ? '\n\n' + tr(st, T.openDemo) : '';
  if (['new', 'lang'].includes(st.step)) { st.step = 'lang'; return [msg.text(fill(T.joinNew, { village: v.name }) + warn), ...askLang()]; }
  if (st.step === 'code') return [msg.text(fill(tr(st, T.joinNow), { village: v.name }) + warn), ...toConsent(st, base)];
  if (same) return [msg.text(fill(tr(st, T.joinAlready), { village: v.name }))];
  if (PLACE.includes(st.step.slice(2))) return [msg.text(fill(tr(st, T.joinNow), { village: v.name }) + warn), ...nextQ(st, 'area')];   // the question on screen is answered
  return [msg.text(fill(tr(st, T.joinNow), { village: v.name }) + warn), ...(/^(q:|consent$|want$|summary$|docs$|approve$)/.test(st.step) ? reprompt(st, base) : [])];
}

/** What the village dashboard shows about the applicant, from the conversation so far. */
export function liveDetails(st) {
  const p = st.profile, en = (k, id) => QK[k].options.find(o => o.id === String(id))?.label.en || null, yn = v => (v == null ? null : v ? 'Yes' : 'No');
  const rows = list => list.filter(([, v]) => v != null && v !== '').map(([l, v]) => [l, String(v)]);
  const a = st.cash ? E.analyze(p, st.cash) : null, sized = !st.schemeId || AFFORD.has(st.schemeId), sch = chosenScheme(st);
  const now = st.back && OVER.includes(st.step) ? st.back : st.step;
  const qs = Q.filter(q => !q.when || q.when(p, st)), qi = qs.findIndex(q => now === 'q:' + q.key || (now === 'confirm' && q.key === st.pending?.key));
  const done = { summary: 'Checking answers', pickchange: 'Changing an answer', pick: 'Choosing a scheme', afford: 'Choosing the amount', docs: 'Adding documents', mismatch: 'Checking names', approve: 'Reading the application', post: 'Approved' };
  const at = done[now];
  return {
    step: qi >= 0 ? `Question ${qi + 1} of ${qs.length}` : at || 'Just joined', lang: st.lang,
    person: rows([['Name', p.name], ['Age', p.age], ['Gender', p.gender === 'F' ? 'Female' : p.gender === 'M' ? 'Male' : null], ['Category', p.socialCategory], ['District', p.place], ['State', p.state && STATE_NAME[p.state].en], ['SHG member', yn(p.shgMember)], ['Family income', p.familyIncome && en('familyIncome', p.familyIncome)]]),
    business: rows([['Business', p.activity], ['Sector', SECTOR[p.sector]], ['Stage', p.isNewVenture == null ? null : p.isNewVenture ? 'Starting new' : 'Running'], ['Running for', p.yearsInBusiness != null ? en('years', p.yearsInBusiness) : null], ['Monthly income', p.monthlyIncome && fmt(p.monthlyIncome)], ['Monthly spending', p.monthlyExpenses && fmt(p.monthlyExpenses)], ['Loan overdue', p.loanOverdue === undefined ? null : p.loanOverdue == null ? 'Not sure' : yn(p.loanOverdue)], ['Customers pay', p.paymentMode && en('pay', p.paymentMode)], ['Bank account', p.bankAccountMonths != null ? en('bank', p.bankAccountMonths) : null], ['Current loan', (p.existingLoans || []).length ? `${en('loans', p.existingLoans[0].source) || 'Yes'}, ${fmt(p.existingLoans[0].emi)} a month` : null]]),
    loan: rows([['Asked for', (p.projectCost || p.loanAmount) && fmt(p.projectCost || p.loanAmount)], ['Purpose', p.loanPurpose], ['Final amount', a && sized && p.acceptedAmount ? fmt(a.amount) : null], ['Monthly instalment', a && sized ? fmt(a.emi) : null], ['Period', a && sized ? `${a.tenure} months` : null], ['Apply at', sch?.applyAt.en]]),
    amount: a && sized && p.acceptedAmount ? a.amount : p.projectCost || p.loanAmount || null,
    readiness: a ? { score: a.score, band: a.band.label } : null,
    scheme: sch ? { id: sch.id, name: chosenName(st), benefit: sch.benefit(p).en, applyAt: sch.applyAt.en } : null,
    carry: sch ? sch.carry(p).map(x => x.en) : [], need: (st.photoDocs || []).map(id => ({ id, label: DOC_LABEL[id]?.en || id })),
    checked: (st.checked || []).map(c => ({ name: c.name, status: c.status, result: c.result, why: c.why || null })),
    docs: Object.entries(st.docs).filter(([, d]) => d && !d.skipped).map(([id, d]) => ({ id, label: DOC_LABEL[id]?.en || id, name: d.name || null, last4: d.idLast4 || null, vendor: d.vendor || null, amount: d.amount || null, flag: d.flag || null, readName: d.readName || null, typed: !!d.typed, sample: !!d.isSample, at: d.at || null }))
  };
}

/* ---------- main ---------- */
const GREET = /^(hi+|hey|hello|helo|namaste|namaskara|namaskar|start|menu|ನಮಸ್ಕಾರ|ಹಾಯ್|नमस्ते|हाय|हेलो|నమస్కారం|నమస్తే|హాయ్|హలో)[\s!.]*$/i;
/** A reply that is only a number: "2", "2)", "೨", or "two" from a voice note. Anything else is null. */
const numberOnly = text => { const m = E.latinDigits(wordsToDigits(text)).trim().match(/^(\d+)\s*[.)]*$/); return m ? Number(m[1]) : null; };
/** A business, name or place has letters in it: "22" or "👍" is not one, so it is asked again. */
const hasWords = text => /\p{L}/u.test(text) && numberOnly(text) === null;
/** Matches typed text to a button: the option number ("1"), its id, or the start of its label in any language. */
function pickOption(q, text, st) {
  const options = optionsOf(q, st), one = l => (l.length === 1 ? l[0] : null);
  const t = String(text || '').trim().toLowerCase(); if (!t) return null;
  const n = numberOnly(t); if (n !== null) return options[n - 1] || null;   // not on the list: never matched to an id like '9' (months)
  if (typeof q.options === 'function') return options.find(o => o.label.en.toLowerCase() === t) || (t.length >= 3 ? one(options.filter(o => Object.values(o.label).some(l => l.toLowerCase().includes(t)))) : null);   // "Bengaluru" fits three districts: ask again
  return options.find(o => o.id.toLowerCase() === t || Object.values(o.label).some(l => l.toLowerCase() === t || (t.length >= 3 && l.toLowerCase().startsWith(t)))) || null;
}

export async function handle(st, input, ctx = {}) {
  await useSchemes(st, ctx.schemes || await loadSchemes());
  const base = ctx.baseUrl || '';
  const out = [];
  const text = String(input.text || '').trim();
  const id = input.kind === 'choice' ? String(input.id || '') : '';
  const word = text.toLowerCase().replace(/[\s.!?।]+$/, '');   // voice notes come with a full stop: "Help."

  if (input.kind === 'image') return { state: st, out: [msg.text(tr(st, T.photoHere))] };
  // Business questions are theirs alone: channel.js leaves a private turn out of the chat the village Saathi can read.
  if (!id && (st.step === 'ask' || st.step === 'want' || (aboutBusiness(text) && !/^(q:|confirm)/.test(st.step) && (isQuestion(text) || text.split(/\s+/).length > 3)))) ctx.private = true;

  // The village code works at any point, also as the very first message. A bare code counts only if a village has it.
  const vc = !id && text.match(/^(?:(village|ಗ್ರಾಮ|गाँव|gaon|గ్రామం|గ్రామ)\s*)?([A-Za-z]{3}\s?-?\d{3})$/i);
  if (vc) {
    if (st.fileId) { if (vc[1] || await villageByCode(vc[2])) { const said = await joinText(st, vc[2]); return { state: st, out: [msg.text(said), ...(st.village && st.approvedAt && !st.bankOk && fileLive(st) ? askBank(st) : [])] }; } }
    else { const j = await joinEarly(st, vc[2], !!vc[1], base); if (j) return { state: st, out: j }; }
  }

  // May the bank open the full file? The buttons work later too; a typed yes or no only right after the question.
  const bankAsked = st.bankAsked; delete st.bankAsked;
  if (st.approvedAt) {
    if (id === 'bk:yes' || (bankAsked && !id && /^(yes|allow|haan|avunu|ಹೌದು|हाँ|అవును)(?![a-z])/i.test(word))) return { state: st, out: answerBank(st, true) };
    if (id === 'bk:no' || (bankAsked && !id && /^(no|nahi|nahin|beda|vaddu|ಬೇಡ|ಇಲ್ಲ|नहीं|नही|వద్దు|లేదు)(?![a-z])/i.test(word))) return { state: st, out: answerBank(st, false) };
    if (!id && st.step === 'post' && ['bank', 'ಬ್ಯಾಂಕ್', 'बैंक', 'బ్యాంక్', 'బ్యాంకు'].includes(word)) return { state: st, out: askBank(st) };
  }

  // Where their loan stands, asked in any words. Also in a chat that was forgotten after 30 days: the application is still kept.
  const statusWord = ['status', 'ಸ್ಥಿತಿ', 'स्थिति', 'స్థితి'].includes(word), early = ['new', 'lang'].includes(st.step);
  if (!id && ((early && statusWord) || (asksLoan(text) && (!/^(q:|confirm)/.test(st.step) || isQuestion(text))))) {
    const apps = await statusFor(st.key, st.phone);
    if (apps.length && (statusWord || early || apps.some(a => a.stageData?.bank))) {
      if (st.step === 'new' && apps[0].lang) st.lang = apps[0].lang;
      ctx.private = false; return { state: st, out: [msg.text(await statusText(st, apps)), ...(/^(q:|confirm)/.test(st.step) ? reprompt(st, base) : [])] };   // midway through a new application: answered, then the same question again
    }
  }

  // Commands that work at any time
  if (st.step !== 'new' && st.step !== 'lang') {
    if (word === 'help' || word === 'ಸಹಾಯ' || word === 'मदद' || word === 'సహాయం') return { state: st, out: [msg.text(fill(tr(st, T.help), { url: base }))] };
    if (['delete', 'delete my data', 'ಅಳಿಸಿ', 'मिटाओ', 'తీసేయండి', 'తొలగించండి'].includes(word)) { park(st, 'delete'); return { state: st, out: [msg.buttons(tr(st, T.delAsk), [{ id: 'del:yes', title: tr(st, T.yesDel) }, { id: 'del:no', title: tr(st, T.noKeep) }])] }; }
    if (!id && isStop(text) && st.fileId) { await unpublish(st.key); st.fileId = null; audit(st, 'Owner stopped sharing the QR'); await forgetPdf(st, 'Documents PDF deleted with the QR that held its key'); return { state: st, out: stopText(st) }; }
    if (word === 'qr' && st.approvedAt) {
      if (!qrHasPdf(st)) return { state: st, out: await sendQr(st, base) };
      park(st, 'qrask');
      return { state: st, out: qrAsk(st) };
    }
    if (word === 'details' && st.step === 'post') return { state: st, out: [msg.text(summaryText(st)), msg.text(tr(st, T.menu))] };
    if (statusWord) return { state: st, out: [msg.text(await statusText(st))] };
    if (!id && isStop(text)) {   // no QR to stop: they want the questions to stop
      if (st.step === 'post') return { state: st, out: stopText(st) };
      park(st, 'paused'); return { state: st, out: [msg.text(tr(st, T.paused))] };
    }
    if (st.consentAt && (['ask', 'ಪ್ರಶ್ನೆ', 'सवाल', 'ప్రశ్న'].includes(word) && !id || id === 'want:ask') && canAsk(ctx)) { ctx.private = true; return { state: st, out: openAsk(st) }; }
    if (!id && wantsPerson(text) && !(aboutBusiness(text) && isQuestion(text))) return { state: st, out: [msg.text([await saathiLine(st), fill(tr(st, T.help), { url: base })].filter(Boolean).join('\n\n')), ...(OVER.includes(st.step) ? [] : reprompt(st, base))] };
  }
  if (st.step === 'ask' && (id === 'ask:loan' || (!id && [T.toLoan, T.wantLoan].some(l => Object.values(l).some(x => x.toLowerCase() === word))))) { st.step = st.back; return { state: st, out: st.step === 'want' ? nextQ(st) : reprompt(st, base) }; }
  if (['paused', 'ask'].includes(st.step) && id && !/^(del|qr):/.test(id)) st.step = st.back;   // a button of the question they stopped at: go on from there
  if (id === 'del:yes') { await unpublish(st.key); await dropPdf(st.key); return { state: null, forget: true, out: [msg.text(tr(st, T.deleted))] }; }
  if (st.step === 'qrask' && (id === 'qr:keep' || id === 'qr:new')) {
    st.step = st.back || 'post';
    if (id === 'qr:keep') return { state: st, out: [msg.text(tr(st, T.qrKept))] };
    return { state: st, out: await sendQr(st, base) };
  }
  if (id === 'del:no') { st.step = st.back || 'post'; return { state: st, out: [msg.text(tr(st, T.kept))] }; }

  // Greeting. A button tap is never a greeting (its title can be a greeting word, like the "Start" consent button),
  // and a typed "start" at the consent question means yes.
  const greet = !id && GREET.test(text) && !(st.step === 'consent' && /^start\b/.test(word));
  if (['new', 'lang'].includes(st.step) && !id && !greet) st.hint = { ...st.hint, ...firstMessage(text, parseAmount) };   // kept until its question comes
  if (greet && st.step === 'ask') return { state: st, out: openAsk(st) };
  if (greet && st.step === 'want') return { state: st, out: wantAsk(st) };
  if (st.step === 'ask' && text) return { state: st, out: await askReply(st, text, ctx) };
  if (st.step === 'new' || (greet && ['lang', 'code', 'consent'].includes(st.step))) {
    st.step = 'lang';
    return { state: st, out: askLang() };
  }
  if (greet && st.step === 'post') return { state: st, out: [msg.text(tr(st, T.menu))] };
  if ((greet && st.step !== 'resume') || (st.step === 'paused' && !id)) {   // after "stop", anything they write asks if they want to go on
    park(st, 'resume');
    return { state: st, out: [msg.buttons(tr(st, T.resume), [{ id: 'res:cont', title: tr(st, T.cont) }, { id: 'res:new', title: tr(st, T.restart) }])] };
  }

  if (!id && text) {
    const asks = isQuestion(text); let a = asks ? await aiReply(st, text, base, ctx) : null;
    if (a) return { state: st, out: a };
    const r = await readReply(st, text, base, ctx); if (r) return r;
    a = asks ? null : await aiReply(st, text, base, ctx); if (a) return { state: st, out: a };
  }

  const step = st.step;
  if (step === 'resume') {
    if (id === 'res:new' || word === tr(st, T.restart).toLowerCase()) { await unpublish(st.key); await dropPdf(st.key); const fresh = newState(st.key, st.phone); fresh.lang = st.lang; fresh.step = 'consent'; fresh.forLoan = st.back !== 'want'; if (st.village) { fresh.village = st.village; const v = await getVillage(st.village.id); if (v) placeFrom(fresh, v); fresh.appId = st.approvedAt ? null : st.appId; } return handle(fresh, { kind: 'choice', id: 'lang:' + st.lang }, ctx); }
    st.step = st.back; return { state: st, out: reprompt(st, base) };
  }
  if (step === 'lang') {
    const l = id.startsWith('lang:') ? id.slice(5) : /ಕನ್ನಡ|kannada/i.test(text) ? 'kn' : /हिन्दी|हिंदी|hindi/i.test(text) ? 'hi' : /తెలుగు|telugu/i.test(text) ? 'te' : /english/i.test(text) ? 'en' : null;
    if (!l) return { state: st, out: askLang() };
    st.lang = l;
    if (st.village) return { state: st, out: toConsent(st, base) };
    st.step = 'code'; return { state: st, out: askCode(st) };
  }
  if (step === 'code') {   // a plain code is caught above; here: no code, or a code inside a sentence
    if (id === 'code:no' || /^(no|none|skip|nahi|nahin|illa|ledu|ಇಲ್ಲ|नहीं|नही|లేదు)(?![a-z])/i.test(word)) return { state: st, out: toConsent(st, base) };
    const c = text.match(/(?:^|[^A-Za-z])([A-Za-z]{3}\s?-?\d{3})(?!\d)/);
    return { state: st, out: c ? await joinEarly(st, c[1], true, base) : askCode(st) };
  }
  if (step === 'consent') {
    if (id === 'con:no') return { state: null, out: [msg.text(tr(st, T.later))] };   // they said no: nothing is kept, and they leave the village's list
    if (id === 'con:yes' || /^(yes|ok|start|haan|ha|ಹೌದು|हाँ|అవును|సరే|మొదలు)/i.test(word)) { st.consentAt = istStamp(); st.aiRead = true; audit(st, 'Owner agreed: details used only for this file, kept 30 days'); return { state: st, out: afterConsent(st, ctx) }; }
    return { state: st, out: [msg.buttons(fill(tr(st, T.consent), { url: base }), [{ id: 'con:yes', title: tr(st, T.start) }, { id: 'con:no', title: tr(st, T.notNow) }])] };
  }
  if (step === 'want') {   // a question typed here is answered at once
    if (id === 'want:loan' || [T.wantLoan, T.loan].some(l => Object.values(l).some(x => x.toLowerCase() === word))) return { state: st, out: nextQ(st) };
    if (id || text.split(/\s+/).length < 2) return { state: st, out: wantAsk(st) };
    if (Object.values(T.wantAsk).some(x => x.toLowerCase() === word)) return { state: st, out: openAsk(st) };
    park(st, 'ask'); return { state: st, out: await askReply(st, text, ctx) };
  }
  if (step.startsWith('q:')) {
    const q = QK[step.slice(2)];
    if (q.type === 'buttons' || q.type === 'list') {
      let o = id.startsWith(q.key + ':') ? optionsOf(q, st).find(x => x.id === id.slice(q.key.length + 1)) : pickOption(q, text, st);
      if (!o && !id && isQuestion(text)) return { state: st, out: [msg.text(tr(st, T.whyAsk)), ...askQ(st, q)] };
      if (!o && typeof q.options === 'function' && !optionsOf(q, st).length && text.length >= 2 && hasWords(text)) o = same(text.slice(0, 60));   // another state: the district is typed
      if (!o && q.freeText && text.length >= 2 && hasWords(text)) { q.freeText(st.profile, text, st); return { state: st, out: nextQ(st, q.key) }; }
      if (!o) {
        const n = optionsOf(q, st).length;
        if (!n) return { state: st, out: askQ(st, q) };   // nothing to pick from: the answer is typed
        return { state: st, out: [msg.text(numberOnly(text) === null ? tr(st, T.tap) : fill(tr(st, T.tapRange), { n })), ...askQ(st, q)] };
      }
      await setAnswer(st, q, o.id);
      return { state: st, out: nextQ(st, q.key) };
    }
    if (q.type === 'amount') {
      return { state: st, out: heardAmount(st, q, text) };
    }
    if (q.type === 'number') {
      const v = parseInt(E.latinDigits(wordsToDigits(text)), 10);
      if (!v && isQuestion(text)) return { state: st, out: [msg.text(tr(st, T.whyAsk)), ...askQ(st, q)] };
      if (!v || v < q.min || v > q.max) return { state: st, out: [msg.text(tr(st, q.ask))] };
      if (q.key === 'age' && v < 18) return { state: st, out: [msg.text(tr(st, T.under18))] };   // no file for a child: only a corrected age goes on
      q.set(st.profile, v, st);
      return { state: st, out: nextQ(st, q.key) };
    }
    if (text.length < 2 || !hasWords(text)) return { state: st, out: [msg.text(tr(st, q.ask))] };
    if (isQuestion(text)) return { state: st, out: [msg.text(tr(st, T.whyAsk)), ...askQ(st, q)] };
    q.set(st.profile, text.slice(0, 120), st);
    return { state: st, out: nextQ(st, q.key) };
  }
  if (step === 'confirm') {
    const q = QK[st.pending?.key];
    if (id === 'amt:yes' || /^(yes|ok|haan|avunu|ಹೌದು|हाँ|అవును|సరే)/i.test(word)) { await setAnswer(st, q, st.pending.value); if (q.type === 'amount') audit(st, `${q.key === 'income' ? 'Monthly income' : q.key === 'expenses' ? 'Monthly spending' : q.key === 'amount' ? 'Amount' : 'Monthly instalment'} confirmed after read-back: ${fmt(st.pending.value)}`); st.pending = null; return { state: st, out: nextQ(st, q.key) }; }
    if (!id && q.type !== 'amount' && pickOption(q, text, st)) { st.pending = null; st.step = 'q:' + q.key; return handle(st, input, ctx); }   // the right trade typed instead
    if (!id && q.type === 'amount' && parseAmount(text)) {   // the right amount typed instead of "Change"
      st.pending = null; st.step = 'q:' + q.key;
      return { state: st, out: heardAmount(st, q, text) };
    }
    st.pending = null; return { state: st, out: askQ(st, q) };
  }
  if (step === 'summary') {
    if (id === 'sum:ok' || /^(yes|ok|correct|ಹೌದು|हाँ|అవును|సరే)/i.test(word)) { audit(st, 'Owner confirmed the details'); return { state: st, out: results(st, base) }; }
    if (id === 'sum:change' || /change|ಬದಲ|बदल|మార్చ/i.test(word)) { st.step = 'pickchange'; return { state: st, out: [changeList(st)] }; }
    return { state: st, out: summary(st) };
  }
  if (step === 'pickchange') {
    const k = id.startsWith('chg:') ? id.slice(4) : null;
    if (!k || !QK[k]) return { state: st, out: [msg.text(tr(st, T.tap))] };
    st.editing = k; return { state: st, out: askQ(st, QK[k]) };
  }
  if (step === 'afford') {
    const a = analysis(st);
    if (id === 'aff:change') { st.editing = 'amount'; return { state: st, out: askQ(st, QK.amount) }; }
    if (id === 'aff:safe' && st.safeAmount > 0) { st.profile.acceptedAmount = st.safeAmount; audit(st, `Owner chose the safer amount ${fmt(st.safeAmount)} (asked for ${fmt(a.request)})`); out.push(msg.text(tr(st, T.goodChoice))); }
    else if (id === 'aff:keep') { st.profile.acceptedAmount = a.request; st.keptRisk = true; audit(st, `Owner kept ${fmt(a.request)} after the affordability warning`); out.push(msg.text(tr(st, T.yourChoice))); }
    else return { state: st, out: [msg.text(tr(st, T.tap))] };
    return { state: st, out: out.concat(docsStep(st, base)) };
  }
  if (step === 'pick') {
    const r = id.startsWith('pick:') ? chooseScheme(st, id.slice(5), base) : null;
    if (!r && id.startsWith('pick:')) return { state: st, out: [msg.text(tr(st, T.pickGone)), ...results(st, base)] };   // closed since the list was sent
    return { state: st, out: r || [msg.text(tr(st, T.tap)), ...results(st, base).slice(-1)] };
  }
  if (step === 'docs') {
    if (id === 'docs:skip') return { state: st, out: docsDone(st, { skipped: true }) };
    if (id === 'docs:done' || /done|finished|ಮುಗಿ|हो गया|అయింది|అయ్యింది|పూర్తి/i.test(word)) return { state: st, out: docsDone(st) };
    return { state: st, out: docsStep(st, base) };
  }
  if (step === 'mismatch') {
    if (id === 'mm:docs') {
      for (const c of st.clash || []) delete st.docs[c.id || c]; st.clash = null; audit(st, 'Owner will use their own documents');
      await forgetPdf(st, "Documents PDF deleted: it had another person's document"); return { state: st, out: docsStep(st, base) };
    }
    if (id === 'mm:name') { st.editing = 'name'; st.afterEdit = 'docs'; return { state: st, out: askQ(st, QK.name) }; }
    return { state: st, out: docsDone(st) }; // anything else: check again and repeat the question
  }
  if (step === 'approve') {
    if (id === 'app:yes' || /^(yes|approve|ಹೌದು|ಒಪ್ಪು|हाँ|मंज़ूर|అవును|ఆమోద)/i.test(word)) {
      st.approvedAt = istStamp(); st.approvedIso = new Date().toISOString(); audit(st, 'Owner heard the full application read back and approved it');
      st.step = 'post'; return { state: st, out: [...await sendQr(st, base), ...(st.village ? askBank(st) : [])] };
    }
    if (id === 'app:change' || /change|ಬದಲ|बदल|మార్చ/i.test(word)) { st.step = 'pickchange'; return { state: st, out: [changeList(st)] }; }
    return { state: st, out: readback(st) };
  }
  if (step === 'qrask') { // typed instead of tapped: "1", "2" or the start of a button's title
    const pick = [['qr:keep', T.keepQr], ['qr:new', T.newQr]].find(([, l], i) => word === String(i + 1) || (word.length >= 3 && Object.values(l).some(x => x.toLowerCase().startsWith(word))));
    return pick ? handle(st, { kind: 'choice', id: pick[0] }, ctx) : { state: st, out: qrAsk(st) };
  }
  if (step === 'post') return { state: st, out: id ? [msg.text(tr(st, T.menu))] : await afterQrReply(st, text) };
  return { state: st, out: reprompt(st, base) };
}
/** Repeats the current question (after "continue"). */
function reprompt(st, base) {
  const s = st.step;
  if (s.startsWith('q:')) return askQ(st, QK[s.slice(2)]);
  if (s === 'confirm' && st.pending) return confirmAsk(st);
  if (s === 'summary' || s === 'pickchange') return summary(st);
  if (s === 'pick') return results(st, base);
  if (s === 'afford') return afterPick(st, base);
  if (s === 'docs') return docsStep(st, base);
  if (s === 'mismatch') return docsDone(st);
  if (s === 'approve') return readback(st);
  if (s === 'qrask') return qrAsk(st);
  if (s === 'code') return askCode(st);
  if (s === 'want') return wantAsk(st);
  if (s === 'consent') return [msg.buttons(fill(tr(st, T.consent), { url: base }), [{ id: 'con:yes', title: tr(st, T.start) }, { id: 'con:no', title: tr(st, T.notNow) }])];
  return [msg.text(tr(st, T.menu))];
}
/** Short notices sent outside a conversation turn (file opened, wrong PINs). */
export function notice(st, type) { return [msg.text(tr(st, type === 'locked' ? T.locked : T.opened))]; }
export const VOICE_FAIL = st => [msg.text(tr(st, T.voiceFail))];
