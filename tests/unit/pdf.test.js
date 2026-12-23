// The on-phone PDF maker. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { makePdf } from '../../public/js/documents/pdf.js';

test('makes a valid-looking PDF with one page per image and a correct xref offset', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]); // smallest JPEG markers; enough to check structure
  const pdf = makePdf([{ jpeg, width: 100, height: 60 }, { jpeg, width: 60, height: 100 }]);
  const text = new TextDecoder('latin1').decode(pdf);
  assert.ok(text.startsWith('%PDF-1.4'));
  assert.match(text, /\/Type \/Pages \/Count 2/);
  assert.equal((text.match(/\/Subtype \/Image/g) || []).length, 2);
  const xref = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.equal(text.slice(xref, xref + 4), 'xref');
  assert.ok(text.trimEnd().endsWith('%%EOF'));
});
