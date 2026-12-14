// Saathi owner portal: the village-level Saathi owner logs in, sees every loan application from their village,
// moves each one to a decision, and tells people about schemes. Beneficiaries do not log in (they use WhatsApp).
import { SCHEMES, CHECKED_ON } from './schemes.js';

const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = n => (n == null ? '—' : '₹' + Math.round(n).toLocaleString('en-IN'));
const day = iso => (iso ? new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const when = iso => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const STATE_NAME = { KA: 'Karnataka', AP: 'Andhra Pradesh' };

const STAGES = [['interested', 'Interested'], ['docs_ready', 'Documents ready'], ['applied', 'Applied'], ['review', 'Under review'], ['sanctioned', 'Sanctioned'], ['disbursed', 'Disbursed'], ['not_approved', 'Not approved']];
const LABEL = Object.fromEntries(STAGES);
const NEXT = { interested: 'docs_ready', docs_ready: 'applied', applied: 'review', review: 'sanctioned', sanctioned: 'disbursed' };
const NEXT_TEXT = { docs_ready: 'Documents are ready', applied: 'Application given to the bank or office', review: 'Bank or office is checking it', sanctioned: 'Loan sanctioned', disbursed: 'Money paid out' };

const ICON = {
  home: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  mega: '<path d="M4 10v4h3l6 4V6L7 10zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  out: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
  back: '<path d="M10 6l-6 6 6 6M4 12h16"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>',
  chat: '<path d="M4 20l1.5-4A8 8 0 1 1 9 19.3z"/>',
  qr: '<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 11l7.6-3.8M8.2 13l7.6 3.8"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

async function api(action, data = {}) {
  const r = await fetch('/api/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ action, ...data }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; }
  return j;
}
let toastTimer;
function toast(text) {
  const t = document.getElementById('toast'); t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}

/* ---------- session ---------- */
let me = null;          // { op, villages }
let villageId = null;   // the village being looked at
const village = () => me.villages.find(v => v.id === villageId);

async function start() {
  try { me = await api('me'); } catch (e) { return failPage(e.message); }
  if (!me.op && me.actor) return location.replace('/desk');   // bank, government and business-owner logins have their own dashboard
  if (!me.op) return loginPage();
  if (!me.villages.length) return failPage('No village is assigned to you yet. Ask the Saathi team to assign your village.', true);
  const saved = localStorage.getItem('saathi_v');
  villageId = me.villages.some(v => v.id === saved) ? saved : me.villages[0].id;
  route();
}
window.addEventListener('hashchange', () => me?.op && route());

function failPage(msg, withLogout) {
  app.innerHTML = `<div class="pinwrap"><div class="pincard"><div class="lockbig" style="background:var(--bad-soft);color:var(--bad)">${ic('alert')}</div><h1>Cannot open the portal</h1><p class="lead">${esc(msg)}</p>
  ${withLogout ? `<button class="btn block" style="margin-top:16px" id="lo">${ic('out')}Log out</button>` : `<button class="btn block" style="margin-top:16px" onclick="location.reload()">Try again</button>`}</div></div>`;
  document.getElementById('lo')?.addEventListener('click', logout);
}

const ROLE = {
  operator: { tab: 'Village', title: 'Village Saathi owner', lead: 'Track every application from your village until the bank decides.', secret: 'Password', forgot: 'Forgot your password? Ask the Saathi team to reset it.' },
  bank: { tab: 'Bank', title: 'Bank officer', lead: 'See complete files given to your bank and record each decision. The applicant hears it on WhatsApp.', secret: 'Password', forgot: 'Forgot your password? Ask the Saathi team to reset it.' },
  govt: { tab: 'Government', title: 'Government officer', lead: 'See applications, approvals and money paid out in your state or district.', secret: 'Password', forgot: 'Forgot your password? Ask the Saathi team to reset it.' },
  owner: { tab: 'Business owner', title: 'Business owner', lead: 'See where your loan application is. Use the WhatsApp number you talk to Saathi from.', secret: 'Saathi QR PIN', forgot: 'The 4-digit PIN is under your Saathi QR on WhatsApp. Lost it? Send *qr* to Saathi for a new QR and PIN. This is never your bank or UPI PIN.' }
};
let loginRole = (() => { try { return ROLE[localStorage.getItem('saathi_role')] ? localStorage.getItem('saathi_role') : 'operator'; } catch { return 'operator'; } })();
function loginPage(err = '') {
  const R = ROLE[loginRole], pinMode = loginRole === 'owner';
  document.title = `Log in · Saathi portal`;
  app.innerHTML = `<div class="pinwrap"><form class="pincard" id="lf" autocomplete="on" style="text-align:left">
    <div class="logo" aria-hidden="true">S</div>
    <h1 style="text-align:center">Saathi portal</h1>
    <div class="seg" role="tablist" aria-label="Who is logging in" style="flex-wrap:wrap">${Object.entries(ROLE).map(([k, r]) => `<button type="button" role="tab" data-r="${k}" aria-selected="${k === loginRole}">${esc(r.tab)}</button>`).join('')}</div>
    <p class="lead" style="text-align:center"><b>${esc(R.title)}.</b> ${esc(R.lead)}</p>
    <div class="fields">
      <div class="field"><label for="ph">${pinMode ? 'WhatsApp number' : 'Mobile number'}</label><input id="ph" name="phone" inputmode="tel" autocomplete="username" required placeholder="10-digit number"></div>
      ${pinMode
        ? '<div class="field"><label for="pw">Saathi QR PIN</label><input id="pw" name="password" class="mono" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" autocomplete="off" required></div>'
        : '<div class="field"><label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required></div>'}
    </div>
    <p class="err" id="le" role="alert">${esc(err)}</p>
    <button class="btn primary block" type="submit">${ic('lock')}Log in</button>
    <p class="muted small" style="text-align:center;margin:14px 0 0">${esc(R.forgot).replace(/\*(\w+)\*/g, '<b>$1</b>')}</p>
    <div class="note" style="margin-top:16px"><span style="flex:1"><b>Just looking?</b> Open the ${esc(R.tab.toLowerCase())} view of a sample village. No password; everything in it is marked Sample.
      <button class="btn sm block" type="button" id="demo" style="margin-top:10px">Try with sample data</button></span></div>
    <p class="small" style="text-align:center;margin:10px 0 0"><a href="/desk#/pipeline">How WhatsApp and this portal connect</a></p>
  </form></div>`;
  document.getElementById('demo').addEventListener('click', async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Opening the sample…'; document.getElementById('le').textContent = '';
    try {
      await api('demo', { role: loginRole });
      if (loginRole === 'operator') { location.hash = '#/v'; await start(); } else location.href = '/desk';
    } catch (x) { b.disabled = false; b.textContent = 'Try with sample data'; document.getElementById('le').textContent = x.message; }
  });
  document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => { loginRole = b.dataset.r; try { localStorage.setItem('saathi_role', loginRole); } catch {} loginPage(); }));
  const f = document.getElementById('lf');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true; document.getElementById('le').textContent = 'Checking…';
    try {
      if (loginRole === 'operator') { await api('login', { phone: f.phone.value, password: f.password.value }); location.hash = '#/v'; await start(); }
      else { await api('login', { role: loginRole, phone: f.phone.value, [pinMode ? 'pin' : 'password']: f.password.value }); location.href = '/desk'; }
    }
    catch (x) { btn.disabled = false; document.getElementById('le').textContent = x.message; f.password.value = ''; f.password.focus(); }
  });
  document.getElementById('ph').focus();
}
async function logout() { try { await api('logout'); } catch {} me = null; location.hash = ''; loginPage(); }

/* ---------- layout ---------- */
function shell(nav, body, { back } = {}) {
  const v = village();
  app.innerHTML = `<header class="bar"><div class="wrap">
      ${back ? `<a class="iconbtn" href="${back}" aria-label="Back">${ic('back')}</a>` : '<div class="logo" aria-hidden="true">S</div>'}
      <div style="min-width:0"><h1>${esc(v.name)}</h1><small>Saathi owner · ${esc(me.op.name)}</small></div>
      <div class="end">
        ${me.villages.length > 1 ? `<label class="sr" for="vsel">Village</label><select id="vsel">${me.villages.map(x => `<option value="${esc(x.id)}" ${x.id === villageId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : ''}
        <button class="iconbtn" id="lo" type="button" aria-label="Log out" title="Log out">${ic('out')}</button>
      </div></div></header>
    <main class="portal"><div class="wrap">${body}</div></main>
    <nav class="nav" aria-label="Portal"><div class="wrap">
      <a href="#/v" ${nav === 'v' ? 'aria-current="page"' : ''}>${ic('home')}My village</a>
      <a href="#/add" ${nav === 'add' ? 'aria-current="page"' : ''}>${ic('plus')}Add</a>
      <a href="#/inform" ${nav === 'inform' ? 'aria-current="page"' : ''}>${ic('mega')}Inform people</a>
    </div></nav>`;
  document.getElementById('lo').addEventListener('click', logout);
  document.getElementById('vsel')?.addEventListener('change', e => { villageId = e.target.value; localStorage.setItem('saathi_v', villageId); location.hash = '#/v'; route(); });
}
function loading(nav) { shell(nav, '<div class="card"><div class="spin" style="margin:20px auto"></div></div>'); }
async function guard(fn) {
  try { await fn(); }
  catch (e) { if (e.status === 401) { me = null; return loginPage('Please log in again.'); } toast(e.message); }
}

function route() {
  const [, page, id] = location.hash.split('/');
  if (page === 'a' && id) return guard(() => appPage(id));
  if (page === 'add') return addPage(id === 'hand' ? 'hand' : 'qr');
  if (page === 'inform') return informPage();
  return guard(villagePage);
}

/* ---------- My village ---------- */
let filter = null, query = '';
async function villagePage() {
  loading('v');
  const d = await api('village', { villageId });
  const t = d.totals, v = d.village;
  document.title = `${v.name} · Saathi owner portal`;
  const due = d.apps.filter(a => t.due.includes(a.id));
  shell('v', `
    <section class="hero">
      <span class="eyebrow">${v.sample ? 'Sample village · try anything' : 'My village'}</span>
      <h2>${esc(v.name)}</h2>
      <div class="sub">${esc([v.block, v.district, STATE_NAME[v.state]].filter(Boolean).join(' · '))}${v.lgd ? ` · LGD ${esc(v.lgd)}` : ''}</div>
      <div class="stats">
        <div class="stat"><span>Applications</span><b>${t.total}</b></div>
        <div class="stat"><span>Still open</span><b>${t.open}</b></div>
        <div class="stat"><span>Sanctioned</span><b>${inr(t.sanctioned)}</b></div>
        <div class="stat"><span>Paid out</span><b>${inr(t.disbursed)}</b></div>
      </div>
    </section>
    ${v.code ? `<section class="card"><h2>${ic('chat')}Village code: <span class="mono">${esc(v.code)}</span></h2>
      <p class="lead small">Anyone from ${esc(v.name)} who made their file on Saathi WhatsApp can send <b>village ${esc(v.code)}</b> to Saathi. Their application appears here, and every step you or the bank record goes back to them on WhatsApp. <a href="/desk#/pipeline">How it connects</a></p>
      ${v.sample ? `<div class="note warn">${ic('alert')}<span>This is a sample village: its code does not work on WhatsApp, and nothing here sends WhatsApp messages. The sample is reset every 6 hours.</span></div>` : ''}</section>` : ''}
    ${due.length ? `<section class="card"><h2>${ic('clock')}Follow up today</h2><ul class="alist">${due.map(row).join('')}</ul></section>` : ''}
    <section class="card">
      <h2>Where each application is</h2>
      <p class="lead small">Tap a stage to see only those applications.</p>
      <div class="pipe">${STAGES.map(([k, l]) => `<button type="button" class="s-${k}" data-f="${k}" aria-pressed="${filter === k}"><span>${l}</span><b>${t.byStage[k] || 0}</b></button>`).join('')}</div>
      ${Object.keys(t.byScheme).length ? `<h3>By scheme</h3><div class="row">${Object.entries(t.byScheme).sort((a, b) => b[1] - a[1]).map(([s, n]) => `<span class="chip brand">${esc(s)} · ${n}</span>`).join('')}</div>` : ''}
    </section>
    <section class="card">
      <div class="secthead"><h2>Applications${filter ? ` · ${esc(LABEL[filter])}` : ''}</h2>${filter ? '<button class="linkbtn" id="clr" type="button">Show all</button>' : ''}</div>
      <div class="search"><label class="sr" for="q">Search by name, business or scheme</label><input id="q" type="search" placeholder="Search name, business or scheme" value="${esc(query)}"></div>
      <ul class="alist" id="list"></ul>
    </section>
    <p class="foot">Saathi prepares and tracks applications. The bank or scheme office decides.</p>`);
  const list = document.getElementById('list');
  const paint = () => {
    const q = query.trim().toLowerCase();
    const rows = d.apps.filter(a => (!filter || a.stage === filter) && (!q || [a.name, a.activity, a.scheme].join(' ').toLowerCase().includes(q)));
    list.innerHTML = rows.length ? rows.map(row).join('') : `<li class="empty">${d.apps.length ? 'No application matches.' : 'No applications yet. Tap <b>Add</b> when someone from your village shows you their Saathi QR.'}</li>`;
  };
  paint();
  document.getElementById('q').addEventListener('input', e => { query = e.target.value; paint(); });
  document.querySelectorAll('.pipe button').forEach(b => b.addEventListener('click', () => { filter = filter === b.dataset.f ? null : b.dataset.f; villagePage(); }));
  document.getElementById('clr')?.addEventListener('click', () => { filter = null; villagePage(); });
}
function row(a) {
  return `<li><a href="#/a/${esc(a.id)}"><span class="av" aria-hidden="true">${esc((a.name || '?').trim()[0]?.toUpperCase())}</span>
    <span class="who"><b>${esc(a.name)}</b><small>${esc(a.activity || '')}</small><small>${a.sample ? '<span class="tag">Sample</span>' : ''}${esc(a.scheme || 'Scheme not chosen yet')}</small></span>
    <span class="end"><span class="chip st-${esc(a.stage)}">${esc(LABEL[a.stage])}</span><span class="amt">${a.amount ? inr(a.amount) : ''}</span></span></a></li>`;
}

/* ---------- one application ---------- */
function stageFields(stage, d = {}) {
  const f = (name, label, type = 'text', value = '', extra = '') => `<div class="field"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" value="${esc(value)}" ${extra}></div>`;
  if (stage === 'applied') return `<div class="two">${f('bank', 'Bank or office', 'text', d.bank, 'required placeholder="e.g. Canara Bank"')}${f('branch', 'Branch', 'text', d.branch)}</div><div class="two">${f('ref', 'Application or reference number', 'text', d.ref)}${f('appliedOn', 'Applied on', 'date', d.appliedOn || today(), `max="${today()}"`)}</div>`;
  if (stage === 'sanctioned') return `<div class="two">${f('sanctioned', 'Amount sanctioned (₹)', 'text', d.sanctioned || '', 'inputmode="numeric" required')}${f('sanctionedOn', 'Sanctioned on', 'date', d.sanctionedOn || today(), `max="${today()}"`)}</div>`;
  if (stage === 'disbursed') return `<div class="two">${f('disbursed', 'Amount paid out (₹)', 'text', d.disbursed || d.sanctioned || '', 'inputmode="numeric" required')}${f('disbursedOn', 'Paid out on', 'date', d.disbursedOn || today(), `max="${today()}"`)}</div>`;
  if (stage === 'not_approved') return `<div class="field"><label for="f-reason">Reason the bank or office gave</label><textarea id="f-reason" name="reason" required>${esc(d.reason || '')}</textarea></div>`;
  return '';
}
async function appPage(id) {
  loading('v');
  const { app: a } = await api('app', { id });
  const d = a.stageData || {}, closed = a.stage === 'disbursed' || a.stage === 'not_approved';
  const idx = STAGES.findIndex(s => s[0] === a.stage), lastIdx = a.stage === 'not_approved' ? STAGES.findIndex(s => s[0] === (d.sanctioned ? 'sanctioned' : d.bank ? 'applied' : 'docs_ready')) : idx;
  const next = NEXT[a.stage];
  const ph = a.applicant.phone;
  document.title = `${a.applicant.name} · Saathi owner portal`;
  shell('v', `
    <section class="hero">
      <span class="eyebrow">${a.source === 'qr' ? 'From the applicant\'s Saathi QR' : 'Added by hand'}${a.sample ? ' · Sample record' : ''}</span>
      <h2>${esc(a.applicant.name)}</h2>
      <div class="sub">${esc([a.applicant.activity, a.applicant.place].filter(Boolean).join(' · '))}</div>
      <div class="stats">
        <div class="stat"><span>Scheme</span><b style="font-size:16px">${esc(a.scheme?.name || 'Not chosen yet')}</b></div>
        <div class="stat"><span>Amount asked</span><b>${inr(a.amount)}</b></div>
        <div class="stat"><span>Stage</span><b style="font-size:16px">${esc(LABEL[a.stage])}</b></div>
        <div class="stat"><span>Last change</span><b style="font-size:16px">${esc(day(a.updatedAt))}</b></div>
      </div>
    </section>
    <section class="card">
      <ol class="track ${a.stage === 'not_approved' ? 'bad' : ''}" aria-label="Progress: ${esc(LABEL[a.stage])}">${STAGES.slice(0, 6).map((s, i) => `<li class="${i < lastIdx || (i === lastIdx && closed) ? 'on' : i === lastIdx ? 'cur' : ''}"></li>`).join('')}</ol>
      <div class="tracklbl"><span>Interested</span><span>Applied</span><span>Paid out</span></div>
      ${a.stage === 'not_approved' ? `<div class="note bad">${ic('alert')}<span><b>Not approved:</b> ${esc(d.reason)}</span></div>` : ''}
      ${next ? `<form id="nf" class="group"><h3>Next step: ${esc(NEXT_TEXT[next])}</h3>${stageFields(next, d)}<p class="err" id="ne" role="alert"></p>
        <button class="btn primary block" type="submit">${ic('check')}Move to ${esc(LABEL[next])}</button></form>` : `<div class="note ok">${ic('check')}<span>${a.stage === 'disbursed' ? `Paid out ${inr(d.disbursed)} on ${esc(day(d.disbursedOn))}.` : 'This application is closed.'} The record is deleted 180 days after it closes.</span></div>`}
      <details class="group"><summary class="linkbtn">Change to another stage</summary>
        <form id="of"><div class="field"><label for="os">Stage</label><select id="os" name="stage">${STAGES.filter(s => s[0] !== a.stage).map(([k, l]) => `<option value="${k}" ${k === 'not_approved' ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div id="ofields">${stageFields('not_approved', d)}</div><p class="err" id="oe" role="alert"></p><button class="btn block" type="submit">Save stage</button></form>
      </details>
    </section>
    <section class="card">
      <h2>${ic('phone')}Applicant</h2>
      ${ph ? `<div class="row" style="margin-top:10px"><a class="btn sm" href="tel:+91${esc(ph)}">${ic('phone')}Call ${esc(ph)}</a><a class="btn sm" href="https://wa.me/91${esc(ph)}" target="_blank" rel="noopener">${ic('chat')}WhatsApp</a></div>` : '<p class="lead small">No phone number saved.</p>'}
      <form id="pf" class="row" style="margin-top:10px"><div class="field" style="flex:1 1 200px"><label for="f-phone">Mobile number</label><input id="f-phone" name="phone" inputmode="tel" value="${esc(ph || '')}"></div><button class="btn sm" type="submit" style="align-self:flex-end">Save</button></form>
      <div class="formgrid">
        ${[['Loan purpose', a.purpose], ['Where to apply', a.applyAt], ['Bank or office', [d.bank, d.branch].filter(Boolean).join(', ')], ['Reference number', d.ref], ['Applied on', d.appliedOn && day(d.appliedOn)], ['Sanctioned', d.sanctioned && `${inr(d.sanctioned)} on ${day(d.sanctionedOn)}`], ['Paid out', d.disbursed && `${inr(d.disbursed)} on ${day(d.disbursedOn)}`], ['Documents ready', a.docs ? `${a.docs} (in the applicant's Saathi QR)` : null]]
          .filter(([, v]) => v).map(([l, v]) => `<div class="fitem"><div><span>${l}</span><b>${esc(v)}</b></div></div>`).join('')}
      </div>
      ${a.qr?.fileId ? `<p class="small" style="margin-top:12px"><a href="/file.html#${esc(a.qr.fileId)}" target="_blank" rel="noopener">${ic('qr')} Open the applicant's QR file</a> <span class="muted">(needs their PIN; works for 30 days after they made it)</span></p>` : ''}
    </section>
    ${closed ? '' : `<section class="card"><h2>${ic('clock')}Follow up</h2>
      <form id="ff" class="row" style="margin-top:10px"><div class="field" style="flex:1 1 180px"><label for="f-fu">Next follow-up date</label><input id="f-fu" type="date" name="followUp" value="${esc(a.followUp || '')}" min="${today()}"></div>
      <button class="btn sm" type="submit" style="align-self:flex-end">Save date</button>${a.followUp ? '<button class="btn sm ghost" type="button" id="fclear" style="align-self:flex-end">Clear</button>' : ''}</form></section>`}
    <section class="card">
      <h2>Notes</h2>
      ${a.notes.length ? `<ol class="timeline">${a.notes.slice().reverse().map(n => `<li><time>${esc(when(n.at))}</time>${esc(n.text)}</li>`).join('')}</ol>` : ''}
      <form id="tf" class="group"><div class="field"><label for="f-note">Add a note</label><textarea id="f-note" name="note" maxlength="400" placeholder="e.g. Bank asked for 6 months statement"></textarea></div><button class="btn sm" type="submit">Save note</button></form>
    </section>
    <section class="card">
      <h2>History</h2>
      <ol class="timeline">${a.history.slice().reverse().map(h => `<li><time>${esc(when(h.at))}</time>${esc(h.what)}<small>${esc(h.by)}</small></li>`).join('')}</ol>
    </section>
    <section class="card">
      <h2>${ic('trash')}Delete this record</h2>
      <p class="lead small">If the applicant asks, delete their record from your village. This cannot be undone.</p>
      <button class="btn sm" type="button" id="del" style="margin-top:10px;color:var(--bad);border-color:var(--bad)">Delete record</button>
    </section>`, { back: '#/v' });

  const send = async (form, err, payload, done) => {
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true; if (err) err.textContent = '';
    try { await api(payload.action, payload.data); toast(done); await appPage(id); }
    catch (e) { btn.disabled = false; if (e.status === 401) return loginPage('Please log in again.'); if (err) err.textContent = e.message; else toast(e.message); }
  };
  const vals = form => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()]));
  const nf = document.getElementById('nf');
  nf?.addEventListener('submit', e => { e.preventDefault(); send(nf, document.getElementById('ne'), { action: 'app-stage', data: { id, stage: next, ...vals(nf) } }, `Moved to ${LABEL[next]}`); });
  const of = document.getElementById('of'), os = document.getElementById('os');
  os.addEventListener('change', () => { document.getElementById('ofields').innerHTML = stageFields(os.value, d); });
  of.addEventListener('submit', e => { e.preventDefault(); const v = vals(of); send(of, document.getElementById('oe'), { action: 'app-stage', data: { id, ...v } }, `Moved to ${LABEL[v.stage]}`); });
  const pf = document.getElementById('pf');
  pf.addEventListener('submit', e => { e.preventDefault(); send(pf, null, { action: 'app-update', data: { id, phone: pf.phone.value.trim() } }, 'Phone number saved'); });
  const ff = document.getElementById('ff');
  ff?.addEventListener('submit', e => { e.preventDefault(); send(ff, null, { action: 'app-update', data: { id, followUp: ff.followUp.value } }, 'Follow-up date saved'); });
  document.getElementById('fclear')?.addEventListener('click', () => send(ff, null, { action: 'app-update', data: { id, followUp: '' } }, 'Follow-up date cleared'));
  const tf = document.getElementById('tf');
  tf.addEventListener('submit', e => { e.preventDefault(); if (!tf.note.value.trim()) return; send(tf, null, { action: 'app-update', data: { id, note: tf.note.value } }, 'Note saved'); });
  document.getElementById('del').addEventListener('click', async () => {
    if (!confirm(`Delete ${a.applicant.name}'s record? This cannot be undone.`)) return;
    try { await api('app-delete', { id }); toast('Record deleted'); location.hash = '#/v'; } catch (e) { toast(e.message); }
  });
}

/* ---------- add an application ---------- */
function schemeOptions(state) {
  const list = SCHEMES.filter(s => s.level === 'central' || s.state === state).sort((a, b) => (a.status === 'live' ? 0 : 1) - (b.status === 'live' ? 0 : 1));
  return `<option value="">Not chosen yet</option>${list.map(s => `<option value="${esc(s.id)}">${esc(s.name)}${s.status === 'live' ? '' : ` (${s.status})`}</option>`).join('')}`;
}
function addPage(mode) {
  const v = village();
  document.title = `Add an application · ${v.name}`;
  shell('add', `
    <section class="card">
      <h2>${ic('plus')}Add an application</h2>
      <p class="lead small">For someone from ${esc(v.name)}. Tell them: <i>"I will track your application until the bank decides. You can ask me to delete it at any time."</i></p>
      <div class="seg" role="tablist"><button type="button" role="tab" data-m="qr" aria-selected="${mode === 'qr'}">${ic('qr')} From Saathi QR</button><button type="button" role="tab" data-m="hand" aria-selected="${mode === 'hand'}">By hand</button></div>
      ${mode === 'qr' ? `
      <div class="note">${ic('qr')}<span><b>Easiest:</b> scan the applicant's Saathi QR with your phone camera. The file page opens; ask the applicant to say their PIN, then tap <b>Track in my village</b>.</span></div>
      <form id="qf" class="fields">
        <div class="field"><label for="f-link">Or paste the QR link</label><input id="f-link" name="link" required placeholder="https://…/file.html#…"></div>
        <div class="two"><div class="field"><label for="f-pin">PIN the applicant says</label><input id="f-pin" name="pin" class="mono" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required autocomplete="off"></div>
        <div class="field"><label for="f-qph">Applicant's mobile (optional)</label><input id="f-qph" name="phone" inputmode="tel"></div></div>
        <label class="check"><input type="checkbox" name="ok" required>The applicant agreed that I track this application until the loan is decided.</label>
        <p class="err" id="qe" role="alert"></p>
        <button class="btn primary block" type="submit">${ic('check')}Track in ${esc(v.name)}</button>
      </form>` : `
      <form id="hf" class="fields">
        <div class="field"><label for="f-name">Applicant's name</label><input id="f-name" name="name" required maxlength="80"></div>
        <div class="two"><div class="field"><label for="f-hph">Mobile number</label><input id="f-hph" name="phone" inputmode="tel"></div>
        <div class="field"><label for="f-act">Business</label><input id="f-act" name="activity" maxlength="80" placeholder="e.g. Tailoring"></div></div>
        <div class="two"><div class="field"><label for="f-sch">Scheme</label><select id="f-sch" name="schemeId">${schemeOptions(v.state)}</select></div>
        <div class="field"><label for="f-amt">Loan amount (₹)</label><input id="f-amt" name="amount" inputmode="numeric"></div></div>
        <div class="field"><label for="f-pur">Loan purpose</label><input id="f-pur" name="purpose" maxlength="120" placeholder="e.g. Sewing machine"></div>
        <label class="check"><input type="checkbox" name="ok" required>The applicant agreed that I track this application until the loan is decided.</label>
        <p class="err" id="he" role="alert"></p>
        <button class="btn primary block" type="submit">${ic('check')}Add to ${esc(v.name)}</button>
        <p class="muted small" style="margin:0">Better: ask them to say <b>hi</b> to Saathi on WhatsApp first. Saathi checks the schemes and gets their documents ready.</p>
      </form>`}
    </section>`);
  document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => { location.hash = b.dataset.m === 'hand' ? '#/add/hand' : '#/add'; }));
  const qf = document.getElementById('qf');
  qf?.addEventListener('submit', async e => {
    e.preventDefault();
    const fileId = (qf.link.value.match(/#([A-Za-z0-9_-]{22,44})/) || qf.link.value.match(/^([A-Za-z0-9_-]{22,44})$/) || [])[1];
    const err = document.getElementById('qe');
    if (!fileId) { err.textContent = 'This does not look like a Saathi QR link.'; return; }
    await track(qf, err, { fileId, pin: qf.pin.value.trim(), phone: qf.phone.value.trim() });
  });
  const hf = document.getElementById('hf');
  hf?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = hf.querySelector('button[type=submit]'); btn.disabled = true;
    const s = SCHEMES.find(x => x.id === hf.schemeId.value);
    try {
      const r = await api('app-add', { villageId, name: hf.name.value, phone: hf.phone.value, activity: hf.activity.value, schemeId: s?.id || '', schemeName: s?.name || '', applyAt: s?.applyAt.en || '', amount: hf.amount.value, purpose: hf.purpose.value });
      toast('Application added'); location.hash = `#/a/${r.app.id}`;
    } catch (x) { btn.disabled = false; if (x.status === 401) return loginPage('Please log in again.'); document.getElementById('he').textContent = x.message; }
  });
}
async function track(form, err, data) {
  const btn = form.querySelector('button[type=submit]'); btn.disabled = true; err.textContent = 'Checking the PIN…';
  try {
    const r = await api('app-track', { villageId, ...data });
    toast(r.already ? 'Already tracked in your village' : 'Application added'); location.hash = `#/a/${r.app.id}`;
  } catch (x) { btn.disabled = false; if (x.status === 401 && /log in/i.test(x.message)) return loginPage('Please log in again.'); err.textContent = x.message; }
}

/* ---------- inform people ---------- */
function benefitOf(s) {
  if (s.id === 'mudra') return 'Shishu up to ₹50,000 · Kishore up to ₹5 lakh · Tarun up to ₹10 lakh · Tarun Plus up to ₹20 lakh; no collateral (CGFMU guarantee)';
  try { return s.benefit({}).en; } catch { return ''; }
}
function informPage() {
  const v = village();
  const all = SCHEMES.filter(s => s.level === 'central' || s.state === v.state);
  const open = all.filter(s => s.status === 'live'), shut = all.filter(s => s.status !== 'live');
  const msg = s => `*${s.name}*\n${benefitOf(s)}\nWhere to apply: ${s.applyAt.en}\n\nI can check if you qualify and help you get your documents ready. Call or WhatsApp me: ${me.op.name}, Saathi owner of ${v.name}, ${me.op.phone}`;
  const card = s => `<article class="schemecard"><h3>${esc(s.name)} <span class="chip ${s.status === 'live' ? 'ok' : s.status === 'paused' ? 'warn' : 'bad'}">${s.status === 'live' ? 'Open now' : s.status === 'paused' ? 'Paused' : 'Closed'}</span>${s.level === 'state' ? `<span class="chip">${esc(STATE_NAME[s.state])}</span>` : '<span class="chip">Central</span>'}</h3>
    <p>${esc(benefitOf(s))}</p>${s.note ? `<p class="small muted">${esc(s.note.en)}</p>` : ''}
    <p class="small"><b>Where to apply:</b> ${esc(s.applyAt.en)}</p>
    <p class="small">${s.sources.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">Official source${s.sources.length > 1 ? ` ${i + 1}` : ''}</a>`).join(' · ')}</p>
    ${s.status === 'live' ? `<div class="row"><a class="btn sm accent" href="https://wa.me/?text=${encodeURIComponent(msg(s))}" target="_blank" rel="noopener">${ic('share')}Share on WhatsApp</a><button class="btn sm" type="button" data-copy="${esc(s.id)}">Copy message</button></div>` : ''}</article>`;
  document.title = `Inform people · ${v.name}`;
  shell('inform', `
    <section class="card">
      <h2>${ic('mega')}Tell people about loans</h2>
      <p class="lead small">Schemes for ${esc(STATE_NAME[v.state] || v.state)} and all of India. Status checked ${esc(CHECKED_ON)}. Share a scheme on WhatsApp with people or groups in ${esc(v.name)}.</p>
      ${open.map(card).join('')}
    </section>
    ${shut.length ? `<section class="card"><details><summary class="linkbtn">Not taking applications now (${shut.length})</summary>${shut.map(card).join('')}</details></section>` : ''}`);
  document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(msg(SCHEMES.find(s => s.id === b.dataset.copy))); toast('Message copied'); } catch { toast('Could not copy on this phone'); }
  }));
}

start();
