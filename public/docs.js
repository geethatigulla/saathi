// Safe document page opened from the Saathi WhatsApp chat.
// Each photo is read ON THIS PHONE (Tesseract.js). Saathi pulls out a few details (name, last 4 digits, year of birth,
// quotation seller and amount), the owner confirms or fixes them, and that text is sent (/api/wa-docs).
// On Finish the phone makes one PDF of the photos, hides the first 8 Aadhaar digits, and locks the PDF here (AES-GCM)
// with a new random key. Saathi stores the locked copy; it keeps the key only until it puts it into the owner's QR link,
// then deletes it.
import { readText, warmUp, maskPhoto } from './mask.js';
import { makePdf } from './pdf.js';
import { compareNames, panMasked } from './engine.js';
import { READERS, looksLike } from './docread.js';

const token = location.hash.slice(1);
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let lang = 'en', info = null;
const W = {
  title: { en: 'Your documents', kn: 'ನಿಮ್ಮ ದಾಖಲೆಗಳು', hi: 'आपके दस्तावेज़' },
  introVillage: { en: 'Saathi reads your photos here, on this phone. When you finish, it makes one PDF, hides your Aadhaar number (except the last 4 digits) and locks it. Your village Saathi in {v} can open it, and anyone with your QR and PIN.', kn: 'ಸಾಥಿ ನಿಮ್ಮ ಫೋಟೋಗಳನ್ನು ಈ ಫೋನ್‌ನಲ್ಲೇ ಓದುತ್ತೆ. ಮುಗಿಸಿದಾಗ ಒಂದು PDF ಮಾಡಿ, ಆಧಾರ್ ಸಂಖ್ಯೆ (ಕೊನೆಯ 4 ಬಿಟ್ಟು) ಮುಚ್ಚಿ, ಲಾಕ್ ಮಾಡುತ್ತೆ. {v} ಗ್ರಾಮದ ಸಾಥಿ ಮತ್ತು ನಿಮ್ಮ QR ಮತ್ತು PIN ಇದ್ದವರು ತೆರೆಯಬಹುದು.', hi: 'साथी आपकी फ़ोटो इसी फ़ोन पर पढ़ता है। पूरा करने पर यह एक PDF बनाता है, आधार नंबर (आख़िरी 4 छोड़कर) छिपाता है और लॉक करता है। {v} गाँव के साथी और आपके QR और PIN वाले इसे खोल सकते हैं।' },
  pdfVillage: { en: 'Your village Saathi in {v} can now see your documents.', kn: '{v} ಗ್ರಾಮದ ಸಾಥಿ ಈಗ ನಿಮ್ಮ ದಾಖಲೆ ನೋಡಬಹುದು.', hi: '{v} गाँव के साथी अब आपके दस्तावेज़ देख सकते हैं।' },
  intro: { en: 'Saathi reads your photos here, on this phone. When you finish, it makes one PDF, hides your Aadhaar number (except the last 4 digits) and locks the PDF on this phone. Only someone with your QR and PIN can open it.', kn: 'ಸಾಥಿ ನಿಮ್ಮ ಫೋಟೋಗಳನ್ನು ಇಲ್ಲೇ, ಈ ಫೋನ್‌ನಲ್ಲಿ ಓದುತ್ತೆ. ಮುಗಿಸಿದಾಗ ಒಂದು PDF ಮಾಡಿ, ಆಧಾರ್ ಸಂಖ್ಯೆ (ಕೊನೆಯ 4 ಬಿಟ್ಟು) ಮುಚ್ಚಿ, ಈ ಫೋನ್‌ನಲ್ಲೇ ಲಾಕ್ ಮಾಡುತ್ತೆ. ನಿಮ್ಮ QR ಮತ್ತು PIN ಇದ್ದವರು ಮಾತ್ರ ತೆರೆಯಬಹುದು.', hi: 'साथी आपकी फ़ोटो यहीं, इसी फ़ोन पर पढ़ता है। पूरा करने पर यह एक PDF बनाता है, आधार नंबर (आख़िरी 4 छोड़कर) छिपाता है और PDF को इसी फ़ोन पर लॉक करता है। सिर्फ़ आपके QR और PIN वाला ही इसे खोल सकता है।' },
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
  nudge: { en: 'Done! Go back to WhatsApp and send 1 ("I have finished") to continue.', kn: 'ಆಯ್ತು! WhatsApp ಗೆ ಹಿಂತಿರುಗಿ, ಮುಂದುವರಿಯಲು 1 ("ಮುಗಿಸಿದೆ") ಕಳಿಸಿ.', hi: 'हो गया! WhatsApp पर लौटिए और आगे बढ़ने के लिए 1 ("पूरा हो गया") भेजिए।' },
  done: { en: 'Done! Go back to WhatsApp; Saathi has your details.', kn: 'ಆಯ್ತು! WhatsApp ಗೆ ಹಿಂತಿರುಗಿ; ಸಾಥಿಗೆ ನಿಮ್ಮ ವಿವರ ಸಿಕ್ಕಿದೆ.', hi: 'हो गया! WhatsApp पर लौटिए; साथी को आपकी जानकारी मिल गई है।' },
  optional: { en: 'You can skip any document; take the original when you apply.', kn: 'ಯಾವ ದಾಖಲೆಯನ್ನಾದರೂ ಬಿಡಬಹುದು; ಅರ್ಜಿ ಹಾಕುವಾಗ ಮೂಲ ತೆಗೆದುಕೊಂಡು ಹೋಗಿ.', hi: 'कोई भी दस्तावेज़ छोड़ सकते हैं; आवेदन के समय असली ले जाएँ।' },
  f_name: { en: 'Name as printed', kn: 'ಮುದ್ರಿತ ಹೆಸರು', hi: 'छपा हुआ नाम' },
  f_last4: { en: 'Last 4 digits only', kn: 'ಕೊನೆಯ 4 ಅಂಕಿ ಮಾತ್ರ', hi: 'सिर्फ़ आख़िरी 4 अंक' },
  f_pan4: { en: 'The 4 digits in your PAN only', kn: 'PAN ನಲ್ಲಿರುವ 4 ಅಂಕಿ ಮಾತ್ರ', hi: 'PAN के सिर्फ़ 4 अंक' },
  f_year: { en: 'Year of birth', kn: 'ಹುಟ್ಟಿದ ವರ್ಷ', hi: 'जन्म का साल' },
  f_vendor: { en: 'Seller', kn: 'ಮಾರಾಟಗಾರ', hi: 'विक्रेता' },
  f_amount: { en: 'Total amount (₹)', kn: 'ಒಟ್ಟು ಮೊತ್ತ (₹)', hi: 'कुल रकम (₹)' },
  ready: { en: '{n} of {t} ready', kn: '{t} ರಲ್ಲಿ {n} ಸಿದ್ಧ', hi: '{t} में से {n} तैयार' },
  onPhone: { en: 'On this phone', kn: 'ಈ ಫೋನ್‌ನಲ್ಲೇ', hi: 'इसी फ़ोन पर' },
  onlySent: { en: 'These details go into your file. The photo goes only into your locked PDF.', kn: 'ಈ ವಿವರಗಳು ನಿಮ್ಮ ಫೈಲ್‌ಗೆ ಹೋಗುತ್ತವೆ. ಫೋಟೋ ನಿಮ್ಮ ಲಾಕ್ ಮಾಡಿದ PDF ಗೆ ಮಾತ್ರ.', hi: 'यह जानकारी आपकी फ़ाइल में जाती है। फ़ोटो सिर्फ़ आपकी लॉक की हुई PDF में।' },
  notAdded: { en: 'Not added', kn: 'ಸೇರಿಸಿಲ್ಲ', hi: 'नहीं जोड़ा' },
  toCheck: { en: 'Check details', kn: 'ವಿವರ ನೋಡಿ', hi: 'जानकारी देखें' },
  retake: { en: 'Change', kn: 'ಬದಲಿಸಿ', hi: 'बदलें' },
  h_aadhaar: { en: 'Front side, with your name and number', kn: 'ಮುಂಭಾಗ, ಹೆಸರು ಮತ್ತು ಸಂಖ್ಯೆ ಕಾಣುವಂತೆ', hi: 'आगे का हिस्सा, नाम और नंबर के साथ' },
  h_pan: { en: 'The side with your name and PAN', kn: 'ಹೆಸರು ಮತ್ತು PAN ಇರುವ ಭಾಗ', hi: 'नाम और PAN वाला हिस्सा' },
  h_passbook: { en: 'First page, with account holder name', kn: 'ಮೊದಲ ಪುಟ, ಖಾತೆದಾರರ ಹೆಸರಿನೊಂದಿಗೆ', hi: 'पहला पन्ना, खाताधारक के नाम के साथ' },
  h_quotation: { en: 'The bill or quote for what you will buy', kn: 'ಖರೀದಿಸುವುದರ ಬಿಲ್ ಅಥವಾ ಕೊಟೇಶನ್', hi: 'जो ख़रीदेंगे उसका बिल या कोटेशन' },
  setTitle: { en: 'Copies for your phone', kn: 'ನಿಮ್ಮ ಫೋನ್‌ಗೆ ಪ್ರತಿಗಳು', hi: 'आपके फ़ोन के लिए कॉपी' },
  setLead: { en: 'Some scheme portals ask you to upload documents. You can also save copies on your own phone and share them yourself.', kn: 'ಕೆಲವು ಯೋಜನಾ ಪೋರ್ಟಲ್‌ಗಳು ದಾಖಲೆ ಅಪ್‌ಲೋಡ್ ಕೇಳುತ್ತವೆ. ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೂ ಪ್ರತಿ ಉಳಿಸಿ ನೀವೇ ಹಂಚಬಹುದು.', hi: 'कुछ योजना पोर्टल दस्तावेज़ अपलोड करने को कहते हैं। आप अपने फ़ोन पर भी कॉपी सेव करके ख़ुद शेयर कर सकते हैं।' },
  sizeLabel: { en: 'Size limit for each file', kn: 'ಪ್ರತಿ ಫೈಲ್ ಗಾತ್ರದ ಮಿತಿ', hi: 'हर फ़ाइल की साइज़ सीमा' },
  coverLabel: { en: 'Cover the first 8 Aadhaar digits in the saved copy (only if the portal accepts a masked Aadhaar)', kn: 'ಉಳಿಸಿದ ಪ್ರತಿಯಲ್ಲಿ ಆಧಾರ್‌ನ ಮೊದಲ 8 ಅಂಕಿ ಮುಚ್ಚಿ (ಪೋರ್ಟಲ್ ಮಾಸ್ಕ್ಡ್ ಆಧಾರ್ ಒಪ್ಪಿದರೆ ಮಾತ್ರ)', hi: 'सेव की गई कॉपी में आधार के पहले 8 अंक ढकें (सिर्फ़ तब जब पोर्टल मास्क्ड आधार माने)' },
  saveFile: { en: 'Save', kn: 'ಉಳಿಸಿ', hi: 'सेव करें' },
  share: { en: 'Share', kn: 'ಹಂಚಿ', hi: 'शेयर करें' },
  pdfAll: { en: 'Save all as one PDF', kn: 'ಎಲ್ಲವನ್ನೂ ಒಂದು PDF ಆಗಿ ಉಳಿಸಿ', hi: 'सब एक PDF में सेव करें' },
  shareAll: { en: 'Share all', kn: 'ಎಲ್ಲವನ್ನೂ ಹಂಚಿ', hi: 'सब शेयर करें' },
  preparing: { en: 'Preparing…', kn: 'ಸಿದ್ಧಪಡಿಸುತ್ತಿದ್ದೇನೆ…', hi: 'तैयार कर रहे हैं…' },
  wrongDoc: { en: 'This does not look like your {doc}. Please take a photo of your {doc}.', kn: 'ಇದು ನಿಮ್ಮ {doc} ತರಹ ಕಾಣುತ್ತಿಲ್ಲ. ದಯವಿಟ್ಟು ನಿಮ್ಮ {doc} ಫೋಟೋ ತೆಗೆಯಿರಿ.', hi: 'यह आपका {doc} नहीं लगता। कृपया अपने {doc} की फ़ोटो लें।' },
  takeAgain: { en: 'Take again', kn: 'ಮತ್ತೆ ತೆಗೆಯಿರಿ', hi: 'फिर से लें' },
  itIsMine: { en: 'It is my {doc}; type the details', kn: 'ಇದು ನನ್ನ {doc}; ವಿವರ ಟೈಪ್ ಮಾಡುವೆ', hi: 'यह मेरा {doc} है; जानकारी लिखूँगा' },
  notYours: { en: 'This name ({doc}) does not match your name ({you}). Schemes need your own documents.', kn: 'ಈ ಹೆಸರು ({doc}) ನಿಮ್ಮ ಹೆಸರಿಗೆ ({you}) ಹೊಂದುತ್ತಿಲ್ಲ. ಯೋಜನೆಗಳಿಗೆ ನಿಮ್ಮದೇ ದಾಖಲೆ ಬೇಕು.', hi: 'यह नाम ({doc}) आपके नाम ({you}) से मेल नहीं खाता। योजनाओं के लिए आपके अपने दस्तावेज़ चाहिए।' },
  notMine: { en: 'Not my document, retake', kn: 'ನನ್ನದಲ್ಲ, ಮತ್ತೆ ತೆಗೆಯಿರಿ', hi: 'मेरा नहीं, फिर से लें' },
  isMine: { en: 'It is mine; the name is written differently', kn: 'ನನ್ನದೇ; ಹೆಸರು ಬೇರೆ ರೀತಿ ಬರೆದಿದೆ', hi: 'मेरा ही है; नाम अलग लिखा है' },
  pdfMaking: { en: 'Making your documents PDF', kn: 'ನಿಮ್ಮ ದಾಖಲೆಗಳ PDF ಮಾಡುತ್ತಿದ್ದೇನೆ', hi: 'आपके दस्तावेज़ों की PDF बना रहे हैं' },
  s_mask: { en: 'Hide the Aadhaar number', kn: 'ಆಧಾರ್ ಸಂಖ್ಯೆ ಮುಚ್ಚುವುದು', hi: 'आधार नंबर छिपाना' },
  s_pdf: { en: 'Put the pages into one PDF', kn: 'ಪುಟಗಳನ್ನು ಒಂದು PDF ಮಾಡುವುದು', hi: 'पन्नों की एक PDF बनाना' },
  s_lock: { en: 'Lock it on this phone', kn: 'ಈ ಫೋನ್‌ನಲ್ಲೇ ಲಾಕ್ ಮಾಡುವುದು', hi: 'इसी फ़ोन पर लॉक करना' },
  s_send: { en: 'Send the locked copy to your file', kn: 'ಲಾಕ್ ಪ್ರತಿ ಫೈಲ್‌ಗೆ ಕಳಿಸುವುದು', hi: 'लॉक कॉपी फ़ाइल में भेजना' },
  pdfReady: { en: 'Your documents PDF is in your file. The desk opens it with your QR and PIN.', kn: 'ದಾಖಲೆಗಳ PDF ನಿಮ್ಮ ಫೈಲ್‌ನಲ್ಲಿದೆ. ನಿಮ್ಮ QR ಮತ್ತು PIN ಬಳಸಿ ಕೌಂಟರ್‌ನವರು ತೆರೆಯುತ್ತಾರೆ.', hi: 'दस्तावेज़ों की PDF आपकी फ़ाइल में है। काउंटर वाले आपके QR और PIN से खोलेंगे।' },
  pdfNoPhotos: { en: 'No photos on this page, so no PDF was made. Take the photos again to add one.', kn: 'ಈ ಪುಟದಲ್ಲಿ ಫೋಟೋ ಇಲ್ಲ, ಆದ್ದರಿಂದ PDF ಮಾಡಿಲ್ಲ. ಸೇರಿಸಲು ಮತ್ತೆ ಫೋಟೋ ತೆಗೆಯಿರಿ.', hi: 'इस पेज पर फ़ोटो नहीं, इसलिए PDF नहीं बनी। जोड़ने के लिए फिर से फ़ोटो लें।' },
  pdfNoAadhaar: { en: 'Aadhaar left out of the PDF because its number was not hidden.', kn: 'ಸಂಖ್ಯೆ ಮುಚ್ಚದ ಕಾರಣ ಆಧಾರ್ PDF ನಲ್ಲಿ ಇಲ್ಲ.', hi: 'नंबर नहीं छिपा, इसलिए आधार PDF में नहीं है।' },
  pdfFail: { en: 'Could not send the PDF. Your details are saved; the desk will see the originals.', kn: 'PDF ಕಳಿಸಲು ಆಗಲಿಲ್ಲ. ವಿವರ ಉಳಿದಿವೆ; ಕೌಂಟರ್‌ನವರು ಮೂಲ ನೋಡುತ್ತಾರೆ.', hi: 'PDF नहीं भेज पाए। जानकारी सेव है; काउंटर वाले असली देखेंगे।' },
  myCopy: { en: 'Save a copy on my phone', kn: 'ನನ್ನ ಫೋನ್‌ನಲ್ಲಿ ಪ್ರತಿ ಉಳಿಸಿ', hi: 'अपने फ़ोन पर कॉपी सेव करें' },
  tooBig: { en: 'Could not make it small enough; try a clearer, closer photo.', kn: 'ಸಾಕಷ್ಟು ಚಿಕ್ಕದು ಮಾಡಲು ಆಗಲಿಲ್ಲ; ಹತ್ತಿರದ ಸ್ಪಷ್ಟ ಫೋಟೋ ತೆಗೆಯಿರಿ.', hi: 'काफ़ी छोटा नहीं हो सका; पास से साफ़ फ़ोटो लें।' }
};
const FILENAME = { aadhaar: 'Aadhaar', pan: 'PAN', passbook: 'Passbook', quotation: 'Quotation' };
const ICON = {
  aadhaar: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M6 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4M14 10h4M14 13h3"/>',
  pan: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h10M7 12h6M7 15h4"/>',
  passbook: '<path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><path d="M5 18a2 2 0 0 1 2-2h11M9 8h6"/>',
  quotation: '<path d="M6 3h9l3 3v15l-2.5-1.5L13 21l-2.5-1.5L8 21l-2-1.5z"/><path d="M9 9h6M9 12h6M9 15h3"/>',
  camera: '<path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
  pdf: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h4"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const saved = new Set();
const photos = {}; // doc -> original photo, kept only in this page's memory for the ready-to-upload set
let ownerName = '';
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
    <div class="fields">${FIELDS[doc].map(f => `<div class="field"><label for="f-${doc}-${f}">${esc(t(doc === 'pan' && f === 'idLast4' ? 'f_pan4' : LABEL[f]))}</label><input id="f-${doc}-${f}" data-f="${f}" value="${esc(fields[f] ?? '')}" ${f === 'idLast4' ? 'class="mono" maxlength="4" autocomplete="off" inputmode="text"' : ''} ${f === 'amount' || f === 'dobOrYear' ? 'inputmode="numeric"' : ''} ${f === 'name' || f === 'vendor' ? 'autocapitalize="characters"' : ''}></div>`).join('')}</div>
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
  const pct = Math.round(n / total * 100);
  document.getElementById('prog').innerHTML = `<div class="ring" style="--p:${pct}" role="img" aria-label="${esc(t('ready').replace('{n}', n).replace('{t}', total))}"><b>${n}/${total}</b></div><div class="txt"><b>${esc(t('ready').replace('{n}', n).replace('{t}', total))}</b><span class="small muted">${esc(t('optional'))}</span></div>`;
}
async function capture(doc, how) {
  const box = document.querySelector(`[data-doc="${doc}"] .body`);
  if (how === 'reset') { box.innerHTML = actionsHtml(); setChip(doc, '', t('notAdded')); return; }
  if (how === 'type' || how === 'typemine') { confirmForm(doc, {}); document.querySelector(`[data-doc="${doc}"] .body`).dataset.typed = '1'; return; }
  const blob = how === 'sample' ? await sample(doc) : await pickFile(how === 'upload' ? 'uploadInput' : 'photoInput');
  if (!blob) return;
  photos[doc] = blob; // kept only in this page's memory, for the ready-to-upload set
  const thumb = URL.createObjectURL(blob); // shown on this page only
  box.innerHTML = `<div class="reading"><img class="thumb" src="${thumb}" alt=""><div class="spin" aria-hidden="true"></div><span class="small">${esc(t('reading'))}</span></div>`;
  try {
    let text = await readText(blob); // read here; the photo is not sent anywhere
    let fields = READERS[doc](text);
    const found = f => FIELDS[doc].filter(k => f[k]).length;
    if (!looksLike(doc, text) || found(fields) < FIELDS[doc].length) { // cards photographed sideways: try a quarter turn
      const turnedText = await readText(blob, 1), turned = READERS[doc](turnedText);
      if (looksLike(doc, turnedText) && (!looksLike(doc, text) || found(turned) > found(fields))) { text = turnedText; fields = turned; }
    }
    if (!looksLike(doc, text)) { wrongDoc(doc, thumb); return; } // a college ID, a ration card or another photo
    fields.isSample = how === 'sample';
    confirmForm(doc, fields, found(fields) ? '' : t('manual'), thumb);
  } catch { confirmForm(doc, {}, t('manual'), thumb); }
}
function wrongDoc(doc, thumb) {
  const label = info.need.find(x => x.id === doc)?.label || doc;
  const box = document.querySelector(`[data-doc="${doc}"] .body`);
  setChip(doc, 'bad', t('notAdded'));
  box.innerHTML = `<div class="reading"><img class="thumb" src="${thumb}" alt=""><span class="small err" style="margin:0">${esc(t('wrongDoc').replaceAll('{doc}', label))}</span></div>
    <div class="row" style="margin-top:10px"><button class="btn primary" type="button" data-act="photo">${ic('camera')}${esc(t('takeAgain'))}</button><button class="btn" type="button" data-act="upload">${ic('upload')}${esc(t('upload'))}</button></div>
    <div class="row"><button class="linkbtn" type="button" data-act="typemine">${esc(t('itIsMine').replace('{doc}', label))}</button></div>`;
}
async function save(doc) {
  const box = document.querySelector(`[data-doc="${doc}"] .body`);
  const v = Object.fromEntries([...box.querySelectorAll('[data-f]')].map(i => [i.dataset.f, i.value.trim()]));
  const err = !v.name && doc !== 'quotation' ? t('need') : v.idLast4 && !/^[0-9A-Za-z]{4}$/.test(v.idLast4) ? t('last4bad') : '';
  if (err) { box.querySelector('.err').textContent = err; return; }
  const fields = { ...v, typed: !!box.dataset.typed, name: v.name ? v.name.toUpperCase() : null, amount: v.amount ? Number(String(v.amount).replace(/[^\d]/g, '')) : null, isSample: !!box.dataset.sample };
  // Is this the owner's own document? Compare with the name given in the chat (and with documents already saved).
  if (doc !== 'quotation' && fields.name) {
    fields.nameCheck = compareNames(info.name || ownerName, fields.name);
    if (fields.nameCheck === 'unknown' && ownerName) fields.nameCheck = compareNames(ownerName, fields.name);
    if (fields.nameCheck === 'different' && !box.dataset.confirmed) {
      box.querySelector('.err').innerHTML = `${esc(t('notYours').replace('{doc}', fields.name).replace('{you}', info.name || ownerName))}<div class="row" style="margin-top:8px"><button class="btn sm" type="button" data-act="reset">${esc(t('notMine'))}</button><button class="btn sm" type="button" data-act="mine">${esc(t('isMine'))}</button></div>`;
      return;
    }
    fields.ownerConfirmed = !!box.dataset.confirmed;
  }
  try {
    await api('/api/wa-docs', { action: 'put', token, doc, fields });
    box.innerHTML = `<div class="savedline">${ic('check')}<span>${esc([fields.name, fields.idLast4 && (doc === 'pan' ? panMasked(fields.idLast4) : '…' + fields.idLast4), fields.vendor, fields.amount && '₹' + fields.amount.toLocaleString('en-IN')].filter(Boolean).join(' · '))}</span></div><div class="row"><button class="linkbtn" type="button" data-act="reset">${esc(t('retake'))}</button></div>`;
    if (fields.name && doc !== 'quotation') ownerName = ownerName || fields.name;
    setChip(doc, 'ok', t('saved')); saved.add(doc); renderSet(); document.querySelector(`[data-doc="${doc}"]`).classList.add('saved'); progress(); document.querySelector(`[data-doc="${doc}"] .head + .note`)?.remove();
  } catch (e) { box.querySelector('.err').textContent = e.message; }
}

/* ---------- ready-to-upload set: everything here happens on the phone ---------- */
const kb = b => Math.round(b.size / 1024);
async function toLimit(blob, limitKB) {
  const bmp = await createImageBitmap(blob);
  let scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  for (let round = 0; round < 6; round++) {
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * scale); cv.height = Math.round(bmp.height * scale);
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height);
    for (const q of [0.85, 0.75, 0.65, 0.55, 0.45]) {
      const out = await new Promise(r => cv.toBlob(r, 'image/jpeg', q));
      if (out.size <= limitKB * 1024) return { blob: out, width: cv.width, height: cv.height };
    }
    scale *= 0.8;
  }
  return null;
}
async function prepared(doc) {
  const limit = Number(document.getElementById('limit').value);
  let src = photos[doc];
  if (doc === 'aadhaar' && document.getElementById('cover').checked) {
    const m = await maskPhoto(src, { lang, required: true }); if (!m) return null; src = m.blob;
  }
  return toLimit(src, limit);
}
const fname = (doc, ext) => `${(ownerName || 'Saathi').replace(/[^A-Za-z0-9]+/g, '_')}_${FILENAME[doc] || doc}.${ext}`;
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
async function shareFiles(files) {
  if (navigator.canShare && navigator.canShare({ files })) { try { await navigator.share({ files, title: 'Documents' }); return true; } catch { return true; } }
  files.forEach(f => download(f, f.name)); return false;
}
function renderSet() {
  const box = document.getElementById('set'); if (!box) return;
  const docs = Object.keys(photos).filter(d => saved.has(d));
  if (!docs.length) { box.hidden = true; return; }
  const keep = { limit: document.getElementById('limit')?.value || '200', cover: document.getElementById('cover')?.checked || false };
  box.hidden = false;
  box.innerHTML = `<h2 id="set-h">${ic('pdf')}${esc(t('setTitle'))}</h2><p class="lead small">${esc(t('setLead'))}</p>
    <div class="fields"><div class="field"><label for="limit">${esc(t('sizeLabel'))}</label><select id="limit" class="sel">${[100, 200, 300, 500, 1024].map(v => `<option value="${v}" ${String(v) === keep.limit ? 'selected' : ''}>${v < 1024 ? v + ' KB' : '1 MB'}</option>`).join('')}</select></div>
    ${docs.includes('aadhaar') ? `<label class="check"><input type="checkbox" id="cover" ${keep.cover ? 'checked' : ''}> <span>${esc(t('coverLabel'))}</span></label>` : ''}</div>
    <ul class="doclist">${docs.map(d => `<li><span class="ok">${ic(d)}</span><div class="fname"><b>${esc(info.need.find(x => x.id === d)?.label || d)}</b><div class="small muted"><span>${esc(fname(d, 'jpg'))}</span> <span id="sz-${d}"></span></div></div>
      <button class="btn sm" type="button" data-set="save" data-d="${d}">${ic('download')}${esc(t('saveFile'))}</button><button class="btn sm" type="button" data-set="share" data-d="${d}" aria-label="${esc(t('share'))}">${ic('share')}</button></li>`).join('')}</ul>
    <div class="row" style="margin-top:12px"><button class="btn primary" type="button" data-set="pdf">${ic('pdf')}${esc(t('pdfAll'))}</button><button class="btn" type="button" data-set="shareall">${ic('share')}${esc(t('shareAll'))}</button></div>
    <p class="err" id="set-err" role="alert"></p>`;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-set]'); if (!b) return;
  const act = b.dataset.set, err = document.getElementById('set-err'); err.textContent = '';
  const label = b.innerHTML; b.disabled = true; b.innerHTML = `<span class="spin" aria-hidden="true"></span>${esc(t('preparing'))}`;
  try {
    const docs = act === 'save' || act === 'share' ? [b.dataset.d] : Object.keys(photos).filter(d => saved.has(d));
    const ready = [];
    for (const d of docs) { const p = await prepared(d); if (!p) { err.textContent = t('tooBig'); return; } ready.push({ d, ...p }); const sz = document.getElementById('sz-' + d); if (sz) sz.textContent = `· ${kb(p.blob)} KB`; }
    if (act === 'save') download(ready[0].blob, fname(ready[0].d, 'jpg'));
    else if (act === 'share' || act === 'shareall') await shareFiles(ready.map(r => new File([r.blob], fname(r.d, 'jpg'), { type: 'image/jpeg' })));
    else if (act === 'pdf') {
      const pages = await Promise.all(ready.map(async r => ({ jpeg: new Uint8Array(await r.blob.arrayBuffer()), width: r.width, height: r.height })));
      download(new Blob([makePdf(pages)], { type: 'application/pdf' }), `${(ownerName || 'Saathi').replace(/[^A-Za-z0-9]+/g, '_')}_documents.pdf`);
    }
  } catch (x) { err.textContent = x.message || t('tooBig'); }
  finally { b.disabled = false; b.innerHTML = label; }
});
document.addEventListener('change', e => { if (e.target.id === 'limit' || e.target.id === 'cover') Object.keys(photos).forEach(d => { const sz = document.getElementById('sz-' + d); if (sz) sz.textContent = ''; }); });

function render() {
  document.documentElement.lang = lang;
  document.getElementById('sub').textContent = t('title');
  document.querySelector('#lockpill span').textContent = t('onPhone');
  info.got.forEach(d => saved.add(d));
  app.innerHTML = `<div class="card"><span class="eyebrow">Saathi</span><h2 style="font-size:24px;margin-top:2px">${esc(t('title'))}</h2><p class="lead">${esc(info.village ? t('introVillage').replace('{v}', info.village) : t('intro'))}</p><div class="progress" id="prog" aria-live="polite"></div></div>
    ${info.need.map(d => `<section class="card doc ${saved.has(d.id) ? 'saved' : ''}" data-doc="${d.id}" aria-labelledby="t-${d.id}">
      <div class="head"><div class="icon">${ic(d.id)}</div><div class="title"><b id="t-${d.id}">${esc(d.label)}</b><span>${esc(t('h_' + d.id))}</span></div><span class="chip ${saved.has(d.id) ? 'ok' : ''}">${esc(saved.has(d.id) ? t('saved') : t('notAdded'))}</span></div>
      ${d.id === 'aadhaar' && !saved.has(d.id) ? `<div class="note">${ic('lock')}<span>${esc(t('maskedTip'))}</span></div>` : ''}
      <div class="body">${saved.has(d.id) ? `<div class="savedline">${ic('check')}<span>${esc(t('saved'))}</span></div><div class="row"><button class="linkbtn" type="button" data-act="reset">${esc(t('retake'))}</button></div>` : actionsHtml()}</div></section>`).join('')}
    <section class="card" id="set" hidden aria-labelledby="set-h"></section>`;
  progress();
  const dock = document.getElementById('dock'); dock.hidden = false; document.getElementById('finish').textContent = t('finish');
}
app.addEventListener('click', async e => {
  const act = e.target.closest('[data-act]')?.dataset.act; const doc = e.target.closest('[data-doc]')?.dataset.doc;
  if (act === 'save') return save(doc);
  if (act === 'mine') { e.target.closest('.body').dataset.confirmed = '1'; return save(doc); }
  if (act) return capture(doc, act);
});
/* ---------- the locked documents PDF ---------- */
const toB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64url = u8 => toB64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const PART = 512 * 1024; // characters per uploaded part (a multiple of 4, so each part decodes on its own)
let myPdf = null;
function stepList(done) {
  const all = ['s_mask', 's_pdf', 's_lock', 's_send'];
  return `<ul class="steps">${all.map((k, i) => `<li class="${i < done ? '' : 'wait'}">${i < done ? ic('check') : i === done ? '<span class="spin" aria-hidden="true"></span>' : ic('lock')}<span>${esc(t(k))}</span></li>`).join('')}</ul>`;
}
async function makeLockedPdf(box) {
  const docs = info.need.map(d => d.id).filter(d => saved.has(d) && photos[d]);
  if (!docs.length) return { note: t('pdfNoPhotos') };
  const show = n => { box.innerHTML = `<div class="lockbig">${ic('lock')}</div><h2 style="justify-content:center">${esc(t('pdfMaking'))}</h2>${stepList(n)}`; };
  show(0);
  const pages = []; let masked = false, note = '';
  for (const d of docs) {
    let src = photos[d];
    if (d === 'aadhaar') { const m = await maskPhoto(src, { lang, required: true }); if (!m) { note = t('pdfNoAadhaar'); continue; } src = m.blob; masked = true; }
    const p = await toLimit(src, 320); if (!p) continue;
    pages.push({ d, jpeg: new Uint8Array(await p.blob.arrayBuffer()), width: p.width, height: p.height });
  }
  if (!pages.length) return { note: note || t('pdfNoPhotos') };
  show(1);
  const pdf = makePdf(pages); myPdf = pdf;
  show(2);
  const raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const locked = toB64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, pdf)));
  show(3);
  const parts = Math.ceil(locked.length / PART);
  for (let i = 0; i < parts; i++) await api('/api/wa-docs', { action: 'pdf-part', token, part: i, data: locked.slice(i * PART, (i + 1) * PART) });
  await api('/api/wa-docs', { action: 'pdf-done', token, parts, size: pdf.length, iv: toB64(iv), key: b64url(raw), masked, pages: pages.map(p => ({ id: p.d, label: info.need.find(x => x.id === p.d)?.label || p.d })) });
  show(4);
  return { ok: true, note };
}
document.getElementById('finish').addEventListener('click', async e => {
  e.target.disabled = true;
  document.getElementById('dock').hidden = true;
  app.innerHTML = '<div class="card finish" id="fin" aria-live="polite"></div>';
  const box = document.getElementById('fin');
  let pdf = {};
  try { pdf = await makeLockedPdf(box); } catch { pdf = { note: t('pdfFail') }; }
  try {
    const r = await api('/api/wa-docs', { action: 'done', token });
    box.innerHTML = `<div class="lockbig">${ic('check')}</div><h2 style="justify-content:center">${esc(t('saved'))}</h2>
      <p class="lead">${esc(t(r.pushed === false ? 'nudge' : 'done'))}</p>
      ${pdf.ok ? `<div class="note ok" style="text-align:left">${ic('lock')}<span>${esc(info.village ? t('pdfVillage').replace('{v}', info.village) : t('pdfReady'))}</span></div>` : ''}
      ${pdf.note ? `<div class="note warn" style="text-align:left">${ic('lock')}<span>${esc(pdf.note)}</span></div>` : ''}
      ${myPdf ? `<div class="row" style="justify-content:center;margin-top:16px"><button class="btn" type="button" id="mine">${ic('download')}${esc(t('myCopy'))}</button></div>` : ''}`;
    document.getElementById('mine')?.addEventListener('click', () => download(new Blob([myPdf], { type: 'application/pdf' }), `${(ownerName || info.name || 'Saathi').replace(/[^A-Za-z0-9]+/g, '_')}_documents.pdf`));
  } catch (err) { box.innerHTML = `<p class="err">${esc(err.message)}</p>`; document.getElementById('dock').hidden = false; e.target.disabled = false; }
});
(async () => {
  try { info = await api('/api/wa-docs', { action: 'get', token }); lang = info.lang || 'en'; render(); warmUp(); }
  catch (e) { app.innerHTML = `<div class="card"><h2>Saathi</h2><p class="lead">${esc(e.message)}</p></div>`; }
})();
