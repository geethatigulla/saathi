// Number masking rules. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { findSensitive } from '../../public/js/documents/mask.js';

const word = (text, x0, w = 60) => ({ text, bbox: { x0, y0: 100, x1: x0 + w, y1: 130 } });
const line = (...words) => ({ words });

test('Aadhaar in groups: first 8 digits covered, last 4 visible', () => {
  const b = findSensitive([line(word('Number:', 0, 100), word('1234', 110), word('5678', 180), word('4821', 250))], 0);
  assert.equal(b.length, 2);
  assert.equal(b[0].x, 110); assert.equal(b[1].x, 180);
  assert.ok(b.every(x => x.x + x.w <= 250), 'last group must stay visible');
});
test('Aadhaar written as one 12-digit word: first two thirds covered', () => {
  const b = findSensitive([line(word('123456784821', 0, 120))], 0);
  assert.equal(b.length, 1); assert.equal(b[0].w, 80);
});
test('account number: all but last 4 digits covered', () => {
  const b = findSensitive([line(word('A/c', 0, 40), word('no:', 45, 40), word('30981234567731', 100, 140))], 0);
  assert.equal(b.length, 1); assert.equal(b[0].x, 100); assert.equal(b[0].w, 100);
});
test('a label joined to the account number does not save it', () => {
  // 24 characters, 10 wide each: the number is characters 10 to 24, so its last 4 digits start at 200
  const b = findSensitive([line(word('AccountNo:30981234567731', 0, 240))], 0);
  assert.equal(b.length, 1); assert.ok(b[0].x <= 100); assert.equal(b[0].x + b[0].w, 200);
  const g = findSensitive([line(word('No:3098', 0, 70), word('1234567', 80, 70), word('731', 160, 30))], 0);
  assert.equal(g.length, 2); assert.ok(g[0].x <= 30, 'the first group counts too');
  assert.equal(findSensitive([line(word('DOB:01/06/1988', 0, 140))]).length, 0); assert.equal(findSensitive([line(word('Tel:4821', 0, 80))]).length, 0);
});
test('VID in four groups: first 12 digits covered', () => assert.equal(findSensitive([line(word('9123', 0), word('4567', 70), word('8901', 140), word('2345', 210))], 0).length, 3));
test('dates, amounts and short numbers are left alone', () => {
  assert.equal(findSensitive([line(word('01/06/1988', 0, 120))]).length, 0);
  assert.equal(findSensitive([line(word('Rs', 0, 30), word('2,46,500', 40, 90))]).length, 0);
  assert.equal(findSensitive([line(word('4821', 0))]).length, 0);
});
test('names are never covered', () => assert.equal(findSensitive([line(word('LAKSHMAMMA', 0, 150), word('B', 160, 20))]).length, 0));
test('numbers on different lines are not joined', () =>
  assert.equal(findSensitive([line(word('12345', 0)), line(word('6789', 0))]).length, 0));
test('mostly-letter words break a run (IFSC)', () => assert.equal(findSensitive([line(word('DEMO0001234', 0, 130))]).length, 0));
