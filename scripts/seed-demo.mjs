// Demo data for the Saathi owner portal. Run by hand only:
//   node scripts/seed-demo.mjs <saathi-owner-phone> <password>   (or set DEMO_OPERATOR_PHONE and DEMO_OPERATOR_PASSWORD in .env)
// Writes to the store the app uses: .data/store.json locally, or Upstash Redis if its keys are in .env / the shell.
// Adds one village, one Saathi owner login, and 8 applications marked "Sample" so nobody takes them for real people.
// Optional, from .env: DEMO_BANK_PHONE + DEMO_BANK_PASSWORD (a Canara Bank officer for Mandya), DEMO_GOVT_PHONE +
// DEMO_GOVT_PASSWORD (a Karnataka government officer), DEMO_OWNER_PHONE + DEMO_OWNER_PIN (a business owner whose
// Saathi QR file is joined to the village by village code and given to Canara Bank, as if sent from WhatsApp).
//
// Village: Kodagahalli, Mandya taluk, Mandya district, Karnataka (Census 2011 village code 614313, per
// https://www.villagemaps.in/karnataka/kodagahalli-mandya-mandya-614313/). Its LGD code is left empty until it is
// checked on lgdirectory.gov.in. The applicants are fictional.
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

const { SAMPLE_VILLAGE: V, SAMPLE_APPS, SAMPLE_OWNER_FILE, stepsTo } = await import('../server/portal/sample.js');
let village = (await P.listVillages()).find(v => v.name === V.name && v.district === V.district);
if (!village) village = await P.addVillage(V);
const op = await P.saveOperator({ phone, name: 'Demo Saathi owner', password, villages: [village.id] });

const { byId } = await import('../public/js/shared/schemes.js');
const opRec = { ...op, villages: [village.id] };
let made = 0;
const seeded = (await P.villageView(opRec, village.id)).apps.some(a => a.sample);  // run twice: no duplicate samples
for (const s of seeded ? [] : SAMPLE_APPS()) {
  const sch = byId(s.schemeId);
  const a = await P.addApp(opRec, { villageId: village.id, name: s.name, activity: s.activity, place: village.name, schemeId: sch.id, schemeName: sch.name, applyAt: sch.applyAt.en, amount: s.amount, purpose: s.purpose, sample: true });
  for (const st of stepsTo(s.to)) await P.setStage(opRec, a.id, st, s.f || {});
  if (s.followUp) await P.updateApp(opRec, a.id, { followUp: s.followUp });
  made++;
}
const E = process.env, logins = [`village Saathi owner ${op.phone}`];
if (E.DEMO_BANK_PHONE && E.DEMO_BANK_PASSWORD) {
  await P.saveOfficial({ role: 'bank', phone: E.DEMO_BANK_PHONE, name: 'Demo bank officer', org: 'Canara Bank', state: 'KA', districts: ['Mandya'], password: E.DEMO_BANK_PASSWORD });
  logins.push(`bank officer ${E.DEMO_BANK_PHONE}`);
}
if (E.DEMO_GOVT_PHONE && E.DEMO_GOVT_PASSWORD) {
  await P.saveOfficial({ role: 'govt', phone: E.DEMO_GOVT_PHONE, name: 'Demo government officer', org: 'Department of Industries and Commerce', state: 'KA', districts: [], password: E.DEMO_GOVT_PASSWORD });
  logins.push(`government officer ${E.DEMO_GOVT_PHONE}`);
}
if (E.DEMO_OWNER_PHONE && /^\d{4}$/.test(E.DEMO_OWNER_PIN || '')) {
  const { publish, saveFile, kF, pinHash } = await import('../server/qr/files.js');
  const { twKey } = await import('../server/core/keys.js');
  const sid = twKey(`whatsapp:+91${P.normPhone(E.DEMO_OWNER_PHONE)}`);
  const sch = byId('mudra');
  const file = SAMPLE_OWNER_FILE(sch);
  const { id } = await publish(sid, file);
  const rec = JSON.parse(await store.get(kF(id))); rec.pinHash = pinHash(id, E.DEMO_OWNER_PIN); await saveFile(id, rec);
  const r = await P.joinFromWhatsApp(sid, village.code, `whatsapp:+91${P.normPhone(E.DEMO_OWNER_PHONE)}`);
  if (!r.already) await P.setStage(opRec, r.app.id, 'applied', { bank: 'Canara Bank', branch: 'Mandya', ref: 'SAMPLE-0009' });
  logins.push(`business owner ${E.DEMO_OWNER_PHONE}`);
}
console.log(`Village: ${village.name} (${village.id}, code ${village.code}). Logins: ${logins.join('; ')}. Sample applications added: ${made}. Store: ${store.STORE_KIND}.`);
