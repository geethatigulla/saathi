// Saathi rules engine. Shared by the browser pages and the server.
// Everything here is deterministic: eligibility, scoring and affordability never come from the AI.

export const RATE = 0.11; // indicative annual interest rate used for EMI estimates

/* ---------- months ---------- */
const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MF = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTH_KN = ['ಜನವರಿ', 'ಫೆಬ್ರವರಿ', 'ಮಾರ್ಚ್', 'ಏಪ್ರಿಲ್', 'ಮೇ', 'ಜೂನ್', 'ಜುಲೈ', 'ಆಗಸ್ಟ್', 'ಸೆಪ್ಟೆಂಬರ್', 'ಅಕ್ಟೋಬರ್', 'ನವೆಂಬರ್', 'ಡಿಸೆಂಬರ್'];

/** The 12 calendar months ending with last month. */
export function last12Months(ref = new Date()) {
  const out = [];
  for (let k = 12; k >= 1; k--) {
    const d = new Date(ref.getFullYear(), ref.getMonth() - k, 1);
    const m = d.getMonth();
    out.push({ key: `${d.getFullYear()}-${String(m + 1).padStart(2, '0')}`, m, s: MN[m], full: MF[m], y: String(d.getFullYear()) });
  }
  return out;
}

/* ---------- money helpers ---------- */
export const fmt = n => '₹' + Math.round(n || 0).toLocaleString('en-IN');
export const pctS = x => Math.round(x * 100) + '%';
const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);

export function emiOf(P, rate, n) { const r = rate / 12, f = Math.pow(1 + r, n); return P * r * f / (f - 1); }
export function maxPrincipal(cap, rate, n) { if (cap <= 0) return 0; const r = rate / 12, f = Math.pow(1 + r, n); return cap * (f - 1) / (r * f); }

/* ---------- official sources (paraphrased for the demo) ---------- */
export const DOCSRC = {
  mudra: { title: 'Pradhan Mantri MUDRA Yojana (PMMY)', url: 'https://www.mudra.org.in/' },
  pmegp: { title: 'PMEGP Scheme Guidelines (KVIC)', url: 'https://www.kviconline.gov.in/pmegpeportal/' },
  standup: { title: 'Stand-Up India Scheme', url: 'https://www.standupmitra.in/' },
  cgtmse: { title: 'CGTMSE Credit Guarantee Scheme', url: 'https://www.cgtmse.in/' }
};
export const SRC = {
  M1: { doc: 'mudra', sec: 'Who can borrow', text: 'Loans under PMMY are given to non-corporate, non-farm small and micro enterprises for <mark>income-generating activities in manufacturing, trading and services</mark>, including <mark>activities allied to agriculture</mark> such as dairy, poultry and fisheries.' },
  M2: { doc: 'mudra', sec: 'Loan categories', text: 'Loans come in four categories: <mark>Shishu up to ₹50,000; Kishore above ₹50,000 up to ₹5 lakh; Tarun above ₹5 lakh up to ₹10 lakh</mark>; and Tarun Plus above ₹10 lakh up to ₹20 lakh, only for borrowers who have taken and <mark>successfully repaid a Tarun loan</mark>.' },
  M3: { doc: 'mudra', sec: 'Borrower conditions', text: 'The borrower <mark>should not be a defaulter</mark> to any bank or financial institution and should have a satisfactory credit record.' },
  M4: { doc: 'mudra', sec: 'Security', text: '<mark>No collateral is required</mark> for loans under PMMY. These loans are covered by the Credit Guarantee Fund for Micro Units (CGFMU).' },
  P1: { doc: 'pmegp', sec: 'Eligibility', text: 'Assistance is available <mark>only for new projects</mark>. Existing units, and units that have already received a government subsidy under any scheme, <mark>are not eligible</mark>.' },
  P2: { doc: 'pmegp', sec: 'Eligibility', text: 'Any individual <mark>above 18 years of age</mark> is eligible.' },
  P3: { doc: 'pmegp', sec: 'Project cost', text: 'The maximum project cost is <mark>₹50 lakh for manufacturing</mark> and <mark>₹20 lakh for business or service</mark> units.' },
  P4: { doc: 'pmegp', sec: 'Education', text: 'Applicants must have <mark>passed at least Class VIII</mark> for projects costing <mark>above ₹10 lakh in manufacturing</mark> or above ₹5 lakh in business or service.' },
  P5: { doc: 'pmegp', sec: 'Subsidy and own contribution', text: 'General category: own contribution 10%; subsidy <mark>15% urban, 25% rural</mark>. Special categories (including SC, ST, OBC, minorities, <mark>women</mark>, ex-servicemen and persons with disabilities): own contribution <mark>5%</mark>; subsidy <mark>25% urban, 35% rural</mark>. The bank finances the balance.' },
  P6: { doc: 'pmegp', sec: 'Training', text: 'Completing an <mark>Entrepreneurship Development Programme (EDP)</mark> is <mark>mandatory before the subsidy is released</mark>.' },
  P7: { doc: 'pmegp', sec: 'Subsidy lock-in', text: 'The subsidy is kept as a <mark>term deposit for three years</mark> in the beneficiary\'s name and adjusted against the loan after that, if the unit is running.' },
  P8: { doc: 'pmegp', sec: 'Permitted activities', text: 'Projects must be in activities that are <mark>not on the scheme\'s negative list</mark>; the implementing agency confirms whether an activity is permitted.' },
  S1: { doc: 'standup', sec: 'Who can borrow', text: '<mark>SC/ST and/or women entrepreneurs above 18 years</mark> of age. For non-individual enterprises, at least 51% of the shareholding must be held by an SC/ST or woman entrepreneur.' },
  S2: { doc: 'standup', sec: 'Greenfield only', text: 'Loans are only for <mark>greenfield projects</mark>, meaning the beneficiary\'s <mark>first venture</mark> in manufacturing, services, trading or activities allied to agriculture.' },
  S3: { doc: 'standup', sec: 'Loan size', text: 'Composite loans <mark>between ₹10 lakh and ₹1 crore</mark>, covering term loan and working capital.' },
  S4: { doc: 'standup', sec: 'Borrower conditions', text: 'The borrower <mark>should not be in default</mark> to any bank or financial institution.' },
  C1: { doc: 'cgtmse', sec: 'Eligible borrowers', text: 'Guarantee cover is available for <mark>collateral-free credit</mark> given by eligible lenders to <mark>new and existing micro and small enterprises</mark> in <mark>manufacturing or service</mark> activity, including retail trade.' },
  C2: { doc: 'cgtmse', sec: 'How cover is obtained', text: 'The guarantee is <mark>applied for by the lending institution</mark>. The borrower does not apply separately.' }
};

/* ---------- amounts ---------- */
const DIG = { '०': 0, '१': 1, '२': 2, '३': 3, '४': 4, '५': 5, '६': 6, '७': 7, '८': 8, '९': 9, '೦': 0, '೧': 1, '೨': 2, '೩': 3, '೪': 4, '೫': 5, '೬': 6, '೭': 7, '೮': 8, '೯': 9, '౦': 0, '౧': 1, '౨': 2, '౩': 3, '౪': 4, '౫': 5, '౬': 6, '౭': 7, '౮': 8, '౯': 9 };
const UNIT = [[/^(crores?|cr|ಕೋಟಿ|करोड़|करोड|కోటి|కోట్ల)/, 1e7], [/^(lakhs?|lacs?|l$|ಲಕ್ಷ|लाख|లక్ష)/, 1e5], [/^(thousand|k|ಸಾವಿರ|हज़ार|हजार|వేలు|వేల|వెయ్యి)/, 1e3], [/^(hundred|ನೂರು|ನೂರ|सौ|వంద)/, 100]];
export const latinDigits = t => String(t || '').replace(/[०-९೦-೯౦-౯]/g, d => DIG[d]);
/** "1.5 lakh", "1.5L", "1 lakh 50 thousand", "35k", "₹35,000", "೩೫ ಸಾವಿರ", "35 to 40 thousand" (the middle) -> number, or null. */
export function parseAmount(text) {
  const t = latinDigits(text).toLowerCase().replace(/(\d),(?=\d)/g, '$1').replace(/₹|rs\.?|rupees?|ರೂಪಾಯಿ|रुपये|रुपए|రూపాయలు|రూపాయల/g, ' ');
  const range = t.match(/(\d+(?:\.\d+)?)\s*([^\d\s.,–-]*)\s*(?:\bto\b|–|-|ರಿಂದ|से|నుండి|నుంచి)\s*(\d+(?:\.\d+)?)\s*([^\d\s.,]*)/);
  if (range) {
    const mult = w => (UNIT.find(([r]) => r.test(w)) || [0, 0])[1], hi = mult(range[4]);
    const a = range[1] * (mult(range[2]) || hi || 1), b = range[3] * (hi || 1);
    if (a > 0 && a <= b) return Math.round((a + b) / 2);
  }
  const parts = [...t.matchAll(/(\d+(?:\.\d+)?)\s*([^\d\s.,]*)/g)].map(m => ({ n: parseFloat(m[1]), u: UNIT.find(([r]) => r.test(m[2] || '')), at: m.index, end: m.index + m[0].length }));
  parts.forEach((x, i) => { const p = parts[i - 1]; x.rest = p?.u?.[1] === 100 && /^\s*(and\s+)?$/.test(t.slice(p.end, x.at)); });   // "2 hundred 50"
  const anyUnit = parts.some(x => x.u);
  // "3 lakh for 2 machines", "35000 from 1 shop": a small number beside an amount is a count, not money.
  const big = parts.some(x => x.n >= 100), total = parts.filter(x => x.u || (!anyUnit && !big) || x.n >= 100 || x.rest).reduce((s, x) => s + (x.u ? x.n * x.u[1] : x.n), 0);
  return total > 0 ? Math.round(total) : null;
}

/* ---------- profile ---------- */
export const PROFILE_FIELDS = ['name', 'activity', 'sector', 'isNewVenture', 'yearsInBusiness', 'monthlyIncome', 'monthlyExpenses', 'paymentMode', 'bankAccountMonths',
  'loanPurpose', 'loanAmount', 'projectCost', 'expectedExtraIncome', 'existingLoans', 'gender', 'socialCategory', 'age', 'educationClass',
  'area', 'place', 'pastAttempt', 'schemesHeard'];

export function emptyProfile() {
  const p = {}; PROFILE_FIELDS.forEach(k => { p[k] = null; }); return p;
}
/** The amount the owner wants from the bank. For a new unit this follows the scheme's own-contribution rule. */
export function schemeCalc(p) {
  const special = p.gender === 'F' || ['SC', 'ST', 'OBC', 'Minority'].includes(p.socialCategory);
  if (!p.isNewVenture) {
    const loan = p.loanAmount || p.projectCost || 0;
    return { projectCost: loan, bankLoan: loan, own: 0, subsidy: 0, ownRate: 0, subRate: 0, special };
  }
  const project = p.projectCost || p.loanAmount || 0;
  const ownRate = special ? 0.05 : 0.10;
  const subRate = special ? (p.area === 'urban' ? 0.25 : 0.35) : (p.area === 'urban' ? 0.15 : 0.25);
  return { projectCost: project, bankLoan: project * (1 - ownRate), own: project * ownRate, subsidy: project * subRate, ownRate, subRate, special };
}

/** Only what the owner said about overdue loans, never assumed. */
const overdueCheck = (p, src) => (p.loanOverdue == null ? { t: 'Overdue loans: the owner is not sure or was not asked. Check with the credit bureau', ok: null, src }
  : p.loanOverdue ? { t: 'The owner says a loan is overdue now', ok: false, src, simple: 'A loan is overdue: clear it first' }
  : { t: 'No loan overdue (said by the owner; the bank verifies with the credit bureau)', ok: true, src });
const isService = p => p.sector === 'service' || p.sector === 'trading';

/** Rule-by-rule eligibility. Each check cites a source id from SRC. ok: true / false / null (needs confirmation). */
export function evalSchemes(p, loan) {
  const sch = schemeCalc(p);
  const projectCost = p.isNewVenture ? loan / (1 - sch.ownRate) : loan;
  const out = [];
  const activity = p.activity || 'Business activity';

  // MUDRA
  {
    const c = []; let cat = null;
    if (loan <= 50000) cat = 'Shishu'; else if (loan <= 500000) cat = 'Kishore'; else if (loan <= 1000000) cat = 'Tarun';
    c.push({ t: p.sector === 'agri_allied' ? `${activity}: an activity allied to agriculture, which PMMY covers` : `Income-generating activity: ${activity}`, ok: true, src: 'M1' });
    c.push({ t: cat ? `Loan ${fmt(loan)} fits the ${cat} category` : loan > 2000000 ? `Loan ${fmt(loan)} is above the ₹20 lakh MUDRA limit` : `Loan ${fmt(loan)} needs Tarun Plus, which requires a repaid Tarun loan`, ok: !!cat, src: 'M2', simple: 'Above the MUDRA limit for first-time borrowers' });
    c.push(overdueCheck(p, 'M3'));
    c.push({ t: 'No collateral required', ok: true, info: true, src: 'M4' });
    out.push({ id: 'mudra', name: 'MUDRA' + (cat ? ' ' + cat : ''), status: !cat || p.loanOverdue ? 'not' : p.loanOverdue == null ? 'check' : 'eligible', checks: c, cat,
      simpleOk: `Up to ${cat === 'Shishu' ? '₹50,000' : cat === 'Kishore' ? '₹5 lakh' : '₹10 lakh'} · no property needed` });
  }
  // PMEGP
  {
    const c = [];
    c.push({ t: p.age ? `Age ${p.age}, above 18` : 'Adult applicant (declared)', ok: p.age ? p.age > 18 : true, src: 'P2', simple: 'Only for applicants above 18' });
    c.push({ t: p.isNewVenture ? 'New project (first unit)' : `Existing business${p.yearsInBusiness ? `, running ${p.yearsInBusiness} years` : ''}`, ok: !!p.isNewVenture, src: 'P1', simple: 'Only for new businesses' });
    const cap = isService(p) ? 2000000 : 5000000;
    c.push({ t: `Project cost ${fmt(projectCost)} within the ${fmt(cap)} limit`, ok: projectCost <= cap, src: 'P3', simple: 'Project is above the PMEGP limit' });
    const need = (!isService(p) && projectCost > 1000000) || (isService(p) && projectCost > 500000);
    const edu = p.educationClass;
    c.push({ t: need ? (edu != null ? `Class ${edu} passed; Class VIII needed for this project size` : 'Class VIII pass needed for this project size; not yet confirmed') : 'Education rule not triggered for this project size',
      ok: !need ? true : edu == null ? null : edu >= 8, src: 'P4', simple: 'Needs Class VIII pass for this project size' });
    if (p.sector === 'agri_allied' || p.sector === 'trading') c.push({ t: `${p.sector === 'trading' ? 'Trading' : 'Agri-allied'} activity: implementing agency to confirm it is permitted`, ok: null, src: 'P8' });
    const hardFail = c.some(x => x.ok === false);
    const unsure = c.some(x => x.ok === null);
    if (!hardFail) {
      c.push({ t: `Subsidy ${pctS(sch.subRate)} (${p.area || 'rural'}, ${sch.special ? 'special category' : 'general category'}): ${fmt(projectCost * sch.subRate)}; own contribution ${pctS(sch.ownRate)}`, ok: true, info: true, src: 'P5' });
      c.push({ t: 'EDP training must be completed before the subsidy is released', ok: true, info: true, src: 'P6' });
      c.push({ t: 'Subsidy is held as a 3-year term deposit', ok: true, info: true, src: 'P7' });
    }
    out.push({ id: 'pmegp', name: 'PMEGP', status: hardFail ? 'not' : unsure ? 'check' : 'eligible', checks: hardFail ? c.filter(x => x.ok === false) : c,
      simpleOk: `Subsidy ${fmt(projectCost * sch.subRate)} · you put in ${fmt(projectCost * sch.ownRate)}`, simpleCheck: 'Possible, one detail to confirm' });
  }
  // Stand-Up India
  {
    const c = [];
    const eligPerson = p.gender === 'F' || ['SC', 'ST'].includes(p.socialCategory);
    const knownPerson = p.gender != null || p.socialCategory != null;
    c.push({ t: p.gender === 'F' ? 'Woman entrepreneur' : ['SC', 'ST'].includes(p.socialCategory) ? `${p.socialCategory} entrepreneur` : knownPerson ? 'Not a woman or SC/ST entrepreneur' : 'Founder category not given',
      ok: eligPerson ? true : knownPerson ? false : null, src: 'S1', simple: 'Only for women and SC/ST founders' });
    c.push({ t: p.isNewVenture ? 'Greenfield (first venture)' : 'Existing business, not greenfield', ok: !!p.isNewVenture, src: 'S2', simple: 'Only for first-time businesses' });
    const inRange = loan >= 1000000 && loan <= 10000000;
    c.push({ t: `Loan ${fmt(loan)} ${inRange ? 'is within' : 'is outside'} ₹10 lakh to ₹1 crore`, ok: inRange, src: 'S3', simple: 'Only for loans of ₹10 lakh to ₹1 crore' });
    c.push(overdueCheck(p, 'S4'));
    const hardFail = c.some(x => x.ok === false);
    out.push({ id: 'standup', name: 'Stand-Up India', status: hardFail ? 'not' : c.some(x => x.ok === null) ? 'check' : 'eligible', checks: hardFail ? c.filter(x => x.ok === false) : c,
      simpleOk: 'Loan ₹10 lakh to ₹1 crore for women and SC/ST founders', simpleCheck: 'Possible, one detail to confirm' });
  }
  // CGTMSE
  {
    const c = [];
    if (p.sector === 'agri_allied') c.push({ t: 'Activity is agri-allied. Bank to confirm whether CGTMSE or another guarantee fund applies', ok: null, src: 'C1' });
    else c.push({ t: `${p.isNewVenture ? 'New' : 'Existing'} micro enterprise in ${p.sector === 'manufacturing' ? 'manufacturing' : 'services or trade'}`, ok: true, src: 'C1' });
    c.push({ t: 'The bank applies for the guarantee; the owner does not apply separately', ok: true, info: true, src: 'C2' });
    out.push({ id: 'cgtmse', name: 'CGTMSE guarantee', status: p.sector === 'agri_allied' ? 'check' : 'eligible', checks: c,
      simpleOk: 'Bank arranges a guarantee, so no property is needed', simpleCheck: 'The bank will confirm this' });
  }
  return out;
}

/* ---------- bank data ---------- */
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// Seasonal pattern by calendar month (Jan..Dec), picked from the activity description.
function seasonality(activity = '') {
  const a = activity.toLowerCase();
  if (/tailor|stitch|garment|boutique|blouse|uniform/.test(a)) return [1.05, 1.1, .7, .8, 1.0, 1.4, .65, .6, .9, 1.5, 1.3, .9];
  if (/dairy|milk|cow|buffalo|cattle/.test(a)) return [1.05, 1.03, .92, .9, .93, 1.0, 1.0, .98, 1.02, 1.05, 1.03, 1.05];
  if (/weld|fabricat|grill|gate|steel|iron/.test(a)) return [1.15, 1.15, 1.1, 1.1, 1.0, .8, .75, .75, .9, 1.05, 1.1, 1.05];
  if (/food|snack|pickle|papad|millet|bakery|sweet|chakkuli|masala/.test(a)) return [1.0, .95, .9, .9, .9, .95, 1.0, 1.1, 1.1, 1.3, 1.3, 1.0];
  if (/kirana|shop|store|retail/.test(a)) return [1.0, .95, .95, .95, 1.0, 1.0, .95, 1.0, 1.05, 1.15, 1.1, 1.0];
  return [1.0, 1.0, .95, .95, 1.0, 1.0, .95, .95, 1.0, 1.1, 1.1, 1.0];
}
export const SHARE_BY_MODE = { mostly_upi: 0.85, mixed: 0.6, mostly_cash: 0.35 };

/** Account Aggregator sandbox: a realistic 12-month statement built from what the owner said. Clearly labelled as sandbox data in the UI. */
export function sandboxStatement(p, ref = new Date()) {
  const months = last12Months(ref);
  const income = p.monthlyIncome || 20000;
  const share = SHARE_BY_MODE[p.paymentMode] || 0.8;
  const season = seasonality(p.activity || '');
  const sm = mean(months.map(m => season[m.m]));
  const r = rng(hashStr((p.activity || '') + income));
  const hist = p.bankAccountMonths != null ? p.bankAccountMonths : p.isNewVenture ? 24 : Math.min(36, Math.max(6, (p.yearsInBusiness || 2) * 12));
  const loans = p.existingLoans || [];
  const loanOut = loans.reduce((s, l) => s + (l.emi || (l.amount && l.monthlyRatePct ? l.amount * l.monthlyRatePct / 100 : 0)), 0);
  const rows = months.map((m, i) => {
    if (12 - i > hist) return { ...m, in: null, out: null };
    const f = season[m.m] / sm * (1 + (r() - 0.5) * 0.08);
    const vin = Math.round(income * share * f / 100) * 100;
    // Spending follows sales (62 parts) with a fixed part (12): what the owner said they spend, else 74% of income.
    // Loan instalments count in full however customers pay: they have to be paid even if most sales are in cash.
    const spend = p.monthlyExpenses > 0 ? p.monthlyExpenses * share * (vin / (income * share) * 0.62 + 0.12) / 0.74 : vin * 0.62 + income * share * 0.12;
    const out = Math.round((spend + loanOut) / 100) * 100;
    return { ...m, in: vin, out };
  });
  return { source: 'sandbox', months: rows, history: hist, digitalShare: share, bounces: 0, note: 'Account Aggregator sandbox data, generated from what the owner told Saathi.' };
}

/* ---------- scorecard ---------- */
export const ptsHistory = h => (h < 6 ? 0 : h < 12 ? 10 : h < 24 ? 18 : 22);
export const ptsReg = (s, n) => (n < 6 ? 4 : s >= 0.9 ? 18 : s >= 0.75 ? 13 : s >= 0.6 ? 7 : 2);
export const ptsDscr = d => (d >= 2 ? 22 : d >= 1.5 ? 17 : d >= 1.25 ? 10 : d >= 1 ? 4 : 0);
export const ptsBounce = b => (b === 0 ? 10 : b === 1 ? 6 : b <= 3 ? 2 : 0);
export const ptsDigital = s => (s >= 0.75 ? 10 : s >= 0.5 ? 6 : s >= 0.25 ? 3 : 0);
export const ptsInformal = r => (r <= 0.05 ? 8 : r <= 0.10 ? 4 : 0);
export const probOf = score => 1 / (1 + Math.exp(-(score - 50) / 12));
export function bandOf(score) { return score >= 70 ? { id: 'ready', label: 'Ready', cls: 'good' } : score >= 50 ? { id: 'cond', label: 'Ready with conditions', cls: 'warn' } : { id: 'not', label: 'Not ready yet', cls: 'bad' }; }

export function informalMonthly(p) {
  return (p.existingLoans || []).filter(l => l.source === 'moneylender' || l.source === 'other').reduce((s, l) => s + (l.amount && l.monthlyRatePct ? l.amount * l.monthlyRatePct / 100 : (l.emi || 0)), 0);
}
export function defaultTenure(p) { return p.isNewVenture ? 84 : 36; }

/** Full analysis of a file. o: {amount, tenure, incomeAdj, history} overrides for what-if. */
export function analyze(p, cash, o = {}) {
  const adj = 1 + (o.incomeAdj || 0);
  const rows = cash.months;
  const inflow = rows.map(r => (r.in == null ? null : r.in * adj));
  const outflow = rows.map(r => r.out);
  const idx = inflow.map((v, i) => (v == null ? -1 : i)).filter(i => i >= 0);
  const n = idx.length;
  const avgIn = mean(idx.map(i => inflow[i])), avgOut = mean(idx.map(i => outflow[i]));
  const surplus = inflow.map((v, i) => (v == null ? null : v - outflow[i]));
  const avgSur = avgIn - avgOut;
  const extraAssumed = p.expectedExtraIncome == null;
  const extra = extraAssumed ? (p.isNewVenture ? (p.monthlyIncome || 0) : (p.monthlyIncome || 0) * 0.15) : p.expectedExtraIncome;
  const extraC = extra * 0.5;
  const caps = surplus.map(v => (v == null ? null : v + extraC));
  const leanI = idx.reduce((m, i) => (caps[i] < caps[m] ? i : m), idx[0]);
  const leanCap = caps[leanI], avgCap = avgSur + extraC;
  const history = o.history != null ? o.history : cash.history;
  const tenure = o.tenure || defaultTenure(p);
  const sch = schemeCalc(p);
  const request = sch.bankLoan;
  const amount = o.amount != null ? o.amount : (p.acceptedAmount != null ? p.acceptedAmount : request);
  const emi = amount > 0 ? emiOf(amount, RATE, tenure) : 0;
  const dscr = emi > 0 ? avgCap / emi : 0;
  const capLimit = Math.min(leanCap, avgCap / 1.5);
  const maxP = Math.floor(maxPrincipal(capLimit, RATE, tenure) / 10000) * 10000;
  const enough = n >= 6 && history >= 6;
  let afford;
  if (!enough) afford = { status: 'insufficient' };
  else if (maxP >= amount) afford = { status: 'ok' };
  else afford = { status: 'reduce', recommended: Math.max(0, maxP) };
  const leanPass = enough && leanCap >= emi;
  const thr = 0.6 * avgIn; const k = idx.filter(i => inflow[i] >= thr).length; const share = k / (n || 1);
  const digital = cash.digitalShare;
  const informalRatio = avgIn ? informalMonthly(p) / avgIn : 0;
  const F = [
    { id: 'history', max: 22, pts: ptsHistory(history), v: history },
    { id: 'regularity', max: 18, pts: ptsReg(share, n), v: { k, n } },
    { id: 'dscr', max: 22, pts: ptsDscr(dscr), v: dscr },
    { id: 'bounce', max: 10, pts: ptsBounce(cash.bounces || 0), v: cash.bounces || 0 },
    { id: 'digital', max: 10, pts: ptsDigital(digital), v: digital },
    { id: 'informal', max: 8, pts: ptsInformal(informalRatio), v: informalRatio }
  ];
  F.forEach(f => { f.ratio = f.pts / f.max; });
  const raw = F.reduce((s, f) => s + f.pts, 0);
  const score = Math.round(raw / 90 * 100);
  const prob = probOf(score);
  const band = bandOf(score);
  const pos = F.filter(f => f.ratio >= 0.75).sort((a, b) => b.ratio - a.ratio || b.max - a.max);
  const neg = F.filter(f => f.ratio < 0.75).sort((a, b) => a.ratio - b.ratio || b.max - a.max);
  const elig = evalSchemes(p, amount);
  const rec = elig.find(s => s.id === 'pmegp' && s.status === 'eligible') || elig.find(s => s.id === 'mudra' && s.status === 'eligible') || elig.find(s => s.id === 'standup' && s.status === 'eligible') || elig.find(s => s.id === 'pmegp' && s.status === 'check');
  let seasonal = null;
  if (enough && avgCap > 0) {
    const w = idx.map(i => Math.min(1.6, Math.max(0.5, caps[i] / avgCap))); const sw = mean(w);
    seasonal = rows.map((m, i) => { const j = idx.indexOf(i); return j < 0 ? null : emi * w[j] / sw; });
  }
  return { rows, inflow, outflow, surplus, caps, idx, n, avgIn, avgOut, avgSur, extra, extraAssumed, extraC, leanI, leanCap, avgCap, history, tenure, request, amount, emi, dscr, maxP, afford, leanPass, share, k, digital, informalRatio, F, raw, score, prob, band, reasons: { pos, neg }, elig, rec, sch, seasonal };
}

/* ---------- documents ---------- */
/** Does the quotation fit the loan? More than 10% apart is flagged. A bigger quotation means the owner pays the rest;
 *  a smaller one means the bank will usually lend only up to the quotation. A new unit's project cost covers more than
 *  one quotation, so there only a bigger quotation counts. -> {kind: 'over'|'under', quote, loan, gap} or null */
export function quoteCheck(quote, loan, isNewVenture = false) {
  if (!(quote > 0) || !(loan > 0)) return null;
  if (quote > loan * 1.1) return { kind: 'over', quote, loan, gap: quote - loan };
  if (quote * 1.1 < loan && !isNewVenture) return { kind: 'under', quote, loan, gap: loan - quote };
  return null;
}
/** A PAN keeps only its 4 digits (characters 6 to 9), shown in the usual masked form: XXXXX1234X. */
export const panMasked = d4 => (d4 ? `XXXXX${d4}X` : null);

function lev(a, b) {
  const m = a.length, n = b.length; const d = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
const normName = s => String(s || '').toUpperCase().replace(/[^A-Z\s]/g, ' ').replace(/\s+/g, ' ').trim();
/** 'match' | 'variation' | 'different' | 'unknown'
 *  Indian names on documents often swap the order (GEETHA TIGULLA / TIGULLA GEETHA), shorten a name to an initial
 *  (GEETHA T) or spell it slightly differently (LAKSHMAMMA / LAKSHMI). Those count as 'variation'. Two names that share no
 *  real word, or whose remaining words clash (RAVI KUMAR / SUNIL KUMAR), count as 'different'. */
export function compareNames(a, b) {
  const x = normName(a), y = normName(b);
  if (!x || !y) return 'unknown';
  if (x === y) return 'match';
  const tx = x.split(' '), ty = y.split(' ');
  if ([...tx].sort().join(' ') === [...ty].sort().join(' ')) return 'match';
  const near = (p, q) => p === q || (Math.min(p.length, q.length) >= 3 && (lev(p, q) / Math.max(p.length, q.length) <= 0.25 || (p.slice(0, 5) === q.slice(0, 5) && Math.min(p.length, q.length) >= 5) || (p.slice(0, 4) === q.slice(0, 4) && Math.abs(p.length - q.length) >= 3)));
  const restX = [...tx], restY = [...ty]; let shared = 0;
  for (let i = restX.length - 1; i >= 0; i--) {
    if (restX[i].length < 3) continue;
    const j = restY.findIndex(q => q.length >= 3 && near(restX[i], q));
    if (j >= 0) { restX.splice(i, 1); restY.splice(j, 1); shared++; }
  }
  if (!shared) return 'different';
  // Whatever is left must not clash: a full word on one side may only face its initial (or nothing) on the other.
  const fullX = restX.filter(w => w.length >= 3), fullY = restY.filter(w => w.length >= 3);
  const initialsOk = (fulls, other) => fulls.every(w => !other.length || other.some(o => o[0] === w[0]));
  if (fullX.length && fullY.length) return 'different';
  if (!initialsOk(fullX, restY) || !initialsOk(fullY, restX)) return 'different';
  return 'variation';
}
/** One loan, one person. The documents that carry the holder's name must match the applicant and each other: a short name
 *  in the chat (RAVI) fits both RAVI KUMAR and RAVI SHANKAR, so the applicant's name alone is not enough.
 *  docs: the documents already in the file. -> null, or the name this one clashes with: { name, doc } (doc null = the applicant) */
export const ID_DOCS = ['aadhaar', 'pan', 'passbook'];
export function otherPerson(applicant, docs, id, name) {
  if (compareNames(applicant, name) === 'different') return { name: applicant, doc: null };
  const doc = ID_DOCS.find(k => k !== id && docs[k]?.name && compareNames(docs[k].name, name) === 'different');
  return doc ? { name: docs[doc].name, doc } : null;
}
