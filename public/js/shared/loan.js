// Repayment of a paid-out loan: the bank's terms and the payments recorded, worked out the same way for WhatsApp, the bank and the
// village Saathi. Nothing is assumed paid: only payments someone recorded count. Dates are YYYY-MM-DD, amounts whole rupees.
import { emiOf } from './engine.js';

/** The same day n months later; the 31st becomes the last day of a shorter month. */
export function addMonths(day, n) {
  const [y, m, d] = day.split('-').map(Number), at = new Date(Date.UTC(y, m - 1 + n, 1)), last = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), Math.min(d, last))).toISOString().slice(0, 10);
}
/** The monthly instalment on a reducing balance, rounded up so that the last one is never larger. */
export const emiFor = (principal, rate, months) => Math.ceil(rate > 0 ? emiOf(principal, rate / 100, months) : principal / months);

/** Where the loan stands on a day, or null while the bank's terms are not recorded. d: stageData; paid: [{on, amount}] */
export function loanOf(d = {}, paid = [], today) {
  const principal = d.disbursed || d.sanctioned;
  if (!principal || !d.emi || !d.months || d.rate == null) return null;
  const total = d.emi * d.months, got = paid.reduce((s, p) => s + p.amount, 0), left = Math.max(0, total - got), done = left === 0;
  const count = done ? d.months : Math.min(d.months - 1, Math.floor(got / d.emi)), first = d.disbursed ? d.firstEmi || null : null;
  let due = 0; if (first) while (due < d.months && addMonths(first, due) < today) due++;   // due today is not late yet
  const late = done ? 0 : Math.max(0, due - count);
  return { principal, rate: d.rate, months: d.months, emi: d.emi, total, interest: Math.max(0, total - principal), paid: got, count, left, leftCount: d.months - count, done, first,
    next: first && !done ? addMonths(first, count) : null, last: first ? addMonths(first, d.months - 1) : null, late, lateAmount: late ? Math.min(left, due * d.emi - got) : 0,
    doneOn: done ? paid.map(p => p.on).sort().at(-1) || null : null };
}
/** Label and value pairs for the two web pages. */
export const loanRows = (l, inr, day) => [['Interest', `${l.rate}% a year`], ['EMI', `${inr(l.emi)} for ${l.months} months`], ['Paid', `${l.count} of ${l.months} EMIs (${inr(l.paid)})`], ['Left to pay', l.done ? 'Nothing' : `${inr(l.left)}, interest included`],
  ['Total interest', inr(l.interest)], ['Next EMI', l.next && day(l.next)], ['Last EMI', l.last && day(l.last)], ['Not recorded as paid', l.late ? `${l.late} EMI${l.late > 1 ? 's' : ''} (${inr(l.lateAmount)})` : null], ['Fully repaid', l.doneOn && day(l.doneOn)]].filter(r => r[1]);
