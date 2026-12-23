// Builds a simple PDF (one JPEG per A4 page) entirely on the phone, with no library. Used for the owner's
// ready-to-upload document set; the result is saved to the owner's own phone and never sent to Saathi.
const enc = new TextEncoder();

/** pages: [{ jpeg: Uint8Array, width, height, title? }] -> Uint8Array (PDF bytes) */
export function makePdf(pages) {
  const parts = []; const offsets = []; let size = 0;
  const push = chunk => { const b = typeof chunk === 'string' ? enc.encode(chunk) : chunk; parts.push(b); size += b.length; };
  const obj = (n, body) => { offsets[n] = size; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const PW = 595.28, PH = 841.89, M = 36; // A4 in points, half-inch margin
  const n = pages.length, first = 3; // objects: 1 catalog, 2 pages, then 3 per page (page, image, content)
  const pageIds = pages.map((_, i) => first + i * 3);
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Count ${n} /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] >>`));
  pages.forEach((p, i) => {
    const pid = pageIds[i], img = pid + 1, content = pid + 2;
    const k = Math.min((PW - 2 * M) / p.width, (PH - 2 * M) / p.height);
    const w = p.width * k, h = p.height * k, x = (PW - w) / 2, y = PH - M - h;
    const draw = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do Q`;
    obj(pid, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${img} 0 R >> >> /Contents ${content} 0 R >>`));
    obj(img, () => { push(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`); push(p.jpeg); push('\nendstream'); });
    obj(content, () => push(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
  });
  const total = first + n * 3;
  const xref = size;
  push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size); let o = 0;
  for (const b of parts) { out.set(b, o); o += b.length; }
  return out;
}
