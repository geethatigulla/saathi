// Checks the arithmetic in an answer about money ("cost ₹100, 20% margin: charge ₹125"). The AI writes each sum down;
// this file works it out again. A sum counts only if its inputs are numbers the person gave, a checked rule, an earlier
// result, or a plain constant, so an amount the AI made up cannot pass as a calculation.
const CONSTANTS = [1, 2, 7, 12, 30, 52, 100, 365];
const near = (a, b) => Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 0.005);

/** "100 / (1 - 20/100)" -> { value: 125, used: [100, 1, 20, 100], steps: [0.8] }, or null if it is not plain arithmetic. */
export function workOut(text) {
  const t = String(text || '').replace(/[₹,\s]/g, '').replace(/[×x]/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  if (!t || t.length > 200 || !/^[\d.+\-*/()]+$/.test(t)) return null;
  const parts = t.match(/\d+(?:\.\d+)?|[+\-*/()]/g) || [], used = [], steps = []; let i = 0;
  if (parts.join('') !== t) return null;
  const bad = () => { throw new Error('not a sum'); };
  const one = () => {
    const p = parts[i++];
    if (p === '-') return -one();
    if (p === '(') { const v = sum(); if (parts[i++] !== ')') bad(); steps.push(v); return v; }
    if (p === undefined || !/^\d/.test(p)) bad();
    used.push(Number(p)); return Number(p);
  };
  const product = () => { let v = one(); while (parts[i] === '*' || parts[i] === '/') { const op = parts[i++], w = one(); v = op === '*' ? v * w : v / w; } return v; };
  const sum = () => { let v = product(); while (parts[i] === '+' || parts[i] === '-') { const op = parts[i++], w = product(); v = op === '+' ? v + w : v - w; } return v; };
  try { const value = sum(); return i === parts.length && Number.isFinite(value) ? { value, used, steps } : null; } catch { return null; }
}

/** The numbers a reply may use because of its sums: each input, each step in brackets and each result. sums: ["100/(1-20/100)"], known: numbers given. */
export function fromSums(sums, known) {
  const ok = [];
  for (const s of (Array.isArray(sums) ? sums : []).slice(0, 8)) {
    const r = workOut(s);
    if (!r || r.used.length < 2) continue;   // one number alone is a claim, not a sum
    const given = n => [...known, ...ok].some(k => near(n, k));
    if (!r.used.every(n => given(n) || CONSTANTS.includes(n))) continue;
    ok.push(...r.used.filter(given), ...r.steps, r.value);   // "12" for the months of a year does not allow "12%" in the reply
  }
  return ok;
}
/** Is this number in the reply one of them? Rounded amounts count: ₹1.67 lakh for 1,66,667. */
export const inSums = (n, list) => list.some(k => near(n, Math.abs(k)));
