// The page that opens when someone scans an owner's Saathi QR. It needs the 4-digit PIN the owner says out loud.
// The file id stays after # in the link, so it never reaches server logs through the URL path or a Referer header.
const id = location.hash.slice(1);
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const inr = n => (n == null ? '—' : '₹' + Math.round(n).toLocaleString('en-IN'));
const day = iso => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const DOCNAME = { aadhaar: 'Aadhaar', pan: 'PAN card', passbook: 'Bank passbook', quotation: 'Quotation', income_proof: 'Income proof' };
const SRCNAME = { csv: 'Bank statement uploaded by the owner', 'csv+proof': 'Bank statement plus other income proof', estimate: 'Estimate from what the owner said (not bank data)', 'estimate+proof': 'Estimate plus other income proof (not bank data)' };
const ICON = {
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  print: '<path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2"/><rect x="7" y="14" width="10" height="6"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>'
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

const api = payload => fetch('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Could not open the file.'), { status: r.status }); return j; });

function askPin(err = '') {
  app.innerHTML = `<div class="pinwrap"><form class="pincard" id="pinForm" autocomplete="off">
    <div class="lockbig">${ic('lock')}</div>
    <h1>Saathi loan file</h1>
    <p class="lead">Ask the owner for their 4-digit PIN.</p>
    <label class="sr" for="pin">4-digit PIN</label>
    <input class="pinin" id="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="••••" autofocus>
    <p class="err" id="pinErr" role="alert">${esc(err)}</p>
    <button class="btn primary" type="submit" style="width:100%">Open file</button>
    <p class="muted small" style="margin:14px 0 0">The owner is told each time the file is opened. After 5 wrong PINs it locks for 15 minutes.</p>
  </form></div>`;
  const input = document.getElementById('pin');
  input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 4); document.getElementById('pinErr').textContent = ''; });
  document.getElementById('pinForm').addEventListener('submit', async e => {
    e.preventDefault();
    const pin = input.value.trim();
    if (!/^\d{4}$/.test(pin)) { document.getElementById('pinErr').textContent = 'The PIN has 4 digits.'; return; }
    const btn = e.target.querySelector('button'); btn.disabled = true;
    try { render(await api({ action: 'file-get', id, pin })); }
    catch (err) { if (err.status === 401 || err.status === 429) askPin(err.message); else fail(err.message); }
  });
}
function fail(msg) { app.innerHTML = `<div class="pinwrap"><div class="pincard"><div class="lockbig">${ic('alert')}</div><h1>File not available</h1><p class="lead">${esc(msg)}</p></div></div>`; }

/** Money in and out for 12 months as a small bar chart (inline SVG, no library). */
function chart(months) {
  const rows = months.filter(m => m.in != null);
  if (!rows.length) return '';
  const W = 640, H = 200, pad = 16, n = months.length, bw = (W - pad * 2) / n;
  const max = Math.max(...months.map(m => Math.max(m.in || 0, m.out || 0)), 1);
  const y = v => H - 30 - (v / max) * (H - 46);
  const bars = months.map((m, i) => {
    const x = pad + i * bw;
    const inn = m.in == null ? '' : `<rect x="${(x + bw * 0.12).toFixed(1)}" y="${y(m.in).toFixed(1)}" width="${(bw * 0.36).toFixed(1)}" height="${(H - 30 - y(m.in)).toFixed(1)}" rx="3" fill="var(--brand)"><title>${esc(m.month)}: in ${inr(m.in)}</title></rect>`;
    const out = m.in == null ? '' : `<rect x="${(x + bw * 0.52).toFixed(1)}" y="${y(m.out).toFixed(1)}" width="${(bw * 0.36).toFixed(1)}" height="${(H - 30 - y(m.out)).toFixed(1)}" rx="3" fill="var(--line)"><title>${esc(m.month)}: out ${inr(m.out)}</title></rect>`;
    return `${inn}${out}<text x="${(x + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="19" fill="var(--muted)">${esc(String(m.month).slice(0, 1))}</text>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Money in and out for each of the last 12 months">${bars}</svg>
    <div class="legend"><span><i style="background:var(--brand)"></i>Money in</span><span><i style="background:var(--line)"></i>Money out</span></div>`;
}

const LEVEL = s => (s.level === 'central' ? 'Central' : { KA: 'Karnataka', AP: 'Andhra Pradesh' }[s.state] || 'State');
/** The scheme the owner chose: what they may get, where to apply, and what to carry. */
function chosenCard(c) {
  if (!c) return '';
  return `<section class="card" aria-labelledby="h-chosen">
      <h2 id="h-chosen">${ic('check')}Applying for: ${esc(c.name)}</h2>
      <p class="lead small">${esc(LEVEL(c))} scheme, chosen by the owner on WhatsApp.</p>
      <div class="formgrid">
        <div class="fitem"><div><span>What the owner may get</span><b>${esc(c.benefit)}</b></div></div>
        <div class="fitem"><div><span>Where to apply</span><b>${esc(c.applyAt)}</b></div></div>
      </div>
      ${c.note ? `<div class="note warn">${ic('alert')}<span>${esc(c.note)}</span></div>` : ''}
      ${(c.carry || []).length ? `<h3 style="margin:16px 0 6px;font-size:15px">Documents to see in original</h3><ul class="checks">${c.carry.map(x => `<li><span class="m chk">•</span><span>${esc(x)}</span></li>`).join('')}</ul>` : ''}
      <p class="small muted" style="margin-top:10px">Sources: ${(c.sources || []).map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0])}</a>`).join(' · ')}</p>
    </section>`;
}
/** Every scheme Saathi checked for this owner, with its status on the date the catalog was checked. */
function catalogCard(cat) {
  if (!cat || !(cat.results || []).length) return '';
  const label = r => (r.status === 'paused' ? ['', 'Paused'] : r.status === 'closed' ? (r.result === 'not' ? ['bad', 'Not eligible'] : ['', 'Opens later']) : r.result === 'eligible' ? ['ok', 'May be eligible'] : r.result === 'check' ? ['warn', 'To confirm'] : ['bad', 'Not eligible']);
  const order = r => (r.status === 'live' && r.result !== 'not' ? 0 : r.status === 'closed' && r.result !== 'not' ? 1 : r.status === 'paused' ? 2 : 3);
  const rows = [...cat.results].sort((a, b) => order(a) - order(b));
  return `<section class="card" aria-labelledby="h-cat">
      <h2 id="h-cat">Schemes checked</h2>
      <p class="lead small">${rows.length} central${cat.state ? ' and state' : ''} schemes, checked by fixed rules. Scheme status as of ${esc(cat.checkedOn)}. The bank or scheme office decides.</p>
      <ul class="doclist">${rows.map(r => { const [cls, txt] = label(r); return `<li><div style="flex:1;min-width:0"><b>${esc(r.name)}</b><div class="small muted">${esc(LEVEL(r))}${r.why ? ' · ' + esc(r.why) : ''}</div></div><span class="chip ${cls}">${txt}</span></li>`; }).join('')}</ul>
    </section>`;
}

function render({ file: f, expiresAt }) {
  const o = f.owner || {}, l = f.loan || {}, r = f.readiness || {}, inc = f.income || {};
  const estimate = !String(inc.source || '').startsWith('csv');
  const afford = l.afford?.status === 'ok' ? ['ok', 'Fits even in the slowest month'] : l.afford?.status === 'reduce' ? ['warn', `Slowest month cannot carry this EMI. Safer: ${inr(l.afford.recommended)}`] : ['', 'Not enough history to judge'];
  const form = f.form || [];
  document.title = `${o.name || 'Loan file'} · Saathi`;
  app.innerHTML = `
  <header class="bar"><div class="wrap"><div class="logo" aria-hidden="true">S</div><div><h1>Saathi loan file</h1><small>Opened with the owner's PIN</small></div>
    <div class="end"><button class="btn sm ghost noprint" type="button" id="printBtn" style="color:#fff;border-color:rgba(255,255,255,.5)">${ic('print')}Print</button></div></div></header>
  <main><div class="wrap">
    <section class="card hero">
      <div class="row"><span class="chip brand">${ic('check')}Approved by the owner</span><span class="chip">Valid until ${esc(day(expiresAt))}</span></div>
      <h2>${esc(o.name || 'Owner')}</h2>
      <p class="lead">${esc([o.activity, o.place].filter(Boolean).join(' · '))}${o.isNewVenture ? ' · new unit' : o.yearsInBusiness ? ` · running ${esc(o.yearsInBusiness)} yrs` : ''}</p>
      <div class="stats">
        <div class="stat"><span>${l.emi == null ? 'Amount asked' : 'Loan'}</span><b>${inr(l.amount)}</b></div>
        <div class="stat"><span>Applying for</span><b style="font-size:16px">${esc(l.scheme || '—')}</b></div>
        ${l.emi == null ? '' : `<div class="stat"><span>EMI · ${esc(l.tenureMonths)} months</span><b>${inr(l.emi)}</b></div>`}
        <div class="stat"><span>Readiness${r.provisional ? ' (estimate)' : ''}</span><b>${esc(r.score ?? '—')}<small class="muted" style="font-size:13px">/100</small></b></div>
      </div>
      ${(f.documents || []).some(d => d.flag === 'different') ? `<div class="note bad">${ic('alert')}<span><b>Check identity:</b> the name on ${esc((f.documents || []).filter(d => d.flag === 'different').map(d => `${DOCNAME[d.id] || d.id} (${d.name})`).join(', '))} does not match the applicant${(f.documents || []).some(d => d.flag === 'different' && d.ownerConfirmed) ? '. The owner says it is theirs' : ''}. See the original documents.</span></div>` : ''}
      ${l.afford == null && l.emi == null ? '' : `<div class="note ${afford[0] === 'warn' ? 'warn' : ''}">${ic(afford[0] === 'warn' ? 'alert' : 'check')}<span><b>Affordability:</b> ${esc(afford[1])}${l.slowestMonth ? ` (slowest month: ${esc(l.slowestMonth)})` : ''}.${l.keptAfterWarning ? ' The owner was advised to borrow less and chose to keep this amount.' : ''}</span></div>`}
    </section>
    ${chosenCard(f.chosen)}

    <section class="card" aria-labelledby="h-form">
      <div class="secthead"><h2 id="h-form">${ic('file')}For the application form</h2><button class="btn sm noprint" type="button" id="copyAll">${ic('copy')}Copy all</button></div>
      <p class="lead small">Tap the copy button next to a value. Take full ID numbers from the owner's original cards: Saathi keeps only the last 4 digits.</p>
      <div class="formgrid">${form.map((x, i) => `<div class="fitem"><div><span>${esc(x.label)}</span><b>${esc(x.value)}</b></div><button class="copy noprint" type="button" data-copy="${i}" aria-label="Copy ${esc(x.label)}">${ic('copy')}</button></div>`).join('')}</div>
    </section>

    ${catalogCard(f.catalog)}

    <section class="card" aria-labelledby="h-sch">
      <h2 id="h-sch">Bank loan rules, step by step</h2>
      <p class="lead small">Checked by fixed rules, not by AI. Each rule links to its official source. The scheme agency or bank decides.</p>
      ${(f.schemes || []).map(s => {
        const st = s.status === 'eligible' ? ['ok', 'May be eligible'] : s.status === 'check' ? ['warn', 'To confirm'] : ['bad', 'Not eligible'];
        return `<details class="scheme" ${s.status === 'eligible' ? 'open' : ''}><summary>${esc(s.name)}<span class="chip ${st[0]}">${st[1]}</span></summary>
          <ul class="checks">${s.checks.map(c => `<li><span class="m ${c.info ? 'info' : c.ok === true ? 'ok' : c.ok === false ? 'no' : 'chk'}">${c.info ? 'i' : c.ok === true ? '✓' : c.ok === false ? '✕' : '?'}</span><span>${esc(c.text)}${c.source ? `<br><a href="${esc(c.source.url)}" target="_blank" rel="noopener" title="${esc(c.source.text)}">${esc(c.source.title)} · ${esc(c.source.section)}</a>` : ''}</span></li>`).join('')}</ul></details>`;
      }).join('')}
    </section>

    <section class="card" aria-labelledby="h-inc">
      <h2 id="h-inc">Income, last 12 months</h2>
      <p class="lead small">${esc(SRCNAME[inc.source] || inc.note || '—')}</p>
      ${estimate ? `<div class="note warn">${ic('alert')}<span>These figures are an estimate from what the owner said. Check the owner's real bank statement.</span></div>` : ''}
      ${chart(inc.months || [])}
    </section>

    <section class="card" aria-labelledby="h-docs">
      <h2 id="h-docs">Documents read</h2>
      <p class="lead small">Read on the owner's phone and confirmed by the owner, to pre-fill this file. This is not KYC: see the originals.</p>
      <ul class="doclist">${(f.documents || []).map(d => `<li><span class="${d.skipped ? 'muted' : 'ok'}">${d.skipped ? '–' : ic('check')}</span><div style="flex:1;min-width:0"><b>${esc(DOCNAME[d.id] || d.id)}</b><div class="small muted">${esc(d.skipped ? 'Skipped' : [d.name, d.idLast4 && 'last 4: ' + d.idLast4, d.vendor && d.vendor + ' · ' + inr(d.amount)].filter(Boolean).join(' · ') || '—')}</div></div>${d.flag === 'different' ? '<span class="chip bad">Name does not match</span>' : d.flag ? '<span class="chip warn">Name spelt differently</span>' : ''}${d.typed ? '<span class="chip warn">Typed by owner</span>' : ''}${d.sample ? '<span class="chip">Sample</span>' : ''}</li>`).join('')}</ul>
    </section>

    <section class="card" aria-labelledby="h-trail">
      <h2 id="h-trail">Consent and approval</h2>
      <ol class="timeline">${(f.trail || []).map(x => `<li><time>${esc(x.t)}</time>${esc(x.text)}</li>`).join('')}</ol>
    </section>
    <p class="muted small" style="margin:16px 4px">Saathi is free for owners and never collects fees. It prepares the file; the scheme agency or bank decides.</p>
  </div></main>`;
  document.getElementById('printBtn').onclick = () => print();
  document.getElementById('copyAll').onclick = async e => {
    try { await navigator.clipboard.writeText(form.map(x => `${x.label}: ${x.value}`).join('\n')); e.currentTarget.lastChild.textContent = 'Copied'; } catch { /* copying is optional */ }
  };
  app.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => {
    try { await navigator.clipboard.writeText(form[Number(b.dataset.copy)].value); b.classList.add('done'); b.innerHTML = ic('check'); setTimeout(() => { b.classList.remove('done'); b.innerHTML = ic('copy'); }, 1200); } catch { /* copying is optional */ }
  });
}
if (/^[A-Za-z0-9_-]{22,44}$/.test(id)) askPin(); else fail('This QR code is not valid. Ask the owner to show it again.');
