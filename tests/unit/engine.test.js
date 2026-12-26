// Rules engine checks. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../public/js/shared/engine.js';

const base = (over = {}) => ({ ...E.emptyProfile(), name: 'TEST OWNER', activity: 'Tailoring', sector: 'service', isNewVenture: false,
  yearsInBusiness: 5, monthlyIncome: 30000, paymentMode: 'mixed', bankAccountMonths: 24, loanAmount: 150000, gender: 'F', area: 'rural', age: 35, ...over });
const scheme = (p, id) => E.evalSchemes(p, E.schemeCalc(p).bankLoan).find(s => s.id === id);

test('EMI maths: ₹1,00,000 at 11% for 36 months is about ₹3,274', () => {
  const emi = E.emiOf(100000, 0.11, 36);
  assert.ok(Math.abs(emi - 3274) < 2, `got ${emi}`);
});
test('maxPrincipal is the inverse of emiOf', () => {
  const p = E.maxPrincipal(E.emiOf(250000, 0.11, 48), 0.11, 48);
  assert.ok(Math.abs(p - 250000) < 1);
});
test('maxPrincipal is zero when nothing can be paid', () => assert.equal(E.maxPrincipal(0, 0.11, 36), 0));

test('MUDRA Shishu up to ₹50,000', () => assert.equal(scheme(base({ loanAmount: 50000 }), 'mudra').cat, 'Shishu'));
test('MUDRA Kishore from ₹50,001 to ₹5 lakh', () => {
  assert.equal(scheme(base({ loanAmount: 50001 }), 'mudra').cat, 'Kishore');
  assert.equal(scheme(base({ loanAmount: 500000 }), 'mudra').cat, 'Kishore');
});
test('MUDRA Tarun from ₹5 lakh to ₹10 lakh', () => assert.equal(scheme(base({ loanAmount: 1000000 }), 'mudra').cat, 'Tarun'));
test('MUDRA not available above ₹10 lakh without Tarun Plus', () => assert.equal(scheme(base({ loanAmount: 1500000 }), 'mudra').status, 'not'));
test('every MUDRA check cites a source', () => {
  for (const c of scheme(base(), 'mudra').checks) assert.ok(c.src && E.SRC[c.src], `missing source on "${c.t}"`);
});

test('PMEGP only for new units', () => assert.equal(scheme(base({ isNewVenture: false }), 'pmegp').status, 'not'));
test('PMEGP service project above ₹20 lakh is not eligible', () =>
  assert.equal(scheme(base({ isNewVenture: true, projectCost: 2500000, loanAmount: null }), 'pmegp').status, 'not'));
test('PMEGP manufacturing project of ₹40 lakh is within the limit', () => {
  const s = scheme(base({ isNewVenture: true, sector: 'manufacturing', projectCost: 4000000, loanAmount: null, educationClass: 10 }), 'pmegp');
  assert.notEqual(s.status, 'not');
});
test('PMEGP own contribution: 5% for special category, 10% for general', () => {
  assert.equal(E.schemeCalc(base({ isNewVenture: true, projectCost: 100000, gender: 'F' })).ownRate, 0.05);
  assert.equal(E.schemeCalc(base({ isNewVenture: true, projectCost: 100000, gender: 'M', socialCategory: 'General' })).ownRate, 0.10);
});

test('Stand-Up India needs ₹10 lakh to ₹1 crore', () => {
  assert.equal(scheme(base({ isNewVenture: true, projectCost: 500000, loanAmount: null }), 'standup').status, 'not');
  assert.notEqual(scheme(base({ isNewVenture: true, projectCost: 2000000, loanAmount: null }), 'standup').status, 'not');
});
test('Stand-Up India not for a man outside SC/ST', () =>
  assert.equal(scheme(base({ gender: 'M', socialCategory: 'General', isNewVenture: true, projectCost: 2000000, loanAmount: null }), 'standup').status, 'not'));

test('name matching: same, variation, different', () => {
  assert.equal(E.compareNames('LAKSHMAMMA B', 'LAKSHMAMMA B'), 'match');
  assert.equal(E.compareNames('LAKSHMAMMA B', 'LAKSHMI B'), 'variation');
  assert.equal(E.compareNames('LAKSHMAMMA B', 'RAMESH KUMAR'), 'different');
  assert.equal(E.compareNames('', 'X'), 'unknown');
});

test('readiness bands', () => {
  assert.equal(E.bandOf(75).id, 'ready');
  assert.equal(E.bandOf(55).id, 'cond');
  assert.equal(E.bandOf(30).id, 'not');
});

test('affordability: a loan the slowest month cannot carry is reduced', () => {
  const p = base({ monthlyIncome: 12000, loanAmount: 1000000 });
  const a = E.analyze(p, E.sandboxStatement(p));
  assert.equal(a.afford.status, 'reduce');
  assert.ok(a.afford.recommended < 1000000);
});
test('affordability: a small loan on a steady income is ok', () => {
  const p = base({ monthlyIncome: 40000, loanAmount: 50000, paymentMode: 'mostly_upi' });
  assert.equal(E.analyze(p, E.sandboxStatement(p)).afford.status, 'ok');
});
test('protected traits do not change the readiness score', () => {
  const p = base();
  const cash = E.sandboxStatement(p);
  const a = E.analyze(p, cash).score, b = E.analyze({ ...p, gender: 'M', socialCategory: 'SC' }, cash).score;
  assert.equal(a, b);
});
test('analysis is deterministic', () => {
  const p = base();
  assert.deepEqual(E.analyze(p, E.sandboxStatement(p, new Date('2026-11-01'))).score, E.analyze(p, E.sandboxStatement(p, new Date('2026-11-01'))).score);
});

test('name matching follows Indian naming patterns', () => {
  assert.equal(E.compareNames('TIGULLA GEETHA', 'GEETHA TIGULLA'), 'match');
  assert.equal(E.compareNames('GEETHA T', 'TIGULLA GEETHA'), 'variation');
  assert.equal(E.compareNames('GEETHA TIGULLA', 'GEETHA'), 'variation');
  assert.equal(E.compareNames('MOHAMMED IRFAN', 'MD IRFAN'), 'variation');
  assert.equal(E.compareNames('RAVI KUMAR', 'SUNIL KUMAR'), 'different', 'same surname, different person');
  assert.equal(E.compareNames('RAVI KUMAR', 'RAVI SHANKAR'), 'different');
  assert.equal(E.compareNames('RAMESH K', 'SURESH K'), 'different');
});

test('quotation vs loan: more than 10% apart is flagged', () => {
  assert.deepEqual(E.quoteCheck(260000, 150000), { kind: 'over', quote: 260000, loan: 150000, gap: 110000 });
  assert.deepEqual(E.quoteCheck(100000, 150000), { kind: 'under', quote: 100000, loan: 150000, gap: 50000 });
  assert.equal(E.quoteCheck(160000, 150000), null, 'within 10% is fine');
  assert.equal(E.quoteCheck(140000, 150000), null, 'within 10% is fine');
  assert.equal(E.quoteCheck(100000, 400000, true), null, "a new unit's project cost covers more than one quotation");
  assert.equal(E.quoteCheck(500000, 400000, true).kind, 'over');
  assert.equal(E.quoteCheck(null, 150000), null, 'no amount read, nothing to compare');
});

test('PAN keeps only its 4 digits, shown masked', () => {
  assert.equal(E.panMasked('1234'), 'XXXXX1234X');
  assert.equal(E.panMasked(null), null);
});

test('amount ranges and counts', () => {
  assert.equal(E.parseAmount('35,000 - 40,000'), 37500);
  assert.equal(E.parseAmount('1 lakh to 2 lakh'), 150000);
  assert.equal(E.parseAmount('2 machines, 3 lakh'), 300000);
  assert.equal(E.parseAmount('1 lakh 50 thousand'), 150000);
});

test('an existing instalment counts in full, however customers pay', () => {
  for (const paymentMode of ['mostly_cash', 'mixed', 'mostly_upi']) {
    const out = loans => E.analyze(base({ paymentMode, existingLoans: loans }), E.sandboxStatement(base({ paymentMode, existingLoans: loans }))).avgOut;
    assert.ok(Math.abs(out([{ source: 'bank', emi: 8000 }]) - out([]) - 8000) < 60, paymentMode);
  }
});
test('what the owner spends decides the safe amount', () => {
  const max = monthlyExpenses => { const p = base({ monthlyExpenses }); return E.analyze(p, E.sandboxStatement(p)).maxP; };
  assert.ok(max(12000) > max(20000)); assert.ok(max(20000) > max(29000));
});
test('a loan default is never assumed: said no, said yes, not asked', () => {
  const at = loanOverdue => { const s = scheme(base({ loanOverdue }), 'mudra'); return [s.status, s.checks.find(c => c.src === 'M3').ok]; };
  assert.deepEqual(at(false), ['eligible', true]); assert.deepEqual(at(true), ['not', false]); assert.deepEqual(at(undefined), ['check', null]);
});
