// The village Saathi dashboard: one Saathi member per village. An applicant sends the village code to Saathi on WhatsApp
// and appears here at once; their answers, conversation, documents, approval and timeline follow the chat.
// It is the home page (/), and opens the open demo village without a login. /#/login is for real villages, banks, government and owners.
import { SCHEMES, dayText } from '../shared/schemes.js';
import { loanRows } from '../shared/loan.js';
import qrcode from '../vendor/qrcode.js';

const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = n => (n == null ? '—' : '₹' + Math.round(n).toLocaleString('en-IN'));
const short = n => (n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)} cr` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)} lakh` : inr(n));
const asDate = iso => new Date(String(iso).length === 10 ? iso + 'T00:00:00' : iso);
const day = iso => (iso ? asDate(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');
const clock = iso => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'Now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : day(iso); };
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const STATE = { KA: 'Karnataka', AP: 'Andhra Pradesh', TG: 'Telangana' };
const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const tagOf = a => (a.sample ? '<span class="tag">Sample</span>' : '');
const isLive = a => a.live && Date.now() - Date.parse(a.updatedAt) < 5 * 60000;

const STAGES = [['interested', 'Answering'], ['docs_ready', 'Ready'], ['applied', 'At the bank'], ['review', 'Under review'], ['sanctioned', 'Sanctioned'], ['disbursed', 'Paid out'], ['not_approved', 'Not approved']];
const LABEL = Object.fromEntries(STAGES), IDX = Object.fromEntries(STAGES.map((s, i) => [s[0], i]));
const TONE = { applied: 'bank', review: 'bank', sanctioned: 'good', disbursed: 'good', not_approved: 'no' };
const chip = s => `<span class="st ${TONE[s] || ''}">${LABEL[s]}</span>`;

const ICON = {
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-4 3-6 6.500-6s5.900 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.600 3.500 5.500"/>',
  doc: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>', seal: '<circle cx="12" cy="12" r="9"/><path d="M8 12.500l2.700 2.700L16.200 9.500"/>',
  mega: '<path d="M4 10v4h3l7 4V6l-7 4zM17.500 9a4 4 0 0 1 0 6"/>', plus: '<path d="M12 5v14M5 12h14"/>', go: '<path d="M7 17L17 7M9 7h8v8"/>', back: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
  find: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>', out: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', phone: '<path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>', chat: '<path d="M4 20l1.500-4A8 8 0 1 1 9 19.300z"/>',
  down: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', share: '<path d="M12 15V4M8 8l4-4 4 4M5 13v7h14v-7"/>'
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const BRAND = '<svg viewBox="0 0 30 20" aria-hidden="true"><circle cx="10" cy="10" r="9.500" fill="#C6F432"/><circle cx="20" cy="10" r="8.700" fill="none" stroke="currentColor" stroke-width="1.600"/></svg>saathi';

const mySid = () => { try { return localStorage.getItem('saathi_sim') || undefined; } catch {} };   // this browser's own /chat: all the open demo shows besides the samples
async function api(action, data = {}) {
  const r = await fetch('/api/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ action, sid: mySid(), ...data }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; }
  return j;
}
let toastTimer;
function toast(text) { const t = document.getElementById('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2800); }
const $ = id => document.getElementById(id);

/* ---------- opening ---------- */
let me = null, villageId = null, data = null;   // who, which village, and its latest list
const village = () => me.villages.find(v => v.id === villageId);
async function start() {
  if (location.hash.startsWith('#/login')) return loginPage();
  try {
    me = await api('me');
    if (!me.op) me = await api('demo', { role: 'operator' });   // no login for now: the open demo village
  } catch (e) { return stopPage(e.message); }
  if (!me.villages.length) return stopPage('No village is assigned to you yet.');
  let saved; try { saved = localStorage.getItem('saathi_v'); } catch {}
  villageId = me.villages.some(v => v.id === saved) ? saved : me.villages[0].id;
  route();
}
window.addEventListener('hashchange', () => { if (location.hash.startsWith('#/login')) loginPage(); else if (me?.op) route(); else start(); });
function stopPage(msg) { app.innerHTML = `<div class="login"><div><div class="brand">${BRAND}</div><h1>Not <em>open</em></h1><p>${esc(msg)}</p><button class="btn" type="button" id="re">Try again</button></div></div>`; $('re').onclick = () => location.reload(); }
async function logout() { try { await api('logout'); } catch {} me = null; location.hash = '#/login'; loginPage(); }

const ROLE = { operator: ['Village', 'Password'], bank: ['Bank', 'Password'], govt: ['Government', 'Password'], owner: ['Applicant', 'PIN under your Saathi QR'] };
let role = 'operator';
function loginPage(err = '') {
  clearInterval(timer); document.title = 'Log in · Saathi';
  app.innerHTML = `<div class="login"><div><a class="brand" href="#/">${BRAND}</a><h1>Log <em>in</em></h1>
    <div class="pills" role="group" aria-label="Who is logging in">${Object.entries(ROLE).map(([k, r]) => `<button class="pill" type="button" data-r="${k}" aria-pressed="${k === role}">${r[0]}</button>`).join('')}</div>
    <form id="lf"><div class="fields"><label class="field"><span>${role === 'owner' ? 'WhatsApp number' : 'Mobile number'}</span><input name="phone" inputmode="tel" autocomplete="username" required></label>
    <label class="field"><span>${ROLE[role][1]}</span><input name="password" ${role === 'owner' ? 'inputmode="numeric" maxlength="4" pattern="[0-9]{4}" autocomplete="off"' : 'type="password" autocomplete="current-password"'} required></label></div>
    <p class="err" id="le" role="alert">${esc(err)}</p><button class="btn" type="submit">Log in ${ic('go')}</button></form>
    <p><button class="link" type="button" id="demo">Open the sample view</button></p></div></div>`;
  app.querySelectorAll('[data-r]').forEach(b => { b.onclick = () => { role = b.dataset.r; loginPage(); }; });
  const open = async p => { try { const r = await p(); if (role === 'operator') { me = r; location.hash = '#/'; start(); } else location.href = '/desk'; } catch (x) { $('le').textContent = x.message; } };
  $('demo').onclick = () => open(() => api('demo', { role }));
  $('lf').onsubmit = e => { e.preventDefault(); const f = e.target; open(() => api('login', role === 'owner' ? { role, phone: f.phone.value, pin: f.password.value } : { role, phone: f.phone.value, password: f.password.value })); };
}

/* ---------- frame ---------- */
function shell(nav, body, keep) {
  const v = village(), apps = data?.apps || [], n = { ready: apps.filter(a => ['docs_ready', 'applied', 'review', 'sanctioned'].includes(a.stage)).length, docs: apps.reduce((s, a) => s + a.docs.length, 0) };
  const item = (k, href, icon, label, count) => `<a href="${href}" ${nav === k ? 'aria-current="page"' : ''}>${ic(icon)}${label}${count ? `<span>${count}</span>` : ''}</a>`;
  const y = keep ? window.scrollY : 0;
  app.innerHTML = `<div class="app"><aside class="side"><a class="brand" href="#/">${BRAND}</a>
    <nav aria-label="Sections">${item('people', '#/', 'people', 'Applicants', apps.length)}${item('docs', '#/documents', 'doc', 'Documents', n.docs)}${item('approvals', '#/approvals', 'seal', 'Approvals', n.ready)}${item('schemes', '#/schemes', 'mega', 'Schemes')}${v.code ? `<a href="${chatLink(v)}" target="_blank" rel="noopener">${ic('chat')}Try the chat</a>` : ''}</nav>
    <div class="me"><div>${me.villages.length > 1 ? `<label class="sr" for="vs">Village</label><select id="vs">${me.villages.map(x => `<option value="${esc(x.id)}" ${x.id === villageId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : `<b>${esc(v.name)}</b>`}<small>${me.actor?.demo ? 'Open demo' : esc(me.op.name)}</small></div>
    ${me.actor?.demo ? '' : `<button class="out" id="lo" type="button" aria-label="Log out">${ic('out')}</button>`}</div></aside><main class="main" id="main">${body}</main></div>`;
  if ($('lo')) $('lo').onclick = logout;
  if ($('vs')) $('vs').onchange = e => { villageId = e.target.value; try { localStorage.setItem('saathi_v', villageId); } catch {} data = null; location.hash = '#/'; route(); };
  window.scrollTo(0, y);
}
async function guard(fn) { try { await fn(); } catch (e) { if (e.status === 401) { me = null; return start(); } if (e.status === 404) { toast(e.message); location.hash = '#/'; } else toast(e.message); } }

/* Every few seconds the page asks again, so a chat on WhatsApp shows up while it happens. It never redraws under someone typing. */
let timer, seen = '';
const busy = () => document.hidden || !!document.querySelector('.box, dialog[open]') || !!app.querySelector('form.dirty') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
function watch(load, draw) {
  clearInterval(timer); const here = location.hash;
  timer = setInterval(async () => {
    if (busy()) return;
    try { const d = await load(), s = JSON.stringify(d); if (location.hash !== here || busy() || s === seen) return; seen = s; draw(d, true); } catch {}
  }, 4000);
}
app.addEventListener('input', e => e.target.closest('form')?.classList.add('dirty'));
async function open(load, draw) { const here = location.hash, d = await load(); if (location.hash !== here) return; seen = JSON.stringify(d); draw(d); watch(load, draw); }
/** Each scheme as it stands today (Admin > Schemes), for this village's state. */
const schemesHere = () => SCHEMES.filter(s => s.level === 'central' || s.state === village().state).map(s => ({ ...s, ...data.schemes.find(x => x.id === s.id) }));
/** Not submitted yet, and the scheme has closed or is about to: the village Saathi should know before going to the bank. */
function schemeAlert(schemeId, stage) {
  const s = ['interested', 'docs_ready'].includes(stage) && data?.schemes.find(x => x.id === schemeId); if (!s) return null;
  if (s.status !== 'live') return { short: `Scheme ${s.status}`, text: `${s.name} is ${s.status === 'paused' ? 'paused' : 'closed'} now. Ask the office before you submit this application.` };
  const left = s.closesOn ? Math.round((Date.parse(s.closesOn) - Date.parse(today())) / 86400_000) : null;
  return left != null && left <= 14 ? { short: `Last date ${dayText(s.closesOn)}`, text: `The last date for ${s.name} is ${dayText(s.closesOn)}. Submit before then.` } : null;
}
const loadVillage = async () => (data = await api('village', { villageId }));

function route() {
  clearInterval(timer);
  const [, page, id, tab] = location.hash.split('/');
  if (!data || page === 'a') app.querySelector('#main') || (app.innerHTML = '<div class="spin"></div>');
  if (page === 'a' && id) return guard(async () => { if (!data) await loadVillage(); if (current !== id) { current = id; window.scrollTo(0, 0); } await open(() => api('app', { id }), (d, keep) => person(d, tab || 'overview', keep)); });
  current = null;
  if (page === 'add' && !village().sample) return guard(async () => { if (!data) await loadVillage(); addPage(id === 'hand'); });
  if (page === 'schemes' || page === 'inform') return guard(async () => { await loadVillage(); schemesPage(); });
  return guard(() => open(loadVillage, page === 'documents' ? docsPage : page === 'approvals' ? approvalsPage : peoplePage));
}
let current = null;

/* ---------- applicants ---------- */
let filter = null, query = '';
function peoplePage(d, keep) {
  const v = d.village, t = d.totals, samples = d.apps.filter(a => a.sample).length; document.title = `${v.name} · Village Saathi`;
  const atBank = (t.byStage.applied || 0) + (t.byStage.review || 0);
  shell('people', `<header class="top"><div><p class="eye">${esc([v.district !== v.name && v.district, STATE[v.state]].filter(Boolean).join(' / '))}</p><h1>${esc(v.name)} <em>applicants</em></h1></div>
      ${v.code ? `<div class="code"><div><p>${v.sample ? 'Village code' : 'Send on WhatsApp'}</p><b>${esc(v.code)}</b></div>${v.sample ? `<a class="btn sm" href="${chatLink(v)}" target="_blank" rel="noopener">${ic('chat')}Try the chat</a>` : `<button class="btn sm" type="button" id="sh">${ic('share')}Share</button>`}</div>` : ''}</header>
    <section class="kpis" aria-label="Totals"><div><p class="eye">Applicants</p><b>${t.total}</b></div><div><p class="eye">With the bank</p><b>${atBank}</b></div><div><p class="eye">Sanctioned</p><b>${short(t.sanctioned)}</b></div><div><p class="eye">Paid out</p><b>${short(t.disbursed)}</b></div></section>${samples ? `<p class="mix"><span class="tag">Sample</span> ${samples === t.total ? `These ${samples}` : `${samples} of these ${t.total}`} are made-up people, to show each stage.</p>` : ''}
    ${d.apps.length ? '' : `<section class="none"><div><h2>No applicants <em>yet</em></h2><p>They appear here the moment they send <b class="mono">${esc(v.code)}</b> to Saathi.</p></div><div class="row">${v.sample ? '' : `<button class="btn lime" type="button" id="sh2">${ic('share')}Share the code</button>`}<a class="btn" href="${chatLink(v)}" target="_blank" rel="noopener">${ic('chat')}Try the chat</a>${v.sample ? '' : `<a class="btn" href="#/add/hand">${ic('plus')}Add by hand</a>`}</div></section>`}
    <div ${d.apps.length ? '' : 'hidden'}><div class="tools"><div class="pills" role="group" aria-label="Stage"><button class="pill" type="button" data-f="" aria-pressed="${!filter}">All <span>${t.total}</span></button>${STAGES.filter(([k]) => t.byStage[k]).map(([k, l]) => `<button class="pill" type="button" data-f="${k}" aria-pressed="${filter === k}">${l} <span>${t.byStage[k]}</span></button>`).join('')}</div>
      <div class="row"><label class="find">${ic('find')}<span class="sr">Find an applicant</span><input id="q" type="search" placeholder="Find" value="${esc(query)}"></label>${v.sample ? '' : `<a class="btn sm" href="#/add/hand">${ic('plus')}Add</a>`}</div></div>
    <div class="list"><div class="lh eye" aria-hidden="true"><span>Applicant</span><span>Scheme</span><span>Amount</span><span class="hide-m">Documents</span><span>Stage</span><span></span></div><div id="rows"></div></div></div>`, keep);
  const paint = () => {
    const q = query.trim().toLowerCase(), list = d.apps.filter(a => (!filter || a.stage === filter) && (!q || [a.name, a.activity, a.scheme].join(' ').toLowerCase().includes(q))).sort((a, b) => !!b.asks - !!a.asks || isLive(b) - isLive(a));
    $('rows').innerHTML = list.map(rowOf).join('') || '<div class="empty">No match.</div>';
  };
  paint();
  $('q').oninput = e => { query = e.target.value; paint(); };
  app.querySelectorAll('[data-f]').forEach(b => { b.onclick = () => { filter = b.dataset.f || null; peoplePage(d, true); }; });
  for (const b of ['sh', 'sh2']) if ($(b)) $(b).onclick = () => shareCode(v, d.wa, d.waJoin);
}
/* Sharing the village code: a QR to scan or a message to forward. Both open WhatsApp with "village KOD123" ready to send. */
const joinLink = (v, wa) => `https://wa.me/${wa}?text=${encodeURIComponent(`village ${v.code}`)}`;
const chatLink = v => `/chat?code=${encodeURIComponent(v.code || '')}`;   // the same bot in the browser, for someone without a phone to hand
function shareCode(v, wa, first) {
  const link = joinLink(v, wa), q = qrcode(0, 'M'); q.addData(link); q.make();
  const text = `🏡 *${v.name}*\nLoans and government schemes, free help on WhatsApp.\n\n${first ? `First time, send: ${first}\nto https://wa.me/${wa}\nThen tap` : 'Tap'} and press send: ${link}\nVillage code: *${v.code}*`;
  const s = document.createElement('dialog'); s.className = 'share'; s.setAttribute('aria-label', 'Share the village code');
  s.innerHTML = `<button class="x" type="button" aria-label="Close">${ic('plus')}</button><p class="eye">${esc(v.name)}</p><h2>Scan, then press <em>send</em></h2>
    <div class="qr">${q.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div><b class="mono">${esc(v.code)}</b>${first ? `<p class="t2" style="white-space:normal;margin:-6px 0 16px">New phone? Send <span class="mono">${esc(first)}</span> first.</p>` : ''}
    <div class="row"><a class="btn lime" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">${ic('chat')}Send on WhatsApp</a><button class="btn line" type="button" id="cp">${ic('copy')}Copy</button></div>`;
  document.body.append(s); s.showModal();
  s.addEventListener('close', () => s.remove()); s.onclick = e => { if (e.target === s) s.close(); };
  s.querySelector('.x').onclick = () => s.close();
  s.querySelector('#cp').onclick = async e => { try { await navigator.clipboard.writeText(text); e.currentTarget.lastChild.textContent = 'Copied'; } catch { prompt('Copy this', link); } };
}
const bars = s => { const n = s === 'not_approved' ? 3 : IDX[s]; return `<span class="bars" aria-hidden="true">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`; };
function rowOf(a) {
  const live = isLive(a), need = a.need.length, warn = a.asks ? `${a.bank || 'The bank'} asks for something` : a.repay?.late ? `${a.repay.late} EMI${a.repay.late > 1 ? 's' : ''} not recorded as paid` : !a.sample && schemeAlert(a.schemeId, a.stage)?.short;
  return `<a class="li" href="#/a/${esc(a.id)}"><span class="who"><span class="av ${live ? 'on' : ''}" aria-hidden="true">${esc(initials(a.name))}</span><span><span class="t1">${esc(a.name)}${live ? '<span class="live">Live</span>' : tagOf(a)}</span><span class="t2">${warn ? `<b class="wn">${esc(warn)}</b>` : esc(a.activity || 'WhatsApp')}</span></span></span>
    <span class="c-scheme" style="min-width:0"><span class="t1">${esc(a.scheme || '—')}</span><span class="t2">${esc(a.bank || '')}</span></span>
    <span class="c-amt num">${a.amount ? inr(a.amount) : '—'}</span>
    <span class="c-docs num hide-m">${need ? `${a.docs.length} of ${need}` : a.docs.length || '—'}</span>
    <span class="c-st"><span>${chip(a.stage)}</span>${a.stage === 'interested' && a.step ? `<span class="t2" style="margin-top:5px">${esc(a.step)}</span>` : bars(a.stage)}</span><span class="go">${ic('go')}</span></a>`;
}

/* ---------- one applicant ---------- */
const TABS = [['overview', 'Overview'], ['chat', 'Conversation'], ['documents', 'Documents'], ['approval', 'Approval'], ['timeline', 'Timeline']];
function person({ app: a, chat, banks }, tab, keep) {
  a.banks = banks || [];
  const x = a.details || {}, n = a.applicant, d = a.stageData || {}, idx = a.stage === 'not_approved' ? 3 : IDX[a.stage], live = isLive(a);
  const when = { 0: a.createdAt, 1: a.approvedAt, 2: d.appliedOn, 4: d.sanctionedOn, 5: d.disbursedOn };
  const count = { chat: chat.length, documents: (x.docs || []).length };
  const nextStep = { interested: null, docs_ready: 'Send to bank', applied: 'Record decision', review: 'Record decision', sanctioned: 'Record payment' }[a.stage];
  document.title = `${n.name} · Village Saathi`;
  const prev = keep && document.querySelector('.chat'), stick = !prev || prev.scrollHeight - prev.scrollTop - prev.clientHeight < 80, at = prev?.scrollTop;
  const body = { overview, chat: chatTab, documents: docsTab, approval, timeline }[tab] || overview;
  shell('people', `<a class="crumb" href="#/">${ic('back')}Applicants</a>
    <header class="ahead"><div><p class="eye">${esc(a.scheme?.name || x.step || 'New')}${tagOf(a)}${live ? '<span class="live">Live</span>' : ''}</p><h1>${esc(n.name)}</h1><p class="meta">${[n.activity, n.place, a.amount && inr(a.amount)].filter(Boolean).map(s => `<span>${esc(s)}</span>`).join('<span aria-hidden="true">/</span>')}</p></div>
      <div class="row">${n.phone && !a.sample ? `<a class="btn line" href="https://wa.me/91${esc(n.phone)}" target="_blank" rel="noopener">${ic('chat')}WhatsApp</a>` : ''}${nextStep && tab !== 'approval' ? `<a class="btn lime" href="#/a/${esc(a.id)}/approval">${nextStep} ${ic('go')}</a>` : ''}</div></header>
    <ol class="steps" aria-label="Progress">${STAGES.slice(0, 6).map(([k, l], i) => `<li class="${i < idx || a.stage === 'disbursed' ? 'on' : i === idx ? 'cur' : ''}" ${i === idx ? 'aria-current="step"' : ''}>${i === 3 && a.stage === 'not_approved' ? 'Not approved' : l}${when[i] && i <= idx ? `<small>${day(when[i])}</small>` : ''}</li>`).join('')}</ol>
    <nav class="tabs" aria-label="Applicant">${TABS.map(([k, l]) => `<a class="pill" href="#/a/${esc(a.id)}/${k}" ${k === tab ? 'aria-current="page"' : ''}>${l}${count[k] ? ` <span>${count[k]}</span>` : ''}</a>`).join('')}</nav>
    ${asksCard(a)}${!a.sample && schemeAlert(a.scheme?.id, a.stage) ? `<p class="heads" role="note">${esc(schemeAlert(a.scheme.id, a.stage).text)}</p>` : ''}<div id="tab">${body(a, chat)}</div>`, keep || tabbed === a.id);
  tabbed = a.id;
  const box = document.querySelector('.chat'); if (box) box.scrollTop = stick && keep ? box.scrollHeight : at || 0;
  wire(a, chat);
}
let tabbed = null;
/** What the bank asked for and nobody has answered yet: on every tab, with whether the applicant heard it. */
function asksCard(a) {
  return (a.asks || []).filter(k => !k.done).map(k => { const t = k.told; return `<section class="panel ask"><div class="ph"><h3>${esc(k.by.split(', ').pop())} asks</h3><span class="t2">${day(k.at)}, ${clock(k.at)}</span></div><div class="pb"><p class="want">${esc(k.text)}</p>
      <p class="t2" style="white-space:normal">${t?.ok ? `The applicant got this on WhatsApp, ${day(t.at)}, ${clock(t.at)}.` : a.sample ? 'Sample people get no messages.' : esc(t ? `${t.what}.` : 'The applicant has not been told on WhatsApp.')}</p>
      <form data-ask="${esc(k.id)}" class="mt"><label class="field"><span>Your answer to the bank</span><textarea name="reply" maxlength="300" required></textarea></label><p class="err mt" role="alert"></p>
        <div class="row mt"><button class="btn lime sm" type="submit">Answer the bank ${ic('go')}</button>${a.sample ? '' : `<button class="btn line sm" type="button" data-tell="${esc(k.id)}">${ic('chat')}${t?.ok ? 'Send to the applicant again' : 'Send to the applicant'}</button>`}</div></form></div></section>`; }).join('');
}
const facts = rows => `<dl class="facts">${rows.map(([l, v]) => `<div><dt>${esc(l)}</dt><dd>${esc(l === 'Name' ? tcase(v) : v)}</dd></div>`).join('')}</dl>`;
const panel = (title, inner, extra = '') => `<section class="panel"><div class="ph"><h3>${title}</h3>${extra}</div><div class="pb">${inner}</div></section>`;

function overview(a, chat) {
  const x = a.details || {}, d = a.stageData || {}, loan = (x.loan || []).filter(([l]) => l !== 'Final amount');
  const fits = (x.checked || []).filter(c => c.status === 'live' && c.result !== 'not');
  const hand = [['Business', a.applicant.activity], ['Place', a.applicant.place], ['Purpose', a.purpose]].filter(r => r[1]);
  const last = chat.filter(m => m.who === 'applicant').slice(-1)[0];
  return `<div class="split"><div>
      ${(x.person || []).length ? `<div class="duo">${panel('Person', facts(x.person))}${(x.business || []).length ? panel('Business', facts(x.business)) : ''}</div>` : hand.length ? panel('Details', facts(hand)) : `<div class="panel"><div class="empty">Answers appear here as the applicant chats.</div></div>`}
      ${fits.length ? `<div class="mt">${panel('Schemes that fit', facts(fits.map(c => [c.name, c.result === 'eligible' ? 'Fits' : 'To confirm'])), `<span class="t2">${(x.checked || []).length} checked</span>`)}</div>` : ''}
    </div><aside>
      <section class="panel ink"><div class="pb"><p class="eye">${a.stage === 'disbursed' ? 'Paid out' : a.stage === 'sanctioned' ? 'Sanctioned' : 'Loan'}</p><p class="big">${a.amount ? short(d.disbursed || d.sanctioned || a.amount) : '—'}</p>${loan.length ? facts(loan) : ''}</div></section>
      ${x.readiness ? `<section class="panel">${'<div class="pb">'}<dl class="facts"><div><dt>Readiness</dt><dd>${esc(x.readiness.score)} / 100</dd></div></dl><p class="t2" style="margin:6px 0 0;white-space:normal">${esc(x.readiness.band)}. Saathi's own check, not a credit decision.</p></div></section>` : ''}
      ${last ? `<section class="panel"><div class="ph"><h3>Last message</h3><span class="t2">${ago(last.at)}</span></div><div class="pb"><p style="margin:0 0 14px">${esc(last.text)}</p><a class="link" href="#/a/${esc(a.id)}/chat">Open conversation ${ic('go')}</a></div></section>` : ''}
      ${a.applicant.phone || village()?.sample ? '' : `<form class="panel" id="pf"><div class="pb"><label class="field"><span>Mobile number</span><input name="phone" inputmode="tel" required></label><button class="btn sm line mt" type="submit">Save</button></div></form>`}
    </aside></div>`;
}

/* ---------- conversation: everything Saathi asked and the applicant answered ---------- */
const rich = s => esc(s).replace(/https?:\/\/\S+/g, u => u.replace(/^https?:\/\//, '').split(/[?#]/)[0]).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/(^|\s)_([^_\n]+)_/g, '$1<i>$2</i>');
function chatTab(a, chat) {
  if (!chat.length) return `<div class="panel"><div class="empty">${a.source === 'whatsapp' ? 'No messages yet.' : 'Added without a WhatsApp chat.'}</div></div>`;
  let last = ''; const qa = [];
  chat.forEach((m, i) => {
    if (m.who !== 'applicant' || i < 2) return;
    let j = i - 1; while (j >= 0 && chat[j].who !== 'saathi') j--;
    const q = chat[j]?.text.split('\n').filter(l => l.trim() && !l.startsWith('_')).pop() || ''; if (/^\*₹/.test(q) || qa.at(-1)?.q === q) return;
    qa.push({ i, q: q.replace(/[*_]/g, ''), a: m.text });
  });
  return `<div class="split"><section class="panel"><div class="ph"><h3>WhatsApp</h3><span class="t2">${chat.length} messages</span></div><div class="chat" tabindex="0" aria-label="Conversation">${chat.map((m, i) => {
    const dd = day(m.at), sep = dd !== last ? `<span class="daysep">${dd}</span>` : ''; last = dd;
    return `${sep}<div class="m ${m.who === 'applicant' ? 'you' : ''}" id="m${i}">${m.qr ? '<b>Saathi QR</b>\n' : ''}${rich(m.text)}${m.options ? `<div class="opts">${m.options.map(o => `<span>${esc(o)}</span>`).join('')}</div>` : ''}<time>${m.who === 'applicant' ? '' : 'Saathi, '}${clock(m.at)}</time></div>`; }).join('')}</div></section>
    <aside class="panel"><div class="ph"><h3>Asked and answered</h3><span class="t2">${qa.length}</span></div><ul class="qa">${qa.map(p => `<li><button type="button" data-m="${p.i}"><small>${esc(p.q)}</small><b>${esc(p.a)}</b></button></li>`).join('')}</ul></aside></div>`;
}

/* ---------- documents: locked on the applicant's phone, unlocked here in the browser ---------- */
const PLAIN = { aadhaar: 'Aadhaar card', pan: 'PAN card', passbook: 'Bank passbook', quotation: 'Quotation' }, nameOf = x => PLAIN[x.id] || x.label;
const CODE = { aadhaar: 'AADHAAR', pan: 'PAN', passbook: 'BANK PASSBOOK', quotation: 'QUOTATION' };
const mask = x => (x.id === 'quotation' ? (x.amount ? inr(x.amount) : '') : x.last4 ? (x.id === 'pan' ? `•••••${x.last4}•` : `•••• ${x.last4}`) : '');
const tcase = n => (n && n === n.toUpperCase() ? n.toLowerCase().replace(/(^|\s)([a-z])/g, m => m.toUpperCase()) : n || '');   // the bot keeps names in capitals
const spec = x => `<span class="spec ${x.id === 'quotation' ? 'q' : ''}"><i><span style="all:unset">${CODE[x.id] || 'DOCUMENT'}</span><span style="all:unset">SAMPLE</span></i><u><b>${esc(tcase(x.name) || x.vendor || '')}</b><code>${mask(x)}</code><s></s><s></s></u></span>`;
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const photos = new Map();
function loadPhotos(id, pdf) {
  const k = id + JSON.stringify(pdf);
  if (!photos.has(k)) photos.set(k, (async () => {
    let text = '', meta; for (let i = 0; i < pdf.parts; i++) { meta = await api('app-pdf', { id, part: i }); text += meta.data; }
    const key = await crypto.subtle.importKey('raw', b64(meta.key), 'AES-GCM', false, ['decrypt']);
    const bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(meta.iv) }, key, b64(text)));
    const s = new TextDecoder('latin1').decode(bytes), re = /\/DCTDecode \/Length (\d+) >>\nstream\n/g, img = {}; let m, n = 0;
    while ((m = re.exec(s))) { const from = m.index + m[0].length; img[pdf.pages[n++]?.id] = URL.createObjectURL(new Blob([bytes.slice(from, from + Number(m[1]))], { type: 'image/jpeg' })); }
    return { img, url: URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })) };
  })().catch(e => { photos.delete(k); throw e; }));
  return photos.get(k);
}
function docCard(x, a, small) {
  const line = x.vendor || tcase(x.name);
  return `<button class="doc" type="button" data-doc="${esc(x.id)}" data-app="${esc(a.id)}"><span class="pic">${a.sample ? spec(x) : ic('doc')}</span><span class="cap"><span class="t1">${esc(nameOf(x))}</span><span class="t2">${small ? day(x.at) || 'Added' : esc([line, mask(x)].filter(Boolean).join(' / ')) || 'Added'}</span></span></button>`;
}
const missing = n => `<div class="doc miss"><span class="pic">${ic('plus')}</span><span class="cap"><span class="t1">${esc(nameOf(n))}</span><span class="t2">Not sent yet</span></span></div>`;
function docsTab(a) {
  const x = a.details || {}, docs = x.docs || [], miss = (x.need || []).filter(n => !docs.some(q => q.id === n.id));
  const open = a.pdf?.open, flagged = docs.filter(q => q.flag);
  return `${docs.length || miss.length ? `<div class="docgrid">${docs.map(q => docCard(q, a)).join('')}${miss.map(missing).join('')}</div>` : '<div class="panel"><div class="empty">Documents appear here when the applicant sends them.</div></div>'}
    ${open ? `<p class="row mt"><button class="btn" type="button" id="dl" disabled>${ic('down')}Download PDF</button></p>` : docs.length && !a.sample ? '<p class="t2 mt" style="white-space:normal">Photos open with the applicant\'s QR. They show here when the village code is sent before the documents.</p>' : ''}
    <div class="duo mt">${flagged.length ? panel('Check the name', facts(flagged.map(q => [q.label, q.flag === 'edited' ? `${q.name} (photo reads ${q.readName})` : q.name]))) : ''}${(x.carry || []).length ? panel('Carry to the bank', `<ol class="carry">${x.carry.map(c => `<li>${esc(c)}</li>`).join('')}</ol>`) : ''}</div>`;
}
function showPhotos(a, pages) {   // fills the cards once the photos are unlocked
  loadPhotos(a.id, pages).then(({ img, url }) => {
    for (const [id, src] of Object.entries(img)) { const c = app.querySelector(`[data-app="${a.id}"][data-doc="${id}"] .pic`); if (c) c.innerHTML = `<img src="${src}" alt="">`; }
    const b = $('dl'); if (b) { b.disabled = false; b.onclick = () => { const l = document.createElement('a'); l.href = url; l.download = `${(a.applicant?.name || 'Applicant').replace(/[^A-Za-z0-9]+/g, '_')}_documents.pdf`; l.click(); }; }
  }).catch(e => toast(e.status ? e.message : 'Could not open the photos.'));
}
function zoom(btn) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'box'; b.setAttribute('aria-label', 'Close');
  b.innerHTML = `<span>${btn.querySelector('.pic').innerHTML}<p>${esc(btn.querySelector('.t1').textContent)}</p></span>`;
  const shut = () => { b.remove(); btn.focus(); }; b.onclick = shut; b.onkeydown = e => { if (e.key === 'Escape') shut(); }; document.body.append(b); b.focus();
}

/* ---------- approval ---------- */
const inp = (label, name, o = {}) => `<label class="field ${o.w ? 'w' : ''}"><span>${label}</span><input name="${name}" type="${o.type || 'text'}" value="${esc(o.value ?? '')}" ${o.attr || ''}></label>`;
const date = (label, name) => inp(label, name, { type: 'date', value: today(), attr: `max="${today()}"` });
const form = (stage, fields, btn, hide) => `<form data-stage="${stage}" ${hide ? 'hidden' : ''}><div class="fields">${fields}</div><p class="err" role="alert"></p><button class="btn" type="submit">${btn} ${ic('go')}</button></form>`;
const same = (p, q) => String(p || '').toLowerCase().replace(/[^a-z0-9]/g, '') === String(q || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const termInputs = d => inp('Interest a year (%)', 'rate', { value: d.rate, attr: 'inputmode="decimal"' }) + inp('Number of EMIs', 'months', { value: d.months, attr: 'inputmode="numeric"' }) + inp('EMI (₹), empty to work it out', 'emi', { value: d.emi, attr: 'inputmode="numeric"' });
const firstInput = d => inp('First EMI, empty for one month later', 'firstEmi', { type: 'date', value: d.firstEmi });
/** Repayment, recorded here when the bank has no login. */
function repayment(a) {
  const l = a.loan, d = a.stageData || {}, out = a.stage === 'disbursed', last = (a.paid || []).at(-1), year = x => asDate(x).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const terms = `<form data-loan="terms"><div class="fields">${termInputs(d)}${out ? firstInput(d) : ''}</div><p class="err" role="alert"></p><button class="btn ${l ? 'line sm' : ''}" type="submit">Save</button></form>`;
  return `${l ? facts(loanRows(l, inr, year)) : '<p>Add what the bank said, so that the applicant can see the EMI and what is left.</p>'}
    ${l && out && !l.done ? `<form data-loan="paid"><div class="fields">${inp('Payment received (₹)', 'amount', { value: Math.min(l.emi, l.left), attr: 'inputmode="numeric" required' })}${date('Paid on', 'on')}</div><p class="err" role="alert"></p><button class="btn" type="submit">Save payment ${ic('go')}</button></form>` : ''}
    ${last ? `<p class="mt">Last recorded: ${inr(last.amount)}, ${year(last.on)}. <button class="link" type="button" id="undo">Remove it</button></p>` : ''}
    ${l ? `<details class="mt"><summary class="link">Change the repayment details</summary>${terms}</details>` : terms}`;
}
function approval(a) {
  const d = a.stageData || {}, s = a.stage, i = IDX[s], no = s === 'not_approved', sample = a.sample || a.live;
  const gate = (n, state, title, text, inner = '', tag = '') => `<li class="${state}"><span class="dot">${state === 'ok' ? ic('check') : n}</span><div class="gate"><header><h3>${title}</h3>${tag}</header>${text ? `<p>${text}</p>` : ''}${inner}</div></li>`;
  const submitted = i >= 2, decided = s === 'sanctioned' || s === 'disbursed' || no;
  const g1 = s === 'interested' ? gate(1, 'cur', 'Applicant approval', a.details ? `Waiting. ${esc(a.details.step)}.` : 'Waiting.', a.source === 'hand' ? form('docs_ready', '', 'Mark as ready') : '')
    : gate(1, 'ok', 'Applicant approval', a.approvedAt ? `Approved on WhatsApp, ${day(a.approvedAt)}, ${clock(a.approvedAt)}` : 'Approved');
  // The full file goes to a bank only with the applicant's yes in the chat, and one yes covers one bank.
  const may = a.bankOk && a.sent?.agreedAt !== a.bankOk, open = !['disbursed', 'not_approved'].includes(s), bank = a.banks.find(b => same(b, d.bank));
  const sendForm = (fields, btn) => `<form data-send><div class="fields">${fields}</div><p>The bank gets the answers and the documents PDF. The applicant agreed on ${day(a.bankOk)}. Tell them which bank.</p><p class="err mt" role="alert"></p><button class="btn lime mt" type="submit">${btn} ${ic('go')}</button></form>`;
  const askFirst = a.source === 'whatsapp' ? `<p class="mt">${a.sent && a.bankOk ? `The applicant agreed to one bank, and the file went to ${esc(a.sent.bank)}. To send it again,` : 'To send the full file from here,'} ask the applicant to type <b>bank</b> in the chat and tap Yes.</p>` : '';
  // The banks are named at every stage before the file goes, also while the list to send is locked: a bank that is only waiting for the applicant must not look like a missing one.
  const v = me.villages.find(x => x.id === a.villageId) || village(), banksHere = a.banks.length ? `<p class="mt">Banks on Saathi here: <b>${a.banks.map(esc).join(', ')}</b></p>`
    : `<p class="mt">No bank on Saathi covers ${esc([v?.district, STATE[v?.state]].filter(Boolean).join(', ') || 'this village')} yet. The Saathi team can add a bank officer for it in the admin page.</p>`;
  const byHand = form('applied', inp('Bank or office', 'bank', { attr: 'required' }) + inp('Branch', 'branch') + inp('Reference number', 'ref') + date('Submitted on', 'appliedOn'), 'Save');
  const g2 = submitted ? gate(2, 'ok', 'Submitted', [d.bank, d.branch, d.ref && `Ref ${d.ref}`, day(d.appliedOn)].filter(Boolean).map(esc).join(' / '), !open || !bank ? '' : a.sent && same(a.sent.bank, d.bank) ? '' : may ? sendForm(`<input type="hidden" name="bank" value="${esc(bank)}">`, 'Send the full file') : askFirst, open && a.sent && same(a.sent.bank, d.bank) ? '<span class="st bank">Full file sent</span>' : '')
    : gate(2, s === 'docs_ready' ? 'cur' : 'wait', 'Send to the bank', '', s !== 'docs_ready' ? `${banksHere}${a.banks.length ? '<p>You can choose one after the applicant approves the application and agrees to share it.</p>' : ''}` : !a.banks.length ? `${banksHere}<p>Apply at the bank or office, then save it here.</p>${byHand}`
      : may ? `${sendForm(`<label class="field"><span>Bank</span><select name="bank" required>${a.banks.length > 1 ? '<option value="">Choose</option>' : ''}${a.banks.map(b => `<option>${esc(b)}</option>`).join('')}</select></label>${inp('Branch', 'branch')}`, 'Send to bank')}<details class="mt"><summary class="link">Applied another way</summary>${byHand}</details>`
        : `${banksHere}${askFirst}<p class="mt">Applied at the bank or office? Save it here.</p>${byHand}`);
  const g3 = decided ? gate(3, 'ok', no ? 'Not approved' : 'Sanctioned', no ? esc(d.reason) : `${inr(d.sanctioned)}, ${day(d.sanctionedOn)}`, no ? '<form data-stage="docs_ready" class="mt"><p class="err" role="alert"></p><button class="btn line sm" type="submit">Submit again</button></form>' : '')
    : gate(3, submitted ? 'cur' : 'wait', 'Bank decision', '', submitted ? `<div class="pills mt" role="group" aria-label="Decision"><button class="pill" type="button" data-pick="sanctioned" aria-pressed="true">Sanctioned</button>${s === 'applied' ? '<button class="pill" type="button" data-pick="review" aria-pressed="false">Under review</button>' : ''}<button class="pill" type="button" data-pick="not_approved" aria-pressed="false">Not approved</button></div>
        ${form('sanctioned', inp('Amount sanctioned (₹)', 'sanctioned', { value: a.amount || '', attr: 'inputmode="numeric" required' }) + date('Date', 'sanctionedOn') + termInputs(d), 'Save')}${s === 'applied' ? form('review', '', 'Mark under review', true) : ''}${form('not_approved', '<label class="field w"><span>Reason given</span><textarea name="reason" required></textarea></label>', 'Save', true)}` : '', submitted ? chip(s) : '');
  const g4 = s === 'disbursed' ? gate(4, 'ok', 'Paid out', `${inr(d.disbursed)}, ${day(d.disbursedOn)}`)
    : gate(4, s === 'sanctioned' ? 'cur' : 'wait', 'Money paid out', '', s === 'sanctioned' ? form('disbursed', inp('Amount paid (₹)', 'disbursed', { value: d.sanctioned, attr: 'inputmode="numeric" required' }) + date('Date', 'disbursedOn') + (d.emi ? '' : termInputs(d)) + firstInput(d), 'Save') : '');
  const l = a.loan, g5 = s === 'disbursed' || l ? gate(5, l?.done ? 'ok' : s === 'disbursed' ? 'cur' : 'wait', 'Repayment', '', repayment(a)) : '';
  return `<div class="split"><ol class="gates">${g1}${g2}${g3}${no ? '' : g4 + g5}</ol><aside><section class="panel ink"><div class="pb"><p class="eye">Now</p><h2>${esc(LABEL[s])}</h2>${facts([['Scheme', a.scheme?.name || '—'], ['Amount', inr(a.amount)], ['Documents', String((a.details?.docs || []).length)]])}</div></section>
    ${!['disbursed', 'not_approved'].includes(s) ? `<form class="panel" id="ff"><div class="pb"><label class="field"><span>Follow up on</span><input type="date" name="followUp" value="${esc(a.followUp || '')}"></label><button class="btn sm line mt" type="submit">Save date</button></div></form>` : ''}
    ${a.source === 'whatsapp' && !a.sample ? `<p class="t2 mt" style="white-space:normal">${me.actor?.demo ? 'Each step shows in the chat.' : 'Each step is sent on WhatsApp if they wrote in the last 24 hours. If not, they get it as soon as they write again. The timeline says which.'}</p>` : ''}</aside></div>`;
}

/* ---------- timeline ---------- */
const tidy = t => { const m = t.match(/^(aadhaar|pan|passbook|quotation): (read|details)/); if (m) return `${PLAIN[m[1]]} added`;
  return t.replace(/^Checked (\d+) schemes.*/, 'Checked $1 schemes').replace(/^Owner agreed.*/, 'Agreed to start').replace(/^Owner heard.*/, 'Approved the application').replace(/^Owner confirmed the details/, 'Confirmed all answers').replace(/^Owner chose/, 'Chose').replace(/^QR made.*/, 'Saathi QR sent').replace(/^Documents PDF \((.*?)\) locked.*/, 'Documents sent: $1').replace(/ after read-back/, '').replace(/^Owner /, 'Applicant ').replace(/^Moved to Applied at/, 'Submitted to').replace(/^Moved to /, '').replace(/^Disbursed/, 'Paid out').replace(/ \(suggested by.*\)/, ''); };
function timeline(a) {
  const ev = [...(a.trail || []).filter(t => t.at && !/^(Joined the village|Owner applied|The documents PDF|Application sent)/.test(t.text)).map(t => ({ at: t.at, text: tidy(t.text), by: 'WhatsApp', k: /^Owner heard/.test(t.text) ? 'key' : 'soft' })),
    ...a.history.map(h => ({ at: h.at, text: tidy(h.what), by: h.by.replace(/ \(Saathi owner\)$/, ''), k: /Sanctioned|Disbursed|Joined/.test(h.what) ? 'key' : /WhatsApp|^Saathi$/.test(h.by) ? 'soft' : 'village' })),
    ...a.notes.map(n => ({ at: n.at, text: n.text, by: `Note, ${n.by.replace(/ \(Saathi owner\)$/, '')}`, k: 'village' }))].map((e, i) => ({ ...e, i })).sort((p, q) => q.at.localeCompare(p.at) || q.i - p.i);
  let last = '';
  return `<div class="split"><ol class="tl">${ev.map(e => { const dd = day(e.at), h = dd === last ? '' : `<b style="font-weight:500;color:#0B0B0C">${dd}</b><br>`; last = dd; return `<li class="${e.k}"><time datetime="${esc(e.at)}">${h}${clock(e.at)}</time><i></i><div><p>${esc(e.text)}</p><small>${esc(e.by)}</small></div></li>`; }).join('')}</ol>
    <aside><form class="panel" id="tf"><div class="pb"><label class="field"><span>Add a note</span><textarea name="note" maxlength="400" required></textarea></label><button class="btn sm mt" type="submit">Save note</button></div></form>
    <p class="mt"><button class="link" type="button" id="del">Delete this applicant</button></p></aside></div>`;
}

function wire(a) {
  const again = async text => { toast(text); await guard(async () => { await loadVillage(); const d = await api('app', { id: a.id }); seen = JSON.stringify(d); person(d, location.hash.split('/')[3] || 'overview', true); }); };
  const send = (f, action, extra, done) => { if (f) f.onsubmit = async e => {
    e.preventDefault(); const b = f.querySelector('[type=submit]'), er = f.querySelector('.err'); b.disabled = true; if (er) er.textContent = '';
    try { const r = await api(action, { id: a.id, ...Object.fromEntries(new FormData(f)), ...extra }); await again(typeof done === 'function' ? done(r.app) : done); } catch (x) { b.disabled = false; if (er) er.textContent = x.message; else toast(x.message); } }; };
  app.querySelectorAll('form[data-stage]').forEach(f => send(f, 'app-stage', { stage: f.dataset.stage }, LABEL[f.dataset.stage]));
  const told = x => { const w = x.history.at(-1)?.what || ''; return w === 'Update sent to the applicant on WhatsApp' ? 'Saved. The applicant got it on WhatsApp' : /^Not sent/.test(w) ? 'Saved. They get it when they next write on WhatsApp' : 'Saved'; };
  app.querySelectorAll('form[data-loan]').forEach(f => send(f, `loan-${f.dataset.loan}`, { seen: (a.paid || []).length }, told));
  if ($('undo')) $('undo').onclick = async () => { if (!confirm('Remove the last payment? The applicant is told.')) return; $('undo').disabled = true; try { await api('loan-undo', { id: a.id, pay: a.paid.at(-1).id }); await again('Payment removed'); } catch (x) { if ($('undo')) $('undo').disabled = false; toast(x.message); } };
  app.querySelectorAll('form[data-ask]').forEach(f => send(f, 'app-ask', { ask: f.dataset.ask }, 'The bank can see your answer'));
  app.querySelectorAll('[data-tell]').forEach(b => { b.onclick = async () => { b.disabled = true;
    try { const r = await api('app-ask', { id: a.id, ask: b.dataset.tell }); await again(r.app.asks.find(k => k.id === b.dataset.tell)?.told?.ok ? 'Sent on WhatsApp' : 'Not sent. The reason is on the page'); } catch (x) { b.disabled = false; toast(x.message); } }; });
  app.querySelectorAll('form[data-send]').forEach(f => send(f, 'app-send', {}, 'Sent to the bank'));
  send($('pf'), 'app-update', {}, 'Number saved'); send($('ff'), 'app-update', {}, 'Date saved'); send($('tf'), 'app-update', {}, 'Note saved');
  app.querySelectorAll('[data-pick]').forEach(b => { b.onclick = () => { app.querySelectorAll('[data-pick]').forEach(p => p.setAttribute('aria-pressed', p === b)); b.closest('.gate').querySelectorAll('form').forEach(f => { f.hidden = f.dataset.stage !== b.dataset.pick; }); }; });
  app.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => { const m = $('m' + b.dataset.m), box = m.parentElement; box.scrollTop = m.offsetTop - box.offsetTop - 90; app.querySelectorAll('.m.hit').forEach(h => h.classList.remove('hit')); m.classList.add('hit'); }; });
  app.querySelectorAll('[data-doc]').forEach(b => { b.onclick = () => zoom(b); });
  if (a.pdf?.open && app.querySelector('[data-doc]')) showPhotos(a, a.pdf);
  if ($('del')) $('del').onclick = async () => { if (!confirm(`Delete ${a.applicant.name}? This cannot be undone.`)) return; await guard(async () => { await api('app-delete', { id: a.id }); data = null; toast('Deleted'); location.hash = '#/'; }); };
}

/* ---------- all documents ---------- */
function docsPage(d, keep) {
  document.title = `Documents · ${d.village.name}`;
  const list = d.apps.filter(a => a.docs.length || a.need.length), n = d.apps.reduce((s, a) => s + a.docs.length, 0);
  shell('docs', `<header class="top"><div><p class="eye">${n} from ${list.length} applicants</p><h1>All <em>documents</em></h1></div></header>
    ${list.map(a => `<section class="group"><div><a class="who" href="#/a/${esc(a.id)}/documents" style="text-decoration:none"><span class="av ${isLive(a) ? 'on' : ''}" aria-hidden="true">${esc(initials(a.name))}</span><span><span class="t1">${esc(a.name)}${tagOf(a)}</span><span class="t2">${a.docs.length} of ${a.need.length || a.docs.length}</span></span></a></div>
      <div class="docgrid">${a.docs.map(x => docCard(x, a, true)).join('')}${a.need.filter(q => !a.docs.some(x => x.id === q.id)).map(missing).join('')}</div></section>`).join('') || '<div class="panel"><div class="empty">No documents yet.</div></div>'}`, keep);
  app.querySelectorAll('[data-doc]').forEach(b => { b.onclick = () => zoom(b); });
  list.filter(a => a.photos).forEach(a => showPhotos({ id: a.id, applicant: a }, a.photos));
}

/* ---------- all approvals ---------- */
function approvalsPage(d, keep) {
  document.title = `Approvals · ${d.village.name}`;
  const COL = [['With applicant', ['interested']], ['Ready to submit', ['docs_ready']], ['With the bank', ['applied', 'review']], ['Decided', ['sanctioned', 'disbursed', 'not_approved']]];
  const due = d.apps.filter(a => d.totals.due.includes(a.id));
  shell('approvals', `<header class="top"><div><p class="eye">${due.length ? `Follow up today: ${esc(due.map(a => a.name).join(', '))}` : 'Who needs what next'}</p><h1>Every <em>approval</em></h1></div></header>
    <div class="cols">${COL.map(([t, ss]) => { const l = d.apps.filter(a => ss.includes(a.stage)); return `<section class="col"><header><h3>${t}</h3><span class="t2 num">${l.length}</span></header>${l.map(a => `<a class="tile" href="#/a/${esc(a.id)}/approval"><span class="t1">${esc(a.name)}${tagOf(a)}</span><span class="t2">${esc(a.scheme || a.step || '')}</span><b class="num">${a.amount ? inr(a.decided || a.amount) : '—'}</b><span class="row" style="justify-content:space-between;margin-top:12px">${chip(a.stage)}<span class="t2">${ago(a.updatedAt)}</span></span></a>`).join('') || '<p class="t2 nil">No one here</p>'}</section>`; }).join('')}</div>`, keep);
}

/* ---------- schemes to tell people about ---------- */
const benefitOf = s => { if (s.id === 'mudra') return 'Up to ₹20 lakh, no collateral'; try { return s.benefit({}).en; } catch { return ''; } };
function schemesPage() {
  const v = village(), list = schemesHere().filter(s => s.status === 'live' && s.due !== 'stale'); document.title = `Schemes · ${v.name}`;
  const msg = s => `*${s.name}*\n${benefitOf(s)}\nApply at: ${s.applyAt}${s.closesOn ? `\nLast date: ${dayText(s.closesOn)}` : ''}${s.due === 'overdue' ? '\nPlease confirm it is still open' : ''}\n\nCheck if you qualify: ${v.sample ? `https://wa.me/${data.wa}` : `${joinLink(v, data.wa)}\nVillage code: ${v.code}`}`;   // the demo's code is not for real people
  shell('schemes', `<header class="top"><div><p class="eye">Tell people about these</p><h1>${list.length} open <em>schemes</em></h1></div></header>
    <div class="cards">${list.map(s => `<article class="scheme"><p class="eye">${s.level === 'state' ? 'State' : 'Central'}</p><h2>${esc(s.name)}</h2><p>${esc(benefitOf(s))}</p><p class="t2" style="white-space:normal">${[s.closesOn && `Last date ${dayText(s.closesOn)}`, `Checked ${dayText(s.checkedOn)}`, s.due === 'overdue' && 'Confirm it is still open'].filter(Boolean).join('. ')}</p><div class="row"><a class="btn sm" href="https://wa.me/?text=${encodeURIComponent(msg(s))}" target="_blank" rel="noopener">${ic('share')}Share</a><a class="btn sm line" href="${esc(s.source)}" target="_blank" rel="noopener">Source ${ic('go')}</a></div></article>`).join('')}</div>`);
}

/* ---------- add without the code ---------- */
function addPage(hand) {
  const v = village(); document.title = `Add · ${v.name}`;
  const opts = schemesHere().filter(s => s.status === 'live').map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  const agree = '<label class="check"><input type="checkbox" required><span>The applicant agreed that I track this application.</span></label><p class="err" id="ae" role="alert"></p>';
  shell('people', `<a class="crumb" href="#/">${ic('back')}Applicants</a><header class="top"><div><h1>Add an <em>applicant</em></h1></div></header>
    <div class="mini"><div class="pills"><a class="pill" href="#/add" ${hand ? '' : 'aria-current="page"'}>Saathi QR</a><a class="pill" href="#/add/hand" ${hand ? 'aria-current="page"' : ''}>By hand</a></div>
    <form id="af">${hand ? `<div class="fields">${inp('Name', 'name', { attr: 'required maxlength="80"' })}${inp('Mobile number', 'phone', { attr: 'inputmode="tel"' })}${inp('Business', 'activity')}${inp('Loan for', 'purpose')}<label class="field"><span>Scheme</span><select name="schemeId"><option value="">Not chosen</option>${opts}</select></label>${inp('Amount (₹)', 'amount', { attr: 'inputmode="numeric"' })}</div>`
      : `<div class="fields">${inp('QR link', 'link', { w: 1, attr: 'required placeholder="https://"' })}${inp('PIN the applicant says', 'pin', { attr: 'inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required autocomplete="off"' })}${inp('Mobile number', 'phone', { attr: 'inputmode="tel"' })}</div>`}${agree}<button class="btn" type="submit">Add ${ic('go')}</button></form></div>`);
  $('af').onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), b = e.target.querySelector('[type=submit]'); b.disabled = true;
    try {
      let r;
      if (hand) { const s = data.schemes.find(x => x.id === f.schemeId); r = await api('app-add', { villageId, ...f, schemeName: s?.name || '', applyAt: s?.applyAt || '' }); }
      else { const fileId = (f.link.match(/#([A-Za-z0-9_-]{22,44})/) || [])[1]; if (!fileId) throw new Error('This is not a Saathi QR link.'); r = await api('app-track', { villageId, fileId, pin: f.pin.trim(), phone: f.phone.trim() }); }
      data = null; toast('Added'); location.hash = `#/a/${r.app.id}`;
    } catch (x) { b.disabled = false; $('ae').textContent = x.message; }
  };
}

start();
