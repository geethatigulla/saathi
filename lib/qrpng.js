// Makes PNGs of QR codes with no image library: QR modules from qrcode-generator, PNG written by hand with zlib.
//   qrPng(text)              plain black-on-white QR
//   qrCard(text, {name, scheme})  the owner's Saathi card: indigo header, the QR, the owner's name, the scheme,
//                            and "scan, then ask the owner for the PIN". Text uses a small built-in pixel font (A-Z, 0-9).
import { deflateSync } from 'node:zlib';
import qrcode from '../public/vendor/qrcode.js';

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

/* ---------- a 5x7 pixel font ---------- */
const G = {
  A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', C: '01110100011000010000100001000101110',
  D: '11110100011000110001100011000111110', E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000',
  G: '01110100011000010111100011000101111', H: '10001100011000111111100011000110001', I: '01110001000010000100001000010001110',
  J: '00111000100001000010000101001001100', K: '10001100101010011000101001001010001', L: '10000100001000010000100001000011111',
  M: '10001110111010110101100011000110001', N: '10001100011100110101100111000110001', O: '01110100011000110001100011000101110',
  P: '11110100011000111110100001000010000', Q: '01110100011000110001101011001001101', R: '11110100011000111110101001001010001',
  S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100', U: '10001100011000110001100011000101110',
  V: '10001100011000110001100010101000100', W: '10001100011000110101101011010101010', X: '10001100010101000100010101000110001',
  Y: '10001100010101000100001000010000100', Z: '11111000010001000100010001000011111',
  0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111',
  3: '11110000010000101110000010000111110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110',
  6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110',
  9: '01110100011000101111000010001001100',
  ' ': '00000000000000000000000000000000000', '.': '00000000000000000000000000110001100', ',': '00000000000000000000011000010001000',
  '-': '00000000000000011111000000000000000', ':': '00000011000110000000011000110000000', '(': '00010001000100001000010000010000010',
  ')': '01000001000001000010000100010001000', '/': '00001000100001000100010000100010000', '+': '00000001000010011111001000010000000'
};
const fit = s => String(s || '').toUpperCase().replace(/[^A-Z0-9 .,:()/+-]/g, '').replace(/\s+/g, ' ').trim();
const textWidth = (s, k) => (s.length ? s.length * 6 * k - k : 0);

/**
 * The owner's Saathi card as a colour PNG (about 560 px wide). Scanners read dark indigo on white like black on white.
 * name and scheme are printed only if they can be written in Latin letters; Kannada and Hindi names are left out.
 */
export function qrCard(text, { name = '', scheme = '' } = {}) {
  const q = modules(text), n = q.getModuleCount();
  const scale = Math.max(6, Math.min(11, Math.floor(480 / (n + 10)))), quiet = 5;
  const qr = (n + quiet * 2) * scale, pad = 28, W = Math.max(qr + pad * 2, 520);
  const headH = 112, nameLine = fit(name), schemeLine = fit(scheme);
  const H = headH + 18 + qr + (nameLine ? 48 : 0) + (schemeLine ? 34 : 0) + 64 + pad;
  const C = { bg: [245, 239, 227], white: [255, 253, 248], ink: [27, 35, 99], ink2: [36, 46, 120], accent: [224, 123, 36], cream: [255, 236, 214], muted: [88, 91, 112] };
  const px = Buffer.alloc(W * H * 3);
  const set = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 3; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; };
  const rect = (x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(x, y, c); };
  const inRound = (x, y, x0, y0, w, h, r) => { const cx = x < x0 + r ? x0 + r : x > x0 + w - r - 1 ? x0 + w - r - 1 : x, cy = y < y0 + r ? y0 + r : y > y0 + h - r - 1 ? y0 + h - r - 1 : y; return (x - cx) ** 2 + (y - cy) ** 2 <= r * r; };
  const round = (x0, y0, w, h, r, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (inRound(x, y, x0, y0, w, h, r)) set(x, y, c); };
  const write = (s, x0, y0, k, c) => { let x = x0; for (const ch of s) { const g = G[ch] || G[' ']; for (let r = 0; r < 7; r++) for (let col = 0; col < 5; col++) if (g[r * 5 + col] === '1') rect(x + col * k, y0 + r * k, k, k, c); x += 6 * k; } };
  const center = (s, y, k, c) => { let kk = k; while (kk > 2 && textWidth(s, kk) > W - pad * 2) kk--; let t = s; while (textWidth(t, kk) > W - pad * 2) t = t.slice(0, -1); write(t, Math.round((W - textWidth(t, kk)) / 2), y, kk, c); };

  rect(0, 0, W, H, C.bg);
  round(6, 6, W - 12, H - 12, 30, C.white);
  // header: indigo with fine diagonal lines, like a passbook cover, and a saffron "S" tile
  for (let y = 6; y < headH; y++) for (let x = 6; x < W - 6; x++) if (inRound(x, y, 6, 6, W - 12, H - 12, 30)) set(x, y, (x + y) % 9 < 2 ? C.ink2 : C.ink);
  round(pad, 30, 56, 56, 14, C.accent); write('S', pad + 13, 37, 6, C.white);
  write('SAATHI', pad + 74, 34, 5, C.white); write('LOAN FILE', pad + 76, 78, 3, C.cream);
  // the QR, with saffron corner marks just outside its quiet zone
  const qx = Math.round((W - qr) / 2), qy = headH + 18;
  for (let my = 0; my < n; my++) for (let mx = 0; mx < n; mx++) if (q.isDark(my, mx)) rect(qx + (mx + quiet) * scale, qy + (my + quiet) * scale, scale, scale, C.ink);
  const L = Math.round(qr * 0.14), T = 6;
  for (const [cx, cy, dx, dy] of [[qx, qy, 1, 1], [qx + qr - 1, qy, -1, 1], [qx, qy + qr - 1, 1, -1], [qx + qr - 1, qy + qr - 1, -1, -1]]) {
    rect(dx > 0 ? cx : cx - L + 1, dy > 0 ? cy : cy - T + 1, L, T, C.accent);
    rect(dx > 0 ? cx : cx - T + 1, dy > 0 ? cy : cy - L + 1, T, L, C.accent);
  }
  let y = qy + qr + 14;
  if (nameLine) { center(nameLine, y, 4, C.ink); y += 48; }
  if (schemeLine) { center(schemeLine, y, 3, C.accent); y += 34; }
  rect(pad, y, W - pad * 2, 2, [228, 217, 197]); y += 16;
  center('SCAN, THEN ASK THE OWNER FOR THE PIN', y, 3, C.muted);

  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let r = 0; r < H; r++) { raw[r * (W * 3 + 1)] = 0; px.copy(raw, r * (W * 3 + 1) + 1, r * W * 3, (r + 1) * W * 3); }
  return png(W, H, 2, raw);
}
