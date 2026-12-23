// The key Saathi stores a WhatsApp owner's conversation under: a salted hash of their number, never the number itself.
// Twilio sends "whatsapp:+91XXXXXXXXXX"; Meta's Cloud API sends "91XXXXXXXXXX".
import { createHash } from 'node:crypto';

const h = phone => createHash('sha256').update(`${process.env.WA_KEY_SALT || 'saathi'}:${phone}`).digest('hex').slice(0, 32);
export const twKey = phone => 'tw:' + h(phone);
export const waKey = phone => 'wa:' + h(phone);
/** Both keys a 10-digit Indian mobile number can have, one per WhatsApp route. */
export const ownerKeys = ten => [twKey(`whatsapp:+91${ten}`), waKey(`91${ten}`)];
