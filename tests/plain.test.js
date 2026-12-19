// The web chat without AI: every question can be answered, and every message exists in all three languages.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/engine.js';
import * as P from '../public/plain.js';
import { outOfCredit, errorMessage } from '../lib/ai.js';

/** Answers questions in order; unknown keys are skipped when they can be. */
function chat(answers, start = {}) {
  const p = { ...E.emptyProfile(), ...start }, skipped = [], asked = [];
  for (let q, n = 0; (q = P.nextQuestion(p, skipped)); n++) {
    assert.ok(n < 40, 'the questions end');
    asked.push(q.key);
    const a = answers[q.key] ?? (q.skip ? { id: 'skip' } : null);
    assert.ok(a, `no answer given for ${q.key}`);
    const got = P.applyAnswer(p, q, typeof a === 'string' ? { text: a } : a);
    assert.notEqual(got, 'unclear', `${q.key}: ${JSON.stringify(a)}`);
    if (got === 'skip') skipped.push(q.key);
  }
  return { p, asked };
}

test('an empty AI account is recognised, and is not reported as a busy moment', () => {
  assert.ok(outOfCredit({ type: 'insufficient_quota', code: 'credit_balance_exhausted', message: 'You have no credits remaining. Add credits to continue using the API.' }));
  assert.ok(outOfCredit({ code: 'insufficient_quota' }));
  assert.ok(!outOfCredit({ type: 'requests', code: 'rate_limit_exceeded', message: 'Rate limit reached for requests per min. Please try again in 20s.' }));
  assert.match(errorMessage({ status: 429, quota: true }), /out of credit/);
});

test('a running business: spoken-style answers fill the profile', () => {
  const { p, asked } = chat({ name: 'My name is Geetha T and I run a shop', activity: 'I stitch blouses', stage: { id: 'running' }, years: '6 years', income: '35 to 40 thousand', pay: 'mostly UPI, some cash',
    amount: '3 lakh for 2 machines', purpose: '2 sewing machines', loans: 'I owe a moneylender', loanOwed: '40 thousand', loanRate: '3 rupees', place: 'Vemgal, Kolar', area: 'it is a village', gender: 'woman' });
  assert.deepEqual([p.name, p.activity, p.sector, p.isNewVenture, p.yearsInBusiness, p.monthlyIncome, p.paymentMode, p.loanAmount], ['GEETHA T', 'I stitch blouses', 'manufacturing', false, 6, 37500, 'mixed', 300000]);
  assert.deepEqual(p.existingLoans, [{ source: 'moneylender', amount: 40000, monthlyRatePct: 3, emi: null }]);
  assert.equal(p.gender, 'F'); assert.equal(p.area, 'rural');
  assert.ok(!asked.includes('age') && !asked.includes('sector'));
});

test('a new unit in Kannada: asks project cost, age and class', () => {
  const { p, asked } = chat({ name: 'ನನ್ನ ಹೆಸರು ಮಂಜು', activity: { id: 'fabrication' }, stage: 'ಹೊಸದು ಶುರು', income: '೨೫ ಸಾವಿರ', pay: { id: 'mostly_upi' }, amount: '9.5 ಲಕ್ಷ', purpose: 'ಯೂನಿಟ್', loans: 'ಸಾಲ ಇಲ್ಲ', place: 'ಮಾಲೂರು', area: { id: 'urban' }, age: '೨೯', education: { id: '10' } });
  assert.deepEqual([p.isNewVenture, p.monthlyIncome, p.projectCost, p.loanAmount, p.age, p.educationClass], [true, 25000, 950000, null, 29, 10]);
  assert.deepEqual(p.existingLoans, []);
  assert.ok(!asked.includes('years'));
});

test('unclear answers are asked again, not guessed', () => {
  const p = E.emptyProfile();
  assert.equal(P.applyAnswer(p, P.question('income'), { text: 'not much' }), 'unclear');
  assert.equal(P.applyAnswer(p, P.question('stage'), { text: 'hmm' }), 'unclear');
  assert.equal(P.applyAnswer(p, P.question('age'), { text: '400' }), 'unclear');
  assert.deepEqual(p, E.emptyProfile());
});

test('amount ranges and counts', () => {
  assert.equal(E.parseAmount('35,000 - 40,000'), 37500);
  assert.equal(E.parseAmount('1 lakh to 2 lakh'), 150000);
  assert.equal(E.parseAmount('2 machines, 3 lakh'), 300000);
  assert.equal(E.parseAmount('1 lakh 50 thousand'), 150000);
});

test('each sample owner reaches a result, with messages in all three languages', () => {
  for (const [id, facts] of Object.entries(P.SAMPLE_FACTS)) {
    const { p } = chat({ area: { id: 'rural' } }, facts);
    const a = E.analyze(p, E.sandboxStatement(p));
    const f = { askedAmount: '₹3,00,000', askedInstalment: '₹9,822', saferAmount: '₹2,40,000', saferInstalment: '₹7,857', slowestMonth: a.rows[a.leanI].full, fileStatus: 'sent' };
    for (const kind of ['result', 'reasons', 'afford_reduce', 'status']) {
      const m = P.say(kind, f, a);
      for (const l of ['en', 'kn', 'hi']) { assert.ok(m[l].length > 20, `${id} ${kind} ${l}`); assert.doesNotMatch(m[l], /undefined|null|NaN/); }
    }
  }
});

test('every question and button has English, Kannada and Hindi', () => {
  for (const q of P.QUESTIONS) for (const t of [q.ask, q.askNew, q.label, ...P.optionsOf(q).map(o => o.label)].filter(Boolean)) for (const l of ['en', 'kn', 'hi']) assert.ok(t[l], `${q.key} ${l}`);
});

test('practice coaching is honest about declared loans; the report invents nothing', () => {
  const facts = { loan: '₹3,00,000', monthlyIncome: '₹37,500', instalment: '₹9,822', existingLoans: ['moneylender ₹40,000'] };
  assert.equal(P.coach(2, 'No, I have no loans', facts).rating, 'weak');
  assert.equal(P.coach(0, 'I will buy 2 machines for 3 lakh', facts).rating, 'good');
  const r = P.report({ owner: 'A', loan: '₹1', months: 36, existingLoans: [] });
  for (const k of ['summary', 'operations', 'market', 'risks', 'mitigation']) assert.ok(r[k]);
  assert.match(r.market, /were not recorded/);
});
