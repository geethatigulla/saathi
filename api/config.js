// GET /api/config  -> whether voice notes can be understood, where data is stored, and the grievance officer. No key is exposed.
import { MOCK, CAN_HEAR } from '../server/ai/transcribe.js';
import { STORE_KIND } from '../server/core/store.js';
import { sendJson } from '../server/core/http.js';

export default function handler(req, res) {
  sendJson(res, { voiceNotes: !MOCK && CAN_HEAR, store: STORE_KIND, grievance: { name: process.env.GRIEVANCE_OFFICER || '', email: process.env.GRIEVANCE_EMAIL || '' } });
}
