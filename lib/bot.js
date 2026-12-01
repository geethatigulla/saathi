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
  greet: 'ನಮಸ್ಕಾರ! ನಾನು ಸಾಥಿ. ಸಾಲ ಮತ್ತು ಸರ್ಕಾರಿ ಯೋಜನೆಗೆ ತಯಾರಾಗಲು ಸಹಾಯ ಮಾಡುತ್ತೇನೆ.\nनमस्ते! मैं साथी हूँ। लोन और सरकारी योजनाओं की तैयारी में मदद करता हूँ।\nNamaskara! I am Saathi. I help small businesses get ready for loans and government schemes.\n\nಭಾಷೆ ಆರಿಸಿ · भाषा चुनें · Choose a language',
  trust: L('First, a few things. I am Saathi, an AI helper. I am not the government and not a bank. Saathi is free. I will never ask for money, an OTP or a PIN; if anyone does, it is a fraud. I cannot promise a loan; the bank decides. Type *help* any time to reach a person or make a complaint.',
    'ಮೊದಲು ಕೆಲವು ಮಾತು. ನಾನು ಸಾಥಿ, ಒಂದು AI ಸಹಾಯಕ. ನಾನು ಸರ್ಕಾರ ಅಲ್ಲ, ಬ್ಯಾಂಕ್ ಅಲ್ಲ. ಸಾಥಿ ಉಚಿತ. ನಾನು ಎಂದಿಗೂ ಹಣ, OTP ಅಥವಾ PIN ಕೇಳುವುದಿಲ್ಲ; ಯಾರಾದರೂ ಕೇಳಿದರೆ ಅದು ಮೋಸ. ನಾನು ಸಾಲದ ಭರವಸೆ ಕೊಡಲು ಆಗಲ್ಲ, ಬ್ಯಾಂಕ್ ನಿರ್ಧರಿಸುತ್ತೆ. ಒಬ್ಬ ವ್ಯಕ್ತಿಯ ಜೊತೆ ಮಾತಾಡಲು ಅಥವಾ ದೂರು ಕೊಡಲು ಯಾವಾಗ ಬೇಕಾದರೂ *help* ಎಂದು ಟೈಪ್ ಮಾಡಿ.',
    'पहले कुछ बातें। मैं साथी हूँ, एक AI सहायक। मैं सरकार नहीं हूँ, बैंक नहीं हूँ। साथी मुफ़्त है। मैं कभी पैसे, OTP या PIN नहीं माँगूँगा; अगर कोई माँगे तो वह धोखा है। मैं लोन का वादा नहीं कर सकता, फ़ैसला बैंक करता है। किसी इंसान से बात करने या शिकायत के लिए कभी भी *help* लिखिए।'),
  consent: L('To find your schemes I will ask about your business, income and loan, and later read photos of your documents. I keep these details for 30 days, only for your file. Type *delete* any time to remove everything. Privacy: {url}/privacy.html\n\nShall we start?',
    'ನಿಮ್ಮ ಯೋಜನೆ ಹುಡುಕಲು ನಿಮ್ಮ ವ್ಯಾಪಾರ, ಆದಾಯ, ಸಾಲದ ಬಗ್ಗೆ ಕೇಳುತ್ತೇನೆ, ನಂತರ ದಾಖಲೆಗಳ ಫೋಟೋ ಓದುತ್ತೇನೆ. ಈ ಮಾಹಿತಿಯನ್ನು ನಿಮ್ಮ ಫೈಲ್‌ಗಾಗಿ ಮಾತ್ರ 30 ದಿನ ಇಡುತ್ತೇನೆ. ಎಲ್ಲವನ್ನೂ ಅಳಿಸಲು ಯಾವಾಗ ಬೇಕಾದರೂ *delete* ಎಂದು ಟೈಪ್ ಮಾಡಿ. ಗೌಪ್ಯತೆ: {url}/privacy.html\n\nಶುರು ಮಾಡೋಣವಾ?',
    'आपकी योजनाएँ ढूँढने के लिए मैं आपके कारोबार, आमदनी और लोन के बारे में पूछूँगा, फिर दस्तावेज़ों की फ़ोटो पढ़ूँगा। यह जानकारी सिर्फ़ आपकी फ़ाइल के लिए 30 दिन रखता हूँ। सब कुछ मिटाने के लिए कभी भी *delete* लिखिए। प्राइवेसी: {url}/privacy.html\n\nशुरू करें?'),
  start: L('Yes, start', 'ಹೌದು, ಶುರು', 'हाँ, शुरू करें'),
  notNow: L('Not now', 'ಈಗ ಬೇಡ', 'अभी नहीं'),
  later: L('Okay. Send *hi* whenever you are ready.', 'ಸರಿ. ಸಿದ್ಧವಾದಾಗ *hi* ಎಂದು ಕಳಿಸಿ.', 'ठीक है। जब तैयार हों, *hi* भेजिए।'),
  tap: L('Please tap one of the options.', 'ದಯವಿಟ್ಟು ಒಂದು ಆಯ್ಕೆ ಒತ್ತಿ.', 'कृपया कोई एक विकल्प दबाइए।'),
  choose: L('Choose', 'ಆರಿಸಿ', 'चुनें'),
  numberPlease: L('Please write the amount in numbers, for example 35000 or 35 thousand.', 'ದಯವಿಟ್ಟು ಮೊತ್ತವನ್ನು ಅಂಕಿಯಲ್ಲಿ ಬರೆಯಿರಿ, ಉದಾಹರಣೆಗೆ 35000 ಅಥವಾ 35 ಸಾವಿರ.', 'कृपया रकम अंकों में लिखिए, जैसे 35000 या 35 हज़ार।'),
  heard: L('I heard *{amt}* ({words}). Is that right?', 'ನಾನು ಕೇಳಿದ್ದು *{amt}* ({words}). ಸರಿಯಾ?', 'मैंने सुना *{amt}* ({words})। क्या यह सही है?'),
  yesRight: L('Yes, right', 'ಹೌದು, ಸರಿ', 'हाँ, सही'), noChange: L('No, change', 'ಇಲ್ಲ, ಬದಲಿಸಿ', 'नहीं, बदलें'),
  resume: L('Welcome back! Continue where you stopped, or start again?', 'ಮತ್ತೆ ಸ್ವಾಗತ! ನಿಲ್ಲಿಸಿದಲ್ಲಿಂದ ಮುಂದುವರಿಯಲೇ, ಅಥವಾ ಮತ್ತೆ ಶುರು ಮಾಡಲೇ?', 'फिर से स्वागत है! जहाँ रुके थे वहीं से चलें, या फिर से शुरू करें?'),
  cont: L('Continue', 'ಮುಂದುವರಿಸಿ', 'आगे चलें'), restart: L('Start again', 'ಮತ್ತೆ ಶುರು', 'फिर से शुरू'),
  summary: L('Here is what I have. Is it right?', 'ನನ್ನ ಬಳಿ ಇರುವ ಮಾಹಿತಿ ಇದು. ಸರಿಯಾ?', 'मेरे पास यह जानकारी है। क्या यह सही है?'),
  correct: L('Yes, correct', 'ಹೌದು, ಸರಿ', 'हाँ, सही है'), change: L('Change something', 'ಬದಲಾಯಿಸಬೇಕು', 'कुछ बदलना है'),
  whichChange: L('What do you want to change?', 'ಏನು ಬದಲಾಯಿಸಬೇಕು?', 'क्या बदलना है?'),
  schemesHead: L('*Schemes for you* (checked by fixed rules; the bank decides):', '*ನಿಮಗೆ ಯೋಜನೆಗಳು* (ನಿಗದಿತ ನಿಯಮಗಳಿಂದ ಪರಿಶೀಲನೆ; ಬ್ಯಾಂಕ್ ನಿರ್ಧರಿಸುತ್ತೆ):', '*आपके लिए योजनाएँ* (तय नियमों से जाँचा गया; फ़ैसला बैंक करता है):'),
  mayBe: L('you may be eligible', 'ನೀವು ಅರ್ಹರಾಗಿರಬಹುದು', 'आप पात्र हो सकते हैं'),
  confirmOne: L('one detail to confirm with the bank', 'ಬ್ಯಾಂಕ್ ಜೊತೆ ಒಂದು ವಿಷಯ ಖಚಿತಪಡಿಸಬೇಕು', 'एक बात बैंक से पक्की करनी है'),
  notThis: L('not this time', 'ಈ ಬಾರಿ ಇಲ್ಲ', 'इस बार नहीं'),
  rules: L('Official rules', 'ಅಧಿಕೃತ ನಿಯಮಗಳು', 'आधिकारिक नियम'),
  estimate: L('_These numbers are an estimate from what you told me. The bank will check your real bank statement._', '_ಈ ಅಂಕಿಗಳು ನೀವು ಹೇಳಿದ್ದರಿಂದ ಮಾಡಿದ ಅಂದಾಜು. ನಿಮ್ಮ ನಿಜವಾದ ಬ್ಯಾಂಕ್ ಸ್ಟೇಟ್‌ಮೆಂಟ್ ಅನ್ನು ಬ್ಯಾಂಕ್ ನೋಡುತ್ತೆ._', '_ये आँकड़े आपकी बताई बातों से अंदाज़ा हैं। असली बैंक स्टेटमेंट बैंक देखेगा।_'),
  affordOk: L('Good news: a loan of *{amt}* with an instalment of about *{emi}* a month fits even your slowest month ({month}).', 'ಒಳ್ಳೆ ಸುದ್ದಿ: *{amt}* ಸಾಲ, ತಿಂಗಳಿಗೆ ಸುಮಾರು *{emi}* ಕಂತು, ನಿಮ್ಮ ಕಡಿಮೆ ಸಂಪಾದನೆಯ ತಿಂಗಳಲ್ಲೂ ({month}) ಕಟ್ಟಬಹುದು.', 'अच्छी ख़बर: *{amt}* का लोन, लगभग *{emi}* महीने की किस्त, आपके सबसे कम कमाई वाले महीने ({month}) में भी भरी जा सकती है।'),
  affordReduce: L('Careful: in your slowest month ({month}) an instalment of *{emi}* would be hard. A safer loan is *{safe}* (about *{semi}* a month). Which do you want?', 'ಎಚ್ಚರ: ನಿಮ್ಮ ಕಡಿಮೆ ಸಂಪಾದನೆಯ ತಿಂಗಳಲ್ಲಿ ({month}) *{emi}* ಕಂತು ಕಷ್ಟ. ಸುರಕ್ಷಿತ ಸಾಲ *{safe}* (ತಿಂಗಳಿಗೆ ಸುಮಾರು *{semi}*). ಯಾವುದು ಬೇಕು?', 'सावधान: आपके सबसे कम कमाई वाले महीने ({month}) में *{emi}* की किस्त मुश्किल होगी। सुरक्षित लोन *{safe}* है (लगभग *{semi}* महीना)। कौन-सा चाहिए?'),
  affordUnknown: L('I cannot judge the instalment yet: there is less than 6 months of bank history. The bank will check this.', 'ಕಂತು ಸುರಕ್ಷಿತವೇ ಎಂದು ಈಗ ಹೇಳಲು ಆಗಲ್ಲ: 6 ತಿಂಗಳಿಗಿಂತ ಕಡಿಮೆ ಬ್ಯಾಂಕ್ ದಾಖಲೆ ಇದೆ. ಬ್ಯಾಂಕ್ ಇದನ್ನು ನೋಡುತ್ತೆ.', 'अभी किस्त के बारे में नहीं कह सकते: 6 महीने से कम का बैंक रिकॉर्ड है। बैंक इसे देखेगा।'),
  goodChoice: L('Good decision. Repay on time and you can ask for more next year.', 'ಒಳ್ಳೆ ನಿರ್ಧಾರ. ಸಮಯಕ್ಕೆ ಕಟ್ಟಿದರೆ ಮುಂದಿನ ವರ್ಷ ಹೆಚ್ಚು ಕೇಳಬಹುದು.', 'अच्छा फ़ैसला। समय पर भरेंगे तो अगले साल ज़्यादा माँग सकते हैं।'),
  yourChoice: L('Okay, it is your decision. I will note it in your file.', 'ಸರಿ, ಇದು ನಿಮ್ಮ ನಿರ್ಧಾರ. ನಿಮ್ಮ ಫೈಲ್‌ನಲ್ಲಿ ಬರೆಯುತ್ತೇನೆ.', 'ठीक है, यह आपका फ़ैसला है। मैं इसे आपकी फ़ाइल में लिखूँगा।'),
  docsHead: L('*Documents.* Please photograph these using the safe link below. Your photos stay on your phone: Saathi reads them there and sends only the few details you confirm. Full Aadhaar and account numbers are never sent.', '*ದಾಖಲೆಗಳು.* ಕೆಳಗಿನ ಸುರಕ್ಷಿತ ಲಿಂಕ್ ಬಳಸಿ ಇವುಗಳ ಫೋಟೋ ತೆಗೆಯಿರಿ. ನಿಮ್ಮ ಫೋಟೋಗಳು ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೇ ಉಳಿಯುತ್ತವೆ: ಸಾಥಿ ಅಲ್ಲೇ ಓದಿ, ನೀವು ಖಚಿತಪಡಿಸುವ ಕೆಲವು ವಿವರ ಮಾತ್ರ ಕಳಿಸುತ್ತೆ. ಪೂರ್ಣ ಆಧಾರ್ ಮತ್ತು ಖಾತೆ ಸಂಖ್ಯೆ ಎಂದಿಗೂ ಕಳಿಸುವುದಿಲ್ಲ.', '*दस्तावेज़।* नीचे दिए सुरक्षित लिंक से इनकी फ़ोटो लें। आपकी फ़ोटो आपके फ़ोन पर ही रहती हैं: साथी वहीं पढ़ता है और सिर्फ़ वे कुछ जानकारियाँ भेजता है जो आप पक्की करें। पूरा आधार और खाता नंबर कभी नहीं भेजा जाता।'),
  bringHead: L('*Also keep ready when you apply:*', '*ಅರ್ಜಿ ಹಾಕುವಾಗ ಇವೂ ಸಿದ್ಧವಾಗಿಡಿ:*', '*आवेदन के समय ये भी तैयार रखें:*'),
  openLink: L('Open the safe page, take the photos, then come back here.', 'ಸುರಕ್ಷಿತ ಪುಟ ತೆರೆಯಿರಿ, ಫೋಟೋ ತೆಗೆಯಿರಿ, ನಂತರ ಇಲ್ಲಿಗೆ ಬನ್ನಿ.', 'सुरक्षित पेज खोलिए, फ़ोटो लीजिए, फिर यहाँ लौट आइए।'),
  takePhotos: L('Take photos', 'ಫೋಟೋ ತೆಗೆಯಿರಿ', 'फ़ोटो लें'),
  docsWait: L('When you finish on the page, I will continue here. If the link does not open, tap the button.', 'ಪುಟದಲ್ಲಿ ಮುಗಿಸಿದಾಗ ನಾನು ಇಲ್ಲಿ ಮುಂದುವರಿಯುತ್ತೇನೆ. ಲಿಂಕ್ ತೆರೆಯದಿದ್ದರೆ ಬಟನ್ ಒತ್ತಿ.', 'पेज पर पूरा होते ही मैं यहाँ आगे बढ़ूँगा। लिंक न खुले तो बटन दबाइए।'),
  cantOpen: L("Can't open it", 'ತೆರೆಯುತ್ತಿಲ್ಲ', 'नहीं खुल रहा'), docsDoneBtn: L('I have finished', 'ಮುಗಿಸಿದೆ', 'पूरा हो गया'),
  noDocsYet: L('I have not received any photos yet. Open the link, or tap "Can\'t open it" to continue without them.', 'ಇನ್ನೂ ಯಾವ ಫೋಟೋ ಬಂದಿಲ್ಲ. ಲಿಂಕ್ ತೆರೆಯಿರಿ, ಅಥವಾ ಅವುಗಳಿಲ್ಲದೆ ಮುಂದುವರಿಯಲು "ತೆರೆಯುತ್ತಿಲ್ಲ" ಒತ್ತಿ.', 'अभी कोई फ़ोटो नहीं मिली। लिंक खोलिए, या बिना फ़ोटो आगे बढ़ने के लिए "नहीं खुल रहा" दबाइए।'),
  skipDocs: L('Okay, we will continue without photos. Take your original documents when you apply. A helper at a bank mitra or JanAI Café can also help you with the photos.', 'ಸರಿ, ಫೋಟೋ ಇಲ್ಲದೆ ಮುಂದುವರಿಯೋಣ. ಅರ್ಜಿ ಹಾಕುವಾಗ ಮೂಲ ದಾಖಲೆಗಳನ್ನು ತೆಗೆದುಕೊಂಡು ಹೋಗಿ. ಬ್ಯಾಂಕ್ ಮಿತ್ರ ಅಥವಾ JanAI ಕೆಫೆ ಸಹಾಯಕರೂ ಸಹಾಯ ಮಾಡಬಹುದು.', 'ठीक है, बिना फ़ोटो आगे चलते हैं। आवेदन के समय असली दस्तावेज़ ले जाइए। बैंक मित्र या JanAI कैफ़े में भी मदद मिल सकती है।'),
  docsGot: L('*Documents received:*', '*ದಾಖಲೆಗಳು ಬಂದಿವೆ:*', '*दस्तावेज़ मिल गए:*'),
  nameDiff: L('The name on your {doc} is spelt differently ({b}). I have added a note to your file; the bank may ask about it.', 'ನಿಮ್ಮ {doc} ಮೇಲಿನ ಹೆಸರು ಬೇರೆ ರೀತಿ ಇದೆ ({b}). ನಿಮ್ಮ ಫೈಲ್‌ಗೆ ಟಿಪ್ಪಣಿ ಸೇರಿಸಿದ್ದೇನೆ; ಬ್ಯಾಂಕ್ ಕೇಳಬಹುದು.', 'आपके {doc} पर नाम अलग लिखा है ({b})। मैंने फ़ाइल में नोट जोड़ दिया है; बैंक पूछ सकता है।'),
  notYours: L('⚠ The name on your {doc} is *{b}*, but you told me your name is *{you}*. Loan schemes need your own documents. What should we do?', '⚠ ನಿಮ್ಮ {doc} ಮೇಲಿನ ಹೆಸರು *{b}*, ಆದರೆ ನಿಮ್ಮ ಹೆಸರು *{you}* ಎಂದು ಹೇಳಿದ್ದೀರಿ. ಸಾಲ ಯೋಜನೆಗಳಿಗೆ ನಿಮ್ಮದೇ ದಾಖಲೆ ಬೇಕು. ಏನು ಮಾಡೋಣ?', '⚠ आपके {doc} पर नाम *{b}* है, पर आपने अपना नाम *{you}* बताया। लोन योजनाओं के लिए आपके अपने दस्तावेज़ चाहिए। क्या करें?'),
  mmDocs: L('Use my own documents', 'ನನ್ನ ದಾಖಲೆ ಬಳಸುತ್ತೇನೆ', 'अपने दस्तावेज़ दूँगा'),
  mmName: L('Fix my name', 'ನನ್ನ ಹೆಸರು ಸರಿಪಡಿಸಿ', 'मेरा नाम ठीक करें'),
  mmMine: L('They are mine', 'ಅವು ನನ್ನವೇ', 'ये मेरे ही हैं'),
  mmNoted: L('Okay. I have noted in your file that the name on the document is written differently and that you confirmed it is yours. The bank will check your original documents.', 'ಸರಿ. ದಾಖಲೆಯ ಮೇಲಿನ ಹೆಸರು ಬೇರೆ ರೀತಿ ಇದೆ, ಅದು ನಿಮ್ಮದೇ ಎಂದು ನೀವು ಖಚಿತಪಡಿಸಿದ್ದೀರಿ ಎಂದು ಫೈಲ್‌ನಲ್ಲಿ ಬರೆದಿದ್ದೇನೆ. ಬ್ಯಾಂಕ್ ಮೂಲ ದಾಖಲೆ ನೋಡುತ್ತೆ.', 'ठीक है। मैंने फ़ाइल में लिख दिया है कि दस्तावेज़ पर नाम अलग लिखा है और आपने पक्का किया कि यह आपका है। बैंक असली दस्तावेज़ देखेगा।'),
  readback: L('*Please check your application:*\n• Scheme: {scheme}\n• Loan: {amt} for {n} months\n• Instalment: about {emi} a month\n• For: {purpose}\n\nIf everything is right, tap *Approve*. Nothing is shared until you do.', '*ನಿಮ್ಮ ಅರ್ಜಿ ನೋಡಿ:*\n• ಯೋಜನೆ: {scheme}\n• ಸಾಲ: {amt}, {n} ತಿಂಗಳು\n• ಕಂತು: ತಿಂಗಳಿಗೆ ಸುಮಾರು {emi}\n• ಉದ್ದೇಶ: {purpose}\n\nಎಲ್ಲಾ ಸರಿ ಇದ್ದರೆ *ಒಪ್ಪುತ್ತೇನೆ* ಒತ್ತಿ. ನೀವು ಒಪ್ಪುವವರೆಗೆ ಏನೂ ಹಂಚುವುದಿಲ್ಲ.', '*अपना आवेदन देख लीजिए:*\n• योजना: {scheme}\n• लोन: {amt}, {n} महीने\n• किस्त: लगभग {emi} महीना\n• किसलिए: {purpose}\n\nसब सही हो तो *मंज़ूर* दबाइए। आपकी मंज़ूरी के बिना कुछ साझा नहीं होता।'),
  approve: L('Approve', 'ಒಪ್ಪುತ್ತೇನೆ', 'मंज़ूर'),
  qrCaption: L('Your Saathi QR. Show it where you apply: bank branch, DIC, CSC or JanAI Café.\n*PIN: {pin}* (say it only to the person filling your form)\nWorks until {until}. I will tell you whenever it is opened.', 'ನಿಮ್ಮ ಸಾಥಿ QR. ಅರ್ಜಿ ಹಾಕುವಲ್ಲಿ ತೋರಿಸಿ: ಬ್ಯಾಂಕ್ ಶಾಖೆ, DIC, CSC ಅಥವಾ JanAI ಕೆಫೆ.\n*PIN: {pin}* (ಫಾರ್ಮ್ ತುಂಬುವವರಿಗೆ ಮಾತ್ರ ಹೇಳಿ)\n{until} ವರೆಗೆ ಕೆಲಸ ಮಾಡುತ್ತೆ. ಯಾರಾದರೂ ತೆರೆದಾಗ ನಿಮಗೆ ಹೇಳುತ್ತೇನೆ.', 'आपका साथी QR। जहाँ आवेदन करें वहाँ दिखाइए: बैंक शाखा, DIC, CSC या JanAI कैफ़े।\n*PIN: {pin}* (सिर्फ़ फ़ॉर्म भरने वाले को बताइए)\n{until} तक चलेगा। जब भी कोई खोलेगा, मैं बताऊँगा।'),
  menu: L('What next? Type *qr* to see your QR again, *stop* to stop sharing, *details* to see your details, *delete* to remove everything, or *help*.', 'ಮುಂದೇನು? QR ಮತ್ತೆ ನೋಡಲು *qr*, ಹಂಚಿಕೆ ನಿಲ್ಲಿಸಲು *stop*, ವಿವರ ನೋಡಲು *details*, ಎಲ್ಲಾ ಅಳಿಸಲು *delete*, ಅಥವಾ *help* ಟೈಪ್ ಮಾಡಿ.', 'आगे क्या? QR फिर देखने के लिए *qr*, शेयर बंद करने के लिए *stop*, जानकारी देखने के लिए *details*, सब मिटाने के लिए *delete*, या *help* लिखिए।'),
  stopped: L('Sharing stopped. Your QR no longer opens. Type *qr* to make a new one with a new PIN.', 'ಹಂಚಿಕೆ ನಿಲ್ಲಿಸಲಾಗಿದೆ. ನಿಮ್ಮ QR ಇನ್ನು ತೆರೆಯುವುದಿಲ್ಲ. ಹೊಸ PIN ಜೊತೆ ಹೊಸ QR ಬೇಕಾದರೆ *qr* ಟೈಪ್ ಮಾಡಿ.', 'शेयर बंद हो गया। आपका QR अब नहीं खुलेगा। नए PIN के साथ नया QR चाहिए तो *qr* लिखिए।'),
  opened: L('Someone just opened your file with the PIN. If that was not at your application desk, type *stop*.', 'ಈಗಷ್ಟೇ ಯಾರೋ PIN ಹಾಕಿ ನಿಮ್ಮ ಫೈಲ್ ತೆರೆದರು. ಅದು ನಿಮ್ಮ ಅರ್ಜಿ ಹಾಕುವ ಸ್ಥಳದಲ್ಲಿ ಅಲ್ಲದಿದ್ದರೆ *stop* ಟೈಪ್ ಮಾಡಿ.', 'अभी किसी ने PIN डालकर आपकी फ़ाइल खोली। अगर यह आपके आवेदन की जगह पर नहीं था, तो *stop* लिखिए।'),
  locked: L('Someone typed a wrong PIN 5 times, so your file is locked for 15 minutes. If that was not you, type *stop*.', 'ಯಾರೋ 5 ಬಾರಿ ತಪ್ಪು PIN ಹಾಕಿದರು, ಆದ್ದರಿಂದ ನಿಮ್ಮ ಫೈಲ್ 15 ನಿಮಿಷ ಲಾಕ್ ಆಗಿದೆ. ಅದು ನೀವಲ್ಲದಿದ್ದರೆ *stop* ಟೈಪ್ ಮಾಡಿ.', 'किसी ने 5 बार ग़लत PIN डाला, इसलिए आपकी फ़ाइल 15 मिनट के लिए बंद है। अगर यह आप नहीं थे, तो *stop* लिखिए।'),
  delAsk: L('Delete everything Saathi has about you, and stop your QR? This cannot be undone.', 'ಸಾಥಿಯಲ್ಲಿರುವ ನಿಮ್ಮ ಎಲ್ಲಾ ಮಾಹಿತಿ ಅಳಿಸಿ, QR ನಿಲ್ಲಿಸಬೇಕೇ? ಇದನ್ನು ಮತ್ತೆ ಪಡೆಯಲು ಆಗಲ್ಲ.', 'साथी में आपकी सारी जानकारी मिटा दें और QR बंद कर दें? यह वापस नहीं होगा।'),
  yesDel: L('Yes, delete', 'ಹೌದು, ಅಳಿಸಿ', 'हाँ, मिटाओ'), noKeep: L('No, keep it', 'ಬೇಡ', 'नहीं'),
  deleted: L('Done. Everything is deleted and your QR no longer opens. Send *hi* to start again.', 'ಆಯ್ತು. ಎಲ್ಲಾ ಅಳಿಸಲಾಗಿದೆ, ನಿಮ್ಮ QR ಇನ್ನು ತೆರೆಯುವುದಿಲ್ಲ. ಮತ್ತೆ ಶುರು ಮಾಡಲು *hi* ಕಳಿಸಿ.', 'हो गया। सब मिटा दिया गया है और आपका QR अब नहीं खुलेगा। फिर शुरू करने के लिए *hi* भेजिए।'),
  kept: L('Okay, nothing was deleted.', 'ಸರಿ, ಏನೂ ಅಳಿಸಿಲ್ಲ.', 'ठीक है, कुछ नहीं मिटाया।'),
  help: L('*Help*\n• Talk to a person: visit your bank branch, bank mitra or JanAI Café and show them this chat.\n• Complaint: {url}/privacy.html (we reply within 30 days). Not satisfied? RBI: cms.rbi.org.in\n• Fake loan offer or someone asking for money? Report at sachet.rbi.org.in\n\nSaathi never asks for money, an OTP or a PIN.', '*ಸಹಾಯ*\n• ವ್ಯಕ್ತಿಯ ಜೊತೆ ಮಾತಾಡಲು: ನಿಮ್ಮ ಬ್ಯಾಂಕ್ ಶಾಖೆ, ಬ್ಯಾಂಕ್ ಮಿತ್ರ ಅಥವಾ JanAI ಕೆಫೆಗೆ ಹೋಗಿ ಈ ಚಾಟ್ ತೋರಿಸಿ.\n• ದೂರು: {url}/privacy.html (30 ದಿನದಲ್ಲಿ ಉತ್ತರ). ತೃಪ್ತಿ ಇಲ್ಲವೇ? RBI: cms.rbi.org.in\n• ನಕಲಿ ಸಾಲದ ಆಫರ್ ಅಥವಾ ಹಣ ಕೇಳುವವರು? sachet.rbi.org.in ನಲ್ಲಿ ವರದಿ ಮಾಡಿ\n\nಸಾಥಿ ಎಂದಿಗೂ ಹಣ, OTP ಅಥವಾ PIN ಕೇಳುವುದಿಲ್ಲ.', '*मदद*\n• इंसान से बात: अपनी बैंक शाखा, बैंक मित्र या JanAI कैफ़े जाइए और यह चैट दिखाइए।\n• शिकायत: {url}/privacy.html (30 दिन में जवाब)। संतुष्ट नहीं? RBI: cms.rbi.org.in\n• नक़ली लोन ऑफ़र या कोई पैसे माँगे? sachet.rbi.org.in पर रिपोर्ट करें\n\nसाथी कभी पैसे, OTP या PIN नहीं माँगता।'),
  under18: L('Loan schemes are only for people aged 18 or above. You can still use Saathi to learn, but an application must be made by an adult.', 'ಸಾಲ ಯೋಜನೆಗಳು 18 ವರ್ಷ ಮೇಲ್ಪಟ್ಟವರಿಗೆ ಮಾತ್ರ. ತಿಳಿಯಲು ಸಾಥಿ ಬಳಸಬಹುದು, ಆದರೆ ಅರ್ಜಿ ವಯಸ್ಕರೇ ಹಾಕಬೇಕು.', 'लोन योजनाएँ सिर्फ़ 18 साल या उससे ज़्यादा उम्र के लोगों के लिए हैं। जानकारी के लिए साथी इस्तेमाल कर सकते हैं, पर आवेदन बालिग़ ही करें।'),
  voiceFail: L('Sorry, I could not understand the voice note. Please type, or tap a button.', 'ಕ್ಷಮಿಸಿ, ಧ್ವನಿ ಸಂದೇಶ ಅರ್ಥ ಆಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ಬಟನ್ ಒತ್ತಿ.', 'माफ़ कीजिए, वॉइस नोट समझ नहीं आया। कृपया लिखिए या बटन दबाइए।'),
  photoHere: L('Please do not send document photos here: WhatsApp cannot cover your Aadhaar number. Use the safe link I send instead. I have not kept this photo.', 'ದಯವಿಟ್ಟು ದಾಖಲೆಗಳ ಫೋಟೋ ಇಲ್ಲಿ ಕಳಿಸಬೇಡಿ: WhatsApp ನಿಮ್ಮ ಆಧಾರ್ ಸಂಖ್ಯೆ ಮುಚ್ಚಲು ಆಗಲ್ಲ. ನಾನು ಕಳಿಸುವ ಸುರಕ್ಷಿತ ಲಿಂಕ್ ಬಳಸಿ. ಈ ಫೋಟೋವನ್ನು ನಾನು ಇಟ್ಟುಕೊಂಡಿಲ್ಲ.', 'कृपया दस्तावेज़ों की फ़ोटो यहाँ न भेजें: WhatsApp आपका आधार नंबर नहीं ढक सकता। मेरे भेजे सुरक्षित लिंक का इस्तेमाल करें। मैंने यह फ़ोटो नहीं रखी।')
};
export const REPLY_NUMBER = L('Reply with the number.', 'ಸಂಖ್ಯೆಯನ್ನು ಉತ್ತರವಾಗಿ ಕಳಿಸಿ.', 'नंबर लिखकर जवाब दें।');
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
  { key: 'name', type: 'text', ask: L('What is your name?', 'ನಿಮ್ಮ ಹೆಸರು ಏನು?', 'आपका नाम क्या है?'), set: (p, v) => { p.name = v.toUpperCase(); } },
  { key: 'activity', type: 'list', ask: L('What is your business?', 'ನಿಮ್ಮ ವ್ಯಾಪಾರ ಏನು?', 'आपका कारोबार क्या है?'),
    options: [opt('tailoring', 'Tailoring', 'ಟೈಲರಿಂಗ್', 'सिलाई'), opt('dairy', 'Dairy', 'ಹೈನುಗಾರಿಕೆ', 'डेयरी'), opt('food', 'Food processing', 'ಆಹಾರ ಸಂಸ್ಕರಣೆ', 'खाद्य प्रसंस्करण'), opt('fabrication', 'Welding, fabrication', 'ವೆಲ್ಡಿಂಗ್', 'वेल्डिंग, फ़ैब्रिकेशन'), opt('shop', 'Shop, trading', 'ಅಂಗಡಿ, ವ್ಯಾಪಾರ', 'दुकान, व्यापार'), opt('repair', 'Repair, service', 'ರಿಪೇರಿ, ಸೇವೆ', 'मरम्मत, सेवा'), opt('other', 'Something else', 'ಬೇರೆ', 'कुछ और')],
    set: (p, id, st) => { if (ACT[id]) Object.assign(p, ACT[id]); else st.askOther = true; }, freeText: (p, v, st) => { p.activity = v; st.askSector = true; } },
  { key: 'other', when: (p, st) => st.askOther, type: 'text', ask: L('Tell me your business in a few words.', 'ನಿಮ್ಮ ವ್ಯಾಪಾರವನ್ನು ಕೆಲವು ಪದಗಳಲ್ಲಿ ಹೇಳಿ.', 'अपना कारोबार कुछ शब्दों में बताइए।'), set: (p, v, st) => { p.activity = v; st.askOther = false; st.askSector = true; } },
  { key: 'sector', when: (p, st) => st.askSector, type: 'buttons', ask: L('Do you make things, sell things, or give a service?', 'ನೀವು ವಸ್ತು ತಯಾರಿಸುತ್ತೀರಾ, ಮಾರುತ್ತೀರಾ, ಅಥವಾ ಸೇವೆ ಕೊಡುತ್ತೀರಾ?', 'आप चीज़ें बनाते हैं, बेचते हैं, या सेवा देते हैं?'),
    options: [opt('manufacturing', 'Make things', 'ತಯಾರಿಸುತ್ತೇನೆ', 'बनाता हूँ'), opt('trading', 'Sell things', 'ಮಾರುತ್ತೇನೆ', 'बेचता हूँ'), opt('service', 'Give a service', 'ಸೇವೆ', 'सेवा देता हूँ')], set: (p, id, st) => { p.sector = id; st.askSector = false; } },
  { key: 'stage', type: 'buttons', ask: L('Is the business running now, or are you starting a new one?', 'ವ್ಯಾಪಾರ ಈಗ ನಡೆಯುತ್ತಿದೆಯಾ, ಅಥವಾ ಹೊಸದು ಶುರು ಮಾಡುತ್ತಿದ್ದೀರಾ?', 'कारोबार अभी चल रहा है, या नया शुरू कर रहे हैं?'),
    options: [opt('running', 'Running now', 'ನಡೆಯುತ್ತಿದೆ', 'चल रहा है'), opt('new', 'Starting new', 'ಹೊಸದು ಶುರು', 'नया शुरू')], set: (p, id) => { p.isNewVenture = id === 'new'; } },
  { key: 'years', when: p => !p.isNewVenture, type: 'list', ask: L('How long has it been running?', 'ಎಷ್ಟು ವರ್ಷದಿಂದ ನಡೆಯುತ್ತಿದೆ?', 'कितने समय से चल रहा है?'),
    options: [opt('0.5', 'Under 1 year', '1 ವರ್ಷಕ್ಕಿಂತ ಕಡಿಮೆ', '1 साल से कम'), opt('1.5', '1 to 2 years', '1 ರಿಂದ 2 ವರ್ಷ', '1 से 2 साल'), opt('4', '3 to 5 years', '3 ರಿಂದ 5 ವರ್ಷ', '3 से 5 साल'), opt('7', 'More than 5 years', '5 ವರ್ಷಕ್ಕಿಂತ ಹೆಚ್ಚು', '5 साल से ज़्यादा')], set: (p, id) => { p.yearsInBusiness = Number(id); } },
  { key: 'place', type: 'text', ask: L('Which village or town, and which district?', 'ಯಾವ ಊರು, ಯಾವ ಜಿಲ್ಲೆ?', 'कौन-सा गाँव या शहर, और कौन-सा ज़िला?'), set: (p, v) => { p.place = v; } },
  { key: 'area', type: 'buttons', ask: L('Is that a village or a town/city?', 'ಅದು ಹಳ್ಳಿಯಾ, ಪಟ್ಟಣ/ನಗರವಾ?', 'वह गाँव है या शहर?'),
    options: [opt('rural', 'Village', 'ಹಳ್ಳಿ', 'गाँव'), opt('urban', 'Town or city', 'ಪಟ್ಟಣ/ನಗರ', 'शहर')], set: (p, id) => { p.area = id; } },
  { key: 'income', type: 'amount', ask: L('About how much money comes in each month from your work? For example 35000 or 35 thousand.', 'ನಿಮ್ಮ ಕೆಲಸದಿಂದ ತಿಂಗಳಿಗೆ ಸುಮಾರು ಎಷ್ಟು ಹಣ ಬರುತ್ತೆ? ಉದಾಹರಣೆಗೆ 35000 ಅಥವಾ 35 ಸಾವಿರ.', 'आपके काम से हर महीने लगभग कितना पैसा आता है? जैसे 35000 या 35 हज़ार।'), set: (p, v) => { p.monthlyIncome = v; } },
  { key: 'pay', type: 'buttons', ask: L('How do customers mostly pay you?', 'ಗ್ರಾಹಕರು ಹೆಚ್ಚಾಗಿ ಹೇಗೆ ಹಣ ಕೊಡುತ್ತಾರೆ?', 'ग्राहक ज़्यादातर कैसे पैसे देते हैं?'),
    options: [opt('mostly_upi', 'Mostly UPI', 'ಹೆಚ್ಚಾಗಿ UPI', 'ज़्यादातर UPI'), opt('mixed', 'UPI and cash', 'UPI ಮತ್ತು ನಗದು', 'UPI और नकद'), opt('mostly_cash', 'Mostly cash', 'ಹೆಚ್ಚಾಗಿ ನಗದು', 'ज़्यादातर नकद')], set: (p, id) => { p.paymentMode = id; } },
  { key: 'bank', type: 'list', ask: L('How long have you had a bank account where business money comes in?', 'ವ್ಯಾಪಾರದ ಹಣ ಬರುವ ಬ್ಯಾಂಕ್ ಖಾತೆ ಎಷ್ಟು ಸಮಯದಿಂದ ಇದೆ?', 'जिस बैंक खाते में कारोबार का पैसा आता है, वह कब से है?'),
    options: [opt('0', 'No such account', 'ಅಂತಹ ಖಾತೆ ಇಲ್ಲ', 'ऐसा खाता नहीं है'), opt('3', 'Under 6 months', '6 ತಿಂಗಳಿಗಿಂತ ಕಡಿಮೆ', '6 महीने से कम'), opt('9', '6 to 12 months', '6 ರಿಂದ 12 ತಿಂಗಳು', '6 से 12 महीने'), opt('24', 'More than 1 year', '1 ವರ್ಷಕ್ಕಿಂತ ಹೆಚ್ಚು', '1 साल से ज़्यादा')], set: (p, id) => { p.bankAccountMonths = Number(id); } },
  { key: 'amount', type: 'amount', ask: L('How much loan do you need?', 'ನಿಮಗೆ ಎಷ್ಟು ಸಾಲ ಬೇಕು?', 'आपको कितना लोन चाहिए?'), askNew: L('What is the total cost of the new unit (machines and setup)?', 'ಹೊಸ ಘಟಕದ ಒಟ್ಟು ವೆಚ್ಚ ಎಷ್ಟು (ಯಂತ್ರ ಮತ್ತು ಸಿದ್ಧತೆ)?', 'नई यूनिट की कुल लागत कितनी है (मशीनें और सेटअप)?'),
    set: (p, v) => { if (p.isNewVenture) { p.projectCost = v; p.loanAmount = null; } else { p.loanAmount = v; p.projectCost = null; } p.acceptedAmount = null; } },
  { key: 'purpose', type: 'text', ask: L('What will you use it for? A few words, for example "two sewing machines".', 'ಇದನ್ನು ಯಾವುದಕ್ಕೆ ಬಳಸುತ್ತೀರಿ? ಕೆಲವು ಪದಗಳಲ್ಲಿ, ಉದಾ: "ಎರಡು ಹೊಲಿಗೆ ಯಂತ್ರ".', 'इसे किसलिए इस्तेमाल करेंगे? कुछ शब्दों में, जैसे "दो सिलाई मशीनें"।'), set: (p, v) => { p.loanPurpose = v; } },
  { key: 'loans', type: 'buttons', ask: L('Do you have any loans now?', 'ಈಗ ಯಾವುದಾದರೂ ಸಾಲ ಇದೆಯಾ?', 'क्या अभी कोई लोन है?'),
    options: [opt('none', 'No loans', 'ಸಾಲ ಇಲ್ಲ', 'कोई लोन नहीं'), opt('bank', 'Bank or SHG loan', 'ಬ್ಯಾಂಕ್/SHG ಸಾಲ', 'बैंक/SHG लोन'), opt('moneylender', 'Moneylender', 'ಬಡ್ಡಿ ವ್ಯಾಪಾರಿ', 'साहूकार')],
    set: (p, id, st) => { p.existingLoans = []; st.loanSource = id === 'none' ? null : id; } },
  { key: 'loanEmi', when: (p, st) => st.loanSource, type: 'amount', ask: L('How much do you pay for it each month?', 'ಅದಕ್ಕೆ ತಿಂಗಳಿಗೆ ಎಷ್ಟು ಕಟ್ಟುತ್ತೀರಿ?', 'उसके लिए हर महीने कितना भरते हैं?'),
    set: (p, v, st) => { p.existingLoans = [{ source: st.loanSource, emi: v }]; } },
  { key: 'gender', type: 'buttons', ask: L('Some schemes are only for women. You are…', 'ಕೆಲವು ಯೋಜನೆಗಳು ಮಹಿಳೆಯರಿಗೆ ಮಾತ್ರ. ನೀವು…', 'कुछ योजनाएँ सिर्फ़ महिलाओं के लिए हैं। आप…'),
    options: [opt('F', 'A woman', 'ಮಹಿಳೆ', 'महिला'), opt('M', 'A man', 'ಪುರುಷ', 'पुरुष'), opt('x', 'Skip', 'ಬಿಡಿ', 'छोड़ें')], set: (p, id) => { p.gender = id === 'x' ? null : id; } },
  { key: 'category', type: 'list', ask: L('PMEGP and Stand-Up India have rules by social category. Your category?', 'PMEGP ಮತ್ತು Stand-Up India ಗೆ ಸಾಮಾಜಿಕ ವರ್ಗದ ನಿಯಮಗಳಿವೆ. ನಿಮ್ಮ ವರ್ಗ?', 'PMEGP और Stand-Up India में सामाजिक वर्ग के नियम हैं। आपका वर्ग?'),
    options: [opt('General', 'General', 'ಸಾಮಾನ್ಯ', 'सामान्य'), opt('OBC', 'OBC', 'OBC', 'OBC'), opt('SC', 'SC', 'SC', 'SC'), opt('ST', 'ST', 'ST', 'ST'), opt('Minority', 'Minority', 'ಅಲ್ಪಸಂಖ್ಯಾತ', 'अल्पसंख्यक'), opt('x', 'Prefer not to say', 'ಹೇಳಲು ಇಷ್ಟವಿಲ್ಲ', 'नहीं बताना')], set: (p, id) => { p.socialCategory = id === 'x' ? null : id; } },
  { key: 'age', type: 'number', min: 10, max: 100, ask: L('Your age, in years?', 'ನಿಮ್ಮ ವಯಸ್ಸು ಎಷ್ಟು?', 'आपकी उम्र कितनी है?'), set: (p, v) => { p.age = v; } },
  { key: 'edu', when: p => needsEdu(p), type: 'buttons', ask: L('For this project size, PMEGP needs Class 8 passed. Have you passed Class 8?', 'ಈ ಗಾತ್ರದ ಯೋಜನೆಗೆ PMEGP ಗೆ 8ನೇ ತರಗತಿ ಪಾಸ್ ಬೇಕು. ನೀವು 8ನೇ ತರಗತಿ ಪಾಸ್ ಆಗಿದ್ದೀರಾ?', 'इस आकार के प्रोजेक्ट के लिए PMEGP में 8वीं पास चाहिए। क्या आप 8वीं पास हैं?'),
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
  add('Original Aadhaar and PAN, and an address proof', 'ಮೂಲ ಆಧಾರ್, PAN ಮತ್ತು ವಿಳಾಸದ ಪುರಾವೆ', 'असली आधार, PAN और पते का सबूत');
  add('Business licence or Udyam registration, if you have one', 'ವ್ಯಾಪಾರ ಪರವಾನಗಿ ಅಥವಾ ಉದ್ಯಮ್ ನೋಂದಣಿ, ಇದ್ದರೆ', 'कारोबार का लाइसेंस या उद्यम रजिस्ट्रेशन, अगर हो');
  if (p.socialCategory && p.socialCategory !== 'General') add('Caste or category certificate', 'ಜಾತಿ/ವರ್ಗ ಪ್ರಮಾಣಪತ್ರ', 'जाति/वर्ग प्रमाणपत्र');
  const mudra = a.elig.find(s => s.id === 'mudra');
  if (mudra && mudra.cat && mudra.cat !== 'Shishu') add('Bank statements for 6 to 12 months, and ITR if you file one', '6 ರಿಂದ 12 ತಿಂಗಳ ಬ್ಯಾಂಕ್ ಸ್ಟೇಟ್‌ಮೆಂಟ್, ITR ಸಲ್ಲಿಸಿದ್ದರೆ ಅದು', '6 से 12 महीने के बैंक स्टेटमेंट, और ITR अगर भरते हों');
  if (a.elig.find(s => s.id === 'pmegp' && s.status !== 'not')) {
    add('Project report (Saathi can prepare a draft)', 'ಯೋಜನಾ ವರದಿ (ಸಾಥಿ ಕರಡು ಮಾಡಬಹುದು)', 'प्रोजेक्ट रिपोर्ट (साथी ड्राफ़्ट बना सकता है)');
    if (p.area === 'rural') add('Rural area certificate', 'ಗ್ರಾಮೀಣ ಪ್ರದೇಶ ಪ್ರಮಾಣಪತ್ರ', 'ग्रामीण क्षेत्र प्रमाणपत्र');
    if (needsEdu(p)) add('Class 8 pass certificate', '8ನೇ ತರಗತಿ ಪಾಸ್ ಪ್ರಮಾಣಪತ್ರ', '8वीं पास प्रमाणपत्र');
    add('EDP training certificate (the training is done after approval, before the subsidy)', 'EDP ತರಬೇತಿ ಪ್ರಮಾಣಪತ್ರ (ಅನುಮೋದನೆ ನಂತರ, ಸಬ್ಸಿಡಿಗೆ ಮೊದಲು)', 'EDP ट्रेनिंग प्रमाणपत्र (मंज़ूरी के बाद, सब्सिडी से पहले)');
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
    const src = E.DOCSRC[s.id === 'mudra' ? 'mudra' : s.id]?.url;
    if (s.status === 'eligible') lines.push(`✅ *${s.name}*: ${tr(st, T.mayBe)}. ${src ? `${tr(st, T.rules)}: ${src}` : ''}`);
    else if (s.status === 'check') lines.push(`❓ *${s.name}*: ${tr(st, T.confirmOne)}. ${src ? `${tr(st, T.rules)}: ${src}` : ''}`);
    else lines.push(`✖ ${s.name}: ${tr(st, T.notThis)}${fail?.simple ? ` (${tr(st, REASON[fail.simple] || L(fail.simple, fail.simple, fail.simple))})` : ''}`);
  }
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
  const photo = PHOTO_DOCS.map((d, i) => `${i + 1}. ${tr(st, DOC_LABEL[d])}`).join('\n');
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
    documents: Object.entries(d).map(([id, x]) => ({ id, skipped: !!x.skipped, name: x.name || null, idLast4: x.idLast4 || null, vendor: x.vendor || null, amount: x.amount || null, flag: x.flag || null, ownerConfirmed: !!x.ownerConfirmed, sample: !!x.isSample })),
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
