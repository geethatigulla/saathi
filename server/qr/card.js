// Makes PNGs of QR codes with no image library: QR modules from qrcode-generator, PNG written by hand with zlib.
//   qrPng(text)              plain black-on-white QR
//   qrCard(text, {name, scheme})  the owner's Saathi card: the Saathi mark, the QR, the owner's name, the scheme,
//                            and "Scan, then ask the owner for the PIN". Letters come from card-font.js.
import { deflateSync, inflateSync } from 'node:zlib';
import qrcode from '../../public/js/vendor/qrcode.js';
import { FONTS } from './card-font.js';

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, colorType, raw) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = colorType; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
function modules(text, level = 'M') { const q = qrcode(0, level); q.addData(text); q.make(); return q; }

/** text -> PNG Buffer (black on white, 8-bit greyscale). */
export function qrPng(text, { scale = 8, margin = 4 } = {}) {
  const q = modules(text), n = q.getModuleCount(), size = (n + margin * 2) * scale;
  const raw = Buffer.alloc((size + 1) * size, 255);
  for (let y = 0; y < size; y++) {
    raw[y * (size + 1)] = 0; // filter: none
    const my = Math.floor(y / scale) - margin;
    for (let x = 0; x < size; x++) {
      const mx = Math.floor(x / scale) - margin;
      if (my >= 0 && my < n && mx >= 0 && mx < n && q.isDark(my, mx)) raw[y * (size + 1) + 1 + x] = 0;
    }
  }
  return png(size, size, 0, raw);
}

/* ---------- letters: Inter, as on the dashboard ---------- */
const FONT = {};
function font(name) {
  if (!FONT[name]) { const f = FONTS[name], x = []; f.w.reduce((a, w, i) => { x[i] = a; return a + w; }, 0); FONT[name] = { ...f, x, px: inflateSync(Buffer.from(f.data, 'base64')) }; }
  return FONT[name];
}
const fit = s => String(s || '').replace(/[\u2010-\u2015]/g, '-').replace(/[^\x20-\x7e]/g, '').replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim();
const nameCase = s => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s.-])([a-z])/g, m => m.toUpperCase()) : s);   // the bot keeps names in capitals
const widthOf = (s, f, track) => [...s].reduce((n, ch) => n + f.adv[ch.charCodeAt(0) - 32] + track, 0);

/**
 * The owner's Saathi card as a colour PNG (600 px wide), in the dashboard's three colours: ink, white and lime.
 * The QR itself is ink on white with its full quiet zone, so every scanner reads it.
 * name and scheme are printed only if they can be written in Latin letters; Kannada and Hindi names are left out.
 */
export function qrCard(text, { name = '', scheme = '' } = {}) {
  const INK = [11, 11, 12], WHITE = [255, 255, 255], LIME = [198, 244, 50], GREY = [109, 109, 109], ONINK = [187, 187, 187];
  const q = modules(text), n = q.getModuleCount(), W = 600, pad = 40;
  const scale = Math.max(5, Math.floor((W - pad * 2) / n)), qr = n * scale, quiet = scale * 4;
  const nameLine = nameCase(fit(name)), schemeLine = fit(scheme), headH = 108, footH = 84;
  const qy = headH + Math.max(quiet, pad), below = qy + qr + Math.max(quiet, pad);
  const H = below + (nameLine ? 58 : 0) + (schemeLine ? 36 : 0) + (nameLine || schemeLine ? 24 : 0) + footH;
  const px = Buffer.alloc(W * H * 3, 255);
  const blend = (x, y, c, a) => { if (a <= 0 || x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 3; for (let k = 0; k < 3; k++) px[i + k] = Math.round(px[i + k] * (1 - a) + c[k] * a); };
  const rect = (x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) blend(x, y, c, 1); };
  const edge = v => Math.max(0, Math.min(1, v + 0.5));
  const disc = (cx, cy, r, c, hole = 0) => { for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) { const d = Math.hypot(x - cx, y - cy); blend(x, y, c, Math.min(edge(r - d), hole ? edge(d - hole) : 1)); } };
  const write = (s, x0, baseline, size, c, track = 0) => {
    const f = font(size); let x = x0;
    for (const ch of s) {
      const g = ch.charCodeAt(0) - 32, left = Math.round(x) - f.pad;
      for (let r = 0; r < f.h; r++) for (let k = 0; k < f.w[g]; k++) { const i = r * f.width + f.x[g] + k, v = i & 1 ? f.px[i >> 1] & 15 : f.px[i >> 1] >> 4; if (v) blend(left + k, baseline - f.base + r, c, v / 15); }
      x += f.adv[g] + track;
    }
  };
  const clip = (s, size, track) => { let t = s; while (t && widthOf(t, font(size), track) > qr) t = t.slice(0, -1); return t.length < s.length ? t.slice(0, -2).trimEnd() + '..' : t; };

  const qx = Math.round((W - qr) / 2);   // the mark, the name and the words all start where the QR starts
  // header: ink, with the Saathi mark and name
  rect(0, 0, W, headH, INK);
  disc(qx + 19, headH / 2, 19, LIME); disc(qx + 39, headH / 2, 19, WHITE, 16);
  write('saathi', qx + 72, headH / 2 + 14, 'big', WHITE, -2);
  write('Loan file', W - qx - widthOf('Loan file', font('small'), -0.4), headH / 2 + 9, 'small', ONINK, -0.4);
  // the QR
  for (let my = 0; my < n; my++) for (let mx = 0; mx < n; mx++) if (q.isDark(my, mx)) rect(qx + mx * scale, qy + my * scale, scale, scale, INK);
  // whose, and for what
  let y = below;
  if (nameLine) { write(clip(nameLine, 'big', -1.8), qx, y + 36, 'big', INK, -1.8); y += 58; }
  if (schemeLine) { write(clip(schemeLine, 'small', -0.4), qx, y + 18, 'small', GREY, -0.4); }
  // what to do
  rect(0, H - footH, W, footH, LIME);
  write('Scan, then ask the owner for the PIN', qx, H - footH / 2 + 9, 'small', INK, -0.4);

  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let r = 0; r < H; r++) { raw[r * (W * 3 + 1)] = 0; px.copy(raw, r * (W * 3 + 1) + 1, r * W * 3, (r + 1) * W * 3); }
  return png(W, H, 2, raw);
}
