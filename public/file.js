// Bank officer's view of a file the owner approved and shared. The link itself is the key (#<file id>), so the id
// never reaches server logs through the URL path or a Referer header.
const id = location.hash.slice(1);
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const inr = n => (n == null ? '—' : '₹' + Math.round(n).toLocaleString('en-IN'));
const when = iso => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const DOCNAME = { aadhaar: 'Aadhaar', pan: 'PAN card', passbook: 'Bank passbook', quotation: 'Quotation', income_proof: 'Income proof', workplace: 'Workplace photo' };
const SRCNAME = { csv: 'Bank statement uploaded by the owner', 'csv+proof': 'Bank statement plus other income proof', estimate: 'Estimate from what the owner said (not bank data)', 'estimate+proof': 'Estimate plus other income proof (not bank data)' };

const api = payload => fetch('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not load the file.'); return j; });

function mark(ok) { return ok === true ? '<span class="ok" aria-label="met">✓</span>' : ok === false ? '<span class="no" aria-label="not met">✗</span>' : '<span class="chk" aria-label="to confirm">?</span>'; }

function render({ file: f, createdAt, log, photos }) {
  const o = f.owner || {}, l = f.loan || {}, r = f.readiness || {}, inc = f.income || {};
  const estimate = String(inc.source || '').startsWith('estimate');
  const affordTxt = l.afford?.status === 'ok' ? 'The instalment fits even in the slowest month.' : l.afford?.status === 'reduce' ? `The slowest month cannot carry this instalment. Safer amount: ${inr(l.afford.recommended)}.` : 'Not enough history to judge affordability.';
  document.title = `Loan file · ${o.name || 'Owner'} · Saathi`;
  app.innerHTML = `
  <header>
    <p class="muted small" style="margin:0 0 4px">Loan file prepared with Saathi · approved by the owner on ${esc(f.approvedAt || when(createdAt))} · approval code ${esc(f.approvalCode || '—')}</p>
    <h1>${esc(o.name || 'Owner')} <span class="tag">${esc(o.activity || '')}</span></h1>
    <p class="muted" style="margin:4px 0 0">${esc(o.place || '')}${o.isNewVenture ? ' · new unit' : o.yearsInBusiness ? ` · running ${esc(o.yearsInBusiness)} years` : ''}</p>
  </header>

  <section class="card">
    <h2>The request</h2>
    <div class="grid">
      <div class="stat"><span class="muted small">Loan</span><b>${inr(l.amount)}</b></div>
      <div class="stat"><span class="muted small">Scheme fit</span><b>${esc(l.scheme || '—')}</b></div>
      <div class="stat"><span class="muted small">Tenure</span><b>${esc(l.tenureMonths)} months</b></div>
      <div class="stat"><span class="muted small">EMI at ${Math.round((l.indicativeRate || 0) * 100)}% (indicative)</span><b>${inr(l.emi)}</b></div>
    </div>
    <p style="margin:10px 0 0"><b>Purpose:</b> ${esc(o.loanPurpose || '—')}</p>
    <p style="margin:6px 0 0"><b>Affordability:</b> ${esc(affordTxt)}${l.slowestMonth ? ` Slowest month: ${esc(l.slowestMonth)}.` : ''}</p>
    ${l.keptAfterWarning ? `<div class="warnbox">The owner was advised to borrow less and chose to keep ${inr(l.amount)} (asked ${inr(l.asked)}). A seasonal repayment schedule may help.</div>` : ''}
  </section>

  <section class="card">
    <h2>Readiness <span class="tag">${esc(r.label || 'Readiness aid, not a credit decision')}</span></h2>
    <p style="margin:0"><b style="font-size:20px">${esc(r.score)}/100</b> · ${esc(r.band)}</p>
    <div class="grid" style="margin-top:8px">
      <div><b class="small">Strengths</b><ul class="small">${(r.strengths || []).map(t => `<li>${esc(t)}</li>`).join('') || '<li>—</li>'}</ul></div>
      <div><b class="small">To check or improve</b><ul class="small">${(r.toImprove || []).map(t => `<li>${esc(t)}</li>`).join('') || '<li>—</li>'}</ul></div>
    </div>
    ${r.provisional ? '<div class="warnbox">Provisional: this score uses an income estimate from what the owner said, not bank data. Recheck it with the real statement.</div>' : ''}
    <p class="muted small" style="margin:8px 0 0">Gender, caste, religion, region, name and marital status are not inputs to this score.</p>
  </section>

  <section class="card">
    <h2>Scheme eligibility, rule by rule</h2>
    <p class="muted small" style="margin-top:0">Checked by fixed rules, not by AI. Each line links to its official source. The bank decides.</p>
    ${(f.schemes || []).map(s => `<details ${s.status === 'eligible' ? 'open' : ''}><summary><b>${esc(s.name)}</b> <span class="tag">${s.status === 'eligible' ? 'may be eligible' : s.status === 'check' ? 'to confirm' : 'not eligible'}</span></summary>
      <ul class="small">${s.checks.map(c => `<li>${c.info ? 'ⓘ' : mark(c.ok)} ${esc(c.text)}${c.source ? ` · <a href="${esc(c.source.url)}" target="_blank" rel="noopener" title="${esc(c.source.text)}">${esc(c.source.title)}, ${esc(c.source.section)}</a>` : ''}</li>`).join('')}</ul></details>`).join('')}
  </section>

  <section class="card">
    <h2>Income, last 12 months</h2>
    <p style="margin-top:0"><b>Source:</b> ${esc(SRCNAME[inc.source] || inc.note || '—')}</p>
    ${estimate ? '<div class="warnbox">These monthly figures are an estimate from what the owner said. Please check the owner\'s real bank statement.</div>' : ''}
    <div class="wrap"><table><tr><th>Month</th><th class="n">Money in</th><th class="n">Money out</th></tr>
      ${(inc.months || []).map(m => `<tr><td>${esc(m.month)}</td><td class="n">${inr(m.in)}</td><td class="n">${inr(m.out)}</td></tr>`).join('')}</table></div>
  </section>

  <section class="card">
    <h2>Documents</h2>
    <p class="muted small" style="margin-top:0">Read from photos to pre-fill this file; this is not KYC. ID and account numbers were covered on the owner's phone, so only the last 4 digits are known. Photos are kept for 72 hours.</p>
    <div class="wrap"><table><tr><th>Document</th><th>Name as printed</th><th>Last 4</th><th>Notes</th><th class="noprint">Photo</th></tr>
      ${(f.documents || []).map(d => `<tr><td>${esc(DOCNAME[d.id] || d.id)}</td><td>${esc(d.skipped ? 'skipped' : d.name || '—')}</td><td>${esc(d.idLast4 || '—')}</td><td>${[d.flag ? `<span class="chk">name ${esc(d.flag === 'variation' ? 'spelt differently' : 'differs')}</span>` : '', d.vendor ? esc(d.vendor) + ' · ' + inr(d.amount) : '', d.sample ? 'sample document' : ''].filter(Boolean).join(' · ') || '—'}</td><td class="noprint">${photos.includes(d.id) ? `<button type="button" data-photo="${esc(d.id)}">View</button>` : '—'}</td></tr>`).join('')}
      ${photos.includes('workplace') ? '<tr><td>Workplace photo</td><td>—</td><td>—</td><td>Sent after the bank asked</td><td class="noprint"><button type="button" data-photo="workplace">View</button></td></tr>' : ''}
    </table></div>
    <div id="photoBox"></div>
  </section>

  <section class="card noprint">
    <h2>Ask the owner</h2>
    <p class="muted small" style="margin-top:0">Your request appears in the owner's Saathi chat, in their language.</p>
    <div class="btns"><button type="button" data-req="doc">Ask for a workplace photo</button></div>
    <div class="btns"><input id="visitWhen" placeholder="Visit date and time, for example Monday 11 am" maxlength="60"><button type="button" data-req="visit">Book branch visit</button></div>
    <div class="btns"><button type="button" class="primary" data-req="sanction">Mark loan as sanctioned</button><button type="button" onclick="print()">Print or save as PDF</button></div>
    <p id="msg" aria-live="polite"></p>
  </section>

  <section class="card">
    <h2>Consent and trail</h2>
    <p class="small" style="margin-top:0">${f.consentAt ? `Income data shared for this file on ${esc(f.consentAt)}.` : ''} Owner approved after a full read-back on ${esc(f.approvedAt || '—')}.</p>
    <ul class="small">${(f.trail || []).map(t => `<li>${esc(t.t)} · ${esc(t.text)}</li>`).join('')}${(log || []).map(t => `<li>${esc(when(t.at))} · ${esc(t.what)}${t.note ? ' (' + esc(t.note) + ')' : ''}</li>`).join('')}</ul>
  </section>
  <p class="muted small">Saathi is free for owners and never collects fees from them. It prepares files; lending, KYC and the Key Fact Statement are the bank's. Questions: tap Help in the owner's chat.</p>`;
}

async function load() {
  if (!/^[A-Za-z0-9_-]{22,44}$/.test(id)) { app.innerHTML = '<h1>Link not valid</h1><p>Ask the owner to share the file link again.</p>'; return; }
  try { render(await api({ action: 'file-get', id })); }
  catch (e) { app.innerHTML = `<h1>File not available</h1><p>${esc(e.message)}</p>`; }
}
app.addEventListener('click', async e => {
  const req = e.target.closest('[data-req]')?.dataset.req, ph = e.target.closest('[data-photo]')?.dataset.photo;
  const msg = document.getElementById('msg');
  if (req) {
    const whenTxt = req === 'visit' ? document.getElementById('visitWhen').value.trim() : '';
    if (req === 'visit' && !whenTxt) { msg.textContent = 'Write the visit date and time first.'; return; }
    try { await api({ action: 'file-request', id, type: req, when: whenTxt }); msg.textContent = 'Sent to the owner\'s chat.'; }
    catch (err) { msg.textContent = err.message; }
  }
  if (ph) {
    const box = document.getElementById('photoBox');
    try { const r = await api({ action: 'file-photo', id, doc: ph }); box.innerHTML = r.image ? `<img class="doc" alt="${esc(DOCNAME[ph] || ph)} photo, numbers covered" src="data:image/jpeg;base64,${r.image}">` : '<p class="muted">This photo is no longer stored.</p>'; }
    catch (err) { box.textContent = err.message; }
  }
});
load();
