// Saathi team admin, Schemes: the monthly check of the business rules the chat may quote (GST, Udyam, late payment;
// server/core/business.js). The words are in the code. Here a topic is confirmed, or taken out of the chat until the code is updated.
const DUE = { ok: ['ok', 'Checked'], soon: ['', 'Due soon'], overdue: ['warn', 'Overdue'], stale: ['bad', 'Not checked'] };
const ago = n => (n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`);

export function businessCard(box, { api, esc, toast, onDue }) {
  let d, open = null;
  const show = x => { d = x; onDue(x.topics.filter(t => ['overdue', 'stale'].includes(t.due)).length); draw(); };
  const state = t => (t.off ? '<div class="note bad"><span>The chat is not using these rules. It sends people to the official site instead.</span></div>'
    : t.due === 'stale' ? '<div class="note bad"><span>The chat has stopped quoting these rules. Check them to use them again.</span></div>'
      : t.due === 'overdue' ? '<div class="note"><span>The chat now asks people to confirm on the official site.</span></div>' : '');
  function draw() {
    box.innerHTML = `<section class="card"><h2>Business rules (${d.topics.length})</h2>
      <p class="lead small">What the chat may say about GST, Udyam and late payment. Once a month, compare each line with the official pages. After 60 days without a check the chat stops quoting it.</p>
      ${d.topics.map(t => { const on = open === t.id, [cls, due] = DUE[t.due]; return `<article class="scheme sch" data-topic="${t.id}"><button class="schhead" type="button" data-act="toggle" aria-expanded="${on}"><span><b>${esc(t.name)}</b><small>checked ${ago(t.age)}</small></span><span class="row">${t.off ? '<span class="chip bad">Not used</span>' : `<span class="chip ${cls}">${due}</span>`}</span></button>
        ${on ? `<div class="schbody"><ul class="small whatlist">${t.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
          <p class="small">Official pages: ${t.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>`).join(' · ')}</p>${state(t)}
          <p class="small muted">If a line is no longer right, tap Stop using, then have it corrected in server/core/business.js.</p>
          <div class="row acts">${t.off ? '<button class="btn primary sm" type="button" data-act="on">Correct now: use again</button>' : '<button class="btn primary sm" type="button" data-act="ok">Still correct</button><button class="btn sm" type="button" data-act="off">Stop using</button>'}</div></div>` : ''}</article>`; }).join('')}
      ${d.log.length ? `<h3>Latest checks</h3><ul class="doclist">${d.log.slice(0, 5).map(e => `<li><div><b>${esc(e.name)}</b><div class="small muted">${new Date(e.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${e.what.map(esc).join(', ')}</div></div></li>`).join('')}</ul>` : ''}</section>`;
  }
  const SAID = { ok: 'checked today', off: 'no longer used in the chat', on: 'used in the chat again' };
  box.onclick = async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const what = b.dataset.act, id = b.closest('[data-topic]').dataset.topic;
    if (what === 'toggle') { open = open === id ? null : id; draw(); } else {
      box.querySelectorAll('button').forEach(x => { x.disabled = true; });
      try { show(await api('admin-business-mark', { rev: d.rev, id, what })); toast(`${d.topics.find(t => t.id === id).name}: ${SAID[what]}`); }
      catch (x) { toast(x.message); try { show(await api('admin-business')); } catch { draw(); } }
    }
    box.querySelector(`[data-topic="${id}"] .schhead`)?.focus();
  };
  return api('admin-business').then(show);
}
