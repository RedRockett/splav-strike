// Scorecards, banner and invite links, shared by the big screen and friends' screens.
import qrcode from 'qrcode-generator';
import { totals, marks } from './score.js';
import { COLORS } from './view.js';
const $ = id => document.getElementById(id);
export function cards(players, f, cur, N) {
  $('cards').hidden = false;
  $('cards').replaceChildren(...players.map((p, i) => {
    const row = document.createElement('div'), t = totals(p.card, N); row.className = 'card' + (i === cur ? ' up' : ''); row.style.setProperty('--c', COLORS[i]);
    const nm = document.createElement('b'); nm.textContent = p.n; row.append(nm);
    for (let k = 0; k < N; k++) { const c = document.createElement('span'), a = document.createElement('i'), s = document.createElement('em'); c.className = k === f ? 'now' : ''; a.textContent = marks(p.card[k], k, N).join(' ') || '\u00a0'; s.textContent = t[k] ?? '\u00a0'; c.append(a, s); row.append(c); }
    const tot = document.createElement('strong'); tot.textContent = t.filter(v => v !== null).pop() ?? 0; row.append(tot); return row;
  }));
}
let bt = 0;
export function banner(t, big) { const b = $('banner'); b.textContent = t; b.className = t ? (big ? 'big show' : 'show') : ''; clearTimeout(bt); if (t) bt = setTimeout(() => { b.className = ''; }, 1900); }
export function qr(link) {
  const q = qrcode(0, 'M'); q.addData(link); q.make(); const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  for (const el of document.querySelectorAll('.qr')) el.innerHTML = `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" role="img" aria-label="QR code for joining with a phone"><path fill="#fff" d="M-2 -2h${n + 4}v${n + 4}h-${n + 4}z"/><path fill="#2a1430" d="${d}"/></svg>`;
}
