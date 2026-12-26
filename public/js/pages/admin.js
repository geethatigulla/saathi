// Saathi team admin: check the schemes (admin-schemes.js), add villages, create Saathi owner logins and assign villages to them,
// and create bank officer and government officer logins.
// Needs the ADMIN_KEY set on the server. The key is kept only in this tab (sessionStorage) and sent as a header.
import { schemesPage } from './admin-schemes.js';
import { businessCard } from './admin-business.js';
import { DISTRICTS, knownDistrict } from '../shared/districts.js';
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STATE_NAME = { KA: 'Karnataka', AP: 'Andhra Pradesh', TG: 'Telangana' };
let key = sessionStorage.getItem('saathi_admin') || '';

async function api(action, data = {}) {
  const r = await fetch('/api/portal', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-key': key }, body: JSON.stringify({ action, ...data }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong.'); e.status = r.status; throw e; }
  return j;
}
function toast(t) { const el = document.getElementById('toast'); el.textContent = t; el.hidden = false; setTimeout(() => { el.hidden = true; }, 3000); }

function keyPage(err = '') {
  app.innerHTML = `<section class="card"><h2>Admin key</h2><p class="lead small">The ADMIN_KEY set on the server. It stays in this tab only.</p>
    <form id="kf" class="fields"><div class="field"><label for="k">Admin key</label><input id="k" type="password" autocomplete="off" required></div>
    <p class="err" role="alert">${esc(err)}</p><button class="btn primary" type="submit">Open</button></form></section>`;
  document.getElementById('kf').addEventListener('submit', e => { e.preventDefault(); key = document.getElementById('k').value; sessionStorage.setItem('saathi_admin', key); page(); });
}

/* two pages: #/schemes, and villages and logins */
let due = null; const late = {};   // overdue schemes and business rules, counted together on the tab
const onDue = (what, n) => { late[what] = n; due = (late.schemes || 0) + (late.business || 0); const c = document.getElementById('due'); if (c) { c.textContent = n; c.hidden = !n; } };
function frame(on) {
  app.innerHTML = `<nav class="tabs" aria-label="Admin">${[['', 'Villages and logins'], ['schemes', 'Schemes']].map(([k, l]) => `<a class="tab" href="#/${k}" ${on === k ? 'aria-current="page"' : ''}>${l}${k ? `<span class="count" id="due" title="Overdue" ${due ? '' : 'hidden'}>${due || ''}</span>` : ''}</a>`).join('')}</nav><div id="page"><div class="spin"></div></div>`;
  return document.getElementById('page');
}
function page() {
  const refused = e => { if (e.status === 401 || e.status === 503) { sessionStorage.removeItem('saathi_admin'); keyPage(e.message); } else toast(e.message); };
  if (location.hash === '#/schemes') {
    const box = frame('schemes'); box.innerHTML = '<div><div class="spin"></div></div><div></div>';
    return Promise.all([schemesPage(box.children[0], { api, esc, toast, onDue: n => onDue('schemes', n) }), businessCard(box.children[1], { api, esc, toast, onDue: n => onDue('business', n) })]).catch(refused);
  }
  if (due === null) {
    const overdue = list => list.filter(s => ['overdue', 'stale'].includes(s.due)).length;
    api('admin-schemes').then(d => onDue('schemes', overdue(d.schemes))).catch(() => {}); api('admin-business').then(d => onDue('business', overdue(d.topics))).catch(() => {});
  }
  return load();
}
window.addEventListener('hashchange', () => { if (key) page(); });

async function load() {
  let d;
  try { d = await api('admin-list'); } catch (e) { sessionStorage.removeItem('saathi_admin'); return keyPage(e.message); }
  const vname = id => d.villages.find(v => v.id === id)?.name || id;
  const vchecks = (sel = []) => d.villages.length ? d.villages.map(v => `<label class="check"><input type="checkbox" name="v" value="${esc(v.id)}" ${sel.includes(v.id) ? 'checked' : ''}>${esc(v.name)} <span class="muted small">(${esc(v.district)}, ${esc(v.state)})</span></label>`).join('') : '<p class="muted small">Add a village first.</p>';
  if (location.hash === '#/schemes') return;   // they moved on while it loaded
  const dopts = state => `<option value="">Choose</option>${DISTRICTS[state].map(x => `<option>${esc(x)}</option>`).join('')}`;
  // An officer covers the whole state or the ticked districts. One of the two must be chosen, so that nobody is given a whole state by accident.
  const dchecks = (state, sel = [], whole = !sel.length) => `<label class="check"><input type="checkbox" id="fall" ${whole ? 'checked' : ''}>Whole state</label>${DISTRICTS[state].map(x => `<label class="check"><input type="checkbox" name="d" value="${esc(x)}" ${sel.includes(x) ? 'checked' : ''}>${esc(x)}</label>`).join('')}`;
  const unknown = (state, list) => list.filter(x => !knownDistrict(state, x));
  const flag = (state, list, then) => { const u = unknown(state, list); return u.length ? `<div class="err">${esc(u.join(', '))}: not a district of ${esc(STATE_NAME[state] || state)}. ${then}</div>` : ''; };
  frame('').innerHTML = `
  <section class="card"><h2>Villages (${d.villages.length})</h2>
    <ul class="doclist">${d.villages.map(v => `<li><div style="flex:1"><b>${esc(v.name)}</b><div class="small muted">${esc([v.block, v.district, STATE_NAME[v.state]].filter(Boolean).join(' · '))}${v.lgd ? ` · LGD ${esc(v.lgd)}` : ''}</div>${flag(v.state, [v.district], 'Only banks that cover the whole state are offered here.')}</div></li>`).join('') || '<li class="muted">None yet.</li>'}</ul>
    <h3>Add a village</h3>
    <p class="small muted">Use the village's name and code from the government's Local Government Directory (lgdirectory.gov.in).</p>
    <form id="vf" class="fields">
      <div class="two"><div class="field"><label for="vs">State</label><select id="vs" name="state"><option value="KA">Karnataka</option><option value="AP">Andhra Pradesh</option><option value="TG">Telangana</option></select></div>
      <div class="field"><label for="vd">District</label><select id="vd" name="district" required>${dopts('KA')}</select></div></div>
      <div class="two"><div class="field"><label for="vb">Taluk / mandal</label><input id="vb" name="block"></div>
      <div class="field"><label for="vn">Village</label><input id="vn" name="name" required></div></div>
      <div class="two"><div class="field"><label for="va">Area</label><select id="va" name="area"><option value="rural">Village (rural)</option><option value="urban">Town or city (urban)</option></select></div>
      <div class="field"><label for="vl">LGD village code</label><input id="vl" name="lgd" inputmode="numeric"></div></div>
      <p class="err" id="ve" role="alert"></p><button class="btn primary" type="submit">Add village</button>
    </form></section>
  <section class="card"><h2>Saathi owners (${d.operators.length})</h2>
    <ul class="doclist">${d.operators.map(o => `<li><div style="flex:1"><b>${esc(o.name)}</b> <span class="muted small">${esc(o.phone)}</span><div class="small muted">${o.villages.length ? esc(o.villages.map(vname).join(', ')) : 'No village assigned'}</div></div><button class="btn sm" type="button" data-edit="${esc(o.phone)}">Edit</button><button class="btn sm" type="button" data-del="${esc(o.phone)}" data-role="operator" aria-label="Remove ${esc(o.name)}">Remove</button></li>`).join('') || '<li class="muted">None yet.</li>'}</ul>
    <h3 id="oh">Create a Saathi owner</h3>
    <form id="of" class="fields">
      <div class="two"><div class="field"><label for="op">Mobile number (their login)</label><input id="op" name="phone" inputmode="tel" required></div>
      <div class="field"><label for="on">Name</label><input id="on" name="name"></div></div>
      <div class="field"><label for="ow">Password</label><input id="ow" name="password" type="text" autocomplete="off" minlength="8"><div class="hint">At least 8 characters. Give it to them in person. Leave empty when editing to keep the old one; a new one resets their lock.</div></div>
      <fieldset style="border:0;padding:0;margin:0"><legend class="small muted" style="font-weight:650;margin-bottom:6px">Villages</legend><div class="fields" id="ovs">${vchecks()}</div></fieldset>
      <p class="err" id="oe" role="alert"></p><button class="btn primary" type="submit">Save Saathi owner</button>
    </form></section>
  <section class="card"><h2>Bank and government officers (${d.officials.length})</h2>
    <ul class="doclist">${d.officials.map(o => `<li><div style="flex:1"><b>${esc(o.name)}</b> <span class="muted small">${esc(o.phone)}</span><div class="small muted">${o.role === 'bank' ? 'Bank officer' : 'Government officer'} · ${esc(o.org)} · ${esc(o.districts.length ? o.districts.join(', ') + ', ' : '')}${esc(STATE_NAME[o.state] || o.state)}</div>${flag(o.state, o.districts, 'Press Edit and tick the right one.')}</div><button class="btn sm" type="button" data-off="${esc(o.phone)}">Edit</button><button class="btn sm" type="button" data-del="${esc(o.phone)}" data-role="${esc(o.role)}" aria-label="Remove ${esc(o.name)}">Remove</button></li>`).join('') || '<li class="muted">None yet.</li>'}</ul>
    <h3 id="fh">Create an officer login</h3>
    <form id="ff" class="fields">
      <div class="two"><div class="field"><label for="fr">Kind</label><select id="fr" name="role"><option value="bank">Bank officer</option><option value="govt">Government officer</option></select></div>
      <div class="field"><label for="fp">Mobile number (their login)</label><input id="fp" name="phone" inputmode="tel" required></div></div>
      <div class="two"><div class="field"><label for="fn">Name</label><input id="fn" name="name"></div>
      <div class="field"><label for="fo">Bank or department</label><input id="fo" name="org" placeholder="e.g. Canara Bank"><div class="hint">For a bank, write the name as Saathi owners write it on applications.</div></div></div>
      <div class="two"><div class="field"><label for="fs">State</label><select id="fs" name="state"><option value="KA">Karnataka</option><option value="AP">Andhra Pradesh</option><option value="TG">Telangana</option></select></div></div>
      <fieldset style="border:0;padding:0;margin:0;min-width:0"><legend class="small muted" style="font-weight:650;margin-bottom:6px">Districts</legend><div id="fds" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px 14px">${dchecks('KA')}</div></fieldset>
      <div class="field"><label for="fw">Password</label><input id="fw" name="password" type="text" autocomplete="off" minlength="8"><div class="hint">At least 8 characters. Leave empty when editing to keep the old one.</div></div>
      <p class="err" id="fe" role="alert"></p><button class="btn primary" type="submit">Save officer</button>
    </form></section>`;
  document.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
    const { del: phone, role } = b.dataset, o = [...d.operators, ...d.officials].find(x => x.phone === phone && (x.role || 'operator') === role);
    if (!confirm(`Remove the login of ${o.name} (${phone})? They are logged out at once. Applications stay.`)) return;
    try { await api('admin-remove', { role, phone }); toast('Login removed'); load(); } catch (x) { toast(x.message); }
  }));
  const ff = document.getElementById('ff');
  const fds = document.getElementById('fds'), ticked = () => [...fds.querySelectorAll('input[name=d]:checked')];
  fds.addEventListener('change', e => {
    if (e.target.id !== 'fall') { if (e.target.checked) document.getElementById('fall').checked = false; }
    else if (e.target.checked) ticked().forEach(i => { i.checked = false; });
  });
  ff.state.addEventListener('change', () => { fds.innerHTML = dchecks(ff.state.value, [], document.getElementById('fall').checked); });
  ff.addEventListener('submit', async e => {
    e.preventDefault();
    const data = { ...Object.fromEntries(new FormData(ff)), districts: ticked().map(i => i.value) }; delete data.d;
    if (!data.districts.length && !document.getElementById('fall').checked) { document.getElementById('fe').textContent = 'Tick the districts, or Whole state.'; return; }
    if (!data.password) delete data.password;
    try { await api('admin-official', data); toast('Officer saved'); load(); } catch (x) { document.getElementById('fe').textContent = x.message; }
  });
  document.querySelectorAll('[data-off]').forEach(b => b.addEventListener('click', () => {
    const o = d.officials.find(x => x.phone === b.dataset.off);
    ff.role.value = o.role; ff.phone.value = o.phone; ff.name.value = o.name; ff.org.value = o.org; ff.state.value = o.state; fds.innerHTML = dchecks(o.state, o.districts, !o.districts.length); ff.password.value = '';
    document.getElementById('fh').textContent = `Edit ${o.name}`;
    ff.scrollIntoView({ behavior: 'smooth' });
  }));

  const vf = document.getElementById('vf');
  vf.state.addEventListener('change', () => { vf.district.innerHTML = dopts(vf.state.value); });
  vf.addEventListener('submit', async e => {
    e.preventDefault();
    try { await api('admin-village', Object.fromEntries(new FormData(vf))); toast('Village added'); load(); } catch (x) { document.getElementById('ve').textContent = x.message; }
  });
  const of = document.getElementById('of');
  of.addEventListener('submit', async e => {
    e.preventDefault();
    const villages = [...of.querySelectorAll('input[name=v]:checked')].map(i => i.value);
    const data = { phone: of.phone.value, name: of.name.value, villages };
    if (of.password.value) data.password = of.password.value;
    try { await api('admin-operator', data); toast('Saathi owner saved'); load(); } catch (x) { document.getElementById('oe').textContent = x.message; }
  });
  document.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => {
    const o = d.operators.find(x => x.phone === b.dataset.edit);
    of.phone.value = o.phone; of.name.value = o.name; of.password.value = '';
    document.getElementById('ovs').innerHTML = vchecks(o.villages);
    document.getElementById('oh').textContent = `Edit ${o.name}`;
    of.scrollIntoView({ behavior: 'smooth' });
  }));
}
key ? page() : keyPage();
