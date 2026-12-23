// The chat in the browser (/chat): the same bot as on WhatsApp, through /api/wa-sim.
const feed = document.getElementById('feed'), box = document.getElementById('t');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = s => esc(s).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/(^|\s)_([^_\n]+)_/g, '$1<i>$2</i>').replace(/(https?:\/\/[^\s<]+|\b[a-z0-9.-]+\.rbi\.org\.in)/g, u => `<a href="${u.startsWith('http') ? u : 'https://' + u}" target="_blank" rel="noopener">${u}</a>`);
// The dashboard opens this page with its village code, so the chat can start with one tap.
const code = (new URLSearchParams(location.search).get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
let sid = localStorage.getItem('saathi_sim') || crypto.randomUUID(); localStorage.setItem('saathi_sim', sid);
const scroll = () => { feed.scrollTop = feed.scrollHeight; };
function add(cls, html) { const d = document.createElement('div'); d.className = 'm ' + cls; d.innerHTML = html; feed.appendChild(d); scroll(); return d; }
function acts(buttons, rowsLabel) {
  const w = document.createElement('div'); w.className = 'acts';
  if (rowsLabel) {
    const open = document.createElement('button'); open.type = 'button'; open.textContent = '☰ ' + rowsLabel; w.appendChild(open);
    const rows = document.createElement('div'); rows.className = 'rows'; w.appendChild(rows);
    open.onclick = () => rows.classList.toggle('open');
    buttons.forEach(b => rows.appendChild(b));
  } else buttons.forEach(b => w.appendChild(b));
  feed.appendChild(w); scroll();
}
function btn(title, onClick) { const b = document.createElement('button'); b.type = 'button'; b.textContent = title; b.onclick = onClick; return b; }
function show(m) {
  if (m.kind === 'text') return add('in', fmt(m.text));
  if (m.kind === 'image') return add('in', `<img src="${m.src}" alt="QR code">${fmt(m.caption || '')}`);
  if (m.kind === 'buttons') { add('in', fmt(m.text)); return acts(m.buttons.map(b => btn(b.title, () => choose(b)))); }
  if (m.kind === 'list') { add('in', fmt(m.text)); return acts(m.rows.map(r => btn(r.title, () => choose(r))), m.button); }
  if (m.kind === 'link') { add('in', fmt(m.text)); const b = btn('↗ ' + m.label, () => window.open(m.url, '_blank', 'noopener')); b.title = m.url; b.dataset.url = m.url; return acts([b]); }
}
function opening() {
  feed.innerHTML = `<p class="note">Try Saathi as a business owner. ${code ? 'Tap the village code' : 'Type <b>hi</b>'} to start.<br>Use made-up details: the village dashboard shows this chat.</p>`;
  if (code) acts([btn(code, () => send({ kind: 'text', text: code }, code))]);
}
async function call(payload) {
  const r = await fetch('/api/wa-sim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid, ...payload }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) { add('in', esc(j.error || 'Error')); return []; }
  return j.messages || [];
}
async function send(input, label) {
  add('you', esc(label));
  (await call({ action: 'send', input })).forEach(show);
}
function choose(item) { send({ kind: 'choice', id: item.id, text: item.title }, item.title); }
document.getElementById('f').addEventListener('submit', e => { e.preventDefault(); const v = box.value.trim(); if (!v) return; box.value = ''; send({ kind: 'text', text: v }, v); });
document.getElementById('reset').onclick = () => { sid = crypto.randomUUID(); localStorage.setItem('saathi_sim', sid); opening(); };
opening();
setInterval(async () => { (await call({ action: 'poll' })).forEach(show); }, 3000);
