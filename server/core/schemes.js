// The Saathi team's changes to the scheme list (Admin > Schemes): status, last date, where to apply, links, note, and the
// day each scheme was last checked against its official page. Laid over the catalog in public/js/shared/schemes.js; who is
// eligible, amounts and documents stay there. Every change is kept, and the latest can be undone.
import * as store from './store.js';
import { istDay } from './time.js';
import * as S from '../../public/js/shared/schemes.js';

const KEY = 'saathi:schemes', KEEP_LOG = 200;
export class SchemeError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, message) => { throw new SchemeError(status, message); };
const read = async () => JSON.parse(await store.get(KEY) || '{"rev":0,"items":{},"log":[]}');

/** Every scheme as it stands today, with the team's changes. */
export async function loadSchemes() { return S.withChanges((await read()).items, istDay()); }

/** What the village dashboard needs to know about each scheme. */
export async function schemeStates() {
  return (await loadSchemes()).map(s => ({ id: s.id, name: s.name, status: s.status, due: s.due, closesOn: s.closesOn, checkedOn: s.checkedOn, applyAt: s.applyAt.en, source: s.sources[0] }));
}

/* ---------- Admin > Schemes ---------- */
const view = s => ({
  id: s.id, name: s.name, level: s.level, state: s.state || null, status: s.status, dateClosed: s.dateClosed, closesOn: s.closesOn, checkedOn: s.checkedOn, age: s.age, due: s.due,
  applyAt: s.applyAt, sources: s.sources, note: s.note?.en || null, noteId: s.noteId, codeNote: S.byId(s.id).note?.en || null, benefit: s.id === 'mudra' ? 'Loan up to ₹20 lakh, no collateral' : s.benefit({}).en,
  rules: S.RULES[s.id], photos: s.photos({}), carry: s.carry({}).map(x => x.en), canOpen: S.canOpen(s), ruleChanged: s.ruleChanged
});
export async function adminSchemes() {
  const d = await read(), last = d.log.findLast(e => !e.undone);
  return { rev: d.rev, today: istDay(), schemes: S.withChanges(d.items, istDay()).map(view), notes: Object.entries(S.NOTES).map(([id, n]) => ({ id, text: n.en })), log: d.log.slice(-40).reverse().map(e => { const { before, ...shown } = e; return { ...shown, canUndo: e === last }; }) };
}

/** One change at a time, and only on top of the list the person was looking at. */
async function change(rev, id, fn) {
  const code = S.byId(String(id || '')); if (!code) fail(404, 'This scheme is not in Saathi.');
  await store.withLock('saathi:lock:schemes', async () => {
    const d = await read();
    if (Number(rev) !== d.rev) fail(409, 'The list changed in another window. It is loaded again now: please look once more.');
    const before = d.items[id] || null, now = S.withChanges(d.items, istDay()).find(s => s.id === id), item = { ...before }, what = fn(item, now, code);
    d.items[id] = item; d.rev++;
    d.log = [...d.log, { at: new Date().toISOString(), id, name: code.name, what, before }].slice(-KEEP_LOG);
    await store.setKeep(KEY, JSON.stringify(d));
  }, 40);
  return adminSchemes();
}

/** "Still correct": the official page says the same as Saathi. */
export const markChecked = ({ rev, id }) => change(rev, id, item => { item.checkedOn = istDay(); return ['Checked: still correct']; });

const oneLine = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const STATUS = { live: 'Open', paused: 'Paused', closed: 'Closed' };
/** Checks the form and writes it into item. -> what changed, in words */
function fill(item, now, code, b) {
  const what = [], today = istDay();
  if (!Object.hasOwn(STATUS, b.status)) fail(400, 'Choose open, paused or closed.');
  if (b.status === 'live' && !S.canOpen(code)) fail(400, 'Saathi does not have this scheme\'s document list yet, so it cannot be opened here. Use "Rule has changed" and add the link.');
  const closesOn = b.status === 'live' && b.closesOn ? String(b.closesOn) : null;
  if (closesOn && (!/^\d{4}-\d{2}-\d{2}$/.test(closesOn) || Number.isNaN(Date.parse(closesOn)) || new Date(closesOn).toISOString().slice(0, 10) !== closesOn)) fail(400, 'The last date is not a real date.');
  if (closesOn && closesOn < today) fail(400, 'The last date has passed. Choose Closed instead.');
  const applyAt = Object.fromEntries(['en', 'kn', 'hi'].map(l => [l, oneLine(b.applyAt?.[l], 200)]));
  if (Object.values(applyAt).some(v => !v)) fail(400, 'Write where to apply in all three languages.');
  const sources = [...new Set((Array.isArray(b.sources) ? b.sources : String(b.sources || '').split(/\s+/)).map(s => String(s).trim()).filter(Boolean))];
  if (!sources.length || sources.length > 6) fail(400, 'Add at least one official link, and at most 6.');
  for (const u of sources) webLink(u);
  const noteId = String(b.noteId || 'code');
  if (!['code', 'none'].includes(noteId) && !Object.hasOwn(S.NOTES, noteId)) fail(400, 'Choose a note from the list.');
  if (b.status === 'live' && code.status !== 'live' && noteId === 'code' && code.note) fail(400, `The note still says "${code.note.en}". Choose another note, or no note.`);

  if (b.status !== now.status) what.push(`Status: ${STATUS[now.status]} to ${STATUS[b.status]}`);
  if (closesOn !== (now.status === 'live' ? now.closesOn : null) && b.status === 'live') what.push(closesOn ? `Last date: ${S.dayText(closesOn)}` : 'Last date removed');
  if (['en', 'kn', 'hi'].some(l => applyAt[l] !== now.applyAt[l])) what.push(applyAt.en !== now.applyAt.en ? `Where to apply: ${applyAt.en}` : 'Where to apply: Kannada or Hindi text');
  if (sources.join() !== now.sources.join()) what.push('Official links');
  if (noteId !== now.noteId) what.push(`Note: ${noteId === 'none' ? 'none' : noteId === 'code' ? code.note?.en || 'none' : S.NOTES[noteId].en}`);
  if (!what.length) fail(400, 'Nothing is different. Close this and tap "Still correct" instead.');

  // Only what differs from the catalog is kept, so a later correction in the code is not hidden by an old copy of it.
  const keep = (k, v, same) => { if (same) delete item[k]; else item[k] = v; };
  keep('status', b.status, b.status === code.status); keep('closesOn', closesOn, !closesOn);
  keep('applyAt', applyAt, ['en', 'kn', 'hi'].every(l => applyAt[l] === code.applyAt[l])); keep('sources', sources, sources.join() === code.sources.join()); keep('note', noteId, noteId === 'code');
  item.checkedOn = today;
  return what;
}
function webLink(u) { if (!u) fail(400, 'Add the link to the official page.'); let ok = false; try { ok = /^https?:$/.test(new URL(u).protocol) && u.length <= 500; } catch {} if (!ok) fail(400, `This is not a web address: ${String(u).slice(0, 80)}`); return u; }

export const saveScheme = b => change(b.rev, b.id, (item, now, code) => fill(item, now, code, b));
/** The same checks as saving, and what applicants would then read. Nothing is kept. */
export async function previewScheme(b, show) {
  const d = await read(), code = S.byId(String(b.id || '')); if (!code) fail(404, 'This scheme is not in Saathi.');
  const now = S.withChanges(d.items, istDay()).find(s => s.id === code.id), item = { ...d.items[code.id] }, what = fill(item, now, code, b);
  const next = S.withChanges({ [code.id]: item }, istDay()).find(s => s.id === code.id);
  const moved = l => next.applyAt[l] !== now.applyAt[l];
  return { what, warn: moved('en') && !(moved('kn') && moved('hi')) ? 'You changed where to apply in English, but not in both Kannada and Hindi. Check that they say the same.' : null, shown: show(next) };
}

/** Eligibility, an amount or a document changed: noted here for whoever updates the code. */
export const reportRule = b => change(b.rev, b.id, (item, now) => {
  const text = oneLine(b.text, 500), link = webLink(String(b.link || '').trim());
  if (!text) fail(400, 'Write what has changed.');
  item.ruleChanged = { at: istDay(), text, link };
  const pause = !!b.pause && now.status === 'live';
  if (pause) { item.status = 'paused'; delete item.closesOn; }
  return [`Rule has changed: ${text}`, ...(pause ? ['Status: Open to Paused'] : [])];
});
export const ruleDone = b => change(b.rev, b.id, item => { if (!item.ruleChanged) fail(400, 'No rule change is waiting for this scheme.'); delete item.ruleChanged; return ['Rule change done in Saathi']; });

/** Puts back what the latest change replaced. Again: the one before it. */
export async function undoScheme({ rev }) {
  await store.withLock('saathi:lock:schemes', async () => {
    const d = await read();
    if (Number(rev) !== d.rev) fail(409, 'The list changed in another window. It is loaded again now: please look once more.');
    const e = d.log.findLast(x => !x.undone); if (!e) fail(400, 'There is nothing to undo.');
    if (e.before) d.items[e.id] = e.before; else delete d.items[e.id];
    e.undone = new Date().toISOString(); d.rev++;
    await store.setKeep(KEY, JSON.stringify(d));
  }, 40);
  return adminSchemes();
}
