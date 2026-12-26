// The Saathi owner portal: one Saathi owner (the village-level operator) per village sees every loan application
// from that village, moves it through its stages to a decision, and tells people about schemes.
// Four kinds of login share this file:
//   operator  the village Saathi owner (ASN operator): phone + password, sees and moves the applications of their villages
//   bank      a bank officer: phone + password, sees applications given to their bank in their area, records the decision;
//             opens the full file and documents PDF only if the applicant allowed it and the village Saathi sent it (sendToBank)
//   govt      a government officer: phone + password, sees their state's (or districts') applications and totals, read-only
//   owner     the business owner (applicant): WhatsApp number + the 4-digit PIN of their Saathi QR, sees only their own
// Applications reach a village three ways: the applicant shows their QR and says their PIN to the Saathi owner,
// the applicant sends "village <code>" on Saathi WhatsApp, or the Saathi owner adds them by hand.
// Every decision recorded here is sent back to the applicant on WhatsApp when Saathi can message them.
//
// Retention: an application is kept until 180 days after it is not approved, or after the loan is repaid (paid out, if its EMIs are not recorded here), then deleted on the next read.
// The applicant can have it deleted at any time through their Saathi owner.
import { TE } from '../../public/js/shared/telugu.js';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import * as store from '../core/store.js';
import { kF, FID, FILE_TTL, pinHash, saveFile, fileIdsOf, getPdfPart } from '../qr/files.js';
import { ownerKeys, twKey } from '../core/keys.js';
import { takeTry, wrongTry, rightTry, clearTries } from '../core/tries.js';
import { istDay } from '../core/time.js';
import { byId } from '../../public/js/shared/schemes.js';
import { districtName, knownDistrict } from '../../public/js/shared/districts.js';
import { loanOf, emiFor, addMonths } from '../../public/js/shared/loan.js';
import { schemeStates } from '../core/schemes.js';
import { SAMPLE_VILLAGE, SAMPLE_PEOPLE, talk, historyOf } from './sample.js';

export const SESSION_TTL = 12 * 3600;
export const CLOSED_KEEP_DAYS = 180;
const UNAGREED_KEEP_MS = 24 * 3600_000;   // someone sent a village code but never agreed to start

const kOp = phone => `saathi:op:${phone}`;
const kOps = 'saathi:ops';
const kSess = token => `saathi:opsess:${token}`;
const kVillage = id => `saathi:village:${id}`;
const kVillages = 'saathi:villages';
const kVApps = vid => `saathi:vapps:${vid}`;
const kApp = id => `saathi:app:${id}`;
const kOff = phone => `saathi:off:${phone}`;          // bank and government officers
const kOffs = 'saathi:offs';
const kCode = code => `saathi:vcode:${code}`;         // village code -> village id
const kSidApps = sid => `saathi:sidapps:${sid}`;      // WhatsApp owner key -> their application ids
const kWait = sid => `saathi:wait:${sid}`;   // news about an application that no longer exists, until they write again
const kPhoneApps = phone => `saathi:phoneapps:${phone}`;
const kAppLock = id => `saathi:applock:${id}`;

export const STAGES = [
  { id: 'interested', label: 'Interested' },
  { id: 'docs_ready', label: 'Documents ready' },
  { id: 'applied', label: 'Applied' },
  { id: 'review', label: 'Under review' },
  { id: 'sanctioned', label: 'Sanctioned' },
  { id: 'disbursed', label: 'Disbursed' },
  { id: 'not_approved', label: 'Not approved' }
];
const ORDER = STAGES.map(s => s.id);
export const CLOSED = new Set(['disbursed', 'not_approved']);
export const STATES = { KA: 'Karnataka', AP: 'Andhra Pradesh', TG: 'Telangana' };

export class PortalError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, message) => { throw new PortalError(status, message); };

/* ---------- small helpers ---------- */
const clean = (v, n = 120) => String(v ?? '').replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export function normPhone(v) {
  const d = String(v ?? '').replace(/\D/g, '');
  const ten = d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d.startsWith('0') ? d.slice(1) : d;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
}
const money = v => { const n = Math.round(Number(String(v ?? '').replace(/[₹,\s]/g, ''))); return Number.isFinite(n) && n > 0 && n <= 1e9 ? n : null; };
const isoDay = v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !isNaN(Date.parse(v)) ? String(v) : null);
const now = () => new Date().toISOString();
const json = raw => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } };

/* ---------- passwords and sessions ---------- */
export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return { salt, hash: scryptSync(String(password), salt, 32).toString('hex') };
}
function passwordOk(password, rec) {
  const a = Buffer.from(hashPassword(password, rec.salt).hash, 'hex'), b = Buffer.from(rec.hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
export function keyOk(given, expected) {
  if (!expected) return false;
  const a = Buffer.from(String(given ?? '')), b = Buffer.from(String(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Phone + password, for a village Saathi owner, bank officer or government officer.
 *  Five wrong passwords lock the account for 15 minutes. Returns { token, op }. */
export async function login(phoneRaw, password, role = 'operator') {
  const phone = normPhone(phoneRaw);
  const generic = 'Wrong phone number or password.';
  if (!phone || !password || !['operator', 'bank', 'govt'].includes(role)) fail(401, generic);
  const recKey = role === 'operator' ? kOp(phone) : kOff(phone);
  const op = json(await store.get(recKey));
  if (!op || (role !== 'operator' && op.role !== role)) fail(401, generic);
  const wait = t => `Too many wrong passwords. Try again in ${t}.`, t = await takeTry(recKey);
  if (t.locked) fail(429, wait(t.locked));
  if (!passwordOk(password, op)) { const lock = await wrongTry(recKey, t.n, { grow: false }); fail(lock ? 429 : 401, lock ? wait(lock) : generic); }
  await rightTry(recKey);
  op.lastLogin = now();
  await store.setKeep(recKey, JSON.stringify(op));
  const token = randomBytes(32).toString('base64url');
  // A village Saathi owner's session holds only the phone (as before); other roles are "role:phone".
  await store.set(kSess(token), role === 'operator' ? phone : `${role}:${phone}`, SESSION_TTL);
  return { token, op: role === 'operator' ? publicOp(op) : publicOff(op) };
}

/** The business owner logs in with their WhatsApp number and the 4-digit PIN of their live Saathi QR.
 *  Five wrong PINs for a number lock it: 15 minutes, then longer (core/tries.js). */
export async function ownerLogin(phoneRaw, pin) {
  const phone = normPhone(phoneRaw);
  const generic = 'Wrong number or PIN. Use the WhatsApp number you talk to Saathi from, and the PIN under your Saathi QR.';
  if (!phone || !/^\d{4}$/.test(String(pin || ''))) fail(401, generic);
  const wait = t => `Too many wrong PINs. Try again in ${t}.`, tries = `owner:${phone}`, t = await takeTry(tries);
  if (t.locked) fail(429, wait(t.locked));
  let ok = false;
  for (const sid of ownerKeys(phone)) {
    for (const id of await fileIdsOf(sid)) {
      const rec = json(await store.get(kF(id)));
      if (rec && pinHash(id, pin) === rec.pinHash) ok = true;
    }
  }
  if (!ok) { const lock = await wrongTry(tries, t.n); fail(lock ? 429 : 401, lock ? wait(lock) : generic); }
  await rightTry(tries);
  const token = randomBytes(32).toString('base64url');
  await store.set(kSess(token), `owner:${phone}`, SESSION_TTL);
  return { token, actor: { role: 'owner', phone: maskPhone(phone) } };
}
const maskPhone = p => (p ? `${p.slice(0, 2)}xxxxxx${p.slice(-2)}` : null);
export async function logout(token) { if (token) await store.del(kSess(token)); }

/** Whoever is logged in: { role, ... } or null. */
export async function actorFor(token) {
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(String(token || ''))) return null;
  const v = await store.get(kSess(token));
  if (!v) return null;
  const [role, phone] = v.includes(':') ? v.split(':') : ['operator', v];
  if (role === 'operator') { const op = json(await store.get(kOp(phone))); return op ? { ...op, role } : null; }
  if (role === 'owner') return { role, phone, name: 'Business owner', sids: ownerKeys(phone) };
  const off = json(await store.get(kOff(phone)));
  return off && off.role === role ? off : null;
}
const publicOp = op => ({ phone: op.phone, name: op.name, villages: op.villages || [], ...(isDemo({ ...op, role: 'operator' }) ? { demo: true } : {}) });
/** An officer's districts by their names in the list, also when they were typed another way before the admin page had one. */
const districtsOf = o => [...new Set((o.districts || []).map(d => districtName(o.state, d)))];
const publicOff = o => ({ role: o.role, phone: o.phone, name: o.name, org: o.org, state: o.state, districts: districtsOf(o), schemes: o.schemes || [] });
export function publicActor(a) {
  if (!a) return null;
  if (a.role === 'operator') return { role: 'operator', ...publicOp(a) };
  if (a.role === 'owner') return { role: 'owner', phone: maskPhone(a.phone), name: a.name };
  return publicOff(a);
}

/* ---------- villages and Saathi owners (Saathi team admin) ---------- */
export async function addVillage(input) {
  const v = {
    state: clean(input.state, 2).toUpperCase(), district: clean(input.district, 60), block: clean(input.block, 60),
    name: clean(input.name, 80), area: input.area === 'urban' ? 'urban' : 'rural', lgd: clean(input.lgd, 12).replace(/\D/g, ''), createdAt: now()
  };
  if (!STATES[v.state]) fail(400, 'Choose Karnataka, Andhra Pradesh or Telangana.');
  if (!v.district || !v.name) fail(400, 'District and village name are needed.');
  if (!knownDistrict(v.state, v.district)) fail(400, `"${v.district}" is not a district of ${STATES[v.state]}. Choose it from the list.`);
  v.district = knownDistrict(v.state, v.district);
  v.id = v.lgd ? `lgd${v.lgd}` : `v${randomUUID().replace(/-/g, '').slice(0, 10)}`;
  if (await store.get(kVillage(v.id))) fail(409, 'This village (LGD code) is already added.');
  await store.setKeep(kVillage(v.id), JSON.stringify(v));
  await store.pushKeep(kVillages, v.id);
  return ensureCode(v);
}
/** A saved village, with its district by its name in the list, so that banks and reports find it however it was typed. */
const villageOf = s => { const v = json(s); if (v) v.district = districtName(v.state, v.district); return v; };
export async function getVillage(id) { return /^[a-z0-9]{3,20}$/i.test(String(id || '')) ? villageOf(await store.get(kVillage(id))) : null; }

/** Each village has a short code (3 letters of its name + 3 digits). An applicant sends "village <code>" on Saathi
 *  WhatsApp to put their application in that village's list. Villages added before codes existed get one when read. */
export async function ensureCode(v) {
  if (!v || v.code) return v;
  const stem = (v.name.toUpperCase().replace(/[^A-Z]/g, '') + 'XXX').slice(0, 3);
  for (let i = 0; i < 20; i++) {
    const code = stem + String(100 + Math.floor(Math.random() * 900));
    if (await store.setNX(kCode(code), v.id, 10 * 365 * 86400)) { v.code = code; await store.setKeep(kVillage(v.id), JSON.stringify(v)); return v; }
  }
  return v;
}
export async function villageByCode(code) {
  const c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z]{3}\d{3}$/.test(c)) return null;
  const id = await store.get(kCode(c));
  return id ? getVillage(id) : null;
}
export async function listVillages() {
  const ids = [...new Set(await store.list(kVillages))];
  return Promise.all((await store.mget(ids.map(kVillage))).map(villageOf).filter(Boolean).map(ensureCode));
}

/** Creates a Saathi owner, or resets their password and villages if the phone already has an account. */
export async function saveOperator(input) {
  const phone = normPhone(input.phone);
  if (!phone) fail(400, 'Enter a 10-digit Indian mobile number.');
  const name = clean(input.name, 60);
  const villages = [...new Set((Array.isArray(input.villages) ? input.villages : []).map(String))];
  for (const id of villages) if (!(await getVillage(id))) fail(400, 'One of the villages does not exist.');
  const old = json(await store.get(kOp(phone)));
  if (!old && (!name || !input.password)) fail(400, 'Name and password are needed for a new Saathi owner.');
  if (input.password && String(input.password).length < 8) fail(400, 'The password must have at least 8 characters.');
  const op = { ...(old || { createdAt: now() }), phone, name: name || old.name, villages: input.villages ? villages : old?.villages || [] };
  if (input.password) { Object.assign(op, hashPassword(input.password)); await clearTries(kOp(phone)); }
  await store.setKeep(kOp(phone), JSON.stringify(op));
  if (!old) await store.pushKeep(kOps, phone);
  return publicOp(op);
}
export async function listOperators() {
  const phones = [...new Set(await store.list(kOps))];
  return (await store.mget(phones.map(kOp))).map(json).filter(Boolean).map(publicOp);
}

/** Creates a bank or government officer, or updates one (a new password also clears their lock).
 *  bank: org is the bank's name as written on applications ("Canara Bank"); govt: org is the department, schemes limits them. */
export async function saveOfficial(input) {
  const phone = normPhone(input.phone);
  if (!phone) fail(400, 'Enter a 10-digit Indian mobile number.');
  const role = String(input.role || '');
  if (!['bank', 'govt'].includes(role)) fail(400, 'Choose bank officer or government officer.');
  const old = json(await store.get(kOff(phone)));
  if (old && old.role !== role) fail(409, 'This number already has a login of the other kind.');
  const o = { ...(old || { createdAt: now() }), role, phone };
  for (const [k, n] of [['name', 60], ['org', 80]]) if (input[k] !== undefined && input[k] !== '') o[k] = clean(input[k], n);
  if (input.state !== undefined) o.state = clean(input.state, 2).toUpperCase();
  if (input.districts !== undefined) o.districts = [...new Set((Array.isArray(input.districts) ? input.districts : String(input.districts).split(',')).map(d => clean(d, 60)).filter(Boolean))];
  if (input.schemes !== undefined) o.schemes = [...new Set((Array.isArray(input.schemes) ? input.schemes : []).map(String).filter(id => byId(id)))];
  if (!o.name || !o.org) fail(400, role === 'bank' ? 'Name and bank are needed.' : 'Name and department are needed.');
  if (!STATES[o.state]) fail(400, 'Choose Karnataka, Andhra Pradesh or Telangana.');
  if (input.districts !== undefined || input.state !== undefined) {
    const wrong = (o.districts || []).find(d => !knownDistrict(o.state, d));   // never dropped quietly: no districts means the whole state
    if (wrong) fail(400, `"${wrong}" is not a district of ${STATES[o.state]}. Choose it from the list.`);
    o.districts = districtsOf(o);
  }
  if (!old && !input.password) fail(400, 'A password is needed for a new login.');
  if (input.password && String(input.password).length < 8) fail(400, 'The password must have at least 8 characters.');
  if (input.password) { Object.assign(o, hashPassword(input.password)); await clearTries(kOff(phone)); }
  await store.setKeep(kOff(phone), JSON.stringify(o));
  if (!old) await store.pushKeep(kOffs, phone);
  return publicOff(o);
}
export async function listOfficials() {
  const phones = [...new Set(await store.list(kOffs))];
  return (await store.mget(phones.map(kOff))).map(json).filter(Boolean).map(publicOff);
}

/** Takes away a login. Whoever is using it is logged out at once (actorFor reads the record on every request); the
 *  applications stay, and a village can be given to someone else. */
export async function removeLogin({ role, phone: raw }) {
  const phone = normPhone(raw), isOp = role === 'operator', key = isOp ? kOp(phone) : kOff(phone), rec = phone && json(await store.get(key));
  if (!rec || (!isOp && rec.role !== role)) fail(404, 'This login no longer exists.');
  if ((isOp ? [DEMO.operator] : [DEMO.bank, DEMO.govt]).includes(phone)) fail(400, 'This login belongs to the open demo, which makes it again by itself.');
  await store.del(key); await store.pull(isOp ? kOps : kOffs, phone); await clearTries(key);
}

/* ---------- applications ---------- */
/** The open demo needs no login, so anyone can be a demo actor. They see only the made-up people and the browser chat they
 *  started themselves (a.mine, from ownChat): never someone else who joined the village. */
const isDemo = a => a?.role === 'owner' ? a.phone === DEMO.owner : !!a?.phone && [DEMO.operator, DEMO.bank, DEMO.govt].includes(a.phone);
const demoMay = (a, app) => madeUp(app, { sample: true }) || (!!a.mine && app.qr?.sid === a.mine);
/** The key of the visitor's own /chat conversation. Its id is random and stays in their browser, so knowing it is the proof. */
export const ownChat = sid => (/^[a-z0-9-]{16,64}$/i.test(String(sid || '')) ? `sim:${sid}` : null);
const noDemo = (a, what) => { if (isDemo(a)) fail(403, `${what} is switched off in the open demo. Log in to use it.`); };
function canSee(op, villageId) {
  if (!op || (op.role && op.role !== 'operator') || !(op.villages || []).includes(villageId)) fail(403, 'This village is not assigned to you.');
}
export const BANK_STAGES = ['applied', 'review', 'sanctioned', 'disbursed', 'not_approved'];
const squash = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const covers = (a, v) => !!v && !a.onlyVillage && v.state === a.state && (!(a.districts || []).length || districtsOf(a).includes(v.district));
const inArea = (a, v) => !!v && (a.onlyVillage ? v.id === a.onlyVillage : !v.sample && covers(a, v));
/** A bank officer sees an application once it is given to their bank ("Canara Bank" matches "Canara Bank, Mandya"). */
const bankMatch = (a, app) => { const b = squash(app.stageData?.bank), o = squash(a.org); return !!b && !!o && (b.includes(o) || o.includes(b)); };
/** May this bank open the full file? The applicant said yes in the chat, the village Saathi sent it to exactly this bank
 *  (no loose name match here), and the loan is not decided yet. */
const sharedWith = (a, app) => !!app.bankOk && !!app.sent && BANK_STAGES.includes(app.stage) && !CLOSED.has(app.stage)
  && squash(app.sent.bank) === squash(a.org) && squash(app.stageData?.bank) === squash(app.sent.bank);
/** The open demo village and a real bank: it sees only a real applicant whose file a Saathi owner with their own login sent to
 *  exactly this bank. What a visitor of the open demo does (no login) never reaches a real bank. */
const sentFromDemo = (a, app, v) => a.role === 'bank' && !!v?.sample && covers(a, v) && !app.sample && !!app.sent?.login && squash(app.sent.bank) === squash(a.org);
/** The banks with an officer on Saathi who covers this village. In the open demo village, a Saathi owner with their own login
 *  gets the real banks for a real applicant; the made-up people and visitors without a login get only the sample bank. */
export async function banksFor(v, op = null, app = null) {
  const real = !!v?.sample && !!op && !isDemo(op) && !!app && !app.sample;
  const phones = [...new Set(await store.list(kOffs))], offs = (await store.mget(phones.map(kOff))).map(json);
  return [...new Set(offs.filter(o => o?.role === 'bank' && (real ? covers(o, v) : inArea(o, v))).map(o => o.org))].sort();
}
function allowed(a, app, v) {
  if (isDemo(a) && !demoMay(a, app)) return false;
  if (a.role === 'operator') return (a.villages || []).includes(app.villageId);
  if (a.role === 'owner') return a.sids.includes(app.qr?.sid) || (!!app.applicant?.phone && app.applicant.phone === a.phone);
  if (!inArea(a, v) && !sentFromDemo(a, app, v)) return false;
  if (a.role === 'bank') return BANK_STAGES.includes(app.stage) && bankMatch(a, app);
  if (a.role === 'govt') return !(a.schemes || []).length || a.schemes.includes(app.scheme?.id);
  return false;
}
async function loadFor(a, id) {
  if (!/^[a-z0-9]{12,40}$/.test(String(id || ''))) fail(400, 'Unknown application.');
  const app = json(await store.get(kApp(id)));
  if (!app) fail(404, 'This application no longer exists.');
  if (!allowed(a, app, await getVillage(app.villageId))) fail(403, 'This application is not one you can see.');
  return app;
}
async function loadApp(op, id) {
  if (!/^[a-z0-9]{12,40}$/.test(String(id || ''))) fail(400, 'Unknown application.');
  const app = json(await store.get(kApp(id)));
  if (!app) fail(404, 'This application no longer exists.');
  canSee(op, app.villageId);
  if (isDemo(op) && !demoMay(op, app)) fail(403, 'This application is not one you can see.');
  return app;
}
/** Reads an application, changes it and saves it, one person at a time: a bank's decision and a message from the applicant
 *  that arrive together both stay. fn throws to refuse the change. */
const edit = (a, id, fn) => store.withLock(kAppLock(id), async () => {
  const app = ['bank', 'owner'].includes(a.role) ? await loadFor(a, id) : await loadApp(a, id);
  fn(app); await saveApp(app); return app;
}, 40);
async function saveApp(app) { app.updatedAt = now(); await store.setKeep(kApp(app.id), JSON.stringify(app)); }
/** Lets the applicant (and the WhatsApp "status" command) find their applications without scanning every village. */
async function indexApp(app) {
  await store.pushKeep(kVApps(app.villageId), app.id);
  if (app.qr?.sid) await store.pushKeep(kSidApps(app.qr.sid), app.id);
  if (app.applicant?.phone) await store.pushKeep(kPhoneApps(app.applicant.phone), app.id);
}
const by = a => (a.role === 'bank' ? `${a.name}, ${a.org}` : a.role === 'owner' ? 'The applicant' : a.role === 'saathi' ? 'Saathi WhatsApp' : `${a.name} (Saathi owner)`);
const newApp = (op, villageId, fields) => ({
  id: randomUUID().replace(/-/g, ''), villageId, createdAt: now(), updatedAt: now(), closedAt: null,
  stage: 'interested', stageData: {}, followUp: null, notes: [], history: [], ...fields,
  addedBy: op.phone
});
/** A scheme from the catalog keeps its catalog name (so "MUDRA loan (Kishore)" counts as "MUDRA loan"). */
function schemeOf(id, name) { const s = byId(String(id || '')); return { id: s?.id || null, name: s?.name || clean(name, 80) || null }; }

/** A walk-in applicant (no WhatsApp): the Saathi owner types the details. */
export async function addApp(op, input) {
  canSee(op, input.villageId); noDemo(op, 'Adding applicants');
  const applicant = { name: clean(input.name, 80), phone: normPhone(input.phone), activity: clean(input.activity, 80), place: clean(input.place, 80) };
  if (!applicant.name) fail(400, 'Enter the applicant\'s name.');
  if (input.phone && !applicant.phone) fail(400, 'Enter a 10-digit mobile number, or leave it empty.');
  const app = newApp(op, input.villageId, {
    source: 'hand', applicant, scheme: schemeOf(input.schemeId, input.schemeName),
    amount: money(input.amount), purpose: clean(input.purpose, 120), applyAt: clean(input.applyAt, 120), sample: !!input.sample
  });
  app.history.push({ at: app.createdAt, by: by(op), what: 'Added by hand' });
  await saveApp(app);
  await indexApp(app);
  return app;
}

/** From the applicant's QR: the Saathi owner types the PIN the applicant says out loud. Same lockout as the file page. */
export async function trackFromQr(op, { villageId, fileId, pin, phone }) {
  canSee(op, villageId); noDemo(op, 'Adding applicants');
  if (!FID.test(String(fileId || ''))) fail(400, 'This QR code is not valid.');
  const raw = await store.get(kF(fileId));
  if (!raw) fail(404, 'This QR code has expired, or the owner stopped sharing it.');
  const rec = JSON.parse(raw);
  if (!/^\d{4}$/.test(String(pin || ''))) fail(401, 'Wrong PIN. Ask the owner to say it again.');
  const t = await takeTry(fileId), wait = x => `Too many wrong PINs. Try again in ${x}.`;
  if (t.locked) fail(429, wait(t.locked));
  if (pinHash(fileId, pin) !== rec.pinHash) {
    const lock = await wrongTry(fileId, t.n);
    if (lock) { rec.log.push({ at: now(), what: `Locked for ${lock} after 5 wrong PINs` }); rec.log = rec.log.slice(-50); await saveFile(fileId, rec); }
    fail(401, lock ? wait(lock) : 'Wrong PIN. Ask the owner to say it again.');
  }
  await rightTry(fileId);
  return appFromFile(op, villageId, fileId, rec, normPhone(phone), 'qr', "Added from the applicant's Saathi QR (PIN given by the applicant)");
}
/** Copies a Saathi QR file into a village's list (once per file and village). */
async function appFromFile(actor, villageId, fileId, rec, phone, source, what) {
  const existing = (await appsOf(villageId)).find(a => a.qr?.fileId === fileId);
  if (existing) return { app: existing, already: true };
  const f = rec.file || {}, o = f.owner || {}, l = f.loan || {}, ch = f.chosen || {};
  const docs = (f.documents || []).filter(d => !d.skipped).length;
  const village = await getVillage(villageId);
  const app = newApp(actor, villageId, {
    source, qr: { fileId, sid: rec.sid || null },
    applicant: { name: clean(o.name, 80) || 'Applicant', phone, activity: clean(o.activity, 80), place: clean(o.place, 80) },
    scheme: schemeOf(ch.id, ch.name || l.scheme), amount: money(l.amount), purpose: clean(o.loanPurpose, 120), applyAt: clean(ch.applyAt, 120),
    stage: docs ? 'docs_ready' : 'interested', docs, live: source === 'whatsapp', sample: !!f.sample
  });
  app.history.push({ at: app.createdAt, by: by(actor), what: `${what}${docs ? `; ${docs} documents ready` : ''}` });
  await saveApp(app);
  await indexApp(app);
  rec.log.push({ at: app.createdAt, what: `Tracked by the Saathi owner of ${village?.name || 'the village'} until the loan is decided` });
  rec.log = rec.log.slice(-50);
  await saveFile(fileId, rec);
  return { app, already: false };
}

/** WhatsApp: the applicant sent "village <code>". Their live QR file goes into that village's list. */
export async function joinFromWhatsApp(sid, code, waPhone) {
  const village = await villageByCode(code);
  if (!village) return { error: 'code' };
  const ids = await fileIdsOf(sid);
  const id = ids[ids.length - 1];
  const raw = id && await store.get(kF(id));
  if (!raw) return { error: 'nofile' };
  const ten = normPhone(String(waPhone || '').replace(/^whatsapp:/, ''));
  const r = await appFromFile({ role: 'saathi', phone: null }, village.id, id, JSON.parse(raw), ten, 'whatsapp', `The applicant sent village code ${village.code} on Saathi WhatsApp`);
  return { ...r, village, operator: await operatorOf(village) };
}
/** The village's Saathi owner, or null. The open demo village has no real person behind it. */
export async function operatorOf(village) { return !village || village.sample ? null : (await listOperators()).find(o => o.villages.includes(village.id)) || null; }

/** WhatsApp, after every message of an applicant who joined a village: their record in the dashboard follows the chat.
 *  Once the application is with the bank, only the conversation side (documents, trail) changes, not the stage or amounts. */
export async function syncLive(key, st, det) {
  const update = async app => {
    if (st.consentAt && app.agreed === false) {   // they have agreed now: the number may be kept too
      app.agreed = true; app.applicant.phone ||= phoneOf(st);
      if (app.applicant.phone) await store.pushKeep(kPhoneApps(app.applicant.phone), app.id);
    }
    fillLive(app, st, det); await saveApp(app); st.appAgreed = app.agreed !== false;
  };
  if (st.appId) {
    const found = await store.withLock(kAppLock(st.appId), async () => { const app = json(await store.get(kApp(st.appId))); if (app) await update(app); return !!app; }, 40);
    if (found) return;
    if (st.appAgreed !== false) { st.village = null; st.appId = null; return; }   // deleted from the dashboard: back only if they send the code again
  }
  const v = await getVillage(st.village.id); if (!v) return;
  // Seen at once, but without the phone number, and only for a day, until they agree to start.
  const agreed = !!st.consentAt, app = newApp({ phone: null }, v.id, { source: 'whatsapp', live: true, agreed, sample: false, qr: { fileId: null, sid: key },
    applicant: { name: 'New applicant', phone: agreed ? phoneOf(st) : null, activity: '', place: '' }, scheme: { id: null, name: null }, amount: null, purpose: '', applyAt: '' });
  app.history.push({ at: app.createdAt, by: 'Saathi WhatsApp', what: `Joined with village code ${v.code}` });
  st.appId = app.id;
  await update(app); await indexApp(app);
}
const phoneOf = st => normPhone(String(st.phone || '').replace(/^whatsapp:/, ''));
function fillLive(app, st, det) {
  const p = st.profile;
  if (['interested', 'docs_ready'].includes(app.stage)) {
    if (p.name) app.applicant.name = clean(p.name, 80).toLowerCase().replace(/(^|\s)([a-z])/g, m => m.toUpperCase());  // the bot keeps names in capitals
    if (p.activity) app.applicant.activity = clean(p.activity, 80);
    if (p.place) app.applicant.place = clean(p.place, 80);
    if (det.amount) app.amount = money(det.amount);
    if (p.loanPurpose) app.purpose = clean(p.loanPurpose, 120);
    if (det.scheme) { app.scheme = schemeOf(det.scheme.id, det.scheme.name); app.applyAt = clean(det.scheme.applyAt, 120); }
    app.docs = det.docs.length;
    if (app.stage === 'interested' && st.approvedAt) { app.stage = 'docs_ready'; app.history.push({ at: now(), by: 'Saathi WhatsApp', what: `Application ready${det.docs.length ? ` with ${det.docs.length} document${det.docs.length === 1 ? '' : 's'}` : ''}` }); }
  }
  app.lang = st.lang; app.details = det; app.trail = st.audit.slice(-60).map(a => ({ at: a.at || null, text: a.text }));
  app.approvedAt = st.approvedAt ? st.approvedIso || app.approvedAt || now() : null;
  if (st.fileId) app.qr.fileId = st.fileId;
  app.bankOk = st.bankOk || null;
  if (!app.bankOk && app.sent) { app.history.push({ at: now(), by: 'The applicant', what: `Stopped sharing the full file with ${app.sent.bank}` }); app.sent = null; }
  app.pdf = st.pdf ? { parts: st.pdf.parts, iv: st.pdf.iv, pages: st.pdf.pages, key: st.pdfKey || (app.pdf?.iv === st.pdf.iv ? app.pdf.key : null) } : null;
}
/** The applicant typed "delete" on WhatsApp: every application that came from their chat or their QR, in any village. One
 *  that a Saathi owner typed by hand is not found here (a family can share a number): the Saathi owner deletes it. */
export async function dropAll(sid) { for (const id of new Set(await store.list(kSidApps(sid)))) await dropLive(id); await store.del(kSidApps(sid)); await store.del(kWait(sid)); }
/** One application of theirs, when they said no to starting. */
export async function dropLive(id) {
  const app = json(await store.get(kApp(id))); if (!app) return;
  await deleteApp({ role: 'operator', self: true, villages: [app.villageId] }, id);
}
/** An application as sent to a browser: never with the key of the documents PDF. */
export function publicApp(app) { return app && { ...app, asks: asksOf(app), loan: loanFor(app), ...(app.pdf ? { pdf: { parts: app.pdf.parts, pages: app.pdf.pages, open: !!app.pdf.key } } : {}) }; }
/** One part of the documents PDF, for the village Saathi of an applicant who joined with the village code. */
export async function pdfPart(op, id, part) {
  return partOf(await loadApp(op, id), part);
}
/** The PDF of this application is still the one kept for the applicant (a new application replaces it, with another key). */
const pdfLive = async app => !!app.pdf?.key && !!app.qr?.sid && (await (await import('../bot/channel.js')).loadState(app.qr.sid))?.pdf?.iv === app.pdf.iv;
async function partOf(app, part) {
  const i = Number(part);
  if (!app.pdf?.key || !app.qr?.sid) fail(404, 'The photos open only with the applicant\'s QR.');
  if (!(await pdfLive(app))) fail(404, 'These documents are no longer kept. Ask the applicant for the originals.');
  if (!Number.isInteger(i) || i < 0 || i >= app.pdf.parts) fail(400, 'Unknown part.');
  const data = await getPdfPart(app.qr.sid, i);
  if (!data) fail(404, 'The documents have expired. Ask the applicant to send them again.');
  return { data, iv: app.pdf.iv, key: app.pdf.key };
}
/** The WhatsApp conversation of an applicant in this village. */
export async function chatFor(op, id) {
  const app = await loadApp(op, id);
  return app.qr?.sid && app.source === 'whatsapp' ? (await import('../bot/channel.js')).chatOf(app.qr.sid) : [];
}

/** Applications from this chat, and those a village Saathi added by hand with the WhatsApp number this person writes from. */
async function theirIds(sid, waPhone) {
  const ten = normPhone(String(waPhone || '').replace(/^whatsapp:/, ''));
  return [...new Set([...await store.list(kSidApps(sid)), ...(ten ? await store.list(kPhoneApps(ten)) : [])])];
}
/** Where the loan stands today: terms, payments and what is left. null before the bank's terms are recorded. */
export const loanFor = app => (['sanctioned', 'disbursed'].includes(app.stage) ? loanOf(app.stageData, app.paid, istDay()) : null);
/** WhatsApp "status": the applicant's applications, newest first. */
export async function statusFor(sid, waPhone) {
  const out = [];
  for (const id of await theirIds(sid, waPhone)) {
    const a = json(await store.get(kApp(id))); if (!a) continue;
    const village = await getVillage(a.villageId);
    if (a.qr?.sid === sid || (!a.sample && !village?.sample)) out.push({ ...a, asks: asksOf(a), loan: loanFor(a), village });   // a number typed by hand in the open demo proves nothing
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
async function appsByIds(ids) { return (await store.mget(ids.map(kApp))).map(json).filter(Boolean); }

/** The day the 180 days start. A loan with its EMIs recorded stays while it is being repaid, however long that takes. */
function keptFrom(a) {
  const l = loanFor(a), closed = Date.parse(a.closedAt);
  return !l ? closed : Math.max(closed, Date.parse(l.doneOn || l.last || a.updatedAt), l.done ? 0 : Date.parse(a.updatedAt));
}
/** Every application of a village. Closed ones past the 180-day limit are deleted here. */
async function appsOf(villageId) {
  const ids = [...new Set(await store.list(kVApps(villageId)))];
  const recs = (await store.mget(ids.map(kApp))).map(json);
  const cutoff = Date.now() - CLOSED_KEEP_DAYS * 86400_000, unagreed = Date.now() - UNAGREED_KEEP_MS, out = [];
  for (let i = 0; i < ids.length; i++) {
    const a = recs[i];
    if (!a) { await store.pull(kVApps(villageId), ids[i]); continue; }
    if (a.closedAt && keptFrom(a) < cutoff) { await store.del(kApp(a.id)); await store.pull(kVApps(villageId), a.id); continue; }
    if (a.live && a.agreed === false && Date.parse(a.createdAt) < unagreed) { await dropLive(a.id); continue; }
    out.push(a);
  }
  return out;
}

/** Totals for the village page: counts by stage, money sanctioned and disbursed, schemes, follow-ups due. */
export function totals(apps, today = istDay()) {
  const byStage = Object.fromEntries(ORDER.map(s => [s, 0]));
  const byScheme = {};
  let sanctioned = 0, disbursed = 0;
  for (const a of apps) {
    byStage[a.stage] = (byStage[a.stage] || 0) + 1;
    const s = a.scheme?.name || 'Not chosen yet';
    byScheme[s] = (byScheme[s] || 0) + 1;
    if (['sanctioned', 'disbursed'].includes(a.stage)) sanctioned += a.stageData?.sanctioned || 0;
    if (a.stage === 'disbursed') disbursed += a.stageData?.disbursed || 0;
  }
  const due = apps.filter(a => !CLOSED.has(a.stage) && a.followUp && a.followUp <= today).map(a => a.id);
  return { total: apps.length, open: apps.filter(a => !CLOSED.has(a.stage)).length, byStage, byScheme, sanctioned, disbursed, due };
}

/** The fictional people of the open demo village. Every one is tagged "Sample" wherever they show, and they come
 *  after the people who really joined or were added. Only these are rebuilt. */
const madeUp = (a, village) => !!village?.sample && a.sample && a.source === 'whatsapp' && !a.live;
export async function villageView(op, villageId) {
  canSee(op, villageId);
  const village = await ensureCode(await getVillage(villageId));
  if (!village) fail(404, 'This village no longer exists.');
  const apps = (await appsOf(villageId)).filter(a => !isDemo(op) || demoMay(op, a)).sort((a, b) => madeUp(a, village) - madeUp(b, village) || b.updatedAt.localeCompare(a.updatedAt));
  return { village, totals: totals(apps), apps: apps.map(summary), schemes: await schemeStates() };
}
const summary = a => ({ id: a.id, name: a.applicant.name, activity: a.applicant.activity, scheme: a.scheme?.name, schemeId: a.scheme?.id || null, amount: a.amount, stage: a.stage, followUp: a.followUp, createdAt: a.createdAt, updatedAt: a.updatedAt, source: a.source, sample: !!a.sample,
  place: a.applicant.place, live: !!a.live, step: a.details?.step || null, approvedAt: a.approvedAt || null, need: a.details?.need || [], docs: (a.details?.docs || []).map(d => ({ id: d.id, label: d.label, flag: d.flag, readName: d.readName, at: d.at, name: d.name, vendor: d.vendor, last4: d.last4, amount: d.amount })),
  photos: a.pdf?.key ? publicApp(a).pdf : null, bank: a.stageData?.bank || null, asks: asksOf(a).filter(k => !k.done).length, repay: (l => l && a.stage === 'disbursed' ? { count: l.count, months: l.months, late: l.late, done: l.done } : null)(loanFor(a)), decided: a.stageData?.disbursed || a.stageData?.sanctioned || null });

export async function getApp(op, id) { return loadApp(op, id); }

/* ---------- the full file, sent to one bank ----------
   Three things are needed: the applicant's yes in the chat (app.bankOk), the village Saathi's "Send to bank" (app.sent), and
   the live file behind the applicant's QR. The bank reads that same file, so "stop", "delete", a new application or the
   30-day limit end the bank's access too. */
/** Sends the application, with the full file, to a bank whose officer uses Saathi. */
export async function sendToBank(op, id, input = {}) {
  const app0 = await loadApp(op, id), bank = (await banksFor(await getVillage(app0.villageId), op, app0)).find(b => squash(b) === squash(input.bank));
  if (!bank) fail(400, 'Choose a bank that uses Saathi in this area.');
  if (!(await fileOf(app0))) fail(409, 'The applicant\'s file is no longer live. Ask them to type "qr" on WhatsApp, then try again.');
  const saved = await edit(op, id, app => {
    if (!app.bankOk) fail(403, 'The applicant has not allowed this yet. Ask them to type "bank" on WhatsApp and tap Yes.');
    if (app.sent?.agreedAt === app.bankOk) fail(409, `The applicant agreed to one bank, and the file was sent to ${app.sent.bank}. To send it again, ask them to type "bank" on WhatsApp and tap Yes.`);
    if (app.stage === 'interested' || CLOSED.has(app.stage)) fail(409, app.stage === 'interested' ? 'The applicant has not approved the application yet.' : 'This application is already decided.');
    if (app.stage === 'docs_ready') { app.stage = 'applied'; app.stageData = { bank, branch: clean(input.branch, 80), appliedOn: istDay() }; }
    else if (squash(app.stageData?.bank) !== squash(bank)) fail(409, `This application was given to ${app.stageData?.bank || 'another office'}.`);
    app.sent = { at: now(), bank, agreedAt: app.bankOk, login: !isDemo(op) };
    app.history.push({ at: now(), by: by(op), what: `Sent the full file to ${bank}${app.stageData.branch ? `, ${app.stageData.branch}` : ''} (the applicant agreed on WhatsApp)` });
  });
  return tell(op, saved, 'sent');
}
/** The live QR file of an application, or null. */
async function fileOf(app) { return app.qr?.fileId && FID.test(app.qr.fileId) ? json(await store.get(kF(app.qr.fileId))) : null; }
/** An application as a bank officer sees it: never the conversation, and the full file only behind its own button. */
export async function forBank(a, { pdf, trail, details, qr, bankOk, sent, ...app }) {
  app.asks = asksOf(app); app.loan = loanFor(app); delete app.missed;
  const all = { ...app, pdf, qr, bankOk, sent };
  if (!sharedWith(a, all)) return { ...app, full: null };
  const rec = await fileOf(all); if (!rec) return { ...app, full: { gone: true } };
  return { ...app, full: { sentAt: sent.at, until: fileUntil(rec), docs: (details?.docs || []).map(d => d.label), pdf: !!rec.file?.docsPdf && await pdfLive(all) } };
}
const fileUntil = rec => new Date(Date.parse(rec.createdAt) + FILE_TTL * 1000).toISOString();
async function sharedApp(a, id) {
  const app = await loadFor(a, id);
  if (!sharedWith(a, app)) fail(403, 'The applicant is not sharing the full file with your bank. Ask them to show their Saathi QR.');
  return app;
}
/** Each opening is in the history the applicant and the village see, once a day for each officer. */
const seenBy = async (a, id, what) => {
  let first = false;
  const app = await edit(a, id, x => {
    first = !x.history.some(h => h.what === what && h.by === by(a) && istDay(new Date(h.at)) === istDay());
    if (first) x.history.push({ at: now(), by: by(a), what });
  });
  if (first && what === 'Opened the full file') await tell(a, app, 'opened');
};
/** Bank officer: the file behind the applicant's QR, and the key that unlocks the documents PDF in the officer's browser. */
export async function bankFile(a, id) {
  const app = await sharedApp(a, id), rec = await fileOf(app);
  if (!rec) fail(404, 'This file is no longer kept, or the applicant stopped sharing it.');
  const { trail, ...file } = rec.file;
  await seenBy(a, id, 'Opened the full file');
  return { file, createdAt: rec.createdAt, expiresAt: fileUntil(rec), key: file.docsPdf && await pdfLive(app) && app.pdf.iv === file.docsPdf.iv ? app.pdf.key : null };
}
export async function bankPdf(a, id, part) {
  const r = await partOf(await sharedApp(a, id), part);
  if (Number(part) === 0) await seenBy(a, id, 'Opened the documents PDF');
  return { data: r.data };
}

/** Moves an application to a stage. Each stage asks for what it needs; Disbursed needs a sanction first.
 *  A bank officer can record only the bank's own steps (checking, sanctioned, paid out, not approved), and cannot
 *  change which bank the application went to. */
export async function setStage(op, id, stage, input = {}) {
  const isBank = op.role === 'bank';
  let tellThem = false;
  const saved = await edit(op, id, app => {
    if (!ORDER.includes(stage)) fail(400, 'Unknown stage.');
    if (isBank) {
      if (!['review', 'sanctioned', 'disbursed', 'not_approved'].includes(stage)) fail(403, 'A bank officer records only the bank\'s decision.');
      input = { ...input }; delete input.bank; delete input.branch;
    }
    const d = { ...app.stageData };
    const label = STAGES.find(s => s.id === stage).label;
    if (['applied', 'review', 'sanctioned', 'disbursed'].includes(stage)) {
      if (input.bank !== undefined) d.bank = clean(input.bank, 80);
      if (input.branch !== undefined) d.branch = clean(input.branch, 80);
      if (input.ref !== undefined) d.ref = clean(input.ref, 40);
      if (input.appliedOn !== undefined) d.appliedOn = isoDay(input.appliedOn);
      if (!d.bank) fail(400, 'Enter the bank or office where the application was given.');
      if (!d.appliedOn) d.appliedOn = istDay();
    }
    if (['sanctioned', 'disbursed'].includes(stage)) {
      if (input.sanctioned !== undefined) d.sanctioned = money(input.sanctioned);
      if (input.sanctionedOn !== undefined) d.sanctionedOn = isoDay(input.sanctionedOn);
      if (!d.sanctioned) fail(400, stage === 'disbursed' ? 'Record the sanction (amount) before marking it disbursed.' : 'Enter the sanctioned amount.');
      if (!d.sanctionedOn) d.sanctionedOn = istDay();
    }
    const terms = ['sanctioned', 'disbursed'].includes(stage) && setTerms(d, input);
    if (stage === 'disbursed') {
      d.disbursed = money(input.disbursed);
      d.disbursedOn = isoDay(input.disbursedOn);
      if (!d.disbursed || !d.disbursedOn) fail(400, 'Enter the amount paid out and the date.');
      if (d.disbursed > d.sanctioned) fail(400, 'The amount paid out cannot be more than the amount sanctioned.');
      if (d.firstEmi && d.firstEmi < d.disbursedOn) fail(400, 'The first EMI cannot be before the money was paid out.');
      if (d.emi) { checkTerms(d); d.firstEmi ||= addMonths(d.disbursedOn, 1); }
    }
    if (stage === 'not_approved') {
      d.reason = clean(input.reason, 200);
      if (!d.reason) fail(400, 'Write the reason the bank or office gave.');
    }
    const before = app.stage, old = JSON.stringify(app.stageData || {});
    app.stage = stage; app.stageData = d;
    app.closedAt = CLOSED.has(stage) ? now() : null;
    if (CLOSED.has(stage)) app.followUp = null;
    const extra = stage === 'applied' ? ` at ${d.bank}${d.branch ? `, ${d.branch}` : ''}${d.ref ? ` (ref ${d.ref})` : ''}`
      : stage === 'sanctioned' ? `: ₹${d.sanctioned.toLocaleString('en-IN')}` : stage === 'disbursed' ? `: ₹${d.disbursed.toLocaleString('en-IN')} on ${d.disbursedOn}`
      : stage === 'not_approved' ? `: ${d.reason}` : '';
    app.history.push({ at: now(), by: by(op), what: `${before === stage ? 'Updated' : 'Moved to'} ${label}${extra}` });
    if (terms) app.history.push({ at: now(), by: by(op), what: termsText(d) });
    tellThem = before !== stage ? NOTIFY.has(stage) || (stage === 'docs_ready' && before !== 'interested') : NOTIFY.has(stage) && JSON.stringify(d) !== old;   // a corrected amount is news too
  });
  return tellThem ? tell(op, saved, stage) : saved;
}

/* ---------- back to the applicant on WhatsApp ---------- */
/* ---------- repayment ----------
   The bank, or the village Saathi for it, records the interest, the months, the EMI and each payment. app.paid: [{ id, on, amount, at, by }] */
const checkTerms = d => { if (d.emi * d.months < (d.disbursed || d.sanctioned)) fail(400, 'With this EMI and number of months the loan is not repaid. Check them, or leave the EMI empty to have it worked out.'); };
/** Reads the terms from a form into d. -> true if they changed. All empty: nothing is recorded yet. */
function setTerms(d, input) {
  const given = k => input[k] !== undefined && String(input[k]).trim() !== '', old = JSON.stringify([d.rate, d.months, d.emi, d.firstEmi]);
  if (given('rate') || given('months') || given('emi')) {
    const rate = given('rate') ? Number(String(input.rate).replace('%', '')) : d.rate, months = given('months') ? Number(input.months) : d.months;
    if (!(rate >= 0 && rate <= 60)) fail(400, 'Enter the interest rate for a year, from 0 to 60.');
    if (!(Number.isInteger(months) && months >= 1 && months <= 360)) fail(400, 'Enter the number of monthly EMIs, from 1 to 360.');
    const emi = given('emi') ? money(input.emi) : emiFor(d.disbursed || d.sanctioned, rate, months);
    if (!emi) fail(400, 'Enter the EMI in rupees, or leave it empty to have it worked out.');
    Object.assign(d, { rate, months, emi }); checkTerms(d);
  }
  if (given('firstEmi')) {
    const f = isoDay(input.firstEmi); if (!f || (d.disbursedOn && f < d.disbursedOn)) fail(400, 'The first EMI cannot be before the money was paid out.');
    d.firstEmi = f;
  }
  return JSON.stringify([d.rate, d.months, d.emi, d.firstEmi]) !== old;
}
const termsText = d => `Repayment: ${rupees(d.emi)} a month for ${d.months} months at ${d.rate}% a year${d.firstEmi ? `, first EMI on ${d.firstEmi}` : ''}`;
/** Interest, months, EMI and first date, given or corrected after the decision. */
export async function saveTerms(a, id, input) {
  let changed = false;
  const app = await edit(a, id, x => {
    if (!['sanctioned', 'disbursed'].includes(x.stage)) fail(409, 'The loan is not sanctioned yet.');
    const d = { ...x.stageData }; changed = setTerms(d, input);
    if (!d.emi) fail(400, 'Enter the interest rate and the number of months.');
    if (x.stage === 'disbursed') d.firstEmi ||= addMonths(d.disbursedOn, 1);
    x.stageData = d; if (changed) x.history.push({ at: now(), by: by(a), what: termsText(d) });
  });
  return changed ? tell(a, app, 'terms') : app;
}
/** One payment received. seen: how many the form showed, so that a double tap or two people at once do not record it twice. */
export async function recordPayment(a, id, input = {}) {
  let p;
  const app = await edit(a, id, x => {
    const l = x.stage === 'disbursed' && loanFor(x); if (!l) fail(409, 'First enter the interest rate and the number of months.');
    if (l.done) fail(409, 'This loan is already fully repaid.');
    if (Number(input.seen) !== (x.paid || []).length) fail(409, 'The payments changed just now. Look at them and try again.');
    const amount = money(input.amount), on = isoDay(input.on);
    if (!amount) fail(400, 'Enter the amount received.');
    if (amount > l.left) fail(400, `Only ${rupees(l.left)} is left to pay.`);
    if (!on || on > istDay() || on < x.stageData.disbursedOn) fail(400, 'Choose the day it was paid: after the money was paid out, and not later than today.');
    p = { id: randomUUID().slice(0, 8), on, amount, at: now(), by: by(a) }; x.paid = [...(x.paid || []), p];
    x.history.push({ at: now(), by: by(a), what: `Payment received: ${rupees(amount)} on ${on}` });
  });
  return tell(a, app, loanFor(app).done ? 'repaid' : 'paid', { amount: p.amount, on: p.on });
}
/** Takes back the last payment recorded, if it was a mistake. */
export async function undoPayment(a, id, payId) {
  let p;
  const app = await edit(a, id, x => {
    p = (x.paid || []).at(-1); if (!p || p.id !== payId) fail(409, 'The payments changed just now. Look at them and try again.');
    x.paid = x.paid.slice(0, -1); x.history.push({ at: now(), by: by(a), what: `Payment removed: ${rupees(p.amount)} on ${p.on}` });
  });
  return tell(a, app, 'unpaid', { amount: p.amount, on: p.on });
}

const NOTIFY = new Set(['applied', 'review', 'sanctioned', 'disbursed', 'not_approved']);
const rupees = n => '₹' + Number(n || 0).toLocaleString('en-IN');
const NOTE = {
  sent: { en: '📨 Saathi update: your village Saathi sent your full file to {bank} for {scheme}. The bank can open it until the loan is decided. To end this, type *bank* and choose No.',
    kn: '📨 ಸಾಥಿ ಮಾಹಿತಿ: ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ {scheme} ಗಾಗಿ ನಿಮ್ಮ ಪೂರ್ತಿ ಫೈಲ್ ಅನ್ನು {bank} ಗೆ ಕಳಿಸಿದ್ದಾರೆ. ಸಾಲದ ನಿರ್ಧಾರ ಆಗುವವರೆಗೆ ಬ್ಯಾಂಕ್ ಅದನ್ನು ತೆರೆಯಬಹುದು. ನಿಲ್ಲಿಸಲು *bank* ಟೈಪ್ ಮಾಡಿ, ಬೇಡ ಆರಿಸಿ.',
    hi: '📨 साथी अपडेट: आपके गाँव के साथी ने {scheme} के लिए आपकी पूरी फ़ाइल {bank} को भेज दी है। लोन का फ़ैसला होने तक बैंक इसे खोल सकता है। इसे बंद करने के लिए *bank* लिखें और नहीं चुनें।' },
  applied: { en: '📨 Saathi update: your application for {scheme} was given to {bank}{ref}. Your village Saathi owner is tracking it. Type *status* anytime.',
    kn: '📨 ಸಾಥಿ ಮಾಹಿತಿ: {scheme} ಅರ್ಜಿ {bank} ಗೆ ಕೊಟ್ಟಿದ್ದಾರೆ{ref}. ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ ಮಾಲೀಕರು ನೋಡಿಕೊಳ್ಳುತ್ತಿದ್ದಾರೆ. ಯಾವಾಗ ಬೇಕಾದರೂ *status* ಟೈಪ್ ಮಾಡಿ.',
    hi: '📨 साथी अपडेट: {scheme} का आवेदन {bank} को दिया गया{ref}। आपके गाँव के साथी मालिक इसे देख रहे हैं। कभी भी *status* लिखें।' },
  review: { en: '🔎 Saathi update: {bank} is checking your application for {scheme}.', kn: '🔎 ಸಾಥಿ ಮಾಹಿತಿ: {bank} ನಿಮ್ಮ {scheme} ಅರ್ಜಿ ಪರಿಶೀಲಿಸುತ್ತಿದೆ.', hi: '🔎 साथी अपडेट: {bank} आपके {scheme} आवेदन की जाँच कर रहा है।' },
  sanctioned: { en: '✅ Saathi update: {bank} sanctioned {amount} for {scheme}. Payment comes next.', kn: '✅ ಸಾಥಿ ಮಾಹಿತಿ: {bank} {scheme} ಗೆ {amount} ಮಂಜೂರು ಮಾಡಿದೆ. ಮುಂದೆ ಹಣ ಬರುತ್ತೆ.', hi: '✅ साथी अपडेट: {bank} ने {scheme} के लिए {amount} मंज़ूर किए। अब भुगतान होगा।' },
  disbursed: { en: '🎉 Saathi update: {bank} paid out {amount} on {date}.', kn: '🎉 ಸಾಥಿ ಮಾಹಿತಿ: {bank} {date} ರಂದು {amount} ಕೊಟ್ಟಿದೆ.', hi: '🎉 साथी अपडेट: {bank} ने {date} को {amount} दे दिए।' },
  not_approved: { en: 'Saathi update: {bank} did not approve {scheme} this time.\nReason: {reason}\nYour village Saathi owner can help you apply again.', kn: 'ಸಾಥಿ ಮಾಹಿತಿ: ಈ ಬಾರಿ {bank} {scheme} ಒಪ್ಪಿಲ್ಲ.\nಕಾರಣ: {reason}\nಮತ್ತೆ ಅರ್ಜಿ ಹಾಕಲು ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ ಮಾಲೀಕರು ಸಹಾಯ ಮಾಡುತ್ತಾರೆ.', hi: 'साथी अपडेट: इस बार {bank} ने {scheme} मंज़ूर नहीं किया।\nकारण: {reason}\nदोबारा आवेदन में आपके गाँव के साथी मालिक मदद करेंगे।' },
  terms: { en: '📋 Saathi update: the repayment details of your {bank} loan.', kn: '📋 ಸಾಥಿ ಮಾಹಿತಿ: ನಿಮ್ಮ {bank} ಸಾಲದ ಮರುಪಾವತಿ ವಿವರ.', hi: '📋 साथी अपडेट: आपके {bank} लोन को चुकाने की जानकारी।' },
  paid: { en: '✅ Saathi update: your payment of {amount} to {bank} on {date} is recorded.\nPaid: {count} of {n} EMIs. Left to pay: {left}.\nNext EMI: {next}.', kn: '✅ ಸಾಥಿ ಮಾಹಿತಿ: {date} ರಂದು {bank} ಗೆ ಕಟ್ಟಿದ {amount} ದಾಖಲಾಗಿದೆ.\nಕಟ್ಟಿದ್ದು: {n} ರಲ್ಲಿ {count} ಕಂತು. ಬಾಕಿ: {left}.\nಮುಂದಿನ ಕಂತು: {next}.', hi: '✅ साथी अपडेट: {date} को {bank} को दिए {amount} दर्ज हो गए।\nचुकाई: {n} में से {count} किस्तें। बाकी: {left}।\nअगली किस्त: {next}।' },
  repaid: { en: '🎉 Saathi update: your {bank} loan is fully repaid. Total paid: {paid}.\nAsk the bank for a loan closure letter.', kn: '🎉 ಸಾಥಿ ಮಾಹಿತಿ: ನಿಮ್ಮ {bank} ಸಾಲ ಪೂರ್ತಿ ತೀರಿದೆ. ಒಟ್ಟು ಕಟ್ಟಿದ್ದು: {paid}.\nಸಾಲ ಮುಗಿದ ಪತ್ರವನ್ನು ಬ್ಯಾಂಕ್‌ನಲ್ಲಿ ಕೇಳಿ.', hi: '🎉 साथी अपडेट: आपका {bank} लोन पूरा चुक गया। कुल चुकाया: {paid}।\nबैंक से लोन बंद होने का पत्र माँगें।' },
  unpaid: { en: 'Saathi update: a payment of {amount} on {date} was removed from your loan record, as it was entered by mistake.\nPaid: {count} of {n} EMIs. Left to pay: {left}.', kn: 'ಸಾಥಿ ಮಾಹಿತಿ: {date} ರ {amount} ಪಾವತಿ ತಪ್ಪಾಗಿ ದಾಖಲಾಗಿತ್ತು, ಅದನ್ನು ತೆಗೆದಿದ್ದಾರೆ.\nಕಟ್ಟಿದ್ದು: {n} ರಲ್ಲಿ {count} ಕಂತು. ಬಾಕಿ: {left}.', hi: 'साथी अपडेट: {date} का {amount} का भुगतान गलती से दर्ज हुआ था, उसे हटा दिया गया।\nचुकाई: {n} में से {count} किस्तें। बाकी: {left}।' },
  answered: { en: '💬 Saathi update: your village Saathi answered {bank}: {note}', kn: '💬 ಸಾಥಿ ಮಾಹಿತಿ: ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ {bank} ಗೆ ಉತ್ತರಿಸಿದ್ದಾರೆ: {note}', hi: '💬 साथी अपडेट: आपके गाँव के साथी ने {bank} को जवाब दिया: {note}' },
  opened: { en: '👁 Saathi update: {bank} opened your file.', kn: '👁 ಸಾಥಿ ಮಾಹಿತಿ: {bank} ನಿಮ್ಮ ಫೈಲ್ ತೆರೆದಿದೆ.', hi: '👁 साथी अपडेट: {bank} ने आपकी फ़ाइल खोली।' },
  docs_ready: { en: '🔁 Saathi update: your village Saathi is preparing your application for {scheme} again.', kn: '🔁 ಸಾಥಿ ಮಾಹಿತಿ: ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ {scheme} ಅರ್ಜಿಯನ್ನು ಮತ್ತೆ ಸಿದ್ಧ ಮಾಡುತ್ತಿದ್ದಾರೆ.', hi: '🔁 साथी अपडेट: आपके गाँव के साथी {scheme} का आवेदन फिर से तैयार कर रहे हैं।' },
  removed: { en: 'Saathi update: your village Saathi removed your application for {scheme} from their list. To join again, send *village* and their code.', kn: 'ಸಾಥಿ ಮಾಹಿತಿ: ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ {scheme} ಅರ್ಜಿಯನ್ನು ಪಟ್ಟಿಯಿಂದ ತೆಗೆದಿದ್ದಾರೆ. ಮತ್ತೆ ಸೇರಲು *village* ಮತ್ತು ಕೋಡ್ ಕಳಿಸಿ.', hi: 'साथी अपडेट: आपके गाँव के साथी ने {scheme} का आवेदन अपनी सूची से हटा दिया। फिर जुड़ने के लिए *village* और उनका कोड भेजें।' },
  note: { en: '📝 {bank} asks: {note}\nTell your village Saathi owner when it is ready.', kn: '📝 {bank} ಕೇಳಿದೆ: {note}\nಸಿದ್ಧವಾದಾಗ ನಿಮ್ಮ ಗ್ರಾಮದ ಸಾಥಿ ಮಾಲೀಕರಿಗೆ ಹೇಳಿ.', hi: '📝 {bank} ने माँगा है: {note}\nतैयार होने पर अपने गाँव के साथी मालिक को बताएँ।' }
};
/** Added below the news of a sanction, a payout or new terms, once the bank's terms are recorded. */
const PLAN = { en: '💰 EMI: {emi} a month for {n} months. Interest: {rate}% a year. In all you repay {total}.', kn: '💰 ಕಂತು: ತಿಂಗಳಿಗೆ {emi}, {n} ತಿಂಗಳು. ಬಡ್ಡಿ: ವರ್ಷಕ್ಕೆ {rate}%. ಒಟ್ಟು ಕಟ್ಟಬೇಕಾದ್ದು {total}.', hi: '💰 किस्त: {emi} महीना, {n} महीने। ब्याज: {rate}% सालाना। कुल चुकाना है {total}।' };
const FIRST = { en: '📅 First EMI: {first}. Type *status* anytime to see what is left.', kn: '📅 ಮೊದಲ ಕಂತು: {first}. ಬಾಕಿ ನೋಡಲು ಯಾವಾಗ ಬೇಕಾದರೂ *status* ಟೈಪ್ ಮಾಡಿ.', hi: '📅 पहली किस्त: {first}। बाकी रकम देखने के लिए कभी भी *status* लिखें।' };
export const dayWords = d => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }) : '');
/** What a notice says, as plain values, so that one that could not be sent can be told later as it was. */
function noticeValues(app, kind, extra = {}) {
  const d = app.stageData || {}, l = loanFor(app);
  return { scheme: app.scheme?.name || 'your loan', bank: d.bank || 'The bank', ref: d.ref ? ` (ref ${d.ref})` : '', reason: d.reason || '',
    amount: rupees(extra.amount || (kind === 'disbursed' ? d.disbursed : d.sanctioned)), date: dayWords(extra.on || d.disbursedOn), note: extra.note || '',
    ...(l ? { emi: rupees(l.emi), n: l.months, rate: l.rate, total: rupees(l.total), paid: rupees(l.paid), count: l.count, left: rupees(l.left), next: dayWords(l.next), first: dayWords(l.first) } : {}) };
}
function sayNotice(lang, kind, v) {
  const parts = [NOTE[kind], ...(v.emi && ['sanctioned', 'disbursed', 'terms'].includes(kind) ? [PLAN, ...(v.first ? [FIRST] : [])] : [])];
  return parts.map(t => (t[lang] || (lang === 'te' && TE[t.en]) || t.en).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '')).join('\n');
}
export const noticeText = (lang, app, kind, extra) => sayNotice(lang, kind, noticeValues(app, kind, extra));
const DAY_MS = 24 * 3600_000;
const TOLD = {
  sent: 'Update sent to the applicant on WhatsApp',
  late: 'Not sent on WhatsApp: the applicant last wrote more than 24 hours ago, and WhatsApp allows no message after that. They get it as soon as they write to Saathi. The village Saathi can tell them now',
  gone: 'Not sent on WhatsApp: their chat is over 30 days old and no longer kept. They get it as soon as they write to Saathi. The village Saathi can tell them now',
  off: 'Not sent on WhatsApp: Saathi is not set up to send messages by itself. They get it as soon as they write to Saathi. The village Saathi can tell them now',
  failed: 'Not sent on WhatsApp: sending failed. They get it as soon as they write to Saathi. The village Saathi can tell them now',
  none: 'Not sent on WhatsApp: this applicant has no chat with Saathi. The village Saathi should tell them'
};
/** Tells the applicant, then writes in the history what really happened, and on the bank's request (extra.ask) if it was one. */
async function tell(actor, app, kind, extra = {}) {
  let result = await notify(actor, app, kind, extra);
  if (!result && extra.ask && !app.sample) result = 'none';
  const what = TOLD[result];
  if (!what) return app;
  return store.withLock(kAppLock(app.id), async () => {
    const cur = json(await store.get(kApp(app.id))); if (!cur) return app;
    cur.history.push({ at: now(), by: 'Saathi', what });
    if (['late', 'gone', 'off', 'failed'].includes(result)) cur.missed = [...(cur.missed || []).filter(m => !(extra.ask && m.ask === extra.ask)), { at: now(), kind, v: noticeValues(app, kind, extra), ...(extra.ask ? { ask: extra.ask } : {}) }].slice(-10);
    else if (extra.ask && cur.missed) cur.missed = cur.missed.filter(m => m.ask !== extra.ask);
    if (extra.ask) { cur.asks = asksOf(cur); const k = cur.asks.find(x => x.id === extra.ask); if (k) k.told = { at: now(), ok: result === 'sent', what }; }
    await saveApp(cur); return cur;
  }, 40);
}
/** They wrote to Saathi: the updates that could not be sent before, oldest first, as texts. They are then marked as told.
 *  lang: null for a chat no longer kept, which then uses the language of the application. */
export async function takeMissed(sid, waPhone, lang) {
  const out = (await store.drain(kWait(sid))).map(json).filter(Boolean).map(m => ({ at: m.at, text: sayNotice(lang || m.lang || 'en', m.kind, m.v) }));
  for (const { id, missed } of await statusFor(sid, waPhone)) if (missed?.length) await store.withLock(kAppLock(id), async () => {
    const cur = json(await store.get(kApp(id))); if (!cur?.missed?.length) return;
    cur.asks = asksOf(cur);
    for (const m of cur.missed) {
      out.push({ at: m.at, text: sayNotice(lang || cur.lang || 'en', m.kind, m.v) });
      const k = m.ask && cur.asks.find(x => x.id === m.ask); if (k) k.told = { at: now(), ok: true, what: TOLD.sent };
    }
    cur.history.push({ at: now(), by: 'Saathi', what: `${TOLD.sent}, when they wrote: ${cur.missed.length} waiting` });
    cur.missed = []; await saveApp(cur);
  }, 40);
  return out.sort((a, b) => a.at.localeCompare(b.at)).map(m => m.text);
}
/** Sends the update to the applicant's WhatsApp, if they chatted with Saathi before and the channel can send outside a reply.
 *  -> 'sent', 'gone' or 'off' (see TOLD), 'late' (WhatsApp takes free messages only for 24 hours after the person's last one: Twilio and Meta accept a
 *  later one and drop it afterwards, so it is not tried), 'failed', or null if they are not on WhatsApp.
 *  Never throws: the portal action has already happened. */
async function notify(actor, app, kind, extra) {
  if (app.sample) return null;  // sample records never message anyone
  let result = null;
  try {
    const ch = await import('../bot/channel.js'), open = (await getVillage(app.villageId))?.sample;
    // Anyone can act in the open demo village without a login, so nothing they do there may reach a phone: only the visitor's own browser
    // chat. Someone with their own login reaches the chat that joined with the village code, never a number typed by hand.
    const mayReach = k => !open || k.startsWith('sim:') || (!isDemo(actor) && k === app.qr?.sid);
    const keys = [app.qr?.sid, ...(app.applicant?.phone ? ownerKeys(app.applicant.phone) : [])].filter(k => k && mayReach(k));
    for (const k of [...new Set(keys)]) {
      const theirs = k === app.qr?.sid && !k.startsWith('sim:');   // the chat this application came from: say so if the update cannot reach it
      if (!ch.canPush(k)) { if (theirs) result ||= 'off'; continue; }
      const st = await ch.loadState(k); if (!st) { if (theirs) result ||= 'gone'; continue; }
      if (!k.startsWith('sim:') && !(Date.now() - await ch.lastHeard(k) < DAY_MS)) { result ||= 'late'; continue; }
      const out = [{ kind: 'text', text: noticeText(st.lang, app, kind, extra) }];
      if (!(await ch.deliver(k, st, out))) { result = 'failed'; continue; }
      await ch.logOut(k, out);
      return 'sent';
    }
  } catch (e) { console.error('WhatsApp update failed:', e.message); result = 'failed'; }
  return result;
}

/* ---------- what a bank asks for ----------
   The applicant hears it on WhatsApp. The village Saathi sees it until they answer it, and can send it again; the bank sees the answer.
   ask: { id, at, by, text, told: { at, ok, what } | null, done: { at, by, reply } | null } */
/** Requests from before they were kept on their own are read from the history. */
const asksOf = app => app.asks || (app.history || []).filter(h => h.what.startsWith('Bank asked: ')).map((h, i) => ({ id: `old${i}`, at: h.at, by: h.by, text: h.what.slice(12), told: null, done: null }));
const openAsk = (app, askId) => { app.asks = asksOf(app); const k = app.asks.find(x => x.id === askId); if (!k) fail(404, 'This request no longer exists.'); if (k.done) fail(409, 'This request is already answered.'); return k; };
/** The village Saathi sends the bank's request to the applicant again, for example after they wrote on WhatsApp. */
export async function tellAsk(op, id, askId) {
  let text = '';
  const app = await edit(op, id, x => { text = openAsk(x, askId).text; });
  return tell(op, app, 'note', { note: text, ask: askId });
}
/** The village Saathi answers the bank. */
export async function answerAsk(op, id, askId, reply) {
  const text = clean(reply, 300);
  const saved = await edit(op, id, x => {
    const k = openAsk(x, askId); if (!text) fail(400, 'Write the answer for the bank.');
    k.done = { at: now(), by: by(op), reply: text };
    x.history.push({ at: now(), by: by(op), what: `Answered the bank: ${text}` });
    if (x.missed) x.missed = x.missed.filter(m => m.ask !== askId);   // answered: no need to ask them any more
  });
  return tell(op, saved, 'answered', { note: text });
}
/** A bank officer asks for something (a missing paper); the applicant hears it on WhatsApp. */
export async function bankNote(a, id, note) {
  const text = clean(note, 300), ask = randomUUID().slice(0, 8);
  const app = await edit(a, id, x => {
    if (!text) fail(400, 'Write what the bank needs.');
    x.asks = [...asksOf(x), { id: ask, at: now(), by: by(a), text, told: null, done: null }];
    x.notes.push({ at: now(), by: by(a), text });
    x.history.push({ at: now(), by: by(a), what: `Bank asked: ${text}` });
  });
  return tell(a, app, 'note', { note: text, ask });
}

/** Follow-up date, applicant phone, and short notes. */
export async function updateApp(op, id, input = {}) {
  let phone = null;
  const saved = await edit(op, id, app => {
    if (input.followUp !== undefined) {
      const f = input.followUp ? isoDay(input.followUp) : null;
      if (input.followUp && !f) fail(400, 'Choose a valid date.');
      app.followUp = f; app.history.push({ at: now(), by: by(op), what: f ? `Follow up on ${f}` : 'Follow-up date removed' });
    }
    if (input.phone !== undefined) {
      noDemo(op, 'Saving phone numbers');
      const p = input.phone ? normPhone(input.phone) : null;
      if (input.phone && !p) fail(400, 'Enter a 10-digit mobile number.');
      app.applicant.phone = p; app.history.push({ at: now(), by: by(op), what: 'Phone number updated' });
      phone = p;
    }
    if (input.note) {
      const text = clean(input.note, 400);
      if (text) app.notes.push({ at: now(), by: by(op), text });
    }
  });
  if (phone) await store.pushKeep(kPhoneApps(phone), saved.id);
  return saved;
}

/** The applicant asked for their record to be deleted (through their Saathi owner, or themselves after logging in). */
export async function deleteApp(op, id) {
  const app = await store.withLock(kAppLock(id), async () => { const x = op.role === 'owner' ? await loadFor(op, id) : await loadApp(op, id); await store.del(kApp(x.id)); return x; }, 40);
  await store.pull(kVApps(app.villageId), app.id);
  if (app.qr?.sid) await store.pull(kSidApps(app.qr.sid), app.id);
  if (app.applicant?.phone) await store.pull(kPhoneApps(app.applicant.phone), app.id);
  // Told only when the village Saathi took them off the list, not when they deleted it themselves. If it cannot be sent, it waits for their next message.
  if (op.role === 'operator' && !op.self && app.agreed !== false && ['late', 'gone', 'off', 'failed'].includes(await notify(op, app, 'removed')) && app.qr?.sid)
    await store.push(kWait(app.qr.sid), JSON.stringify({ at: now(), lang: app.lang, kind: 'removed', v: noticeValues(app, 'removed') }), 30 * 86400);
}

/* ---------- bank, government and applicant views ---------- */
async function inScope(a) {
  const vs = (await listVillages()).filter(v => inArea(a, v) || (a.role === 'bank' && v.sample && covers(a, v)));   // allowed() decides which of the demo village's
  const out = [];
  for (const v of vs) for (const app of await appsOf(v.id)) if (allowed(a, app, v)) out.push({ app, v });
  return out.sort((x, y) => y.app.updatedAt.localeCompare(x.app.updatedAt));
}
/** Whole days between two dates or times, by the calendar in India: the same day is 0 at any hour. */
export const days = (from, to) => (from && to ? Math.max(0, Math.round((Date.parse(istDay(new Date(to))) - Date.parse(istDay(new Date(from)))) / 86400_000)) : null);
const avg = xs => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null);

/** Bank officer: applications given to their bank in their area. */
export async function bankView(a) {
  const rows = await inScope(a);
  const apps = rows.map(({ app, v }) => ({ ...summary(app), docs: undefined, photos: undefined, need: undefined, step: undefined, full: sharedWith(a, app), village: v.name, district: v.district, bank: app.stageData?.bank, branch: app.stageData?.branch, ref: app.stageData?.ref, appliedOn: app.stageData?.appliedOn, waiting: CLOSED.has(app.stage) ? null : days(app.stageData?.appliedOn, now()) }));
  const decided = rows.filter(r => ['sanctioned', 'disbursed', 'not_approved'].includes(r.app.stage));
  return { totals: totals(rows.map(r => r.app)), apps, avgDaysToDecide: avg(decided.map(r => days(r.app.stageData?.appliedOn, r.app.stageData?.sanctionedOn || r.app.closedAt)).filter(x => x != null)) };
}
export async function bankApp(a, id) { const app = await loadFor(a, id); return { ...app, village: await getVillage(app.villageId) }; }

/** Government officer: totals for their state or districts, by district, village, scheme and channel; read-only.
 *  Names are shortened and phone numbers left out. */
export async function govtView(a, { district, scheme } = {}) {
  let rows = await inScope(a);
  if (district) rows = rows.filter(r => r.v.district === district);
  if (scheme) rows = rows.filter(r => r.app.scheme?.id === scheme || r.app.scheme?.name === scheme);
  const apps = rows.map(r => r.app);
  const group = key => {
    const g = {};
    for (const { app, v } of rows) {
      const k = key(app, v); const x = g[k] ||= { name: k, total: 0, open: 0, sanctioned: 0, disbursed: 0, notApproved: 0, amountSanctioned: 0, amountDisbursed: 0 };
      x.total++; if (!CLOSED.has(app.stage)) x.open++;
      if (['sanctioned', 'disbursed'].includes(app.stage)) { x.sanctioned++; x.amountSanctioned += app.stageData?.sanctioned || 0; }
      if (app.stage === 'disbursed') { x.disbursed++; x.amountDisbursed += app.stageData?.disbursed || 0; }
      if (app.stage === 'not_approved') x.notApproved++;
    }
    return Object.values(g).sort((p, q) => q.total - p.total);
  };
  const reasons = {};
  for (const app of apps) if (app.stage === 'not_approved') { const r = app.stageData?.reason || 'No reason given'; reasons[r] = (reasons[r] || 0) + 1; }
  const decided = apps.filter(x => ['sanctioned', 'disbursed', 'not_approved'].includes(x.stage));
  const ops = await listOperators();
  const all = (await listVillages()).filter(v => inArea(a, v));
  const short = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0] || '—'; };
  return {
    totals: totals(apps), byDistrict: group((x, v) => v.district), byVillage: group((x, v) => v.name), byScheme: group(x => x.scheme?.name || 'Not chosen yet'),
    bySource: group(x => ({ whatsapp: 'WhatsApp village code', qr: 'Saathi QR at the village', hand: 'Added by hand' }[x.source] || 'Other')),
    reasons: Object.entries(reasons).map(([reason, n]) => ({ reason, n })).sort((p, q) => q.n - p.n),
    approvalRate: decided.length ? Math.round(100 * decided.filter(x => x.stage !== 'not_approved').length / decided.length) : null,
    avgDaysToDecide: avg(decided.map(x => days(x.stageData?.appliedOn, x.stageData?.sanctionedOn || x.closedAt)).filter(x => x != null)),
    network: all.filter(v => !district || v.district === district).map(v => ({ village: v.name, district: v.district, code: v.code, operators: ops.filter(o => o.villages.includes(v.id)).map(o => o.name) })),
    districts: [...new Set(all.map(v => v.district))].sort(),
    apps: rows.slice(0, 200).map(({ app, v }) => ({ id: app.id, name: short(app.applicant?.name), activity: app.applicant?.activity, scheme: app.scheme?.name, amount: app.amount, stage: app.stage, village: v.name, district: v.district, bank: app.stageData?.bank || null, source: app.source, updatedAt: app.updatedAt, sample: !!app.sample }))
  };
}

/** The business owner: their own applications with each step, and who is helping them. */
export async function ownerView(a) {
  const ids = new Set();
  for (const sid of a.sids) for (const id of await store.list(kSidApps(sid))) ids.add(id);
  for (const id of await store.list(kPhoneApps(a.phone))) ids.add(id);
  const ops = await listOperators();
  const apps = [];
  for (const app of (await appsByIds([...ids])).filter(x => allowed(a, x))) {
    const v = await getVillage(app.villageId);
    const op = ops.find(o => o.phone === app.addedBy) || ops.find(o => o.villages.includes(app.villageId));
    apps.push({ id: app.id, scheme: app.scheme?.name, amount: app.amount, purpose: app.purpose, stage: app.stage, stageData: app.stageData, applyAt: app.applyAt, source: app.source,
      village: v ? { name: v.name, district: v.district, code: v.code } : null, helper: op ? { name: op.name, phone: op.phone } : null,
      history: app.history, loan: loanFor(app), asks: asksOf(app), createdAt: app.createdAt, updatedAt: app.updatedAt });
  }
  const files = [];
  for (const sid of a.sids) for (const id of await fileIdsOf(sid)) {
    const rec = json(await store.get(kF(id)));
    if (rec) files.push({ name: rec.file?.owner?.name || null, scheme: rec.file?.chosen?.name || rec.file?.loan?.scheme || null, createdAt: rec.createdAt, until: new Date(Date.parse(rec.createdAt) + 30 * 86400_000).toISOString(), opened: (rec.log || []).filter(l => /opened/i.test(l.what)).length });
  }
  return { apps: apps.sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)), files };
}

/** Counts for the "How it connects" page, in the viewer's own scope. */
export async function pipeline(a) {
  let apps;
  if (a.role === 'operator') { apps = []; for (const vid of a.villages || []) apps.push(...(await appsOf(vid)).filter(x => !isDemo(a) || demoMay(a, x))); }
  else if (a.role === 'owner') apps = (await ownerView(a)).apps;
  else apps = (await inScope(a)).map(r => r.app);
  const n = f => apps.filter(f).length;
  return {
    fromWhatsApp: n(x => x.source === 'whatsapp'), fromQr: n(x => x.source === 'qr'), byHand: n(x => x.source === 'hand'),
    atBank: n(x => ['applied', 'review'].includes(x.stage)), sanctioned: n(x => ['sanctioned', 'disbursed'].includes(x.stage)), disbursed: n(x => x.stage === 'disbursed'),
    notApproved: n(x => x.stage === 'not_approved'), open: n(x => !CLOSED.has(x.stage)), total: apps.length,
    updatesSent: apps.reduce((s, x) => s + (x.history || []).filter(h => h.what === TOLD.sent).length, 0)
  };
}

/* ---------- "Try with sample data" (live site, no password) ----------
 * One sample village with sample applications, a village Saathi owner, a bank officer, a government officer and a
 * business owner. The sample officers see only the sample village, and in it only the sample people and the browser chat
 * the visitor started (isDemo, demoMay); real officers never see it; nothing in it sends WhatsApp messages (notify).
 * Someone who sends its code on WhatsApp is kept but not shown to visitors: only a real login given this village in
 * /admin sees them. Visitors can change the samples, so those are rebuilt every 6 hours. The sample logins have random passwords nobody knows: only demoLogin opens them. */
const DEMO = { operator: '9000000001', bank: '9000000002', govt: '9000000003', owner: '9000000005' };
const kDemoVillage = 'saathi:demo:village', kDemoBuilt = 'saathi:demo:built:8', kDemoLock = 'saathi:demo:lock';
const DEMO_REBUILD = 6 * 3600;
const secret = () => randomBytes(18).toString('base64url');

/** Adds the sample people to a village. Each one really goes through the bot (in memory), so their chat, documents, answers
 *  and timeline are what it says. The one marked "login" is the business owner, under their own WhatsApp key and phone.
 *  prefix keeps the chats of two villages apart. Also used by scripts/seed-demo.mjs. */
export async function addSamplePeople(op, v, { ownerKey = null, ownerPhone = null, prefix = 'sim:sample-' } = {}) {
  const bot = await import('../bot/bot.js'), ch = await import('../bot/channel.js'), people = SAMPLE_PEOPLE();
  await Promise.all(people.map(async s => {
    const owner = !!(s.login && ownerKey), key = owner ? ownerKey : prefix + s.id;
    const { st, chat } = await talk(bot, ch.chatLine, key, v, s);
    const app = newApp(op, v.id, { source: 'whatsapp', sample: true, qr: { fileId: null, sid: key }, applicant: { name: '', phone: owner ? ownerPhone : null, activity: '', place: '' }, scheme: { id: null, name: null }, amount: null, purpose: '', applyAt: '' });
    fillLive(app, st, bot.liveDetails(st));
    Object.assign(app, { stage: s.to, stageData: s.f || {}, followUp: s.followUp || null, history: historyOf(s, v), createdAt: chat[0].at, closedAt: CLOSED.has(s.to) ? now() : null });
    if (app.bankOk && s.f && !CLOSED.has(s.to)) app.sent = { at: `${s.f.appliedOn}T05:30:00.000Z`, bank: s.f.bank, agreedAt: app.bankOk };
    app.updatedAt = app.history[app.history.length - 1].at;
    await store.setKeep(kApp(app.id), JSON.stringify(app));
    await indexApp(app);
    await ch.setChat(key, chat);
  }));
  return people.length;
}

async function buildDemo() {
  let vid = await store.get(kDemoVillage);
  let v = vid && await getVillage(vid);
  if (!v) {
    v = await addVillage(SAMPLE_VILLAGE);
    v.sample = true; await store.setKeep(kVillage(v.id), JSON.stringify(v));
    await store.setKeep(kDemoVillage, v.id); vid = v.id;
  } else if (v.name === SAMPLE_VILLAGE.name) {
    if (v.area !== SAMPLE_VILLAGE.area) { v.area = SAMPLE_VILLAGE.area; await store.setKeep(kVillage(vid), JSON.stringify(v)); }
  } else {   // renamed: a new code to match, and the old code still works
    Object.assign(v, SAMPLE_VILLAGE); delete v.code;
    await store.setKeep(kVillage(vid), JSON.stringify(v)); v = await ensureCode(v);
  }
  const op = { ...(await saveOperator({ phone: DEMO.operator, name: 'Sample Saathi owner', password: secret(), villages: [vid] })), role: 'operator', villages: [vid] };
  for (const app of await appsOf(vid)) {
    if (madeUp(app, v)) await deleteApp(op, app.id);
    else if (app.sample) { app.sample = false; await store.setKeep(kApp(app.id), JSON.stringify(app)); }   // added by hand when those were still tagged "Sample"
  }
  for (const [role, name, org, districts] of [['bank', 'Sample bank officer', 'Canara Bank', []], ['govt', 'Sample government officer', 'Department of Industries and Commerce', []]]) {
    await saveOfficial({ role, phone: DEMO[role], name, org, state: v.state, districts, password: secret() });
    const o = json(await store.get(kOff(DEMO[role]))); o.onlyVillage = vid; await store.setKeep(kOff(DEMO[role]), JSON.stringify(o));
  }
  await addSamplePeople(op, v, { ownerKey: twKey(`whatsapp:+91${DEMO.owner}`), ownerPhone: DEMO.owner });
  await store.set(kDemoBuilt, vid, DEMO_REBUILD);
}
/** Also called when someone who already has the demo open comes back, so they get a rebuilt or renamed village too. */
export const refreshDemo = op => (op?.phone === DEMO.operator ? ensureDemo() : null);
async function ensureDemo() {
  if (await store.get(kDemoBuilt)) return;
  if (await store.setNX(kDemoLock, '1', 120)) {
    try { await buildDemo(); } finally { await store.del(kDemoLock); }
    return;
  }
  for (let i = 0; i < 20 && !(await store.get(kDemoBuilt)); i++) await new Promise(r => setTimeout(r, 500));  // someone else is building it
}
/** Logs in as one of the sample people. Returns { token, op } for the village Saathi owner, { token, actor } otherwise. */
export async function demoLogin(role) {
  if (!DEMO[role]) fail(400, 'Unknown sample login.');
  await ensureDemo();
  const token = randomBytes(32).toString('base64url');
  await store.set(kSess(token), role === 'operator' ? DEMO.operator : `${role}:${DEMO[role]}`, SESSION_TTL);
  const a = await actorFor(token);
  if (!a) fail(503, 'The sample is being prepared. Please try again in a minute.');
  return { token, op: role === 'operator' ? publicOp(a) : null, actor: publicActor(a) };
}
