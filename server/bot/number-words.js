// Amounts said in words, as voice notes often come: "fifty thousand", "डेढ़ लाख", "ಐವತ್ತು ಸಾವಿರ", "pachas hazaar" -> "50 thousand",
// "1.5 लाख", "50 ಸಾವಿರ". Only the numbers change; engine.js parseAmount does the sum, and the owner confirms every amount.
// A word that is not in these lists stays as it is, so an amount that is not understood is asked again, not guessed.
const norm = s => String(s).normalize('NFC').replace(/[\u093C\u200C\u200D]/g, '');   // ज़ and ज are the same here
const WORDS = new Map(), add = (words, value) => words.split('/').forEach(w => WORDS.set(norm(w), value));
const count = (list, from = 1) => list.split(' ').forEach((w, i) => add(w, from + i));

count('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen');
'twenty thirty forty/fourty fifty sixty seventy eighty ninety'.split(' ').forEach((w, i) => add(w, 20 + i * 10));
add('half', 0.5);

count('एक दो तीन चार पांच/पाँच छह/छः/छे/छ सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह/पन्द्रह सोलह सत्रह अठारह/अट्ठारह उन्नीस बीस '
  + 'इक्कीस बाईस/बाइस तेईस/तेइस चौबीस पच्चीस छब्बीस सत्ताईस/सत्ताइस अट्ठाईस/अठ्ठाईस/अट्ठाइस उनतीस/उन्तीस तीस '
  + 'इकतीस/इकत्तीस बत्तीस तैंतीस/तेंतीस चौंतीस/चौतीस पैंतीस/पैतीस छत्तीस सैंतीस/सैतीस अड़तीस उनतालीस/उन्तालीस चालीस '
  + 'इकतालीस बयालीस/बयालिस तैंतालीस/तैतालीस चौवालीस/चवालीस पैंतालीस/पैतालीस/पैंतालिस छियालीस सैंतालीस/सैतालीस अड़तालीस उनचास/उन्चास पचास '
  + 'इक्यावन बावन तिरपन/तिरेपन चौवन/चौअन पचपन छप्पन सत्तावन अट्ठावन/अठावन उनसठ साठ '
  + 'इकसठ बासठ तिरसठ/तिरेसठ चौंसठ/चौसठ पैंसठ/पैसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर '
  + 'इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी/उन्यासी अस्सी '
  + 'इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी/अठासी नवासी नब्बे '
  + 'इक्यानवे बानवे तिरानवे चौरानवे पचानवे/पंचानवे छियानवे सत्तानवे अट्ठानवे/अठानवे निन्यानवे');
add('आधा', 0.5); add('डेढ़/देढ़', 1.5); add('ढाई/अढ़ाई', 2.5);

count('ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು/ಒಂಭತ್ತು ಹತ್ತು ಹನ್ನೊಂದು ಹನ್ನೆರಡು ಹದಿಮೂರು ಹದಿನಾಲ್ಕು ಹದಿನೈದು ಹದಿನಾರು ಹದಿನೇಳು ಹದಿನೆಂಟು ಹತ್ತೊಂಬತ್ತು');
// 20, 30 ... 90 and what they become before one to nine: ಮೂವತ್ತು, ಮೂವತ್ತೈದು
['ಇಪ್ಪತ್', 'ಮೂವತ್', 'ನಲವತ್/ನಲ್ವತ್', 'ಐವತ್', 'ಅರವತ್/ಅರುವತ್', 'ಎಪ್ಪತ್', 'ಎಂಬತ್/ಎಂಭತ್', 'ತೊಂಬತ್/ತೊಂಭತ್'].forEach((stems, i) => stems.split('/').forEach(s => {
  const ten = 20 + i * 10;
  add(s + 'ತು', ten);
  ['ತೊಂದು', 'ತೆರಡು', 'ಮೂರು', 'ನಾಲ್ಕು', 'ತೈದು', 'ತಾರು', 'ತೇಳು', 'ತೆಂಟು', 'ತೊಂಬತ್ತು'].forEach((end, k) => add(s + end, ten + k + 1));
  add(s + 'ತಮೂರು', ten + 3); add(s + 'ತನಾಲ್ಕು', ten + 4);
}));
add('ಅರ್ಧ', 0.5); add('ಒಂದೂವರೆ', 1.5); add('ಎರಡೂವರೆ', 2.5); add('ಮೂರೂವರೆ', 3.5); add('ನಾಲ್ಕೂವರೆ', 4.5);
add('ಇನ್ನೂರು', 200); add('ಮುನ್ನೂರು', 300); add('ನಾನೂರು', 400); add('ಐನೂರು/ಐದುನೂರು', 500); add('ಆರುನೂರು/ಆರ್ನೂರು', 600); add('ಏಳುನೂರು/ಏಳ್ನೂರು', 700); add('ಎಂಟುನೂರು/ಎಂಟ್ನೂರು', 800); add('ಒಂಬೈನೂರು', 900);

const TENS = new Set(['twenty', 'thirty', 'forty', 'fourty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']);   // said as two words: thirty five
count('ఒకటి/ఒక/ఒక్క రెండు మూడు నాలుగు ఐదు/అయిదు ఆరు ఏడు ఎనిమిది తొమ్మిది పది పదకొండు పన్నెండు పదమూడు పద్నాలుగు/పధ్నాలుగు పదిహేను పదహారు పదిహేడు పద్దెనిమిది పంతొమ్మిది/పందొమ్మిది');
['ఇరవై', 'ముప్పై', 'నలభై', 'యాభై', 'అరవై', 'డెబ్బై/డెభ్బై', 'ఎనభై', 'తొంభై/తొంబై'].forEach((w, i) => { add(w, 20 + i * 10); w.split('/').forEach(x => TENS.add(norm(x))); });
add('అర', 0.5); add('ఒకటిన్నర', 1.5); add('రెండున్నర', 2.5); add('మూడున్నర', 3.5); add('నాలుగున్నర', 4.5);
// On their own these already mean "one": లక్ష యాభై వేలు = 1,50,000
const ALONE = new Map([['లక్ష', '1 లక్ష'], ['లక్షన్నర', '1.5 లక్ష'], ['వెయ్యి', '1 వెయ్యి'], ['వంద', '1 వంద'], ['నూట', '1 వంద']].map(([w, v]) => [norm(w), v]));

// Hindi, Kannada and Telugu typed in English letters. Some are also English words ("do", "das"), so they count only right
// before a unit: "do lakh" is 2 lakh, "I do 35000" is not.
const LOOSE = new Map(), loose = (words, value) => words.split('/').forEach(w => LOOSE.set(w, value));
'ek do teen/tin char/chaar paanch/panch/paach/pach che/chhe/chah/chhah saat aath/aat nau das/dus gyarah/gyara barah/bara terah/tera chaudah/chauda pandrah/pandra solah/sola satrah/satra atharah/athara unnis/unnees'.split(' ').forEach((w, i) => loose(w, i + 1));
['bees/bis', 'tees/tis', 'chalis/chaalis/chalees', 'pachas/pachaas/pachass', 'saath/sath', 'sattar', 'assi/assee', 'nabbe/nabbay'].forEach((w, i) => loose(w, 20 + i * 10));
loose('pachis/pachees/pacchis/pachchis', 25); loose('paintis/paintees/pentis', 35); loose('paintalis/paintaalis/paintalees', 45); loose('pachpan', 55); loose('painsath', 65); loose('pachhattar/pachattar', 75); loose('pachasi', 85); loose('pachanve/panchanve', 95);
loose('aadha/adha', 0.5); loose('dedh/ded/derh', 1.5); loose('dhai/dhaai/adhai', 2.5);
'ondu eradu/yeradu mooru/muru nalku/naalku aidu/aydu aaru/aru elu/yelu entu/yentu ombattu/ombathu hattu/hathu'.split(' ').forEach((w, i) => loose(w, i + 1));
loose('hadinaidu', 15);
['ippattu/ippathu', 'muvattu/moovattu/muvathu', 'nalavattu/nalvattu/nalavathu', 'aivattu/ayvattu/aivathu', 'aravattu/aruvattu/aravathu', 'eppattu/eppathu', 'embattu/embathu', 'tombattu/tombathu'].forEach((w, i) => { loose(w, 20 + i * 10); loose(w.split('/').map(x => x.replace(/u$/, 'aidu')).join('/'), 25 + i * 10); });
loose('ondoovare/onduvare', 1.5); loose('eraduvare/eradoovare', 2.5);
'okati/oka rendu moodu/mudu naalugu/nalugu aidu/ayidu aaru/aru edu/yedu enimidi tommidi/thommidi padi'.split(' ').forEach((w, i) => loose(w, i + 1));
loose('padihenu', 15);
['iravai/iravay', 'muppai/muppay', 'nalabhai/nalabai', 'yabhai/yaabhai/yabai/yaabai', 'aravai/aravay', 'debbai/dabbai', 'enabhai/enabai', 'tombhai/thombai/tombai'].forEach((w, i) => { loose(w, 20 + i * 10); w.split('/').forEach(x => TENS.add(x)); });
const UNITS = new Map(Object.entries({ hazaar: 'thousand', hazar: 'thousand', hajar: 'thousand', hajaar: 'thousand', savira: 'thousand', saavira: 'thousand', velu: 'thousand', vela: 'thousand', veyyi: 'thousand',
  laksha: 'lakh', lakshalu: 'lakh', lakshala: 'lakh', laakh: 'lakh', lakhs: 'lakh', lakh: 'lakh', lac: 'lakh', lacs: 'lakh', sau: 'hundred', nooru: 'hundred', vandalu: 'hundred', vandala: 'hundred', thousand: 'thousand', hundred: 'hundred', karod: 'crore', crore: 'crore' }));

const BEFORE = new Map([['सवा', 0.25], ['साढ़े', 0.5], ['पौने', -0.25], ['sava', 0.25], ['sadhe', 0.5], ['saadhe', 0.5], ['saade', 0.5], ['paune', -0.25]].map(([w, v]) => [norm(w), v]));   // साढ़े तीन = 3.5

export function wordsToDigits(text) {
  const parts = norm(String(text || '').toLowerCase()).match(/[\p{L}\p{M}]+|[^\p{L}\p{M}]+/gu) || [], out = [];
  const near = i => (/^[\s-]+$/.test(parts[i + 1] || '') ? parts[i + 2] : undefined);   // the next word, if only a space or hyphen is between
  for (let i = 0; i < parts.length; i++) {
    const w = parts[i];
    const after = /\d\s*$/.test(out.join('').slice(-12));   // a number is just before this word
    if (after && UNITS.has(w)) { out.push(UNITS.get(w)); continue; }
    if (!after && ALONE.has(w)) { out.push(ALONE.get(w)); continue; }
    const extra = BEFORE.get(w), at = extra === undefined ? i : near(i) === undefined ? -1 : i + 2, first = parts[at];
    let n = WORDS.get(first) ?? LOOSE.get(first), end = at;
    if (n === undefined) {
      out.push(w);
      // A Telugu "twenty, thirty ..." that was misheard: the five after it alone would be a wrong amount, so leave it unread
      if (/(బై|భై|ప్పై|మై)$/.test(w) && WORDS.has(near(i))) { out.push(parts[i + 1], parts[i + 2]); i += 2; }
      continue;
    }
    const one = WORDS.get(near(end)) ?? LOOSE.get(near(end));
    if (TENS.has(first) && Number.isInteger(one) && one >= 1 && one <= 9) { n += one; end += 2; }   // thirty five, thirty-five, ముప్పై ఐదు
    if (!WORDS.has(first) && !UNITS.has(near(end))) { out.push(w); continue; }
    out.push(String(n + (extra || 0))); i = end;
  }
  return out.join('').replace(/(\d+) (?:ವರೆ|ವರೇ|న్నర)(?![\p{L}\p{M}])/gu, (_, n) => String(Number(n) + 0.5))   // ಒಂದು ವರೆ, written apart
    .replace(/(\d+) and (?:a )?0\.5\b/g, (_, n) => String(Number(n) + 0.5));   // two and a half lakh
}
