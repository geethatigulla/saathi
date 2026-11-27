// The page that opens when someone scans an owner's Saathi QR. It needs the 4-digit PIN the owner says out loud.
// The file id stays after # in the link, so it never reaches server logs through the URL path or a Referer header.
const id = location.hash.slice(1);
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const inr = n => (n == null ? '—' : '₹' + Math.round(n).toLocaleString('en-IN'));
const day = iso => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const DOCNAME = { aadhaar: 'Aadhaar', pan: 'PAN card', passbook: 'Bank passbook', quotation: 'Quotation', income_proof: 'Income proof' };
const SRCNAME = { csv: 'Bank statement uploaded by the owner', 'csv+proof': 'Bank statement plus other income proof', estimate: 'Estimate from what the owner said (not bank data)', 'estimate+proof': 'Estimate plus other income proof (not bank data)' };

const api = payload => fetch('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Could not open the file.'), { status: r.status }); return j; });
const mark = ok => (ok === true ? '<span class="ok" aria-label="met">✓</span>' : ok === false ? '<span class="no" aria-label="not met">✗</span>' : '<span class="chk" aria-label="to confirm">?</span>');

function askPin(err = '') {
  app.innerHTML = `<section class="card pinbox">
    <h1>Saathi loan file</h1>
    <p>Ask the owner for their 4-digit PIN and type it here.</p>
    <form id="pinForm" autocomplete="off"><input id="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" aria-label="4-digit PIN" placeholder="PIN" autofocus>
    <button class="primary" type="submit">Open</button></form>
    <p id="pinErr" class="no" aria-live="polite">${esc(err)}</p>
    <p class="muted small">The owner is told every time their file is opened. After 5 wrong PINs the file locks for 15 minutes.</p></section>`;
  document.getElementById('pinForm').addEventListener('submit', async e => {
    e.preventDefault();
    const pin = document.getElementById('pin').value.trim();
    if (!/^\d{4}$/.test(pin)) { document.getElementById('pinErr').textContent = 'The PIN has 4 digits.'; return; }
    try { render(await api({ action: 'file-get', id, pin })); }
    catch (err) { if (err.status === 401 || err.status === 429) askPin(err.message); else fail(err.message); }
  });
}
function fail(msg) { app.innerHTML = `<section class="card"><h1>File not available</h1><p>${esc(msg)}</p></section>`; }

function render({ file: f, expiresAt }) {
  const o = f.owner || {}, l = f.loan || {}, r = f.readiness || {}, inc = f.income || {};
  const estimate = !String(inc.source || '').startsWith('csv');
  const affordTxt = l.afford?.status === 'ok' ? 'The instalment fits even in the slowest month.' : l.afford?.status === 'reduce' ? `The slowest month cannot carry this instalment. Safer amount: ${inr(l.afford.recommended)}.` : 'Not enough history to judge affordability.';
  document.title = `${o.name || 'Loan file'} · Saathi`;
  app.innerHTML = `
  <header>
    <p class="muted small" style="margin:0 0 4px">Prepared with Saathi and approved by the owner on ${esc(f.approvedAt || '—')} · works until ${esc(day(expiresAt))}</p>
    <h1>${esc(o.name || 'Owner')} <span class="tag">${esc(o.activity || '')}</span></h1>
  </header>

  <section class="card">
    <h2>For the application form</h2>
    <p class="muted small" style="margin-top:0">Tap a value to copy it. Take full ID numbers from the owner's original cards: Saathi keeps only the last 4 digits.</p>
    <div class="wrap"><table class="form">${(f.form || []).map(x => `<tr><th scope="row">${esc(x.label)}</th><td><button type="button" class="copy" data-copy="${esc(x.value)}">${esc(x.value)}</button></td></tr>`).join('')}</table></div>
    <div class="btns noprint"><button type="button" onclick="print()">Print or save as PDF</button></div>
  </section>

  <section class="card">
    <h2>Schemes, rule by rule</h2>
    <p class="muted small" style="margin-top:0">Checked by fixed rules, not by AI. Each line links to its official source. The scheme agency or bank decides.</p>
    ${(f.schemes || []).map(s => `<details ${s.status === 'eligible' ? 'open' : ''}><summary><b>${esc(s.name)}</b> <span class="tag">${s.status === 'eligible' ? 'may be eligible' : s.status === 'check' ? 'to confirm' : 'not eligible'}</span></summary>
      <ul class="small">${s.checks.map(c => `<li>${c.info ? 'ⓘ' : mark(c.ok)} ${esc(c.text)}${c.source ? ` · <a href="${esc(c.source.url)}" target="_blank" rel="noopener" title="${esc(c.source.text)}">${esc(c.source.title)}, ${esc(c.source.section)}</a>` : ''}</li>`).join('')}</ul></details>`).join('')}
  </section>

  <section class="card">
    <h2>Loan and affordability</h2>
    <div class="grid">
      <div class="stat"><span class="muted small">Loan</span><b>${inr(l.amount)}</b></div>
      <div class="stat"><span class="muted small">Tenure</span><b>${esc(l.tenureMonths)} months</b></div>
      <div class="stat"><span class="muted small">EMI at ${Math.round((l.indicativeRate || 0) * 100)}% (indicative)</span><b>${inr(l.emi)}</b></div>
      <div class="stat"><span class="muted small">Readiness (a guide, not a credit decision)</span><b>${esc(r.score)}/100</b></div>
    </div>
    <p style="margin:10px 0 0"><b>Affordability:</b> ${esc(affordTxt)}${l.slowestMonth ? ` Slowest month: ${esc(l.slowestMonth)}.` : ''}</p>
    ${l.keptAfterWarning ? `<div class="warnbox">The owner was advised to borrow less and chose to keep ${inr(l.amount)} (asked ${inr(l.asked)}).</div>` : ''}
    ${r.provisional ? '<div class="warnbox">The readiness score uses an income estimate from what the owner said, not bank data.</div>' : ''}
  </section>

  <section class="card">
    <h2>Income, last 12 months</h2>
    <p style="margin-top:0"><b>Source:</b> ${esc(SRCNAME[inc.source] || inc.note || '—')}</p>
    ${estimate ? '<div class="warnbox">These figures are an estimate from what the owner said. Check the owner\'s real bank statement.</div>' : ''}
    <div class="wrap"><table><tr><th>Month</th><th class="n">Money in</th><th class="n">Money out</th></tr>
      ${(inc.months || []).map(m => `<tr><td>${esc(m.month)}</td><td class="n">${inr(m.in)}</td><td class="n">${inr(m.out)}</td></tr>`).join('')}</table></div>
  </section>

  <section class="card">
    <h2>Documents read</h2>
    <p class="muted small" style="margin-top:0">Read from photos to pre-fill this file; this is not KYC. The photos are not kept. See the owner's originals.</p>
    <div class="wrap"><table><tr><th>Document</th><th>Name as printed</th><th>Last 4</th><th>Notes</th></tr>
      ${(f.documents || []).map(d => `<tr><td>${esc(DOCNAME[d.id] || d.id)}</td><td>${esc(d.skipped ? 'skipped' : d.name || '—')}</td><td>${esc(d.idLast4 || '—')}</td><td>${[d.flag ? `<span class="chk">name ${esc(d.flag === 'variation' ? 'spelt differently' : 'differs')}</span>` : '', d.vendor ? esc(d.vendor) + ' · ' + inr(d.amount) : '', d.sample ? 'sample document' : ''].filter(Boolean).join(' · ') || '—'}</td></tr>`).join('')}
    </table></div>
  </section>

  <section class="card">
    <h2>Consent and approval</h2>
    <ul class="small">${(f.trail || []).map(t => `<li>${esc(t.t)} · ${esc(t.text)}</li>`).join('')}</ul>
  </section>
  <p class="muted small">Saathi is free for owners and never collects fees. It prepares the file; the scheme agency or bank decides.</p>`;
}

app.addEventListener('click', async e => {
  const b = e.target.closest('[data-copy]'); if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.copy); const t = b.textContent; b.textContent = 'Copied'; setTimeout(() => { b.textContent = t; }, 900); } catch { /* copying is optional */ }
});
if (/^[A-Za-z0-9_-]{22,44}$/.test(id)) askPin(); else fail('This QR code is not valid. Ask the owner to show it again.');
