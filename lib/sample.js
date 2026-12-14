// Sample applications for the demo village. Used by scripts/seed-demo.mjs (local) and by the
// "Try with sample data" logins on the live site (demoLogin in lib/portal.js). Every one is marked "Sample".
//
// Village: Kodagahalli, Mandya taluk, Mandya district, Karnataka (Census 2011 village code 614313, per
// https://www.villagemaps.in/karnataka/kodagahalli-mandya-mandya-614313/). The applicants are fictional.
export const SAMPLE_VILLAGE = { state: 'KA', district: 'Mandya', block: 'Mandya', name: 'Kodagahalli', lgd: '' };

export const daysAgo = n => new Date(Date.now() - n * 86400_000).toISOString().slice(0, 10);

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
