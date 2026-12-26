// Saathi portal pages for the bank officer, the government officer and the business owner, and the
// "How WhatsApp and this portal connect" page. The village Saathi owner uses the home page (dashboard.js).
// Logging in happens on /#/login; this page reads the same session cookie and uses the same look:
// header bar, hero, stage tiles, application list, passbook rows, timeline and bottom navigation.
import { loanRows } from '../shared/loan.js';
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = n => (n == null || n === '' ? '—' : '₹' + Math.round(n).toLocaleString('en-IN'));
const day = iso => (iso ? new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const when = iso => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const STATE_NAME = { KA: 'Karnataka', AP: 'Andhra Pradesh', TG: 'Telangana' };
const STAGES = [['interested', 'Interested'], ['docs_ready', 'Documents ready'], ['applied', 'Given to the bank'], ['review', 'Bank is checking'], ['sanctioned', 'Sanctioned'], ['disbursed', 'Paid out'], ['not_approved', 'Not approved']];
const LABEL = Object.fromEntries(STAGES);
const SOURCE = { whatsapp: 'WhatsApp village code', qr: 'Saathi QR at the village', hand: 'Added by hand' };
const ROLE_NAME = { bank: 'Bank officer', govt: 'Government officer', owner: 'Business owner', operator: 'Village Saathi owner' };

const ICON = {
  out: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
  back: '<path d="M10 6l-6 6 6 6M4 12h16"/>',
  home: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  flow: '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="12" r="2.5"/><circle cx="5" cy="18" r="2.5"/><path d="M7.5 6h4a3 3 0 0 1 3 3v0a3 3 0 0 0 2 2.8M7.5 18h4a3 3 0 0 0 3-3v0a3 3 0 0 1 2-2.8"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  chat: '<path d="M4 20l1.5-4A8 8 0 1 1 9 19.3z"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  note: '<path d="M5 4h10l4 4v12H5z"/><path d="M9 12h6M9 16h4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  qr: '<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  bank: '<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>'
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

const mySid = () => { try { return localStorage.getItem('saathi_sim') || undefined; } catch {} };   // this browser's own /chat, for the open demo only
async function api(action, data = {}) {
  const r = await fetch('/api/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ action, sid: mySid(), ...data }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; }
  return j;
}
let toastTimer;
function toast(text) {
  const t = document.getElementById('toast'); t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}

let me = null;
async function start() {
  try { me = await api('me'); } catch (e) { me = { actor: null }; }
  route();
}
window.addEventListener('hashchange', route);

/* Every page here asks again while it is on screen, and at once when someone comes back to the tab, so a step recorded
   by the village, the bank or the applicant shows up without a reload. It never redraws under someone typing.
   Slower than the village page (15 s, not 4 s): several officers can share one office connection, and requests are limited per connection. */
const EVERY = 15000;
let timer, turn = 0, check = null;
const busy = () => document.hidden || !!app.querySelector('form.dirty, .note[id^="c-"]:not([hidden])') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
function rest() { clearInterval(timer); check = null; return ++turn; }
async function live(load, draw) {
  const mine = rest(), first = await load();
  if (mine !== turn) return;   // another page was opened meanwhile
  let seen = JSON.stringify(first);
  draw(first);
  check = async () => {
    if (busy()) return;
    try {
      const d = await load(), s = JSON.stringify(d);
      if (mine !== turn || busy() || s === seen) return;
      seen = s;
      const open = [...app.querySelectorAll('details')].map(x => x.open);
      draw(d);
      app.querySelectorAll('details').forEach((x, i) => { x.open = !!open[i]; });
    } catch (e) { if (e.status === 401 && mine === turn) location.replace('/#/login'); }   // anything else: try again next time
  };
  timer = setInterval(check, EVERY);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) check?.(); });
app.addEventListener('input', e => e.target.closest('form')?.classList.add('dirty'));

function route() {
  rest();
  const [, page, id] = location.hash.split('/');
  if (page === 'pipeline') return guard(pipelinePage);
  const a = me?.actor;
  if (!a) return location.replace('/#/login');
  if (a.role === 'operator') return location.replace('/');
  if (a.role === 'bank') return guard(() => (page === 'a' && id ? bankApp(id) : bankList()));
  if (a.role === 'govt') return guard(page === 'network' ? govtNetwork : govtPage);
  if (a.role === 'owner') return guard(ownerPage);
}
async function guard(fn) {
  try { await fn(); }
  catch (e) { if (e.status === 401) return location.replace('/#/login'); toast(e.message); }
}
async function logout() { try { await api('logout'); } catch {} location.replace('/#/login'); }

/* ---------- the same frame as the village portal ---------- */
const NAV = {
  bank: [['#/', 'home', 'Applications'], ['#/pipeline', 'flow', 'How it connects']],
  govt: [['#/', 'home', 'Overview'], ['#/network', 'map', 'Villages'], ['#/pipeline', 'flow', 'How it connects']],
  owner: [['#/', 'home', 'My loan'], ['#/pipeline', 'flow', 'How it connects']]
};
function shell(nav, body, { back, title, sub } = {}) {
  const a = me?.actor, items = a && NAV[a.role];
  app.innerHTML = `<header class="bar"><div class="wrap">
      ${back ? `<a class="iconbtn" href="${back}" aria-label="Back">${ic('back')}</a>` : '<svg class="logo" viewBox="0 0 30 20" aria-hidden="true"><circle cx="10" cy="10" r="9.5" fill="#C6F432"/><circle cx="20" cy="10" r="8.7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'}
      <div style="min-width:0"><h1>${esc(title)}</h1><small>${esc(sub || (a ? `${ROLE_NAME[a.role]}${a.name && a.role !== 'owner' ? ` · ${a.name}` : ''}` : 'Saathi portal'))}</small></div>
      <div class="end">${a && a.role !== 'operator' ? `<button class="iconbtn" id="lo" type="button" aria-label="Log out" title="Log out">${ic('out')}</button>` : `<a class="iconbtn" href="/#/login" aria-label="Open the portal" title="Open the portal">${ic('lock')}</a>`}</div></div></header>
    <main class="portal${items ? '' : ' nonav'}"><div class="wrap">${body}</div></main>
    ${items ? `<nav class="nav" aria-label="Portal"><div class="wrap" style="grid-template-columns:repeat(${items.length},1fr)">${items.map(([href, icon, label]) => `<a href="${href}" ${nav === href ? 'aria-current="page"' : ''}>${ic(icon)}${label}</a>`).join('')}</div></nav>` : ''}`;
  document.getElementById('lo')?.addEventListener('click', logout);
}
const loading = nav => shell(nav, '<div class="card"><div class="spin" style="margin:20px auto"></div></div>', { title: 'Saathi portal' });
const stat = (label, value, small) => `<div class="stat"><span>${esc(label)}</span><b${small ? ' style="font-size:16px"' : ''}>${value}</b></div>`;
const chip = stage => `<span class="chip st-${esc(stage)}">${esc(LABEL[stage] || stage)}</span>`;
const fitems = rows => `<div class="formgrid">${rows.filter(([, v]) => v).map(([l, v]) => `<div class="fitem"><div><span>${esc(l)}</span><b>${esc(v)}</b></div></div>`).join('')}</div>`;
const history = h => `<ol class="timeline">${h.slice().reverse().map(x => `<li><time>${esc(when(x.at))}</time>${esc(x.what)}<small>${esc(x.by)}</small></li>`).join('')}</ol>`;
const pipe = (byStage, keys, filter) => `<div class="pipe">${keys.map(k => `<button type="button" class="s-${k}" data-f="${k}" aria-pressed="${filter === k}"><span>${esc(LABEL[k])}</span><b>${byStage[k] || 0}</b></button>`).join('')}</div>`;
const chips = (rows, cls = 'brand') => rows.length ? `<div class="row" style="margin-top:8px">${rows.map(r => `<span class="chip ${cls}">${esc(r.name)} · ${r.n}</span>`).join('')}</div>` : '<p class="lead small" style="margin-top:8px">Nothing yet.</p>';
const avatar = n => `<span class="av" aria-hidden="true">${esc((n || '?').trim()[0]?.toUpperCase())}</span>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---------- bank officer ---------- */
let bFilter = null, bQuery = '';
const BANK_KEYS = ['applied', 'review', 'sanctioned', 'disbursed', 'not_approved'];
async function bankList() {
  loading('#/');
  await live(() => api('bank-view'), drawBankList);
}
function drawBankList(d) {
  const a = me.actor, t = d.totals;
  document.title = `${a.org} · Saathi portal`;
  shell('#/', `
    <section class="hero">
      <span class="eyebrow">Bank officer</span>
      <h2>${esc(a.org)}</h2>
      <div class="sub">${esc([a.districts.join(', '), STATE_NAME[a.state]].filter(Boolean).join(' · '))}</div>
      <div class="stats">
        ${stat('Waiting for you', (t.byStage.applied || 0) + (t.byStage.review || 0))}
        ${stat('Sanctioned', inr(t.sanctioned))}
        ${stat('Paid out', inr(t.disbursed))}
        ${stat('Average days to decide', d.avgDaysToDecide ?? '—')}
      </div>
    </section>
    <section class="card">
      <h2>Where each application is</h2>
      <p class="lead small">Applications a village Saathi owner gave to ${esc(a.org)} in your area. Tap a stage to see only those.</p>
      ${pipe(t.byStage, BANK_KEYS, bFilter)}
    </section>
    <section class="card">
      <div class="secthead"><h2>Applications${bFilter ? ` · ${esc(LABEL[bFilter])}` : ''}</h2>${bFilter ? '<button class="linkbtn" id="clr" type="button">Show all</button>' : ''}</div>
      <div class="search"><label class="sr" for="q">Search by name, village or reference</label><input id="q" type="search" placeholder="Search name, village or reference" value="${esc(bQuery)}"></div>
      <ul class="alist" id="list"></ul>
    </section>
    <p class="foot">Each decision you record goes to the applicant on WhatsApp and to their village Saathi owner.</p>`, { title: a.org });
  const list = document.getElementById('list');
  const paint = () => {
    const q = bQuery.trim().toLowerCase();
    const rows = d.apps.filter(x => (!bFilter || x.stage === bFilter) && (!q || [x.name, x.village, x.ref, x.activity].join(' ').toLowerCase().includes(q)));
    list.innerHTML = rows.map(x => `<li><a href="#/a/${esc(x.id)}">${avatar(x.name)}
      <span class="who"><b>${esc(x.name)}</b><small>${esc([x.activity, x.village].filter(Boolean).join(' · '))}</small><small>${x.sample ? '<span class="tag">Sample</span>' : ''}${x.full ? '<span class="tag">Full file</span>' : ''}${esc(x.scheme || 'Scheme not chosen')}${x.ref ? ` · ${esc(x.ref)}` : ''}</small></span>
      <span class="end">${chip(x.stage)}<span class="amt">${x.amount ? inr(x.amount) : ''}</span>${x.waiting != null ? `<small class="muted">${x.waiting ? `${plural(x.waiting, 'day')} waiting` : 'Given today'}</small>` : ''}</span></a></li>`).join('')
      || `<li class="empty">${d.apps.length ? 'No application matches.' : `No applications have been given to ${esc(a.org)} in your area yet.`}</li>`;
  };
  paint();
  document.getElementById('q').addEventListener('input', e => { bQuery = e.target.value; paint(); });
  document.querySelectorAll('.pipe button').forEach(b => b.addEventListener('click', () => { bFilter = bFilter === b.dataset.f ? null : b.dataset.f; bankList(); }));
  document.getElementById('clr')?.addEventListener('click', () => { bFilter = null; bankList(); });
}

/** Interest, months and EMI: asked with the sanction, or with the payout if they are still missing. */
const termFields = (f, d) => `<div class="two">${f('rate', 'Interest a year (%)', 'text', d.rate ?? '', 'inputmode="decimal" placeholder="e.g. 11"')}${f('months', 'Number of monthly EMIs', 'text', d.months || '', 'inputmode="numeric" placeholder="e.g. 36"')}</div>
  ${f('emi', 'EMI (₹). Leave empty to work it out from the two above', 'text', d.emi || '', 'inputmode="numeric"')}`;
/** Repayment: the terms, what is paid and left, and the next payment to record. */
function loanCard(x) {
  const l = x.loan, d = x.stageData || {}, out = x.stage === 'disbursed', last = (x.paid || []).at(-1);
  if (!l && !out) return '';
  const f = (name, label, type, value, extra) => `<div class="field"><label for="l-${name}">${label}</label><input id="l-${name}" name="${name}" type="${type}" value="${esc(value)}" ${extra}></div>`;
  const terms = `<form id="lt" class="group">${termFields(f, d)}${out ? f('firstEmi', 'First EMI on. Leave empty for one month after the payout', 'date', d.firstEmi || '', '') : ''}<p class="err" id="lte" role="alert"></p><button class="btn ${l ? '' : 'primary'} block" type="submit">Save repayment details</button></form>`;
  return `<section class="card"><h2>${ic('note')}Repayment</h2>
      ${l ? fitems(loanRows(l, inr, day)) : '<p class="lead small">Not recorded yet. The applicant sees the EMI and what is left once you add it.</p>'}
      ${l && out && !l.done ? `<form id="lp" class="group"><h3>Record a payment</h3><div class="two">${f('amount', 'Amount received (₹)', 'text', Math.min(l.emi, l.left), 'inputmode="numeric" required')}${f('on', 'Received on', 'date', today(), `min="${esc(d.disbursedOn)}" max="${today()}" required`)}</div><p class="err" id="lpe" role="alert"></p><button class="btn primary block" type="submit">${ic('check')}Save payment</button></form>` : ''}
      ${last ? `<p class="small muted" style="margin-top:10px">Last recorded: ${esc(inr(last.amount))} on ${esc(day(last.on))}. <button class="linkbtn" type="button" id="lu">Remove it</button></p>` : ''}
      ${l ? `<details class="group"><summary class="linkbtn">Change the repayment details</summary>${terms}</details>` : terms}
    </section>`;
}
const BANK_NEXT = { applied: 'review', review: 'sanctioned', sanctioned: 'disbursed' };
const BANK_NEXT_TEXT = { review: 'tell the applicant the bank is checking it', sanctioned: 'record the sanction', disbursed: 'record the money paid out' };
function bankFields(stage, d = {}, amount) {
  const f = (name, label, type = 'text', value = '', extra = '') => `<div class="field"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" value="${esc(value)}" ${extra}></div>`;
  if (stage === 'sanctioned') return `<div class="two">${f('sanctioned', 'Amount sanctioned (₹)', 'text', d.sanctioned || amount || '', 'inputmode="numeric" required')}${f('sanctionedOn', 'Sanctioned on', 'date', d.sanctionedOn || today(), `max="${today()}"`)}</div>${termFields(f, d)}`;
  if (stage === 'disbursed') return `<div class="two">${f('disbursed', 'Amount paid out (₹)', 'text', d.disbursed || d.sanctioned || '', 'inputmode="numeric" required')}${f('disbursedOn', 'Paid out on', 'date', d.disbursedOn || today(), `max="${today()}"`)}</div>${d.emi ? '' : termFields(f, d)}${f('firstEmi', 'First EMI on. Leave empty for one month after the payout', 'date', d.firstEmi || '')}`;
  if (stage === 'not_approved') return `<div class="field"><label for="f-reason">Reason (the applicant reads this on WhatsApp)</label><textarea id="f-reason" name="reason" maxlength="200" required placeholder="e.g. Quotation missing. Please apply again with a shop quotation.">${esc(d.reason || '')}</textarea></div>`;
  return '';
}
/** The full file: only if the applicant allowed it and the village Saathi sent it to this bank. It opens in file.html. */
function fullCard(id, f) {
  if (!f) return '';
  if (f.gone) return `<section class="card"><h2>${ic('lock')}Full file</h2><div class="note warn">${ic('alert')}<span>The file is no longer kept (30 days), or the applicant stopped sharing it. Ask them for the original papers.</span></div></section>`;
  return `<section class="card">
      <h2>${ic('note')}Full file</h2>
      <p class="lead small">The applicant allowed your bank to open it. No QR or PIN needed.</p>
      ${fitems([['Documents', f.docs.join(', ') || 'None added'], ['Documents PDF', f.pdf ? 'Ready to view and download' : 'Not available. Ask for the originals'], ['Sent on', day(f.sentAt)], ['Open until', `${day(f.until)}, or when the loan is decided`]])}
      <div class="row" style="margin-top:14px"><a class="btn primary" href="/file.html#bank-${esc(id)}">${ic('note')}Open full file${f.pdf ? ' and PDF' : ''}</a></div>
      <p class="small muted" style="margin-top:10px">Not KYC: check the original papers. Each opening is recorded, and the applicant can see it.</p>
    </section>`;
}
async function bankApp(id) {
  loading('#/');
  await live(() => api('bank-app', { id }), r => drawBankApp(id, r.app));
}
function drawBankApp(id, x) {
  const d = x.stageData || {};
  const closed = x.stage === 'disbursed' || x.stage === 'not_approved';
  const steps = ['applied', 'review', 'sanctioned', 'disbursed'];
  const idx = x.stage === 'not_approved' ? steps.indexOf(d.sanctioned ? 'sanctioned' : 'review') : steps.indexOf(x.stage);
  const next = BANK_NEXT[x.stage];
  const others = BANK_KEYS.filter(k => k !== 'applied' && k !== x.stage && k !== next);
  const ph = x.applicant.phone;
  document.title = `${x.applicant.name} · ${me.actor.org}`;
  shell('#/', `
    <section class="hero">
      <span class="eyebrow">${esc(SOURCE[x.source] || SOURCE.hand)}${x.sample ? ' · Sample record' : ''}</span>
      <h2>${esc(x.applicant.name)}</h2>
      <div class="sub">${esc([x.applicant.activity, x.village?.name, x.village?.district].filter(Boolean).join(' · '))}</div>
      <div class="stats">
        ${stat('Scheme', esc(x.scheme?.name || 'Not chosen'), true)}
        ${stat('Amount asked', inr(x.amount))}
        ${stat('Stage', esc(LABEL[x.stage]), true)}
        ${stat('Given to the bank', esc(day(d.appliedOn)), true)}
      </div>
    </section>
    <section class="card">
      <ol class="track ${x.stage === 'not_approved' ? 'bad' : ''}" aria-label="Progress: ${esc(LABEL[x.stage])}">${steps.map((s, i) => `<li class="${i < idx || (i === idx && closed) ? 'on' : i === idx ? 'cur' : ''}"></li>`).join('')}</ol>
      <div class="tracklbl"><span>Given</span><span>Sanctioned</span><span>Paid out</span></div>
      ${x.stage === 'not_approved' ? `<div class="note bad">${ic('alert')}<span><b>Not approved:</b> ${esc(d.reason)}</span></div>` : ''}
      ${next ? `<form id="nf" class="group"><h3>Next step: ${esc(BANK_NEXT_TEXT[next])}</h3>${bankFields(next, d, x.amount)}<p class="err" id="ne" role="alert"></p>
        <button class="btn primary block" type="submit">${ic('check')}Move to ${esc(LABEL[next])}</button></form>`
        : `<div class="note ok">${ic('check')}<span>${x.stage === 'disbursed' ? `Paid out ${inr(d.disbursed)} on ${esc(day(d.disbursedOn))}.` : 'This application is closed.'}</span></div>`}
      ${others.length ? `<details class="group"><summary class="linkbtn">${closed ? 'Change the decision' : 'Not approved, or another stage'}</summary>
        <form id="of"><div class="field"><label for="os">Stage</label><select id="os" name="stage">${others.map(k => `<option value="${k}" ${k === 'not_approved' ? 'selected' : ''}>${esc(LABEL[k])}</option>`).join('')}</select></div>
        <div id="ofields">${bankFields(others.includes('not_approved') ? 'not_approved' : others[0], d, x.amount)}</div><p class="err" id="oe" role="alert"></p><button class="btn block" type="submit">Save stage</button></form>
      </details>` : ''}
      <div class="note">${ic('chat')}<span>Each step is sent to the applicant on WhatsApp, in their own language, if they wrote in the last 24 hours. If not, they get it as soon as they write again. The history says which.</span></div>
    </section>
    <section class="card">
      <h2>${ic('phone')}Applicant</h2>
      ${ph ? `<div class="row" style="margin-top:10px"><a class="btn sm" href="tel:+91${esc(ph)}">${ic('phone')}Call ${esc(ph)}</a></div>` : ''}
      ${fitems([['Loan purpose', x.purpose], ['Bank and branch', [d.bank, d.branch].filter(Boolean).join(', ')], ['Reference number', d.ref], ['Given to the bank', d.appliedOn && day(d.appliedOn)],
        ['Sanctioned', d.sanctioned && `${inr(d.sanctioned)} on ${day(d.sanctionedOn)}`], ['Paid out', d.disbursed && `${inr(d.disbursed)} on ${day(d.disbursedOn)}`],
        ['Documents', x.docs ? `${x.docs} read and checked on the applicant's phone` : 'Ask for the originals'], ['Saathi QR', x.source !== 'hand' && !x.full?.docs ? 'The applicant shows it at the branch and opens it with their PIN' : null]])}
    </section>
    ${loanCard(x)}
    ${fullCard(id, x.full)}
    <section class="card">
      <h2>${ic('note')}Ask for a paper</h2>
      <form id="tf" class="group"><div class="field"><label for="f-note">What the bank needs</label><textarea id="f-note" name="note" maxlength="300" placeholder="e.g. Please bring the last 6 months' bank statement"></textarea></div>
      <p class="err" id="te" role="alert"></p><button class="btn sm" type="submit">${ic('chat')}Send to the applicant</button></form>
      ${(x.asks || []).slice().reverse().map(k => `<div class="note ${k.done ? 'ok' : ''}">${ic(k.done ? 'check' : 'chat')}<span><b>${esc(k.text)}</b><br>${k.done ? `Village Saathi, ${esc(when(k.done.at))}: ${esc(k.done.reply)}` : `${k.told?.ok ? 'The applicant got it on WhatsApp.' : k.told ? `${esc(k.told.what)}.` : 'Their village Saathi can see it.'} Waiting for the village Saathi's answer.`}</span></div>`).join('')}
    </section>
    <section class="card"><h2>History</h2>${history(x.history)}</section>`, { back: '#/', title: x.applicant.name, sub: `${me.actor.org} · ${x.village?.name || ''}` });

  const vals = form => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()]));
  const send = async (form, err, action, data) => {
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true; err.textContent = ''; form.classList.add('dirty');   // no redraw while it is being saved
    try {
      const r = await api(action, { id, ...data });
      const what = r.app.history.at(-1)?.what || '';   // say only what really happened
      toast(what === 'Update sent to the applicant on WhatsApp' ? 'Saved. The applicant got it on WhatsApp.' : /^Not sent on WhatsApp/.test(what) ? `Saved. ${what}.` : 'Saved. No message was sent. Their village Saathi can see it.');
      await bankApp(id);
    } catch (e) { btn.disabled = false; if (e.status === 401) return location.replace('/#/login'); err.textContent = e.message; }
  };
  const nf = document.getElementById('nf');
  nf?.addEventListener('submit', e => { e.preventDefault(); send(nf, document.getElementById('ne'), 'bank-stage', { stage: next, ...vals(nf) }); });
  const of = document.getElementById('of'), os = document.getElementById('os');
  os?.addEventListener('change', () => { document.getElementById('ofields').innerHTML = bankFields(os.value, d, x.amount); });
  of?.addEventListener('submit', e => { e.preventDefault(); send(of, document.getElementById('oe'), 'bank-stage', vals(of)); });
  const lt = document.getElementById('lt'), lp = document.getElementById('lp'), lu = document.getElementById('lu');
  lt?.addEventListener('submit', e => { e.preventDefault(); send(lt, document.getElementById('lte'), 'loan-terms', vals(lt)); });
  lp?.addEventListener('submit', e => { e.preventDefault(); send(lp, document.getElementById('lpe'), 'loan-paid', { ...vals(lp), seen: (x.paid || []).length }); });
  lu?.addEventListener('click', async () => {
    if (!confirm('Remove the last payment? The applicant is told.')) return;
    lu.disabled = true; try { await api('loan-undo', { id, pay: x.paid.at(-1).id }); toast('Payment removed'); await bankApp(id); } catch (e) { lu.disabled = false; toast(e.message); }
  });
  const tf = document.getElementById('tf');
  tf.addEventListener('submit', e => { e.preventDefault(); if (!tf.note.value.trim()) return; send(tf, document.getElementById('te'), 'bank-note', { note: tf.note.value.trim() }); });
}

/* ---------- government officer ---------- */
const gFilter = { district: '', scheme: '' };
let gStage = null;
const areaName = a => gFilter.district || (a.districts.length ? a.districts.join(', ') : STATE_NAME[a.state]);
async function govtPage() {
  loading('#/');
  await live(() => api('govt-view', gFilter), drawGovtPage);
}
function drawGovtPage(d) {
  const a = me.actor, t = d.totals;
  document.title = `${STATE_NAME[a.state]} · Saathi portal`;
  const decided = (t.byStage.sanctioned || 0) + (t.byStage.disbursed || 0) + (t.byStage.not_approved || 0);
  shell('#/', `
    <section class="hero">
      <span class="eyebrow">Government officer · read-only</span>
      <h2>${esc(areaName(a))}</h2>
      <div class="sub">${esc([a.org, gFilter.scheme || (a.schemes.length ? 'Your schemes' : 'All schemes')].join(' · '))}</div>
      <div class="stats">
        ${stat('Applications', t.total)}
        ${stat(`Approved of ${decided} decided`, d.approvalRate == null ? '—' : `${d.approvalRate}%`)}
        ${stat('Sanctioned', inr(t.sanctioned))}
        ${stat('Paid out', inr(t.disbursed))}
      </div>
    </section>
    <section class="card">
      <h2>Show</h2>
      <div class="two" style="margin-top:10px">
        <div class="field"><label for="gd">District</label><select id="gd"><option value="">All districts</option>${d.districts.map(x => `<option ${x === gFilter.district ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
        <div class="field"><label for="gs">Scheme</label><select id="gs"><option value="">All schemes</option>${[...new Set(d.byScheme.map(s => s.name))].map(x => `<option ${x === gFilter.scheme ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
      </div>
    </section>
    <section class="card">
      <h2>Where each application is</h2>
      <p class="lead small">Tap a stage to see only those. Average days from the bank getting an application to its decision: <b>${d.avgDaysToDecide ?? '—'}</b>.</p>
      ${pipe(t.byStage, STAGES.map(s => s[0]), gStage)}
      <h3>By scheme</h3>${chips(d.byScheme.map(r => ({ name: r.name, n: r.total })))}
      <h3>How applications arrive</h3>${chips(d.bySource.map(r => ({ name: r.name, n: r.total })), 'accent')}
      <p class="lead small" style="margin-top:8px">WhatsApp and Saathi QR applications come with documents already read and checked on the applicant's phone.</p>
      ${d.reasons.length ? `<h3>Why banks said no</h3>${chips(d.reasons.map(r => ({ name: r.reason, n: r.n })), 'bad')}` : ''}
    </section>
    <section class="card">
      <h2>By district</h2>
      <p class="lead small">Tap a district to see only it.</p>
      <ul class="alist">${d.byDistrict.map(r => `<li><a href="#/" data-d="${esc(r.name)}">${avatar(r.name)}<span class="who"><b>${esc(r.name)}</b><small>${plural(r.total, 'application')} · ${r.open} open</small></span>
        <span class="end"><span class="amt">${inr(r.amountSanctioned)}</span><small class="muted">sanctioned</small></span></a></li>`).join('') || '<li class="empty">No applications yet.</li>'}</ul>
    </section>
    <section class="card">
      <div class="secthead"><h2>Applications${gStage ? ` · ${esc(LABEL[gStage])}` : ''}</h2>${gStage ? '<button class="linkbtn" id="clr" type="button">Show all</button>' : ''}</div>
      <p class="lead small">Names are shortened and phone numbers are not shown.</p>
      <ul class="alist">${d.apps.filter(x => !gStage || x.stage === gStage).map(x => `<li><div class="arow">${avatar(x.name)}
        <span class="who"><b>${esc(x.name)}</b><small>${esc([x.activity, x.village, x.bank].filter(Boolean).join(' · '))}</small><small>${x.sample ? '<span class="tag">Sample</span>' : ''}${esc(x.scheme || 'Scheme not chosen')}</small></span>
        <span class="end">${chip(x.stage)}<span class="amt">${x.amount ? inr(x.amount) : ''}</span></span></div></li>`).join('') || '<li class="empty">No application matches.</li>'}</ul>
    </section>
    <p class="foot">Saathi prepares and tracks applications. The bank or scheme office decides.</p>`, { title: STATE_NAME[a.state] });
  document.getElementById('gd').addEventListener('change', e => { gFilter.district = e.target.value; govtPage(); });
  document.getElementById('gs').addEventListener('change', e => { gFilter.scheme = e.target.value; govtPage(); });
  document.querySelectorAll('.pipe button').forEach(b => b.addEventListener('click', () => { gStage = gStage === b.dataset.f ? null : b.dataset.f; govtPage(); }));
  document.getElementById('clr')?.addEventListener('click', () => { gStage = null; govtPage(); });
  document.querySelectorAll('[data-d]').forEach(l => l.addEventListener('click', e => { e.preventDefault(); gFilter.district = l.dataset.d; window.scrollTo(0, 0); govtPage(); }));
}
async function govtNetwork() {
  loading('#/network');
  await live(() => api('govt-view', gFilter), drawGovtNetwork);
}
function drawGovtNetwork(d) {
  const a = me.actor;
  document.title = `Villages · ${STATE_NAME[a.state]}`;
  shell('#/network', `
    <section class="hero">
      <span class="eyebrow">Authorised Service Network</span>
      <h2>Village Saathi owners</h2>
      <div class="sub">${esc(areaName(a))}</div>
      <div class="stats">
        ${stat('Villages', d.network.length)}
        ${stat('With a Saathi owner', d.network.filter(n => n.operators.length).length)}
        ${stat('Applications', d.totals.total)}
        ${stat('From WhatsApp', d.bySource.find(s => s.name === SOURCE.whatsapp)?.total || 0)}
      </div>
    </section>
    <section class="card">
      <h2>Villages</h2>
      <p class="lead small">Each village has a code. A business owner sends <b>village</b> and the code to Saathi on WhatsApp, and their application joins that village's list.</p>
      <ul class="alist">${d.network.map(n => `<li><div class="arow">${avatar(n.village)}
        <span class="who"><b>${esc(n.village)}</b><small>${esc(n.district)} · ${esc(n.operators.join(', ') || 'No Saathi owner yet')}</small></span>
        <span class="end">${n.code ? `<span class="chip brand mono">${esc(n.code)}</span>` : ''}<span class="amt">${plural(d.byVillage.find(v => v.name === n.village)?.total || 0, 'application')}</span></span></div></li>`).join('') || '<li class="empty">No villages yet.</li>'}</ul>
    </section>
    <p class="foot">Village Saathi owners are added by the Saathi team.</p>`, { title: 'Villages' });
}

/* ---------- business owner ---------- */
const OWNER_STEPS = ['docs_ready', 'applied', 'review', 'sanctioned', 'disbursed'];
async function ownerPage() {
  loading('#/');
  await live(() => api('owner-view'), drawOwnerPage);
}
function drawOwnerPage(d) {
  document.title = 'My loan · Saathi portal';
  const open = d.apps.filter(x => !['disbursed', 'not_approved'].includes(x.stage)).length;
  const track = x => {
    const s = x.stageData || {}, closed = x.stage === 'disbursed' || x.stage === 'not_approved';
    const i = x.stage === 'not_approved' ? OWNER_STEPS.indexOf(s.sanctioned ? 'sanctioned' : s.bank ? 'review' : 'docs_ready') : OWNER_STEPS.indexOf(x.stage);
    return `<ol class="track ${x.stage === 'not_approved' ? 'bad' : ''}" aria-label="Progress: ${esc(LABEL[x.stage])}">${OWNER_STEPS.map((_, n) => `<li class="${n < i || (n === i && closed) ? 'on' : n === i ? 'cur' : ''}"></li>`).join('')}</ol><div class="tracklbl"><span>Documents</span><span>Bank</span><span>Money</span></div>`;
  };
  shell('#/', `
    <section class="hero">
      <span class="eyebrow">Business owner</span>
      <h2>My loan</h2>
      <div class="sub">${esc(me.actor.phone)} · the same updates come to you on WhatsApp</div>
      <div class="stats">
        ${stat('Applications', d.apps.length)}
        ${stat('Still open', open)}
        ${stat('Sanctioned', inr(d.apps.reduce((n, x) => n + (+x.stageData?.sanctioned || 0), 0)))}
        ${stat('Paid out', inr(d.apps.reduce((n, x) => n + (+x.stageData?.disbursed || 0), 0)))}
      </div>
    </section>
    ${d.apps.map(x => { const s = x.stageData || {}; return `<section class="card">
      <div class="secthead"><h2>${esc(x.scheme || 'Loan')}</h2>${chip(x.stage)}</div>
      ${track(x)}
      ${x.stage === 'not_approved' ? `<div class="note bad">${ic('alert')}<span><b>The bank said no:</b> ${esc(s.reason)}</span></div>` : ''}
      ${fitems([['Loan asked', x.amount && inr(x.amount)], ['Loan purpose', x.purpose], ['Bank', [s.bank, s.branch].filter(Boolean).join(', ')], ['Reference number', s.ref],
        ['Sanctioned', s.sanctioned && `${inr(s.sanctioned)}${s.sanctionedOn ? ` on ${day(s.sanctionedOn)}` : ''}`], ['Paid out', s.disbursed && `${inr(s.disbursed)} on ${day(s.disbursedOn)}`], ...(x.loan ? loanRows(x.loan, inr, day) : []),
        ['Village', x.village && `${x.village.name}, ${x.village.district}`], ['Your village Saathi owner', x.helper?.name]])}
      ${x.helper?.phone ? `<div class="row" style="margin-top:12px"><a class="btn sm" href="tel:+91${esc(x.helper.phone)}">${ic('phone')}Call ${esc(x.helper.name)}</a><a class="btn sm" href="https://wa.me/91${esc(x.helper.phone)}" target="_blank" rel="noopener">${ic('chat')}WhatsApp</a></div>` : ''}
      <details class="group"><summary class="linkbtn">Every step</summary>${history(x.history)}</details>
      <button class="btn sm" type="button" data-del="${esc(x.id)}" style="margin-top:6px;color:var(--bad);border-color:var(--bad)">${ic('trash')}Delete this record</button>
      <div class="note bad" id="c-${esc(x.id)}" hidden><span style="flex:1">Delete this record from your village Saathi owner's list? Your bank application itself does not change. This cannot be undone.
        <span class="row" style="margin-top:10px"><button class="btn sm" type="button" data-yes="${esc(x.id)}" style="color:var(--bad);border-color:var(--bad)">Yes, delete</button><button class="btn sm" type="button" data-no="${esc(x.id)}">Keep it</button></span></span></div>
    </section>`; }).join('') || `<section class="card"><p class="empty">No village Saathi owner is tracking your application yet.<br>Show them your Saathi QR, or send <b>village</b> and their village code to Saathi on WhatsApp.</p></section>`}
    <section class="card">
      <h2>${ic('qr')}My Saathi QR</h2>
      ${d.files.length ? fitems(d.files.map(f => [[f.name || 'Your file', f.scheme].filter(Boolean).join(' · '), `Valid till ${day(f.until)}${f.opened ? ` · opened ${f.opened} time${f.opened > 1 ? 's' : ''} with your PIN` : ''}`])) : '<p class="lead small" style="margin-top:8px">No live QR. Send <b>qr</b> to Saathi on WhatsApp.</p>'}
      <div class="note">${ic('chat')}<span>On WhatsApp, send <b>status</b> to see where your loan is, <b>stop</b> to stop sharing your QR, or <b>delete</b> to delete everything.</span></div>
    </section>`, { title: 'My loan' });
  document.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => { document.getElementById('c-' + b.dataset.del).hidden = false; b.hidden = true; }));
  document.querySelectorAll('[data-no]').forEach(b => b.addEventListener('click', () => { document.getElementById('c-' + b.dataset.no).hidden = true; document.querySelector(`[data-del="${b.dataset.no}"]`).hidden = false; }));
  document.querySelectorAll('[data-yes]').forEach(b => b.addEventListener('click', async () => {
    b.disabled = true;
    try { await api('owner-delete', { id: b.dataset.yes }); toast('Record deleted'); ownerPage(); } catch (e) { b.disabled = false; toast(e.message); }
  }));
}

/* ---------- how WhatsApp and the portal connect ---------- */
async function pipelinePage() {
  loading('#/pipeline');
  if (!me?.actor) return drawPipeline();
  try { await live(() => api('pipeline'), drawPipeline); } catch { drawPipeline(); }
}
function drawPipeline({ counts: c = null, role = null } = {}) {
  const n = (v, label, cls = 'brand') => (c ? `<span class="chip ${cls}">${v} ${esc(label)}</span>` : '');
  const code = s => `<span class="mono small">${s}</span>`;
  const step = (num, icon, title, text, counts = '') => `<section class="card"><h2>${ic(icon)}${num}. ${title}</h2><p class="lead small" style="margin-top:6px">${text}</p>${counts ? `<div class="row" style="margin-top:10px">${counts}</div>` : ''}</section>`;
  document.title = 'How WhatsApp and the portal connect · Saathi';
  shell('#/pipeline', `
    <section class="hero">
      <span class="eyebrow">How it connects</span>
      <h2>From a WhatsApp "hi" to money paid out</h2>
      <div class="sub">The business owner talks on WhatsApp. The village Saathi owner, the bank and the government work in this portal. Everyone reads and writes the same application.</div>
      ${c ? `<div class="stats">${stat('Applications', c.total)}${stat('Still open', c.open)}${stat('From WhatsApp', c.fromWhatsApp)}${stat('WhatsApp updates sent', c.updatesSent)}</div>` : ''}
    </section>
    ${c ? `<div class="note">${ic('check')}<span>Numbers are live, for what your ${esc(ROLE_NAME[role].toLowerCase())} login can see.</span></div>` : ''}
    ${step(1, 'chat', 'The owner says hi on WhatsApp', `Saathi asks a few questions in Kannada, Hindi, English or Telugu, then picks the schemes and a safe loan amount with fixed rules. The chat is kept under a coded key, never the phone number. ${code('server/bot/bot.js')}`)}
    ${step(2, 'lock', 'Documents are read on the owner\'s phone', `The photo is read and the ID number is covered on the phone. The photo is never stored; only the checked details join the file. ${code('docs.html')}`)}
    ${step(3, 'qr', 'Saathi QR and PIN', `The file is kept for 30 days. The QR opens it only with the owner's 4-digit PIN. ${code('server/qr/files.js')}`)}
    <section class="card"><h2>${ic('home')}4. The application joins the village list</h2>
      <div class="schemecard"><h3>${ic('chat')}Village code on WhatsApp</h3><p>The owner sends <b>village KOD123</b> to Saathi. Their file is copied into that village's list. ${code('joinFromWhatsApp')}</p></div>
      <div class="schemecard"><h3>${ic('qr')}QR and PIN at the village</h3><p>The village Saathi owner scans the QR, the owner says the PIN, and <b>Track in my village</b> copies it.</p></div>
      <div class="schemecard"><h3>${ic('note')}By hand</h3><p>For someone without WhatsApp, the village Saathi owner types the details.</p></div>
      ${c ? `<div class="row" style="margin-top:12px">${n(c.fromWhatsApp, 'by village code')}${n(c.fromQr, 'by QR')}${n(c.byHand, 'by hand')}</div>` : ''}
    </section>
    ${step(5, 'bank', 'The village Saathi owner gives it to the bank', 'If the owner allowed it in the chat, <b>Send to bank</b> gives the bank the full file and the documents PDF. If not, the village Saathi records where they applied, and the bank opens the file with the QR and PIN.', n(c?.atBank, 'with a bank now'))}
    ${step(6, 'check', 'The bank officer records the decision', 'The bank officer sees only applications given to their bank in their area, and the full file only if the owner allowed it. Checking, sanctioned, paid out, not approved with the reason, or "ask for a paper": each one goes to the owner on WhatsApp and shows in the village list.', c ? n(c.sanctioned, 'sanctioned', 'ok') + n(c.disbursed, 'paid out', 'ok') + n(c.notApproved, 'not approved', 'bad') : '')}
    ${step(7, 'map', 'The government officer sees the whole picture', 'Totals by district, village, scheme and how applications arrive, the approval rate, days to decide, and the banks\' reasons for no. Read-only: names are shortened and phone numbers are not shown.')}
    <div class="note ok">${ic('chat')}<span><b>Back to WhatsApp at every step.</b> Steps 5 and 6 send the owner a message. The owner can send <b>status</b> anytime and the bot reads the same record. They can also log in to this portal with their WhatsApp number and QR PIN.</span></div>
    <div class="note warn">${ic('alert')}<span><b>WhatsApp's 24-hour rule.</b> Saathi can send a free-form update only within 24 hours of the owner's last message. Later updates need a message template approved by Meta, which is not set up yet. Until then the owner sees them when they next write to Saathi or log in here.</span></div>
    <p class="foot">${me?.actor ? 'Saathi prepares and tracks applications. The bank or scheme office decides.' : '<a href="/#/login">Log in to the Saathi portal</a>'}</p>`, { title: 'How it connects', back: me?.actor?.role === 'operator' ? '/' : null });
}

start();
