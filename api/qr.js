// GET /api/qr?t=<token>  -> the owner's QR as a PNG, for channels that send images by URL (Twilio).
// The token lasts 24 hours. The QR only holds a link; opening the file still needs the owner's PIN.
import * as channel from '../server/bot/channel.js';
import { qrCard } from '../server/qr/card.js';

export default async function handler(req, res) {
  const t = new URL(req.url, 'http://x').searchParams.get('t') || '';
  const q = await channel.qrLinkForToken(t);
  if (!q?.link) { res.statusCode = 404; return res.end('Not found'); }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.end(qrCard(q.link, q));
}
