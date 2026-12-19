// Sample applicants of the open demo village (demoLogin in lib/portal.js). Every one is marked "Sample".
//
// Village: Kodagahalli, Mandya taluk, Mandya district, Karnataka (Census 2011 village code 614313, per
// https://www.villagemaps.in/karnataka/kodagahalli-mandya-mandya-614313/). The applicants are fictional.
export const SAMPLE_VILLAGE = { state: 'KA', district: 'Mandya', block: 'Mandya', name: 'Kodagahalli', lgd: '' };

export const daysAgo = n => new Date(Date.now() - n * 86400_000).toISOString().slice(0, 10);

/** day: how many days ago they wrote to Saathi. until: the conversation stops at this step. The rest answers the bot's questions. */
export const SAMPLE_PEOPLE = () => [
  { id: 'gowramma', day: 34, lang: 'en', name: 'Gowramma', activity: 'food', years: 4, income: 42000, pay: 'mixed', bank: 24, amount: 150000, purpose: 'Grinder and packing machine', gender: 'F', category: 'OBC', age: 41, shg: 'y', familyIncome: 350000, scheme: 'mudra', vendor: 'Sri Lakshmi Machines', last4: ['4821', '7312', '0093'],
    to: 'disbursed', f: { bank: 'Canara Bank', branch: 'Mandya', ref: 'SAMPLE-0001', appliedOn: daysAgo(30), sanctioned: 150000, sanctionedOn: daysAgo(14), disbursed: 150000, disbursedOn: daysAgo(6) } },
  { id: 'ravi', day: 23, lang: 'en', name: 'Ravi Kumar', activity: 'fabrication', years: 7, income: 60000, pay: 'mostly_upi', bank: 24, amount: 300000, purpose: 'Welding machine', gender: 'M', category: 'General', age: 36, shg: 'n', scheme: 'mudra', vendor: 'Mandya Tools', last4: ['1190', '4406', '5528'],
    to: 'sanctioned', f: { bank: 'State Bank of India', branch: 'Mandya', ref: 'SAMPLE-0002', appliedOn: daysAgo(20), sanctioned: 250000, sanctionedOn: daysAgo(4) } },
  { id: 'shanthamma', day: 12, lang: 'kn', name: 'Shanthamma', activity: 'tailoring', years: 7, income: 18000, pay: 'mixed', bank: 24, amount: 100000, purpose: 'Sewing machines', gender: 'F', category: 'OBC', age: 45, shg: 'y', scheme5y: 'n', familyIncome: 175000, scheme: 'vishwakarma', last4: ['6654', '2087', '7741'],
    to: 'review', f: { bank: 'Common Service Centre', branch: 'Mandya', ref: 'SAMPLE-0003', appliedOn: daysAgo(9) } },
  { id: 'manjunath', day: 5, lang: 'kn', name: 'Manjunath', activity: 'vending', years: 1.5, income: 15000, pay: 'mostly_cash', bank: 9, amount: 15000, purpose: 'Stock for the cart', gender: 'M', category: 'SC', age: 29, shg: 'n', familyIncome: 175000, scheme: 'svanidhi', last4: ['3307', '9152', '1126'],
    to: 'applied', f: { bank: 'Common Service Centre', branch: 'Mandya', ref: 'SAMPLE-0004', appliedOn: daysAgo(3) } },
  { id: 'kavya', login: true, day: 4, lang: 'en', name: 'Kavya', activity: 'Beauty parlour', sector: 'service', years: 4, income: 28000, pay: 'mostly_upi', bank: 24, amount: 80000, purpose: 'Chair, mirror and steamer', gender: 'F', category: 'General', age: 31, shg: 'n', familyIncome: 350000, scheme: 'mudra', vendor: 'Beauty World', last4: ['2245', '6018', '3390'],
    to: 'applied', f: { bank: 'Canara Bank', branch: 'Mandya', ref: 'SAMPLE-0009', appliedOn: daysAgo(2) } },
  { id: 'lakshmi', day: 2, lang: 'hi', name: 'Lakshmi', activity: 'dairy', years: 4, income: 24000, pay: 'mostly_cash', bank: 24, amount: 80000, purpose: 'One more cow', gender: 'F', category: 'OBC', age: 38, shg: 'y', familyIncome: 175000, scheme: 'shg', last4: ['8873', '5540', '6612'], to: 'docs_ready' },
  { id: 'nagaraju', day: 1, lang: 'en', name: 'Nagaraju', activity: 'artisan', years: 7, income: 22000, pay: 'mixed', bank: 24, amount: 100000, purpose: 'Tool kit and wood', gender: 'M', category: 'OBC', age: 50, shg: 'n', scheme5y: 'n', scheme: 'vishwakarma', last4: ['7209', '3384', '4471'], to: 'docs_ready', followUp: daysAgo(0) },
  { id: 'prakash', day: 0.1, lang: 'en', name: 'Prakash', activity: 'repair', years: 1.5, income: 20000, pay: 'mostly_upi', bank: 9, amount: 50000, purpose: 'Tools and stock', gender: 'M', category: 'General', age: 27, shg: 'n', scheme: 'mudra', until: 'q:gender', to: 'interested', followUp: daysAgo(0) },
  { id: 'savitha', day: 46, lang: 'en', name: 'Savitha', activity: 'food', years: 4, income: 35000, pay: 'mixed', bank: 24, amount: 300000, purpose: 'Flour mill', gender: 'F', category: 'SC', age: 34, shg: 'y', familyIncome: 350000, scheme: 'mudra', vendor: null, last4: ['5561', '8120', '9907'],
    to: 'not_approved', f: { bank: 'Canara Bank', branch: 'Mandya', ref: 'SAMPLE-0007', appliedOn: daysAgo(40), reason: 'No quotation for the machine. Apply again with one.' } }
];

/** Takes a sample person through the real bot, in memory. Returns the bot state and the chat, dated when they "wrote". */
export async function talk(bot, line, key, village, s) {
  let st = bot.newState(key, null), t = Date.now() - s.day * 86400_000, titles = {}; const chat = [];
  const tick = sec => { t += sec * 1000; return new Date(Math.min(t, Date.now())).toISOString(); };
  const say = async input => {
    const n = st.audit.length;
    chat.push({ who: 'applicant', at: tick(25), text: input.kind === 'choice' ? titles[input.id] || input.id : input.text });
    const r = await bot.handle(st, input, { baseUrl: 'https://saathi.local' });
    st = r.state; const at = tick(2);
    st.audit.slice(n).forEach(a => { a.at = at; });
    titles = Object.fromEntries(r.out.flatMap(m => m.buttons || m.rows || []).map(o => [o.id, o.title]));
    chat.push(...r.out.map(m => ({ ...line(m), at })));
  };
  const text = v => say({ kind: 'text', text: String(v) }), tap = id => say({ kind: 'choice', id });
  await text(`village ${village.code}`);
  await tap('lang:' + s.lang); await tap('con:yes');
  const ans = { stage: 'running', place: 'Kodagahalli, Mandya', area: 'rural', state: 'KA', loans: 'none', ...s };
  for (let i = 0; i < 60 && st.step !== 'post' && st.step !== s.until; i++) {
    const q = st.step.startsWith('q:') ? st.step.slice(2) : null;
    if (q) await (titles[`${q}:${ans[q]}`] ? tap(`${q}:${ans[q]}`) : text(ans[q]));
    else if (st.step === 'confirm') await tap('amt:yes');
    else if (st.step === 'summary') await tap('sum:ok');
    else if (st.step === 'pick') await tap(titles['pick:' + s.scheme] ? 'pick:' + s.scheme : 'pick:best');
    else if (st.step === 'afford') await tap(s.f?.sanctioned ? 'aff:keep' : 'aff:safe');
    else if (st.step === 'docs') {
      const at = tick(180), name = s.name.toUpperCase(), [a, p, b] = s.last4;
      const D = { aadhaar: { name, idLast4: a }, pan: { name, idLast4: p }, passbook: { name, idLast4: b }, quotation: s.vendor ? { vendor: s.vendor, amount: st.profile.acceptedAmount || s.amount } : null };
      for (const d of st.photoDocs) if (D[d]) { st.docs[d] = { ...D[d], isSample: true, at }; st.audit.push({ at, t: '', text: `${d}: read on the owner's phone and confirmed by the owner` }); }
      await tap('docs:done');
    } else if (st.step === 'mismatch') await tap('mm:mine');
    else if (st.step === 'approve') await tap('app:yes');
    else break;
  }
  if (st.approvedIso) st.approvedIso = new Date(Math.min(t, Date.now())).toISOString();
  return { st, chat };
}

/** The steps a village Saathi or bank would have recorded, on the sample's own dates. */
export function historyOf(s, village) {
  const f = s.f || {}, owner = 'Village Saathi', bank = f.bank || '', rs = n => '₹' + n.toLocaleString('en-IN');
  const start = Date.now() - s.day * 86400_000, on = d => `${d}T05:30:00.000Z`, after = n => new Date(Date.parse(on(f.appliedOn)) + n * 86400_000).toISOString();
  const h = [{ at: new Date(start + 25000).toISOString(), by: 'Saathi WhatsApp', what: `Joined with village code ${village.code}` }];
  if (s.to === 'interested') return h;
  h.push({ at: new Date(start + 1200_000).toISOString(), by: 'Saathi WhatsApp', what: 'Application ready with documents' });
  if (f.appliedOn) h.push({ at: on(f.appliedOn), by: owner, what: `Moved to Applied at ${bank}, ${f.branch} (ref ${f.ref})` });
  if (['review', 'sanctioned', 'disbursed', 'not_approved'].includes(s.to)) h.push({ at: after(2), by: bank, what: 'Moved to Under review' });
  if (f.sanctionedOn) h.push({ at: on(f.sanctionedOn), by: bank, what: `Moved to Sanctioned: ${rs(f.sanctioned)}` });
  if (f.disbursedOn) h.push({ at: on(f.disbursedOn), by: bank, what: `Moved to Disbursed: ${rs(f.disbursed)}` });
  if (s.to === 'not_approved') h.push({ at: after(12), by: bank, what: `Moved to Not approved: ${f.reason}` });
  return h;
}

/* ---------- for scripts/seed-demo.mjs (local, with logins) ---------- */
export const SAMPLE_APPS = () => [
  { name: 'Gowramma', activity: 'Pickle and papad unit (SHG)', schemeId: 'mudra', amount: 150000, purpose: 'Grinder and packing machine', to: 'disbursed', f: { bank: 'Canara Bank', branch: 'Mandya', ref: 'SAMPLE-0001', appliedOn: daysAgo(30), sanctioned: 150000, sanctionedOn: daysAgo(14), disbursed: 150000, disbursedOn: daysAgo(6) } },
  { name: 'Ravi Kumar', activity: 'Welding shop', schemeId: 'mudra', amount: 300000, purpose: 'Welding machine', to: 'sanctioned', f: { bank: 'State Bank of India', branch: 'Mandya', ref: 'SAMPLE-0002', appliedOn: daysAgo(20), sanctioned: 250000, sanctionedOn: daysAgo(4) } },
  { name: 'Shanthamma', activity: 'Tailoring', schemeId: 'vishwakarma', amount: 100000, purpose: 'Sewing machines', to: 'review', f: { bank: 'Common Service Centre', branch: 'Mandya', appliedOn: daysAgo(9) } },
  { name: 'Manjunath', activity: 'Vegetable cart', schemeId: 'svanidhi', amount: 15000, purpose: 'Working capital', to: 'applied', f: { bank: 'Common Service Centre', branch: 'Mandya', ref: 'SAMPLE-0004', appliedOn: daysAgo(3) } },
  { name: 'Lakshmi', activity: 'Dairy (two cows)', schemeId: 'shg', amount: 80000, purpose: 'One more cow', to: 'docs_ready' },
  { name: 'Prakash', activity: 'Mobile repair', schemeId: 'mudra', amount: 50000, purpose: 'Tools and stock', to: 'interested', followUp: daysAgo(0) },
  { name: 'Savitha', activity: 'Flour mill', schemeId: 'standup', amount: 1200000, purpose: 'New flour mill', to: 'not_approved', f: { bank: 'Canara Bank', branch: 'Mandya', appliedOn: daysAgo(40), reason: 'Project report incomplete; asked to reapply with a quotation' } },
  { name: 'Nagaraju', activity: 'Carpentry', schemeId: 'vishwakarma', amount: 100000, purpose: 'Tool kit and wood', to: 'docs_ready', followUp: daysAgo(-3) }
];

/** The business owner of the sample logins: their Saathi QR file joins the village by village code, as from WhatsApp. */
export const SAMPLE_OWNER_FILE = sch => ({
  owner: { name: 'Kavya', activity: 'Beauty parlour', place: SAMPLE_VILLAGE.name, loanPurpose: 'Chair, mirror and steamer' },
  loan: { amount: 80000, scheme: sch.name }, chosen: { id: sch.id, name: sch.name, applyAt: sch.applyAt.en },
  documents: [{ id: 'aadhaar' }, { id: 'pan' }, { id: 'bank' }], sample: true
});

export const STAGE_ORDER = ['interested', 'docs_ready', 'applied', 'review', 'sanctioned', 'disbursed'];
export const stepsTo = to => (to === 'not_approved' ? ['applied', 'review', 'not_approved'] : STAGE_ORDER.slice(1, STAGE_ORDER.indexOf(to) + 1));
