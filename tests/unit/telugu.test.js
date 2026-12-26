// Every text an applicant can read has a Telugu version, with the same {gaps}, *stars* and lines. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TE } from '../../public/js/shared/telugu.js';
import { SCHEMES, whyIn } from '../../public/js/shared/schemes.js';

const STR = "('(?:[^'\\\\]|\\\\.)*'|\"(?:[^\"\\\\]|\\\\.)*\")", value = q => new Function(`return ${q}`)();
const texts = (file, before) => [...fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8').matchAll(new RegExp(before + '\\s*' + STR, 'g'))].map(m => value(m[1])).filter(Boolean);
const ALL = [...texts('server/bot/bot.js', '\\bL\\('), ...texts('server/bot/bot.js', "\\bopt\\(\\s*'[^']*',"), ...texts('public/js/shared/schemes.js', '\\bL\\('),
  ...texts('public/js/pages/docs.js', '\\ben:'), ...texts('public/js/documents/mask.js', '\\ben:'), ...texts('server/portal/portal.js', '\\ben:')];

test('no Telugu text is missing', () => {
  assert.ok(ALL.length > 300, `found only ${ALL.length} texts`);
  assert.deepEqual([...new Set(ALL)].filter(en => !TE[en]), []);
  const why = [...fs.readFileSync(new URL('../../public/js/shared/schemes.js', import.meta.url), 'utf8').matchAll(new RegExp(`status: 'check', why: ${STR}`, 'g'))].map(m => value(m[1]));
  assert.ok(why.length); for (const w of why) assert.ok(TE[w], `reason: ${w}`);
  assert.match(whyIn('family income limit').te, /ఆదాయ/);
});

test('Telugu keeps the gaps, bold marks and lines of the English', () => {
  const marks = (s, r) => (s.match(r) || []).sort();
  for (const [en, te] of Object.entries(TE)) {
    assert.deepEqual(marks(te, /\{\w+\}/g), marks(en, /\{\w+\}/g), en);
    assert.equal(marks(te, /\*/g).length, marks(en, /\*/g).length, en);
    assert.equal(te.split('\n').length, en.split('\n').length, en);
  }
});

test('scheme benefits with amounts in them are in Telugu too', () => {
  for (const s of SCHEMES) for (const p of [{ loanAmount: 40000 }, { loanAmount: 700000, gender: 'F', socialCategory: 'SC' }]) assert.match(s.benefit(p).te, /[\u0C00-\u0C7F]/, s.id);
});
