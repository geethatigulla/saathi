// Business rules Saathi may quote: GST, Udyam and late payment. Each line was read on the official page listed under it.
// The Saathi team compares them once a month in Admin > Schemes, like the schemes: "Still correct" resets the count, and
// "Stop using" takes a topic out of the chat at once. After 60 days without a check the chat stops quoting it by itself.
// Changing what a rule says is done here, in the code; then set `checked` for that topic.
import * as store from './store.js';
import { istDay } from './time.js';
import { SchemeError } from './schemes.js';
import { SOON, OVERDUE, STALE } from '../../public/js/shared/schemes.js';

export const TOPICS = [
  {
    id: 'gst', name: 'GST registration', checked: '2026-12-26',
    facts: [
      'A business that sells only goods must register for GST when its sales in a financial year (April to March) cross ₹40 lakh. A business that sells services, or both goods and services, must register when they cross ₹20 lakh.',
      'Some states have lower limits. Goods only, ₹20 lakh: Arunachal Pradesh, Manipur, Meghalaya, Mizoram, Nagaland, Puducherry, Sikkim, Telangana, Tripura, Uttarakhand. Services, ₹10 lakh: Manipur, Mizoram, Nagaland, Tripura. The government asks everyone to confirm the limit for their own state on the GST portal before applying.',
      'Sales are counted together for everything run on the same PAN.',
      'Some must register whatever their sales are, for example: selling taxable goods to another state, selling through an online marketplace that collects tax, and selling only ice cream, pan masala or tobacco. A few of these have exemptions, so confirm on the GST portal or with a chartered accountant.',
      'Anyone below the limit may still register if they want to.',
      'Apply online at gst.gov.in: Services, then Registration, then New Registration. A sole owner needs: PAN, a photo, bank account details and proof of the business address (for example the latest electricity or water bill; the rent agreement if rented; a consent letter if the place belongs to family).',
      'Time: 7 working days if Aadhaar is verified in the application. Up to 30 days if it is not, or if an officer visits the place. A small business that passes on not more than ₹2.5 lakh of tax a month to registered buyers can choose the simplified registration, given by the system in 3 working days.',
      'If the officer asks for something, reply on the portal within 7 working days. If the application is rejected, correct what the order says and apply again.',
      'There is a simpler composition scheme for small sellers. Saathi does not have its present limits and rates, and it does not have the GST rate of any product or service: check gst.gov.in or ask a chartered accountant.',
      'GST helpdesk, free call: 1800-103-4786. Problems with the portal: selfservice.gstsystem.in.'
    ],
    sources: [['CBIC circular 257/03/2026-GST, 26 October 2026', 'https://taxinformation.cbic.gov.in/'], ['CBIC, GST: An Update (limits by state)', 'https://cbic-gst.gov.in/pdf/01052019-GST-An-Update.pdf'], ['GST portal', 'https://www.gst.gov.in/']]
  },
  {
    id: 'udyam', name: 'Udyam (MSME) registration', checked: '2026-12-26',
    facts: [
      'Udyam registration is free and paperless, and only on the government site udyamregistration.gov.in. Nobody may charge for it. Beware of fake sites and agents.',
      'It needs the Aadhaar number and PAN. A sole owner can use their own PAN. A GST number is needed only if GST law requires the business to have one. No documents are uploaded.',
      'The registration number is permanent and needs no renewal. One business can have only one Udyam registration, with all its activities in it.',
      'Micro: investment in machinery or equipment up to ₹2.5 crore and yearly sales up to ₹10 crore. Small: up to ₹25 crore and ₹100 crore. Medium: up to ₹125 crore and ₹500 crore. Both limits must be met.',
      'Shops and traders (retail and wholesale) can register too, but for them the benefit is only that their bank loan can count as priority sector lending.',
      'A very small business without a GST number or other required papers can use the Udyam Assist Platform, udyamassist.gov.in, through a bank or similar agency. For priority sector loans its certificate counts the same as Udyam.',
      'Udyam is not a loan and does not replace GST registration.',
      'Help and complaints: champions.gov.in.'
    ],
    sources: [['Udyam portal', 'https://udyamregistration.gov.in/'], ['Notification S.O. 1055(E), PAN and GSTIN', 'https://udyamregistration.gov.in/docs/225669.pdf'], ['Ministry note on retail and wholesale trade, 2 July 2021', 'https://udyamregistration.gov.in/docs/OM_regarding_inclusion_of_Traders02072021.pdf'], ['RBI, Lending to MSME sector', 'https://www.rbi.org.in/Scripts/BS_ViewMasCirculardetails.aspx?id=12500']]
  },
  {
    id: 'late', name: 'Buyers who pay late', checked: '2026-12-26',
    facts: [
      'A buyer must pay a micro or small business by the date agreed in writing, and that date cannot be later than 45 days after the goods or service were accepted. If nothing was agreed in writing, the buyer must pay within 15 days.',
      'The day of delivery counts as acceptance, unless the buyer objects in writing within 15 days.',
      'A buyer who pays late owes compound interest, added monthly, at 3 times the RBI bank rate, whatever the agreement says. The bank rate changes and Saathi does not have it: check rbi.org.in.',
      'This is for micro and small businesses with Udyam registration, so register before supplying. Medium businesses are not covered. Shops and traders who only buy and resell are not covered by this benefit under the ministry\'s 2021 note.',
      'A case is filed online at the MSME ODR portal, odr.msme.gov.in. The council should decide within 90 days. A buyer who challenges the decision in court must first deposit 75% of the amount.',
      'The law was amended in 2026 and some parts are not in force yet, so confirm the steps on odr.msme.gov.in before filing.',
      'Before filing: keep the bill, the order and proof of delivery, and ask the buyer for payment in writing.'
    ],
    sources: [['MSMED Act 2006, sections 2, 15 to 19', 'https://samadhaan.msme.gov.in/WriteReadData/DocumentFile/MSMED2006act.pdf'], ['MSME Samadhaan', 'https://samadhaan.msme.gov.in/'], ['MSME ODR portal', 'https://odr.msme.gov.in/'], ['Ministry note on retail and wholesale trade, 2 July 2021', 'https://udyamregistration.gov.in/docs/OM_regarding_inclusion_of_Traders02072021.pdf']]
  }
];
/** Where to send people for what Saathi has no checked rule about. The AI may name these sites and no others. */
export const OFFICIAL = 'Income tax: incometax.gov.in. GST: gst.gov.in. Udyam: udyamregistration.gov.in. Late payment: odr.msme.gov.in. Company and LLP filings: mca.gov.in. Food licence: foscos.fssai.gov.in. Provident fund: epfindia.gov.in. Employee insurance: esic.gov.in. Shop, trade and labour licences: the state government or local body office.';

const KEY = 'saathi:business', KEEP_LOG = 100;
const read = async () => JSON.parse(await store.get(KEY) || '{"rev":0,"items":{},"log":[]}');
/** Every topic as it stands on this day, with the team's checks. */
export function topicsOn(items, today) {
  return TOPICS.map(t => {
    const c = items[t.id] || {}, checkedOn = c.checkedOn > t.checked ? c.checkedOn : t.checked, age = Math.max(0, Math.round((Date.parse(today) - Date.parse(checkedOn)) / 86400_000));
    return { ...t, checkedOn, age, off: !!c.off, due: age >= STALE ? 'stale' : age >= OVERDUE ? 'overdue' : age >= SOON ? 'soon' : 'ok' };
  });
}
export const loadTopics = async () => topicsOn((await read()).items, istDay());
/** The topics as the AI reads them. One that is switched off or too old is named, without its rules, so that it is not guessed. */
export function businessFacts(topics) {
  return topics.map(t => (t.off || t.due === 'stale' ? `${t.name}: Saathi has no checked rules on this now. Give no rule, limit or time for it; name the official site.`
    : `${t.name}${t.due === 'overdue' ? ' (not checked lately: ask them to confirm on the official site)' : ''}\n${t.facts.map(f => `- ${f}`).join('\n')}`)).join('\n\n') + `\n\nOfficial places for everything else\n${OFFICIAL}`;
}

/* ---------- Admin > Schemes ---------- */
export async function adminTopics() {
  const d = await read();
  return { rev: d.rev, topics: topicsOn(d.items, istDay()).map(t => ({ ...t, sources: t.sources.map(([name, url]) => ({ name, url })) })), log: d.log.slice(-20).reverse() };
}
const WHAT = { ok: 'Checked: still correct', off: 'Stopped using it in the chat', on: 'Checked, and used in the chat again' };
export async function markTopic({ rev, id, what }) {
  const t = TOPICS.find(x => x.id === id);
  if (!t || !Object.hasOwn(WHAT, what)) throw new SchemeError(404, 'This is not in Saathi.');
  await store.withLock('saathi:lock:business', async () => {
    const d = await read();
    if (Number(rev) !== d.rev) throw new SchemeError(409, 'The list changed in another window. It is loaded again now: please look once more.');
    const item = d.items[id] = { ...d.items[id] };
    if (what === 'off') item.off = true; else { item.checkedOn = istDay(); if (what === 'on') delete item.off; }
    d.rev++; d.log = [...d.log, { at: new Date().toISOString(), id, name: t.name, what: [WHAT[what]] }].slice(-KEEP_LOG);
    await store.setKeep(KEY, JSON.stringify(d));
  }, 40);
  return adminTopics();
}
