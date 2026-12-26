// The page that opens when someone scans an owner's Saathi QR. It needs the 4-digit PIN the owner says out loud.
// The link is /file.html#<file id>.<document key>. Everything after # stays in the browser: it never reaches a server
// log or a Referer header. The document key unlocks the owner's documents PDF here, in this browser. Saathi's server
// deletes its copy of the key once it has made the QR, so after that it holds only the locked PDF.
// A bank officer opens the same file from their page, without the PIN: /file.html#bank-<application id>. That works only while
// they are logged in, the applicant allows it, and the village Saathi sent it to their bank (portal.js, bankFile).
import { quoteCheck, panMasked } from '../shared/engine.js';
let [id, docKey] = location.hash.slice(1).split('.');
const bankApp = (location.hash.match(/^#bank-([a-z0-9]{12,40})$/) || [])[1];
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const inr = n => (n == null ? '—' : '₹' + Math.round(n).toLocaleString('en-IN'));
const day = iso => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const DOCNAME = { aadhaar: 'Aadhaar', pan: 'PAN card', passbook: 'Bank passbook', quotation: 'Quotation', income_proof: 'Income proof' };
const SRCNAME = { csv: 'Bank statement uploaded by the owner', 'csv+proof': 'Bank statement plus other income proof', estimate: 'Estimate from what the owner said (not bank data)', 'estimate+proof': 'Estimate plus other income proof' };
const ICON = {
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  print: '<path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2"/><rect x="7" y="14" width="10" height="6"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  form: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  docs: '<path d="M8 3h8l4 4v12H8z"/><path d="M4 7v14h12"/>',
  star: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
  money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9v.01M18 15v.01"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  back: '<path d="M10 6l-6 6 6 6M4 12h16"/>'
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const nameCase = s => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s.-])([a-z])/g, m => m.toUpperCase()) : s); // the bot keeps names in capitals
let pin = ''; // kept in memory only, to fetch the documents PDF after the file is open

const api = payload => fetch('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Could not open the file.'), { status: r.status }); return j; });

const portal = (action, data = {}) => fetch('/api/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ action, ...data }) })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { status: r.status }); return j; });
let mySid; try { mySid = localStorage.getItem('saathi_sim') || undefined; } catch { /* only the open demo uses it */ }
async function openForBank() {
  try { const f = await portal('bank-file', { id: bankApp, sid: mySid }); docKey = f.key; render(f); }
  catch (e) { if (e.status === 401) location.replace('/#/login'); else fail(e.message); }
}

/* ---------- PIN screen: four boxes and a large number pad (a phone keyboard also works) ---------- */
function askPin(err = '') {
  app.innerHTML = `<div class="pinwrap"><form class="pincard" id="pinForm" autocomplete="off">
    <div class="brand"><svg class="logo" viewBox="0 0 30 20" aria-hidden="true"><circle cx="10" cy="10" r="9.5" fill="#C6F432"/><circle cx="20" cy="10" r="8.7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>saathi</div>
    <h1>Enter the <em>PIN</em></h1>
    <p class="lead">Ask the owner for their 4-digit PIN.</p>
    <label class="sr" for="pin">4-digit PIN</label>
    <input class="pinin" id="pin" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{4}" maxlength="4">
    <div class="dots" id="dots" aria-hidden="true">${'<i></i>'.repeat(4)}</div>
    <p class="err" id="pinErr" role="alert" aria-live="assertive">${esc(err)}</p>
    <div class="keypad" role="group" aria-label="Number pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join('')}
      <button type="button" class="k-alt" data-k="clear">Clear</button><button type="button" data-k="0">0</button><button type="button" class="k-alt" data-k="back" aria-label="Delete last digit">⌫</button></div>
    <p class="muted small" style="margin:16px 0 0">${ic('lock')} The owner is told each time the file is opened. 5 wrong PINs lock it for 15 minutes.</p>
  </form></div>`;
  const input = document.getElementById('pin'), dots = [...document.querySelectorAll('#dots i')];
  const paint = () => dots.forEach((d, i) => { d.textContent = input.value[i] ? '•' : ''; d.classList.toggle('on', !!input.value[i]); d.classList.toggle('cur', i === input.value.length); });
  const submit = async () => {
    const p = input.value;
    if (!/^\d{4}$/.test(p)) return;
    document.getElementById('pinErr').textContent = 'Opening…';
    try { const f = await api({ action: 'file-get', id, pin: p }); pin = p; render(f); }
    catch (e) {
      if (e.status === 401 || e.status === 429) { input.value = ''; paint(); document.getElementById('pinErr').textContent = e.message; const c = document.querySelector('.pincard'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); }
      else fail(e.message);
    }
  };
  input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 4); document.getElementById('pinErr').textContent = ''; paint(); if (input.value.length === 4) submit(); });
  document.querySelector('.keypad').addEventListener('click', e => {
    const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
    input.value = k === 'clear' ? '' : k === 'back' ? input.value.slice(0, -1) : (input.value + k).slice(0, 4);
    input.dispatchEvent(new Event('input'));
  });
  document.getElementById('pinForm').addEventListener('submit', e => { e.preventDefault(); submit(); });
  document.getElementById('dots').addEventListener('click', () => input.focus());
  // A physical keyboard types straight into the PIN, without opening a phone keyboard over the number pad
  const keys = e => {
    if (!input.isConnected) return document.removeEventListener('keydown', keys);
    if (document.activeElement === input || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^\d$/.test(e.key)) input.value = (input.value + e.key).slice(0, 4); else if (e.key === 'Backspace') input.value = input.value.slice(0, -1); else return;
    e.preventDefault(); input.dispatchEvent(new Event('input'));
  };
  document.addEventListener('keydown', keys);
  paint();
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
    const inn = m.in == null ? '' : `<rect x="${(x + bw * 0.12).toFixed(1)}" y="${y(m.in).toFixed(1)}" width="${(bw * 0.36).toFixed(1)}" height="${(H - 30 - y(m.in)).toFixed(1)}" rx="1" fill="var(--ink)"><title>${esc(m.month)}: in ${inr(m.in)}</title></rect>`;
    const out = m.in == null ? '' : `<rect x="${(x + bw * 0.52).toFixed(1)}" y="${y(m.out).toFixed(1)}" width="${(bw * 0.36).toFixed(1)}" height="${(H - 30 - y(m.out)).toFixed(1)}" rx="1" fill="var(--lime)" stroke="var(--ink)" stroke-width="1.5"><title>${esc(m.month)}: out ${inr(m.out)}</title></rect>`;
    return `${inn}${out}<text x="${(x + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="19" fill="var(--muted)">${esc(String(m.month).slice(0, 1))}</text>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Money in and out for each of the last 12 months">${bars}</svg>
    <div class="legend"><span><i style="background:var(--ink)"></i>Money in</span><span><i style="background:var(--lime);border:1px solid var(--ink)"></i>Money out</span></div>`;
}

/* ---------- documents PDF: fetched locked, unlocked here with the key from the QR link ---------- */
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
let pdfCache = null;
async function getPdf(meta) {
  if (pdfCache) return pdfCache;
  const parts = [];
  for (let i = 0; i < meta.parts; i++) parts.push(b64((await (bankApp ? portal('bank-pdf', { id: bankApp, sid: mySid, part: i }) : api({ action: 'file-pdf', id, pin, part: i }))).data));
  const locked = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0;
  for (const p of parts) { locked.set(p, o); o += p.length; }
  const key = await crypto.subtle.importKey('raw', b64(docKey), 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(meta.iv) }, key, locked);
  pdfCache = new Uint8Array(plain);
  return pdfCache;
}
/** The page images inside Saathi's own simple PDF (one JPEG per page), for a quick look without a PDF viewer. */
function jpegsOf(pdf) {
  const text = new TextDecoder('latin1').decode(pdf), out = [];
  const re = /\/DCTDecode \/Length (\d+) >>\nstream\n/g; let m;
  while ((m = re.exec(text))) { const start = m.index + m[0].length; out.push(pdf.slice(start, start + Number(m[1]))); }
  return out;
}
function pdfCard(f) {
  const meta = f.docsPdf, name = (f.owner?.name || 'Saathi').replace(/[^A-Za-z0-9]+/g, '_');
  if (!meta) return `<div class="note warn">${ic('alert')}<span>The owner did not add document photos. See the original documents.</span></div>`;
  if (!docKey) return `<div class="note warn">${ic('lock')}<span>${bankApp ? 'The documents PDF is no longer kept. Ask the applicant for the originals.' : 'The documents PDF opens only from the owner\'s QR code. Scan the QR again to get it.'}</span></div>`;
  return `<div class="pdfcard">
      <div class="big" aria-hidden="true">PDF</div>
      <div class="what"><b>${esc(meta.pages.length)} document${meta.pages.length === 1 ? '' : 's'}, ready to upload</b>
        <span class="small muted">${esc(meta.pages.map(p => p.label).join(' · '))} · ${Math.max(1, Math.round(meta.size / 1024))} KB${meta.masked || meta.accountMasked ? ` · ${[meta.masked && 'Aadhaar', meta.accountMasked && 'account'].filter(Boolean).join(' and ')} number${meta.masked && meta.accountMasked ? 's' : ''} hidden except last 4` : ''}</span></div>
      <div class="row"><button class="btn primary" type="button" id="pdfDl">${ic('download')}Download PDF</button><button class="btn" type="button" id="pdfView">${ic('eye')}View pages</button></div>
      <p class="err" id="pdfErr" role="alert"></p>
      <div class="pages" id="pdfPages" hidden></div>
    </div>
    <p class="small muted" style="margin-top:8px">${ic('lock', '')} Locked on the owner's phone and unlocked only in this browser. ${bankApp ? 'Opening it is recorded in the history the applicant can see.' : 'Downloads are recorded and the owner is told.'}</p>
    <script type="text/plain" id="pdfName">${esc(name)}_documents.pdf</script>`;
}
async function onPdf(f, act, btn) {
  const err = document.getElementById('pdfErr'); err.textContent = '';
  const label = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin" aria-hidden="true"></span>Unlocking…';
  try {
    const pdf = await getPdf(f.docsPdf);
    if (act === 'dl') {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
      a.download = document.getElementById('pdfName').textContent; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
    } else {
      const box = document.getElementById('pdfPages');
      box.innerHTML = jpegsOf(pdf).map((j, i) => `<figure><img alt="${esc(f.docsPdf.pages[i]?.label || 'Page ' + (i + 1))}" src="${URL.createObjectURL(new Blob([j], { type: 'image/jpeg' }))}"><figcaption>${esc(f.docsPdf.pages[i]?.label || 'Page ' + (i + 1))}</figcaption></figure>`).join('');
      box.hidden = false;
    }
  } catch (e) { err.textContent = e.status ? e.message : bankApp ? 'Could not unlock the PDF. Ask the applicant for the originals.' : 'Could not unlock the PDF. Scan the owner\'s QR again.'; }
  finally { btn.disabled = false; btn.innerHTML = label; }
}

/* ---------- cards ---------- */
const LEVEL = s => (s.level === 'central' ? 'Central' : { KA: 'Karnataka', AP: 'Andhra Pradesh' }[s.state] || 'State');
function chosenCard(c) {
  if (!c) return '';
  return `<section class="card" aria-labelledby="h-chosen">
      <span class="eyebrow">${esc(LEVEL(c))} scheme · chosen by the owner</span>
      <h2 id="h-chosen" style="margin-top:4px">${ic('star')}${esc(c.name)}</h2>
      <div class="formgrid">
        <div class="fitem"><div><span>What the owner may get</span><b>${esc(c.benefit)}</b></div></div>
        <div class="fitem"><div><span>Where to apply</span><b>${esc(c.applyAt)}</b></div></div>
      </div>
      ${c.note ? `<div class="note warn">${ic('alert')}<span>${esc(c.note)}</span></div>` : ''}
      <p class="small muted" style="margin:12px 0 0">Sources: ${(c.sources || []).map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0])}</a>`).join(' · ')}</p>
    </section>`;
}
function catalogCard(cat) {
  if (!cat || !(cat.results || []).length) return '';
  const label = r => (r.status === 'unchecked' && r.result !== 'not' ? ['', 'Ask the office'] : r.status === 'paused' ? ['', 'Paused'] : r.status === 'closed' ? (r.result === 'not' ? ['bad', 'Not eligible'] : ['', 'Opens later']) : r.result === 'eligible' ? ['ok', 'May be eligible'] : r.result === 'check' ? ['warn', 'To confirm'] : ['bad', 'Not eligible']);
  const groups = [['Open now and fit', r => r.status === 'live' && r.result !== 'not'], ['Not checked recently', r => r.status === 'unchecked' && r.result !== 'not'], ['Opens later', r => r.status === 'closed' && r.result !== 'not'], ['Paused', r => r.status === 'paused'], ['Not eligible', r => r.status !== 'paused' && r.result === 'not']];
  return `<section class="card" aria-labelledby="h-cat">
      <h2 id="h-cat">${ic('check')}Schemes checked</h2>
      <p class="lead small">${cat.results.length} central${cat.state ? ' and state' : ''} schemes, checked by fixed rules. Status as of ${esc(cat.checkedOn)}. The bank or scheme office decides.</p>
      ${groups.map(([title, fn]) => { const rows = cat.results.filter(fn); return rows.length ? `<div class="group"><b>${title}</b><ul class="doclist">${rows.map(r => { const [cls, txt] = label(r); return `<li><div style="flex:1;min-width:0"><b>${esc(r.name)}</b><div class="small muted">${esc(LEVEL(r))}${r.why ? ' · ' + esc(r.why) : ''}</div></div><span class="chip ${cls}">${txt}</span></li>`; }).join('')}</ul></div>` : ''; }).join('')}
    </section>`;
}

/* ---------- the file ---------- */
const TABS = [['form', 'Form', 'form'], ['docs', 'Documents', 'docs'], ['schemes', 'Schemes', 'star'], ['money', 'Money', 'money'], ['history', 'History', 'clock']];
function render({ file: f, expiresAt }) {
  const o = f.owner || {}, l = f.loan || {}, r = f.readiness || {}, inc = f.income || {}, docs = f.documents || [];
  const estimate = !String(inc.source || '').startsWith('csv');
  const afford = l.afford?.status === 'ok' ? ['ok', 'Fits even in the slowest month Saathi estimates'] : l.afford?.status === 'reduce' ? ['warn', l.afford.recommended ? `The slowest month Saathi estimates cannot carry this EMI. Safer: ${inr(l.afford.recommended)}` : 'On what the owner said, no new loan fits after their spending and instalments'] : ['', 'Not enough history to judge'];
  const form = f.form || [];
  const clash = docs.filter(d => d.flag === 'different'), edited = docs.filter(d => d.flag === 'edited');
  const quote = docs.find(d => d.id === 'quotation' && !d.skipped);
  const qc = quote ? quoteCheck(quote.amount, l.amount, !!o.isNewVenture) : null;
  document.title = `${o.name || 'Loan file'} · Saathi`;
  app.innerHTML = `<a class="skip" href="#panels">Skip to the file</a>
  <header class="bar"><div class="wrap">${bankApp ? `<a class="btn sm ghost noprint" href="/desk#/a/${bankApp}" aria-label="Back to the application">${ic('back')}</a>` : '<svg class="logo" viewBox="0 0 30 20" aria-hidden="true"><circle cx="10" cy="10" r="9.5" fill="#C6F432"/><circle cx="20" cy="10" r="8.7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'}<div><h1>Saathi loan file</h1><small>${bankApp ? 'Sent to your bank with the applicant\'s consent' : 'Opened with the owner\'s PIN'}</small></div>
    <div class="end"><button class="btn sm ghost noprint" type="button" id="printBtn">${ic('print')}Print</button></div></div></header>
  <main><div class="wrap">
    <section class="cover" aria-labelledby="h-owner">
      <div class="stamp" aria-hidden="true">Owner approved</div>
      <span class="eyebrow">Applicant</span>
      <h2 id="h-owner">${esc(nameCase(o.name || 'Owner'))}</h2>
      <div class="sub">${esc([o.activity, o.place].filter(Boolean).join(' · '))}${o.isNewVenture ? ' · new unit' : o.yearsInBusiness ? ` · running ${esc(o.yearsInBusiness)} yrs` : ''}</div>
      <div class="row">${l.scheme ? `<span class="chip accent">${ic('star')}${esc(l.scheme)}</span>` : ''}<span class="chip">${ic('clock')}Valid until ${esc(day(expiresAt))}</span></div>
      <div class="stats">
        <div class="stat"><span>${l.emi == null ? 'Amount asked' : 'Loan'}</span><b>${inr(l.amount)}</b></div>
        ${l.emi == null ? '' : `<div class="stat"><span>EMI · ${esc(l.tenureMonths)} months</span><b>${inr(l.emi)}</b></div>`}
        <div class="stat"><span>Documents</span><b>${docs.filter(d => !d.skipped).length}${f.docsPdf ? ' + PDF' : ''}</b></div>
        <div class="stat"><span>Readiness${r.provisional ? ' (est.)' : ''}</span><b>${esc(r.score ?? '—')}<small style="font-size:13px;opacity:.8">/100</small></b></div>
      </div>
    </section>
    ${clash.length ? `<div class="note bad" role="alert">${ic('alert')}<span><b>Check identity:</b> the name on ${esc(clash.map(d => `${DOCNAME[d.id] || d.id} (${d.name})`).join(', '))} does not match the applicant${clash.some(d => d.ownerConfirmed) ? '. The owner says it is theirs' : ''}. See the original documents.</span></div>` : ''}
    ${edited.length ? `<div class="note warn" role="alert">${ic('alert')}<span><b>Check the name:</b> ${esc(edited.map(d => `${DOCNAME[d.id] || d.id} says ${d.name}, but the photo was read as ${d.readName}`).join('; '))}. See the original.</span></div>` : ''}
    ${qc ? `<div class="note warn" role="alert">${ic('alert')}<span><b>Check the amount:</b> the quotation${quote.vendor ? ` from ${esc(quote.vendor)}` : ''} is ${inr(qc.quote)} but the loan is ${inr(qc.loan)}. ${qc.kind === 'over' ? `Ask how the owner will pay the other ${inr(qc.gap)}.` : 'Banks usually lend only up to the quotation.'}</span></div>` : ''}

    <div id="trackSlot" class="noprint"></div>
    <div class="tabs noprint" role="tablist" aria-label="Sections of the file">${TABS.map(([k, t, i], n) => `<button class="tab" role="tab" id="tab-${k}" aria-controls="p-${k}" aria-selected="${n === 0}" tabindex="${n === 0 ? 0 : -1}" data-tab="${k}">${ic(i)}${t}${k === 'docs' && f.docsPdf ? '<span class="count">PDF</span>' : ''}</button>`).join('')}</div>

    <div id="panels">
    <section class="panel" role="tabpanel" id="p-form" aria-labelledby="tab-form" tabindex="0">
      <div class="card">
        <div class="secthead"><h2>${ic('form')}For the application form</h2><button class="btn sm noprint" type="button" id="copyAll">${ic('copy')}Copy all</button></div>
        <p class="lead small">Tap copy next to a value. Take full ID numbers from the owner's original cards: Saathi keeps only the last 4 digits.</p>
        <div class="formgrid">${form.map((x, i) => `<div class="fitem"><div><span>${esc(x.label)}</span><b>${esc(x.value)}</b></div><button class="copy noprint" type="button" data-copy="${i}" aria-label="Copy ${esc(x.label)}">${ic('copy')}</button></div>`).join('')}</div>
      </div>
    </section>

    <section class="panel" role="tabpanel" id="p-docs" aria-labelledby="tab-docs" tabindex="0" hidden>
      <div class="card">
        <h2>${ic('docs')}Documents</h2>
        <p class="lead small">Photographed and checked on the owner's phone. Not KYC: see the originals.</p>
        ${pdfCard(f)}
        <h3>Details read from each document</h3>
        <ul class="doclist">${docs.map(d => `<li><span class="${d.skipped ? 'muted' : 'ok'}">${d.skipped ? '–' : ic('check')}</span><div style="flex:1;min-width:0"><b>${esc(DOCNAME[d.id] || d.id)}</b><div class="small muted">${esc(d.skipped ? 'Skipped' : [d.name, d.idLast4 && (d.id === 'pan' ? 'PAN ' + panMasked(d.idLast4) : 'last 4: ' + d.idLast4), d.vendor && d.vendor + ' · ' + inr(d.amount)].filter(Boolean).join(' · ') || '—')}</div></div>${d === quote && qc ? '<span class="chip warn">Amount differs from loan</span>' : ''}${d.flag === 'different' ? '<span class="chip bad">Name does not match</span>' : d.flag ? '<span class="chip warn">Name spelt differently</span>' : ''}${d.typed ? '<span class="chip warn">Typed by owner</span>' : ''}${d.sample ? '<span class="chip">Sample</span>' : ''}</li>`).join('') || '<li class="muted">No documents added.</li>'}</ul>
        ${(f.chosen?.carry || []).length ? `<h3>Ask to see in original</h3><ul class="checks">${f.chosen.carry.map(x => `<li><span class="m chk">•</span><span>${esc(x)}</span></li>`).join('')}</ul>` : ''}
      </div>
    </section>

    <section class="panel" role="tabpanel" id="p-schemes" aria-labelledby="tab-schemes" tabindex="0" hidden>
      ${chosenCard(f.chosen)}
      ${catalogCard(f.catalog)}
      ${(f.schemes || []).length ? `<section class="card"><h2>${ic('check')}Bank loan rules, step by step</h2>
        <p class="lead small">Each rule links to its official source.</p>
        ${f.schemes.map(s => { const st = s.status === 'eligible' ? ['ok', 'May be eligible'] : s.status === 'check' ? ['warn', 'To confirm'] : ['bad', 'Not eligible'];
          return `<details class="scheme" ${s.status === 'eligible' ? 'open' : ''}><summary>${esc(s.name)}<span class="chip ${st[0]}">${st[1]}</span></summary>
          <ul class="checks">${s.checks.map(c => `<li><span class="m ${c.info ? 'info' : c.ok === true ? 'ok' : c.ok === false ? 'no' : 'chk'}">${c.info ? 'i' : c.ok === true ? '✓' : c.ok === false ? '✕' : '?'}</span><span>${esc(c.text)}${c.source ? `<br><a href="${esc(c.source.url)}" target="_blank" rel="noopener" title="${esc(c.source.text)}">${esc(c.source.title)} · ${esc(c.source.section)}</a>` : ''}</span></li>`).join('')}</ul></details>`; }).join('')}</section>` : ''}
    </section>

    <section class="panel" role="tabpanel" id="p-money" aria-labelledby="tab-money" tabindex="0" hidden>
      <div class="card">
        <h2>${ic('money')}Money, last 12 months</h2>
        ${l.afford || l.emi != null ? `<div class="note ${afford[0] === 'warn' ? 'warn' : afford[0] === 'ok' ? 'ok' : ''}">${ic(afford[0] === 'warn' ? 'alert' : 'check')}<span><b>Affordability:</b> ${esc(afford[1])}${l.slowestMonth ? ` (slowest month: ${esc(l.slowestMonth)}, assumed from the type of work, not told by the owner)` : ''}.${l.keptAfterWarning ? ' The owner was advised to borrow less and chose to keep this amount.' : ''}</span></div>` : ''}
        <p class="lead small" style="margin-top:12px">${esc(SRCNAME[inc.source] || inc.note || '—')}</p>
        ${estimate ? `<div class="note warn">${ic('alert')}<span>These figures are an estimate from what the owner said. Check the owner's real bank statement.</span></div>` : ''}
        ${chart(inc.months || [])}
      </div>
    </section>

    <section class="panel" role="tabpanel" id="p-history" aria-labelledby="tab-history" tabindex="0" hidden>
      <div class="card">
        <h2>${ic('clock')}Consent and approval</h2>
        <ol class="timeline">${(f.trail || [f.consentAt && { t: f.consentAt, text: 'Owner agreed to make this file' }, f.approvedAt && { t: f.approvedAt, text: 'Owner heard the application read back and approved it' }].filter(Boolean)).map(x => `<li><time>${esc(x.t)}</time>${esc(x.text)}</li>`).join('')}</ol>
      </div>
    </section>
    </div>
    <p class="foot">Saathi is free for owners and never collects fees. It prepares the file; the bank or scheme office decides.</p>
  </div></main>`;

  // the tabs stick just under the header, whatever its height
  const bar = document.querySelector('.bar'), fitBar = () => document.documentElement.style.setProperty('--barh', bar.offsetHeight + 'px');
  fitBar(); addEventListener('resize', fitBar);
  // tabs: click, and arrow keys between tabs
  const tabs = [...document.querySelectorAll('.tab')];
  const show = k => {
    tabs.forEach(t => { const on = t.dataset.tab === k; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; document.getElementById('p-' + t.dataset.tab).hidden = !on; });
    try { sessionStorage.setItem('saathi-tab', k); } catch { /* optional */ }
  };
  document.querySelector('.tabs').addEventListener('click', e => { const t = e.target.closest('.tab'); if (t) show(t.dataset.tab); });
  document.querySelector('.tabs').addEventListener('keydown', e => {
    const i = tabs.indexOf(document.activeElement); if (i < 0 || !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault(); const n = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    tabs[n].focus(); show(tabs[n].dataset.tab);
  });
  try { const k = sessionStorage.getItem('saathi-tab'); if (k && document.getElementById('p-' + k)) show(k); } catch { /* optional */ }

  document.getElementById('printBtn').onclick = () => print();
  document.getElementById('copyAll').onclick = async e => {
    try { await navigator.clipboard.writeText(form.map(x => `${x.label}: ${x.value}`).join('\n')); e.currentTarget.lastChild.textContent = 'Copied'; } catch { /* copying is optional */ }
  };
  document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(form[Number(b.dataset.copy)].value); b.classList.add('done'); b.innerHTML = ic('check'); setTimeout(() => { b.classList.remove('done'); b.innerHTML = ic('copy'); }, 1200); } catch { /* copying is optional */ }
  }));
  document.getElementById('pdfDl')?.addEventListener('click', e => onPdf(f, 'dl', e.currentTarget));
  document.getElementById('pdfView')?.addEventListener('click', e => onPdf(f, 'view', e.currentTarget));
  trackCard(o);
}

/* A logged-in Saathi owner (the village-level operator) can track this application in their village.
   The applicant has just said their PIN; the server checks it again before copying the details. */
async function trackCard(o) {
  const slot = document.getElementById('trackSlot');
  let me; try { me = await portal('me'); } catch { return; }
  const vs = (me.villages || []).filter(v => !v.sample);   // the open demo tracks no one
  if (!me.op || !vs.length) return;
  slot.innerHTML = `<section class="card" style="border-color:var(--ink)"><h2>${ic('check')}Track in my village</h2>
    <p class="lead small">You are logged in as the Saathi owner ${esc(me.op.name)}. Tell ${esc(nameCase(o.name || 'the applicant'))}: <i>"I will track your application until the bank decides. You can ask me to delete it at any time."</i></p>
    <div class="fields">
      ${vs.length > 1 ? `<div class="field"><label for="tv">Village</label><select class="sel" id="tv">${vs.map(v => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('')}</select></div>` : ''}
      <div class="field"><label for="tph">Applicant's mobile (optional)</label><input id="tph" inputmode="tel" autocomplete="off"></div>
      <label class="check"><input type="checkbox" id="tok">The applicant agreed that I track this application until the loan is decided.</label>
    </div>
    <p class="err" id="terr" role="alert"></p>
    <button class="btn primary block" type="button" id="tbtn">${ic('check')}Track in ${esc(vs.length > 1 ? 'my village' : vs[0].name)}</button></section>`;
  document.getElementById('tbtn').addEventListener('click', async e => {
    const err = document.getElementById('terr'), btn = e.currentTarget;
    if (!document.getElementById('tok').checked) { err.textContent = 'Ask the applicant first, then tick the box.'; return; }
    btn.disabled = true; err.textContent = 'Adding…';
    try {
      const r = await portal('app-track', { villageId: document.getElementById('tv')?.value || vs[0].id, fileId: id, pin, phone: document.getElementById('tph').value.trim() });
      slot.innerHTML = `<div class="note ok">${ic('check')}<span>${r.already ? 'Already tracked in your village.' : 'Added to your village.'} <a href="/#/a/${esc(r.app.id)}">Open it in the portal</a></span></div>`;
    } catch (x) { btn.disabled = false; err.textContent = x.message; }
  });
}
if (bankApp) openForBank(); else if (/^[A-Za-z0-9_-]{22,44}$/.test(id || '')) askPin(); else fail('This QR code is not valid. Ask the owner to show it again.');
