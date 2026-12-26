// Safe document page opened from the Saathi WhatsApp chat.
// Each photo is read ON THIS PHONE (Tesseract.js). Saathi pulls out a few details (name, last 4 digits, year of birth,
// quotation seller and amount), the owner confirms or fixes them, and that text is sent (/api/wa-docs).
// On Finish the phone makes one PDF of the photos, hides the Aadhaar and bank account numbers except the last 4 digits, and locks the PDF here (AES-GCM)
// with a new random key. Saathi stores the locked copy; it keeps the key only until it puts it into the owner's QR link,
// then deletes it.
import { readText, warmUp, maskPhoto } from '../documents/mask.js';
import { makePdf } from '../documents/pdf.js';
import { compareNames, otherPerson, panMasked, ID_DOCS } from '../shared/engine.js';
import { TE } from '../shared/telugu.js';
import { READERS, looksLike } from '../documents/docread.js';

const token = location.hash.slice(1);
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let lang = 'en', info = null;
const W = {
  title: { en: 'Your <em>documents</em>', kn: 'ನಿಮ್ಮ <em>ದಾಖಲೆಗಳು</em>', hi: 'आपके <em>दस्तावेज़</em>' },
  safePage: { en: 'Safe page', kn: 'ಸುರಕ್ಷಿತ ಪುಟ', hi: 'सुरक्षित पेज' },
  t_phone: { en: 'Read and locked on this phone', kn: 'ಈ ಫೋನ್‌ನಲ್ಲೇ ಓದಿ, ಲಾಕ್ ಮಾಡುತ್ತೆ', hi: 'इसी फ़ोन पर पढ़ते और लॉक करते हैं' },
  t_aadhaar: { en: 'Aadhaar and bank account numbers hidden, except the last 4 digits', kn: 'ಆಧಾರ್ ಮತ್ತು ಬ್ಯಾಂಕ್ ಖಾತೆ ಸಂಖ್ಯೆ ಮುಚ್ಚುತ್ತೆ, ಕೊನೆಯ 4 ಅಂಕಿ ಬಿಟ್ಟು', hi: 'आधार और बैंक खाता नंबर छिपते हैं, आख़िरी 4 अंक छोड़कर' },
  t_open: { en: 'Opens only with your QR and PIN', kn: 'ನಿಮ್ಮ QR ಮತ್ತು PIN ಇದ್ದವರು ಮಾತ್ರ ತೆರೆಯಬಹುದು', hi: 'सिर्फ़ आपके QR और PIN वाला ही खोल सकता है' },
  t_openVillage: { en: 'Opens only for your village Saathi in {v}, or with your QR and PIN', kn: '{v} ಗ್ರಾಮದ ಸಾಥಿ, ಅಥವಾ ನಿಮ್ಮ QR ಮತ್ತು PIN ಇದ್ದವರು ಮಾತ್ರ ತೆರೆಯಬಹುದು', hi: 'सिर्फ़ {v} गाँव के साथी, या आपके QR और PIN वाले खोल सकते हैं' },
  pdfVillage: { en: 'Your village Saathi in {v} can now see your documents.', kn: '{v} ಗ್ರಾಮದ ಸಾಥಿ ಈಗ ನಿಮ್ಮ ದಾಖಲೆ ನೋಡಬಹುದು.', hi: '{v} गाँव के साथी अब आपके दस्तावेज़ देख सकते हैं।' },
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
  notYours: { en: 'This says {doc}, but this loan is for {you}. One loan takes one person\'s documents.', kn: 'ಇದರಲ್ಲಿ {doc} ಎಂದಿದೆ, ಆದರೆ ಈ ಸಾಲ {you} ಅವರದು. ಒಂದು ಸಾಲಕ್ಕೆ ಒಬ್ಬರದೇ ದಾಖಲೆ ಬೇಕು.', hi: 'इस पर {doc} है, पर यह लोन {you} का है। एक लोन में एक ही व्यक्ति के दस्तावेज़ चलते हैं।' },
  notSame: { en: 'This says {doc}, but your {other} says {you}. One loan takes one person\'s documents.', kn: 'ಇದರಲ್ಲಿ {doc} ಎಂದಿದೆ, ಆದರೆ ನಿಮ್ಮ {other} ಮೇಲೆ {you} ಎಂದಿದೆ. ಒಂದು ಸಾಲಕ್ಕೆ ಒಬ್ಬರದೇ ದಾಖಲೆ ಬೇಕು.', hi: 'इस पर {doc} है, पर आपके {other} पर {you} है। एक लोन में एक ही व्यक्ति के दस्तावेज़ चलते हैं।' },
  useMine: { en: 'Use my own document', kn: 'ನನ್ನ ದಾಖಲೆ ಬಳಸುವೆ', hi: 'अपना दस्तावेज़ दूँगा' },
  useThis: { en: 'Use this, remove the other', kn: 'ಇದನ್ನು ಬಳಸಿ, ಇನ್ನೊಂದು ತೆಗೆಯಿರಿ', hi: 'यह रखें, दूसरा हटाएँ' },
  nameHelp: { en: 'Your own card, but another name? Get it corrected, or skip it and show the original.', kn: 'ನಿಮ್ಮದೇ ಕಾರ್ಡ್, ಆದರೆ ಹೆಸರು ಬೇರೆಯೇ? ಸರಿಪಡಿಸಿಕೊಳ್ಳಿ, ಅಥವಾ ಬಿಟ್ಟು ಮೂಲ ದಾಖಲೆ ತೋರಿಸಿ.', hi: 'कार्ड आपका है पर नाम अलग है? उसे ठीक कराएँ, या छोड़ दें और असली दिखाएँ।' },
  needEng: { en: 'Type the name in English letters, as printed.', kn: 'ಕಾರ್ಡ್‌ನಲ್ಲಿರುವಂತೆ ಹೆಸರನ್ನು ಇಂಗ್ಲಿಷ್ ಅಕ್ಷರಗಳಲ್ಲಿ ಬರೆಯಿರಿ.', hi: 'नाम अंग्रेज़ी अक्षरों में लिखें, जैसा छपा है।' },
  pdfMaking: { en: 'Making your documents PDF', kn: 'ನಿಮ್ಮ ದಾಖಲೆಗಳ PDF ಮಾಡುತ್ತಿದ್ದೇನೆ', hi: 'आपके दस्तावेज़ों की PDF बना रहे हैं' },
  s_mask: { en: 'Hide the Aadhaar and account numbers', kn: 'ಆಧಾರ್ ಮತ್ತು ಖಾತೆ ಸಂಖ್ಯೆ ಮುಚ್ಚುವುದು', hi: 'आधार और खाता नंबर छिपाना' },
  s_pdf: { en: 'Put the pages into one PDF', kn: 'ಪುಟಗಳನ್ನು ಒಂದು PDF ಮಾಡುವುದು', hi: 'पन्नों की एक PDF बनाना' },
  s_lock: { en: 'Lock it on this phone', kn: 'ಈ ಫೋನ್‌ನಲ್ಲೇ ಲಾಕ್ ಮಾಡುವುದು', hi: 'इसी फ़ोन पर लॉक करना' },
  s_send: { en: 'Send the locked copy to your file', kn: 'ಲಾಕ್ ಪ್ರತಿ ಫೈಲ್‌ಗೆ ಕಳಿಸುವುದು', hi: 'लॉक कॉपी फ़ाइल में भेजना' },
  pdfReady: { en: 'Your documents PDF is in your file. The desk opens it with your QR and PIN.', kn: 'ದಾಖಲೆಗಳ PDF ನಿಮ್ಮ ಫೈಲ್‌ನಲ್ಲಿದೆ. ನಿಮ್ಮ QR ಮತ್ತು PIN ಬಳಸಿ ಕೌಂಟರ್‌ನವರು ತೆರೆಯುತ್ತಾರೆ.', hi: 'दस्तावेज़ों की PDF आपकी फ़ाइल में है। काउंटर वाले आपके QR और PIN से खोलेंगे।' },
  pdfNoPhotos: { en: 'No photos on this page, so no PDF was made. Take the photos again to add one.', kn: 'ಈ ಪುಟದಲ್ಲಿ ಫೋಟೋ ಇಲ್ಲ, ಆದ್ದರಿಂದ PDF ಮಾಡಿಲ್ಲ. ಸೇರಿಸಲು ಮತ್ತೆ ಫೋಟೋ ತೆಗೆಯಿರಿ.', hi: 'इस पेज पर फ़ोटो नहीं, इसलिए PDF नहीं बनी। जोड़ने के लिए फिर से फ़ोटो लें।' },
  pdfNoAadhaar: { en: 'Aadhaar left out of the PDF because its number was not hidden.', kn: 'ಸಂಖ್ಯೆ ಮುಚ್ಚದ ಕಾರಣ ಆಧಾರ್ PDF ನಲ್ಲಿ ಇಲ್ಲ.', hi: 'नंबर नहीं छिपा, इसलिए आधार PDF में नहीं है।' },
  pdfNoPassbook: { en: 'Passbook left out of the PDF because its account number was not hidden.', kn: 'ಖಾತೆ ಸಂಖ್ಯೆ ಮುಚ್ಚದ ಕಾರಣ ಪಾಸ್‌ಬುಕ್ PDF ನಲ್ಲಿ ಇಲ್ಲ.', hi: 'खाता नंबर नहीं छिपा, इसलिए पासबुक PDF में नहीं है।' },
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
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l3 3M13.5 9.5l2 2"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
};
const BRAND = '<svg viewBox="0 0 30 20" aria-hidden="true"><circle cx="10" cy="10" r="9.5" fill="#C6F432"/><circle cx="20" cy="10" r="8.7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>saathi';
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const saved = new Set();
const photos = {};  // doc -> the saved photo, kept only in this page's memory, for the PDF and the copies
const pending = {}; // doc -> a photo the owner has not confirmed yet; it joins photos only when they save
let ownerName = '';
const names = {};   // doc -> { name }, for the documents already in this loan
const FIELDS = { aadhaar: ['name', 'idLast4', 'dobOrYear'], pan: ['name', 'idLast4'], passbook: ['name', 'idLast4'], quotation: ['vendor', 'amount'] };
const LABEL = { name: 'f_name', idLast4: 'f_last4', dobOrYear: 'f_year', vendor: 'f_vendor', amount: 'f_amount' };
const t = k => W[k][lang] || (lang === 'te' && TE[W[k].en]) || W[k].en;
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

const cardOf = doc => document.querySelector(`[data-doc="${doc}"]`);
const bodyOf = doc => cardOf(doc).querySelector('.body');
const shot = src => (src ? `<div class="shot"><img src="${src}" alt=""></div>` : '');
/** One document is open at a time; null closes them all. */
function open(doc) {
  document.querySelectorAll('.d').forEach(c => { const on = c.dataset.doc === doc; c.classList.toggle('open', on); c.querySelector('.dh').setAttribute('aria-expanded', on); });
}
function confirmForm(doc, fields, note, thumb) {
  const box = bodyOf(doc);
  setChip(doc, '', t('toCheck'));
  box.innerHTML = `<div class="${thumb ? 'read' : ''}">${shot(thumb)}<div>
    <p class="ask ${note ? 'bad' : ''}">${esc(note || t('check'))}</p>
    <div class="fields">${FIELDS[doc].map(f => `<label class="field"><span>${esc(t(doc === 'pan' && f === 'idLast4' ? 'f_pan4' : LABEL[f]))}</span><input data-f="${f}" value="${esc(fields[f] ?? '')}" ${f === 'idLast4' ? 'class="mono" maxlength="4" autocomplete="off" inputmode="text"' : ''} ${f === 'amount' || f === 'dobOrYear' ? 'inputmode="numeric"' : ''} ${f === 'name' || f === 'vendor' ? 'autocapitalize="characters"' : ''}></label>`).join('')}</div>
    <div class="err" role="alert"></div></div></div>
    <div class="row"><button class="btn" type="button" data-act="save">${ic('check')}${esc(t('save'))}</button><button class="link" type="button" data-act="reset">${esc(t('retake'))}</button></div>
    <p class="tip">${ic('lock')}<span>${esc(t('onlySent'))}</span></p>`;
  box.dataset.sample = fields.isSample ? '1' : ''; box.dataset.typed = ''; box.dataset.read = fields.name || '';
}
function setChip(doc, cls, text) { const c = cardOf(doc).querySelector('.st'); c.className = 'st ' + cls; c.textContent = text; }
function actionsHtml(doc) {
  return `<div class="frame">${ic(doc)}<button class="btn" type="button" data-act="photo">${ic('camera')}${esc(t('photo'))}</button><button class="btn line" type="button" data-act="upload">${ic('upload')}${esc(t('upload'))}</button></div>
    ${doc === 'aadhaar' ? `<p class="tip">${ic('lock')}<span>${esc(t('maskedTip'))}</span></p>` : ''}
    <div class="alt"><button class="link" type="button" data-act="type">${esc(t('type'))}</button><button class="link" type="button" data-act="sample">${esc(t('sample'))}</button></div>`;
}
const savedHtml = src => `${shot(src)}<div class="row"><button class="link" type="button" data-act="reset">${esc(t('retake'))}</button></div>`;
function progress() {
  const n = saved.size, total = info.need.length;
  document.getElementById('prog').innerHTML = `<b aria-hidden="true">${n}<span>/${total}</span></b><div class="bars" aria-hidden="true">${info.need.map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div><span class="sr">${esc(t('ready').replace('{n}', n).replace('{t}', total))}</span>`;
  document.getElementById('finish').className = `btn ${n ? 'lime' : 'line'}`; // it stands out once there is something to send
}
async function capture(doc, how) {
  const box = bodyOf(doc);
  if (how === 'reset') { delete pending[doc]; box.innerHTML = actionsHtml(doc); setChip(doc, saved.has(doc) ? 'good' : '', t(saved.has(doc) ? 'saved' : 'notAdded')); return; }
  if (how === 'type' || how === 'typemine') { if (how === 'type') delete pending[doc]; confirmForm(doc, {}); box.querySelector('.ask').remove(); box.dataset.typed = '1'; box.querySelector('input').focus(); return; }
  const blob = how === 'sample' ? await sample(doc) : await pickFile(how === 'upload' ? 'uploadInput' : 'photoInput');
  if (!blob) return;
  pending[doc] = blob;
  const thumb = URL.createObjectURL(blob); // shown on this page only
  box.innerHTML = `${shot(thumb)}<p class="busy" role="status"><span class="spin s" aria-hidden="true"></span>${esc(t('reading'))}</p>`;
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
  setChip(doc, 'no', t('notAdded'));
  bodyOf(doc).innerHTML = `${shot(thumb)}<p class="ask bad" role="alert">${esc(t('wrongDoc').replaceAll('{doc}', label))}</p>
    <div class="row"><button class="btn" type="button" data-act="photo">${ic('camera')}${esc(t('takeAgain'))}</button><button class="btn line" type="button" data-act="upload">${ic('upload')}${esc(t('upload'))}</button></div>
    <div class="alt"><button class="link" type="button" data-act="typemine">${esc(t('itIsMine').replace('{doc}', label))}</button></div>`;
}
/** Another person's document leaves the page, as it left the file on the server. */
function removeDoc(k) {
  delete names[k]; delete photos[k]; delete pending[k]; saved.delete(k); if (!cardOf(k)) return;
  const card = cardOf(k); card.classList.remove('ok'); card.querySelector('.dot').textContent = String(info.need.findIndex(d => d.id === k) + 1).padStart(2, '0');
  card.querySelector('small').textContent = t('h_' + k); bodyOf(k).innerHTML = actionsHtml(k); setChip(k, '', t('notAdded'));
}
async function save(doc, replace = false) {
  const box = bodyOf(doc);
  const v = Object.fromEntries([...box.querySelectorAll('[data-f]')].map(i => [i.dataset.f, i.value.trim()]));
  const err = !v.name && doc !== 'quotation' ? t('need') : doc !== 'quotation' && compareNames(v.name, v.name) === 'unknown' ? t('needEng') : v.idLast4 && !/^[0-9A-Za-z]{4}$/.test(v.idLast4) ? t('last4bad') : '';
  if (err) { box.querySelector('.err').textContent = err; return; }
  const fields = { ...v, typed: !!box.dataset.typed, name: v.name ? v.name.toUpperCase() : null, amount: v.amount ? Number(String(v.amount).replace(/[^\d]/g, '')) : null, isSample: !!box.dataset.sample };
  // One loan, one person: the name must match the name given in the chat and the documents already here. The server checks it too.
  if (doc !== 'quotation') {
    fields.readName = box.dataset.read || null;
    const other = otherPerson(info.name, names, doc, fields.name);
    if (other && !(other.doc && replace)) {
      const label = info.need.find(x => x.id === other.doc)?.label || other.doc;
      box.querySelector('.err').innerHTML = `${esc(t(other.doc ? 'notSame' : 'notYours').replace('{doc}', fields.name).replace('{you}', other.name).replace('{other}', label))}<div class="row"><button class="btn line sm" type="button" data-act="reset">${esc(t('useMine'))}</button>${other.doc ? `<button class="btn line sm" type="button" data-act="replace">${esc(t('useThis'))}</button>` : ''}</div><small class="help">${esc(t('nameHelp'))}</small>`;
      return;
    }
  }
  try {
    await api('/api/wa-docs', { action: 'put', token, doc, fields, replace });
    if (replace) for (const k of ID_DOCS) if (k !== doc && names[k] && compareNames(names[k].name, fields.name) === 'different') removeDoc(k);
    if (doc !== 'quotation') names[doc] = { name: fields.name };
    if (pending[doc]) { photos[doc] = pending[doc]; delete pending[doc]; }
    if (fields.name && doc !== 'quotation') ownerName = ownerName || fields.name;
    saved.add(doc); setChip(doc, 'good', t('saved')); progress(); renderSet();
    const card = cardOf(doc); card.classList.add('ok'); card.querySelector('.dot').innerHTML = ic('check');
    card.querySelector('small').textContent = [fields.name, fields.idLast4 && (doc === 'pan' ? panMasked(fields.idLast4) : '…' + fields.idLast4), fields.vendor, fields.amount && '₹' + fields.amount.toLocaleString('en-IN')].filter(Boolean).join(' · ') || t('saved');
    box.innerHTML = savedHtml(photos[doc] && URL.createObjectURL(photos[doc]));
    const next = info.need.find(d => !saved.has(d.id))?.id || null; open(next);
    if (next) { cardOf(next).scrollIntoView({ block: 'start' }); cardOf(next).querySelector('.dh').focus({ preventScroll: true }); } else document.getElementById('finish').focus({ preventScroll: true });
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
  box.innerHTML = `<h2 id="set-h">${esc(t('setTitle'))}</h2><p>${esc(t('setLead'))}</p>
    <div class="fields"><label class="field"><span>${esc(t('sizeLabel'))}</span><select id="limit">${[100, 200, 300, 500, 1024].map(v => `<option value="${v}" ${String(v) === keep.limit ? 'selected' : ''}>${v < 1024 ? v + ' KB' : '1 MB'}</option>`).join('')}</select></label>
    ${docs.includes('aadhaar') ? `<label class="check"><input type="checkbox" id="cover" ${keep.cover ? 'checked' : ''}> <span>${esc(t('coverLabel'))}</span></label>` : ''}</div>
    <ul class="files">${docs.map(d => { const label = esc(info.need.find(x => x.id === d)?.label || d); return `<li><div><b>${label}</b><small>${esc(fname(d, 'jpg'))} <span id="sz-${d}"></span></small></div>
      <button class="btn line sm" type="button" data-set="save" data-d="${d}">${ic('download')}${esc(t('saveFile'))}</button><button class="btn line sm" type="button" data-set="share" data-d="${d}" aria-label="${esc(t('share'))}: ${label}">${ic('share')}</button></li>`; }).join('')}</ul>
    <div class="row"><button class="btn" type="button" data-set="pdf">${ic('pdf')}${esc(t('pdfAll'))}</button><button class="btn line" type="button" data-set="shareall">${ic('share')}${esc(t('shareAll'))}</button></div>
    <p class="err" id="set-err" role="alert"></p>`;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-set]'); if (!b) return;
  const act = b.dataset.set, err = document.getElementById('set-err'); err.textContent = '';
  const label = b.innerHTML; b.disabled = true; b.innerHTML = act === 'share' ? '<span class="spin s" aria-hidden="true"></span>' : `<span class="spin s" aria-hidden="true"></span>${esc(t('preparing'))}`;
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

function intro() {
  document.getElementById('intro').innerHTML = `<div class="in"><div class="line"><span class="brand">${BRAND}</span><span class="lockpill">${ic('lock')}${esc(t('safePage'))}</span></div>
    <div>${info?.name ? `<p class="eye">${esc(info.name)}</p>` : ''}<h1>${t('title')}</h1></div>
    ${info ? `<div class="ready" id="prog" aria-live="polite"></div>
    <ul class="trust">${['t_phone', 't_aadhaar', info.village ? 't_openVillage' : 't_open'].map(k => `<li>${ic(k === 't_phone' ? 'lock' : k === 't_aadhaar' ? 'aadhaar' : 'key')}<span>${esc(t(k).replace('{v}', info.village))}</span></li>`).join('')}</ul>` : ''}</div>`;
}
function render() {
  document.documentElement.lang = lang;
  document.title = `Saathi · ${t('title').replace(/<[^>]+>/g, '')}`;
  info.got.forEach(d => saved.add(d)); for (const [k, name] of Object.entries(info.names || {})) names[k] = { name };
  intro();
  app.innerHTML = `<ol class="dl">${info.need.map((d, i) => { const ok = saved.has(d.id); return `<li class="d ${ok ? 'ok' : ''}" data-doc="${d.id}">
      <button class="dh" type="button" data-act="open" aria-expanded="false" aria-controls="b-${d.id}"><span class="dot">${ok ? ic('check') : String(i + 1).padStart(2, '0')}</span><span><b>${esc(d.label)}</b><small>${esc(t('h_' + d.id))}</small></span><span class="st ${ok ? 'good' : ''}">${esc(t(ok ? 'saved' : 'notAdded'))}</span></button>
      <div class="body" id="b-${d.id}">${ok ? savedHtml() : actionsHtml(d.id)}</div></li>`; }).join('')}</ol>
    <section class="set" id="set" hidden aria-labelledby="set-h"></section>
    <p class="skip">${esc(t('optional'))}</p>`;
  progress(); open(info.need.find(d => !saved.has(d.id))?.id || null);
  document.getElementById('dock').hidden = false; document.getElementById('finish').textContent = t('finish');
}
app.addEventListener('click', async e => {
  const act = e.target.closest('[data-act]')?.dataset.act; const doc = e.target.closest('[data-doc]')?.dataset.doc;
  if (act === 'open') return open(cardOf(doc).classList.contains('open') ? null : doc);
  if (act === 'save') return save(doc);
  if (act === 'replace') return save(doc, true);
  if (act) return capture(doc, act);
});
/* ---------- the locked documents PDF ---------- */
const toB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64url = u8 => toB64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const PART = 512 * 1024; // characters per uploaded part (a multiple of 4, so each part decodes on its own)
let myPdf = null;
function stepList(done) {
  const all = ['s_mask', 's_pdf', 's_lock', 's_send'];
  return `<ul class="todo">${all.map((k, i) => `<li class="${i < done ? '' : 'wait'}">${i < done ? ic('check') : i === done ? '<span class="spin s" aria-hidden="true"></span>' : ic('lock')}<span>${esc(t(k))}</span></li>`).join('')}</ul>`;
}
/** Numbers that never go into the PDF in full. Without covering them, that page is left out. */
const HIDE = { aadhaar: { title: 'title', left: 'pdfNoAadhaar' }, passbook: { title: 'account', left: 'pdfNoPassbook' } };
async function makeLockedPdf(box) {
  const docs = info.need.map(d => d.id).filter(d => saved.has(d) && photos[d]);
  if (!docs.length) return { note: t('pdfNoPhotos') };
  const show = n => { box.innerHTML = `<div class="seal">${ic('lock')}</div><h2>${esc(t('pdfMaking'))}</h2>${stepList(n)}`; };
  show(0);
  const pages = [], hidden = [], notes = [];
  for (const d of docs) {
    let src = photos[d];
    if (HIDE[d]) { const m = await maskPhoto(src, { lang, required: true, title: HIDE[d].title }); if (!m) { notes.push(t(HIDE[d].left)); continue; } src = m.blob; hidden.push(d); }
    const p = await toLimit(src, 320); if (!p) continue;
    pages.push({ d, jpeg: new Uint8Array(await p.blob.arrayBuffer()), width: p.width, height: p.height });
  }
  const note = notes.join(' ');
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
  await api('/api/wa-docs', { action: 'pdf-done', token, parts, size: pdf.length, iv: toB64(iv), key: b64url(raw), masked: hidden.includes('aadhaar'), accountMasked: hidden.includes('passbook'), pages: pages.map(p => ({ id: p.d, label: info.need.find(x => x.id === p.d)?.label || p.d })) });
  show(4);
  return { ok: true, note };
}
document.getElementById('finish').addEventListener('click', async e => {
  e.target.disabled = true;
  document.getElementById('dock').hidden = true;
  document.body.classList.add('done'); scrollTo(0, 0);
  app.innerHTML = '<div class="fin" id="fin" aria-live="polite"></div>';
  const box = document.getElementById('fin');
  let pdf = {};
  try { pdf = await makeLockedPdf(box); } catch { pdf = { note: t('pdfFail') }; }
  try {
    const r = await api('/api/wa-docs', { action: 'done', token });
    box.innerHTML = `<div class="seal">${ic('check')}</div><h2>${esc(t('saved'))}</h2>
      <p>${esc(t(r.pushed === false ? 'nudge' : 'done'))}</p>
      ${pdf.ok ? `<div class="told">${ic('lock')}<span>${esc(info.village ? t('pdfVillage').replace('{v}', info.village) : t('pdfReady'))}</span></div>` : ''}
      ${pdf.note ? `<div class="told">${ic('pdf')}<span>${esc(pdf.note)}</span></div>` : ''}
      ${myPdf ? `<button class="btn line" type="button" id="mine">${ic('download')}${esc(t('myCopy'))}</button>` : ''}`;
    document.getElementById('mine')?.addEventListener('click', () => download(new Blob([myPdf], { type: 'application/pdf' }), `${(ownerName || info.name || 'Saathi').replace(/[^A-Za-z0-9]+/g, '_')}_documents.pdf`));
  } catch (err) { box.innerHTML = `<p class="err">${esc(err.message)}</p>`; document.getElementById('dock').hidden = false; e.target.disabled = false; }
});
(async () => {
  try { info = await api('/api/wa-docs', { action: 'get', token }); lang = info.lang || 'en'; render(); warmUp(); }
  catch (e) { intro(); app.innerHTML = `<div class="fin"><p role="alert">${esc(e.message)}</p></div>`; }
})();
