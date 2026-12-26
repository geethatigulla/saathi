// Saathi team admin, Schemes: the monthly check of every scheme against its official page, and the changes the team can make
// without a developer (server/core/schemes.js). Nothing is published before the person has seen what applicants will read.
const STATUS = { live: 'Open', paused: 'Paused', closed: 'Closed' }, WHERE = { KA: 'Karnataka', AP: 'Andhra Pradesh', TG: 'Telangana' };
const DUE = { ok: ['ok', 'Checked'], soon: ['', 'Due soon'], overdue: ['warn', 'Overdue'], stale: ['bad', 'Not checked'] }, ORDER = ['stale', 'overdue', 'soon', 'ok'];
const PHOTO = { aadhaar: 'Aadhaar', pan: 'PAN', passbook: 'Bank passbook', quotation: 'Quotation' }, LANG = [['en', 'English'], ['kn', 'Kannada'], ['hi', 'Hindi']];
const day = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const ago = n => (n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`);
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

export function schemesPage(box, { api, esc, toast, onDue }) {
  let d, open = null, mode = null, draft = null;   // the scheme that is open, 'edit' | 'preview' | 'rule', and what was typed
  const link = u => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(host(u))}</a>`;
  const show = s => { d = s; onDue(s.schemes.filter(x => ['overdue', 'stale'].includes(x.due)).length); };
  async function load() { show(await api('admin-schemes')); draw(); }
  /** Sends a change. If the list changed elsewhere, loads it again. */
  async function send(action, data, said, errBox) {
    box.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try { show(await api(action, { rev: d.rev, ...data })); mode = draft = null; toast(said); draw(); }
    catch (e) {
      box.querySelectorAll('button').forEach(b => { b.disabled = false; });
      if (e.status === 409) { toast(e.message); return load(); }
      if (errBox) errBox.textContent = e.message; else toast(e.message);
    }
  }

  const fact = (l, v) => `<div class="fitem"><div><span>${l}</span><b>${v}</b></div></div>`;
  function details(s) {
    return `<div class="formgrid one">${fact('Who can get it', esc(s.rules))}${fact('What Saathi says they get', esc(s.benefit))}${fact('Where to apply', esc(s.applyAt.en))}
        ${s.closesOn ? fact('Last date to apply', day(s.closesOn) + (s.dateClosed ? ' (passed)' : '')) : ''}${fact('Note', esc(s.note || 'None'))}
        ${fact('Documents', esc([...s.photos.map(p => PHOTO[p] || p), ...s.carry].join(', ') || 'Not in Saathi yet'))}${fact('Official pages', s.sources.map(link).join(', '))}</div>
      ${s.ruleChanged ? `<div class="note warn"><span><b>Rule has changed</b> (${day(s.ruleChanged.at)}): ${esc(s.ruleChanged.text)} ${link(s.ruleChanged.link)}<br><button class="linkbtn" type="button" data-do="rule-done">The code is updated: clear this</button></span></div>` : ''}
      ${s.due === 'stale' && s.status === 'live' ? '<div class="note bad"><span>The chat has stopped offering this scheme. Check it to offer it again.</span></div>' : s.due === 'overdue' && s.status === 'live' ? '<div class="note"><span>The chat now adds "Please confirm it is still open".</span></div>' : ''}
      <div class="row acts"><button class="btn primary sm" type="button" data-do="ok">Still correct</button><button class="btn sm" type="button" data-do="edit">Change</button><button class="btn sm" type="button" data-do="rule">Rule has changed</button></div>`;
  }
  const values = s => draft || { status: s.status, closesOn: s.dateClosed ? '' : s.closesOn || '', applyAt: s.applyAt, sources: s.sources.join('\n'), noteId: s.noteId };
  function editForm(s) {
    const v = values(s), opt = (id, text) => `<option value="${id}" ${v.noteId === id ? 'selected' : ''}>${esc(text)}</option>`;
    return `<form class="fields" data-form="edit" novalidate>
      <div class="two"><div class="field"><label for="s-st">Status</label><select id="s-st" name="status">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${v.status === k ? 'selected' : ''} ${k === 'live' && !s.canOpen ? 'disabled' : ''}>${l}</option>`).join('')}</select>${s.canOpen ? '' : '<div class="hint">It cannot be opened here: Saathi does not have its document list yet.</div>'}</div>
      <div class="field" id="s-dw"><label for="s-d">Last date to apply</label><input id="s-d" name="closesOn" type="date" min="${d.today}" value="${esc(v.closesOn)}"><div class="hint">Leave empty if there is none. The scheme closes by itself the day after.</div></div></div>
      ${LANG.map(([k, l]) => `<div class="field"><label for="s-a${k}">Where to apply, ${l}</label><input id="s-a${k}" name="at-${k}" lang="${k}" maxlength="200" value="${esc(v.applyAt[k])}"></div>`).join('')}
      <div class="field"><label for="s-n">Note to the applicant</label><select id="s-n" name="noteId">${opt('none', 'No note')}${s.codeNote ? opt('code', s.codeNote) : ''}${d.notes.filter(n => n.text !== s.codeNote).map(n => opt(n.id, n.text)).join('')}</select><div class="hint">These are ready in all three languages.</div></div>
      <div class="field"><label for="s-l">Official pages, one on each line</label><textarea id="s-l" name="sources" spellcheck="false">${esc(v.sources)}</textarea></div>
      <p class="err" role="alert"></p><div class="row acts"><button class="btn primary sm" type="submit">See what applicants will read</button><button class="btn sm" type="button" data-do="cancel">Cancel</button></div></form>`;
  }
  const rich = t => esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/_\(([^\n]+?)\)_/g, '<i>($1)</i>').replace(/\n/g, '<br>');
  function previewBox() {
    const p = draft.preview;
    return `<div><h3 id="s-pv" tabindex="-1">Not published yet</h3><ul class="small whatlist">${p.what.map(w => `<li>${esc(w)}</li>`).join('')}</ul>${p.warn ? `<div class="note warn"><span>${esc(p.warn)}</span></div>` : ''}
      ${LANG.map(([k, l]) => `<div class="group"><b>${l}</b>${p.shown[k].map(t => `<p class="bub" lang="${k}">${rich(t)}</p>`).join('')}</div>`).join('')}
      <p class="err" role="alert"></p><div class="row acts"><button class="btn accent sm" type="button" data-do="publish">Publish</button><button class="btn sm" type="button" data-do="edit">Keep editing</button><button class="btn sm" type="button" data-do="cancel">Cancel</button></div></div>`;
  }
  const ruleForm = s => `<form class="fields" data-form="rule" novalidate><p class="small muted" style="margin:0">Who can get it, amounts and documents are in the code. Write down what changed so it can be updated there.</p>
      <div class="field"><label for="s-rt">What has changed</label><textarea id="s-rt" name="text" maxlength="500"></textarea></div>
      <div class="field"><label for="s-rl">Link to the official page</label><input id="s-rl" name="link" type="url" placeholder="https://"></div>
      ${s.status === 'live' ? '<label class="check"><input type="checkbox" name="pause" checked><span>Pause this scheme until the code is updated</span></label>' : ''}
      <p class="err" role="alert"></p><div class="row acts"><button class="btn primary sm" type="submit">Save</button><button class="btn sm" type="button" data-do="cancel">Cancel</button></div></form>`;

  function draw() {
    const n = k => d.schemes.filter(s => s.due === k).length, late = n('overdue') + n('stale');
    const list = [...d.schemes].sort((a, b) => ORDER.indexOf(a.due) - ORDER.indexOf(b.due) || Object.keys(STATUS).indexOf(a.status) - Object.keys(STATUS).indexOf(b.status));
    box.innerHTML = `<section class="card"><h2>Schemes (${d.schemes.length})</h2>
      <p class="lead small">Once a month, open the official page of each scheme and compare. After 30 days the chat asks applicants to confirm it is still open; after 60 it stops offering the scheme.</p>
      <div class="row" style="margin-top:12px">${late ? `<span class="chip warn">${late} overdue</span>` : ''}${n('soon') ? `<span class="chip">${n('soon')} due soon</span>` : ''}${n('ok') ? `<span class="chip ok">${n('ok')} checked</span>` : ''}</div>
      ${list.map(s => { const [cls, due] = DUE[s.due], on = open === s.id; return `<article class="scheme sch" data-id="${s.id}"><button class="schhead" type="button" data-do="toggle" aria-expanded="${on}"><span><b>${esc(s.name)}</b><small>${s.level === 'central' ? 'Central' : WHERE[s.state]} · checked ${ago(s.age)}${s.closesOn && !s.dateClosed ? ` · last date ${day(s.closesOn)}` : ''}</small></span><span class="row">${s.ruleChanged ? '<span class="chip warn">Rule changed</span>' : ''}<span class="chip">${STATUS[s.status]}</span>${s.due === 'ok' ? '' : `<span class="chip ${cls}">${due}</span>`}</span></button>
        ${on ? `<div class="schbody">${mode === 'edit' ? editForm(s) : mode === 'preview' ? previewBox() : mode === 'rule' ? ruleForm(s) : details(s)}</div>` : ''}</article>`; }).join('')}</section>
    <section class="card"><h2>History</h2>${d.log.length ? `<ul class="doclist">${d.log.map(e => `<li><div style="flex:1;min-width:0"><b>${esc(e.name)}</b><div class="small muted">${new Date(e.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${e.undone ? ' · undone' : ''}</div><div class="small ${e.undone ? 'was' : ''}">${e.what.map(esc).join('<br>')}</div></div>${e.canUndo ? '<button class="btn sm" type="button" data-do="undo">Undo</button>' : ''}</li>`).join('')}</ul>` : '<p class="muted small">Checks and changes appear here.</p>'}</section>`;
    const st = box.querySelector('#s-st'), dw = box.querySelector('#s-dw');
    if (st) { const f = () => { dw.hidden = st.value !== 'live'; }; st.onchange = f; f(); }
  }
  const cur = () => d.schemes.find(s => s.id === open), focus = sel => box.querySelector(sel)?.focus();

  box.onclick = async e => {
    const b = e.target.closest('[data-do]'); if (!b) return;
    const act = b.dataset.do, id = b.closest('[data-id]')?.dataset.id;
    if (act === 'toggle') { open = open === id ? null : id; mode = draft = null; draw(); return focus(`[data-id="${id}"] .schhead`); }
    if (act === 'ok') { await send('admin-scheme-ok', { id: open }, `${cur().name}: checked today`); return focus(`[data-id="${open}"] .schhead`); }
    if (act === 'edit') { mode = 'edit'; draw(); return focus('#s-st'); }
    if (act === 'rule') { mode = 'rule'; draw(); return focus('#s-rt'); }
    if (act === 'cancel') { mode = draft = null; draw(); return focus(`[data-id="${open}"] .schhead`); }
    if (act === 'publish') { const { preview, ...f } = draft; return send('admin-scheme-save', { id: open, ...f }, 'Published. The chat uses it now', box.querySelector('.err')); }
    if (act === 'rule-done') { if (confirm('Is the new rule in the code and live? The note will be removed. If you paused the scheme, open it again under Change.')) send('admin-scheme-rule-done', { id: open }, 'Cleared'); return; }
    if (act === 'undo') { const x = d.log.find(l => l.canUndo); if (confirm(`Undo the latest change to ${x.name}? (${x.what.join('; ')})`)) send('admin-scheme-undo', {}, 'Undone'); }
  };
  box.onsubmit = async e => {
    const form = e.target.closest('[data-form]'); if (!form) return;
    e.preventDefault(); const f = Object.fromEntries(new FormData(form)), err = form.querySelector('.err'); err.textContent = '';
    if (form.dataset.form === 'rule') return send('admin-scheme-rule', { id: open, text: f.text, link: f.link, pause: !!f.pause }, 'Saved', err);
    draft = { status: f.status, closesOn: f.status === 'live' ? f.closesOn : '', applyAt: { en: f['at-en'], kn: f['at-kn'], hi: f['at-hi'] }, sources: f.sources, noteId: f.noteId };
    try { draft.preview = await api('admin-scheme-preview', { id: open, ...draft }); mode = 'preview'; draw(); focus('#s-pv'); } catch (x) { err.textContent = x.message; }
  };
  return load();
}
