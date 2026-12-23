// Reading document details from text read on the phone. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readAadhaar, readPan, readPassbook, readQuotation } from '../../public/js/documents/docread.js';

test('Aadhaar: name above the DOB line, year of birth, last 4 only', () => {
  const text = 'भारत सरकार\nGOVERNMENT OF INDIA\nलक्ष्मम्मा बी\nLakshmamma B\nजन्म तिथि/DOB: 01/06/1988\nमहिला/ FEMALE\n2345 6789 4821\nआधार - आम आदमी का अधिकार';
  assert.deepEqual(readAadhaar(text), { name: 'LAKSHMAMMA B', idLast4: '4821', dobOrYear: '1988' });
});
test('Aadhaar: UIDAI masked form XXXX XXXX 1234', () => assert.equal(readAadhaar('Ramesh Kumar\nYear of Birth: 1979\nXXXX XXXX 7731').idLast4, '7731'));
test('Aadhaar: sample card with a Name label', () => {
  const r = readAadhaar('AADHAAR (SAMPLE)\nName: LAKSHMAMMA B\nYear of Birth: 1988\n1234 5678 4821');
  assert.deepEqual(r, { name: 'LAKSHMAMMA B', idLast4: '4821', dobOrYear: '1988' });
});
test('PAN: name, and the digits of the PAN as the last-4 check', () => {
  const r = readPan('INCOME TAX DEPARTMENT\nGOVT. OF INDIA\nLAKSHMAMMA B\nB NARAYANAPPA\n01/06/1988\nPermanent Account Number\nABCDE4821F');
  assert.deepEqual(r, { name: 'LAKSHMAMMA B', idLast4: '4821' });
});
test('Passbook: account holder name and last 4 of the account number', () => {
  const r = readPassbook('STATE BANK OF INDIA\nAccount holder: LAKSHMI B\nA/c No: 3098 1234 5677 31\nIFSC: SBIN0001234');
  assert.deepEqual(r, { name: 'LAKSHMI B', idLast4: '7731' });
});
test('Quotation: seller and total amount', () => {
  const r = readQuotation('QUOTATION\nFrom: GANESH MACHINERY, KOLAR\nTo: LAKSHMAMMA B\nIndustrial machine Rs 1,20,000 x 2\nTotal (incl. GST): Rs 2,60,000');
  assert.deepEqual(r, { vendor: 'GANESH MACHINERY', amount: 260000 });
});
test('Nothing readable gives empty details, not guesses', () => {
  assert.deepEqual(readAadhaar('~~ ## ..'), { name: null, idLast4: null, dobOrYear: null });
  assert.deepEqual(readQuotation(''), { vendor: null, amount: null });
});
test('OCR letter-for-digit slips inside numbers are fixed', async () => {
  const { fixDigits } = await import('../../public/js/documents/docread.js');
  assert.equal(fixDigits('2345 6789 482l'), '2345 6789 4821');
  assert.equal(fixDigits('LAKSHMAMMA B'), 'LAKSHMAMMA B');
  assert.equal(readAadhaar('Name: RAVI K\nDOB: 12/03/1985\n2345 67B9 4B2l').idLast4, '4821');
  assert.equal(readPan('Name\nRAVI K\nABCDE4B2IF').idLast4, '4821');
});
test('the photo must be the document that was asked for', async () => {
  const { looksLike } = await import('../../public/js/documents/docread.js');
  const collegeId = 'XYZ COLLEGE OF ENGINEERING\n(AUTONOMOUS)\nKOMPALLY RAVI VARMA\n23881A05FY\nPrincipal';
  assert.equal(looksLike('aadhaar', collegeId), false, 'a college ID is not an Aadhaar card');
  assert.equal(looksLike('pan', collegeId), false);
  assert.equal(looksLike('passbook', collegeId), false);
  assert.equal(readAadhaar(collegeId).name === 'AUTONOMOUS', false, 'institution words are never taken as a name');
  assert.equal(looksLike('aadhaar', 'Ravi K\nDOB: 1985\n2345 6789 4821'), true);
  assert.equal(looksLike('aadhaar', 'Ravi K\nXXXX XXXX 4821'), true, 'masked Aadhaar');
  assert.equal(looksLike('pan', 'INCOME TAX DEPARTMENT\nRAVI K\nABCDE4821F'), true);
  assert.equal(looksLike('passbook', 'Account holder: RAVI K\nA/c No: 30981234567731\nIFSC SBIN0001'), true);
  assert.equal(looksLike('quotation', 'QUOTATION\nTotal: Rs 2,60,000'), true);
});
