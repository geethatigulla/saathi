// Demo data for the Saathi owner portal. Run by hand only:
//   node scripts/seed-demo.mjs <saathi-owner-phone> <password>   (or set DEMO_OPERATOR_PHONE and DEMO_OPERATOR_PASSWORD in .env)
// Writes to the store the app uses: .data/store.json locally, or Upstash Redis if its keys are in .env / the shell.
// Adds one village, one Saathi owner login, and 9 applications (with chats and documents) marked "Sample" so nobody takes them for real people.
// Optional, from .env: DEMO_BANK_PHONE + DEMO_BANK_PASSWORD (a Canara Bank officer for the village's district), DEMO_GOVT_PHONE +
// DEMO_GOVT_PASSWORD (a Karnataka government officer), DEMO_OWNER_PHONE + DEMO_OWNER_PIN (a business owner
// who joined the village by village code and whose application is with Canara Bank, as if sent from WhatsApp).
//
// Village: SAMPLE_VILLAGE in server/portal/sample.js (Koramangala, Bengaluru Urban). It is separate from the open demo
// village of the same name ("Try with sample data"), which bank and government logins cannot see. The applicants are fictional.
import fs from 'node:fs';
import path from 'node:path';

const envFile = path.join(process.cwd(), '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const [phone = process.env.DEMO_OPERATOR_PHONE, password = process.env.DEMO_OPERATOR_PASSWORD] = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (!phone || !password) { console.error('Usage: node scripts/seed-demo.mjs <saathi-owner-phone> <password>'); process.exit(1); }

const store = await import('../server/core/store.js');
const P = await import('../server/portal/portal.js');
if (store.STORE_KIND === 'redis' && !process.argv.includes('--redis')) {
  console.error('This would write to Upstash Redis (the live store). Add --redis to confirm.'); process.exit(1);
}

const { SAMPLE_VILLAGE: V } = await import('../server/portal/sample.js');
let village = (await P.listVillages()).find(v => !v.sample && v.name === V.name && v.district === V.district);
if (!village) village = await P.addVillage(V);
const op = await P.saveOperator({ phone, name: 'Demo Saathi owner', password, villages: [village.id] });

const E = process.env, logins = [`village Saathi owner ${op.phone}`];
if (E.DEMO_BANK_PHONE && E.DEMO_BANK_PASSWORD) {
  await P.saveOfficial({ role: 'bank', phone: E.DEMO_BANK_PHONE, name: 'Demo bank officer', org: 'Canara Bank', state: 'KA', districts: [village.district], password: E.DEMO_BANK_PASSWORD });
  logins.push(`bank officer ${E.DEMO_BANK_PHONE}`);
}
if (E.DEMO_GOVT_PHONE && E.DEMO_GOVT_PASSWORD) {
  await P.saveOfficial({ role: 'govt', phone: E.DEMO_GOVT_PHONE, name: 'Demo government officer', org: 'Department of Industries and Commerce', state: 'KA', districts: [], password: E.DEMO_GOVT_PASSWORD });
  logins.push(`government officer ${E.DEMO_GOVT_PHONE}`);
}
const hasOwner = E.DEMO_OWNER_PHONE && /^\d{4}$/.test(E.DEMO_OWNER_PIN || ''), ownerPhone = hasOwner ? P.normPhone(E.DEMO_OWNER_PHONE) : null;
const { twKey } = await import('../server/core/keys.js'), ownerKey = ownerPhone && twKey(`whatsapp:+91${ownerPhone}`);
// The same sample people as the open demo village, with their chats and documents. Run again: they start afresh, and
// anyone who really joined or was added by hand is kept.
const opRec = { ...op, villages: [village.id] };
for (const a of (await P.villageView(opRec, village.id)).apps) if (a.sample) await P.deleteApp(opRec, a.id);
const made = await P.addSamplePeople(opRec, village, { ownerKey, ownerPhone, prefix: 'sim:seed-' });
if (ownerKey) {   // the bot made the owner's Saathi QR in that chat, with a random PIN: they log in with the one from .env
  const { fileIdsOf, saveFile, kF, pinHash } = await import('../server/qr/files.js');
  const id = (await fileIdsOf(ownerKey)).at(-1), rec = JSON.parse(await store.get(kF(id)));
  rec.pinHash = pinHash(id, E.DEMO_OWNER_PIN); await saveFile(id, rec);
  logins.push(`business owner ${E.DEMO_OWNER_PHONE}`);
}
console.log(`Village: ${village.name} (${village.id}, code ${village.code}). Logins: ${logins.join('; ')}. Sample applications: ${made}. Store: ${store.STORE_KIND}.`);
