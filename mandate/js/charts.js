// Small charts as HTML or SVG strings. Marks carry colour; words stay in ink.
import { t, num, L } from './i18n.js';
import { db, years, median, led, partyKey, partyVar, inParty } from './data.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const meter = (share, cls = '') => `<div class="meter ${cls}" aria-hidden="true"><i style="width:${Math.max(1.5, Math.min(100, share * 100)).toFixed(1)}%"></i></div>`;

/** rows: { label, sub, value, text, color, go } */
export function bars(rows) {
  const max = Math.max(...rows.map(r => r.value), 1e-9);
  return `<div class="bars">${rows.map(r => `<${r.go ? `button data-go="${r.go}"` : 'div'} class="bar"${r.hover ? ` data-hover="${esc(r.hover)}"` : ''}><b>${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</b><span class="num">${esc(r.text)}</span><i style="--w:${((r.value / max) * 100).toFixed(1)};--c:${r.color || 'var(--red)'}"></i></${r.go ? 'button' : 'div'}>`).join('')}</div>`;
}

/** parts: { key, label, n, color, hatch, act } : one bar split into parts, with a 2px gap */
export const stack = parts => `<div class="stack">${parts.map(p => `<button data-act="${p.act}" data-key="${esc(p.key)}" class="${p.hatch ? 'hatch' : ''}${p.off ? ' off' : ''}" style="--n:${p.n};--c:${p.color}" aria-label="${esc(p.label)}${t('colon')}${p.n}" title="${esc(p.label)}${t('colon')}${p.n}"></button>`).join('')}</div>`;
/** One legend entry: a button that filters, or plain text when there is nothing to filter (act 'none'). */
export const key = p => `<${p.act === 'none' ? 'span class="key"' : `button class="key${p.off ? ' off' : ''}" data-act="${p.act}" data-key="${esc(p.key)}" aria-pressed="${!!p.on}"`}><span class="sw${p.round ? ' round' : ''}${p.hatch ? ' hatch' : ''}${p.empty ? ' empty' : ''}" style="--c:${p.color}"></span><span>${esc(p.label)}</span><span class="n num">${p.n}</span></${p.act === 'none' ? 'span' : 'button'}>`;

/** Where one leader's time in power falls among all of Africa's. */
export function strip(id) {
  const W = 380, H = 74, x0 = 6, x1 = 374, y = 40, all = db.countries.map(c => ({ c, y: years(c) })).sort((a, b) => a.y - b.y);
  const top = Math.ceil(Math.max(...all.map(a => a.y)) / 10) * 10, X = v => x0 + (v / top) * (x1 - x0), med = median(all.map(a => a.y));
  const lanes = []; let dots = '', me = '';
  for (const { c, y: v } of all) {
    let k = 0; while (lanes[k] !== undefined && X(v) - lanes[k] < 7.6) k++; lanes[k] = X(v);
    const dy = y - (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 7.6;
    if (c.iso3 === id) me = `<circle cx="${X(v)}" cy="${dy}" r="6.5" fill="var(--red)" stroke="var(--surface)" stroke-width="2"/>`;
    else dots += `<circle cx="${X(v)}" cy="${dy}" r="3.2" fill="var(--mark)" stroke="var(--surface)" stroke-width="1"/>`;
  }
  const ticks = [0, 10, 20, 30, 40, 50].filter(v => v <= top).map(v => `<text x="${Math.min(x1 - 6, Math.max(x0, X(v)))}" y="${H - 1}" text-anchor="${v ? 'middle' : 'start'}">${v}</text>`).join('');
  return `<svg class="strip" viewBox="0 0 ${W} ${H}" data-strip="${id}" role="img" aria-label="${esc(t('compare'))}${t('colon')}${num(years(db.country[id]), 1)}; ${t('median')} ${num(med, 1)}"><path d="M${X(med)} 14V${H - 14}" stroke="var(--ink-3)" stroke-dasharray="2 3"/><text x="${X(med) + 5}" y="12">${t('median')} ${num(med, 1)}</text>${dots}${me}${ticks}</svg>`;
}
/** Nearest dot in a strip, for hover. */
export function stripAt(svg, clientX, clientY) {
  const r = svg.getBoundingClientRect(), W = 380, x = ((clientX - r.left) / r.width) * W, all = db.countries.map(c => ({ c, y: years(c) })), top = Math.ceil(Math.max(...all.map(a => a.y)) / 10) * 10;
  const v = ((x - 6) / 368) * top; return clientY > r.top + 8 ? all.reduce((a, b) => (Math.abs(b.y - v) < Math.abs(a.y - v) ? b : a)).c : null;
}

/** Seats laid out as rows of a half circle, filled party by party from left to right. */
export function hemiSeats(n, rows, r0, r1) {
  const radii = Array.from({ length: rows }, (_, i) => r0 + ((r1 - r0) * i) / (rows - 1)), sum = radii.reduce((a, b) => a + b, 0);
  const per = radii.map(r => Math.round((n * r) / sum)); per[rows - 1] += n - per.reduce((a, b) => a + b, 0);
  const pts = []; radii.forEach((r, i) => { for (let k = 0; k < per[i]; k++) { const a = Math.PI * (1 - (per[i] > 1 ? k / (per[i] - 1) : 0.5)); pts.push({ a, x: 190 + r * Math.cos(a), y: 190 - r * Math.sin(a) }); } });
  return pts.sort((p, q) => q.a - p.a || p.y - q.y);
}
export function hemicycle(list, total, only) {
  const senate = total < 200, pts = senate ? hemiSeats(total, 5, 92, 178) : hemiSeats(total, 9, 74, 182), r = senate ? 6.6 : 4.7;
  const order = s => (s.status === 'vacant' ? 1e6 : 0), size = {}; for (const s of list) if (s.party) size[s.party] = (size[s.party] || 0) + 1;
  const sorted = [...list].sort((a, b) => order(a) - order(b) || (partyKey(a.party) === 'other') - (partyKey(b.party) === 'other') || (size[b.party] || 0) - (size[a.party] || 0) || (a.party || '').localeCompare(b.party || '') || a.st.localeCompare(b.st));
  const who = s => (s.status === 'vacant' ? 'vacant' : s.party);
  const dots = sorted.map((s, i) => { const p = pts[i], off = !inParty(who(s), only); return `<circle data-seat="${s.id}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" ${s.status === 'vacant' ? 'fill="none" stroke="var(--mark)" stroke-width="1.4" stroke-dasharray="2.4 2"' : `fill="${partyVar(s.party)}"`}${off ? ' opacity=".14"' : ''}/>`; }).join('');
  const n = list.filter(s => inParty(who(s), only)).length;
  return `<svg class="hemi" viewBox="0 0 380 200" role="img" aria-label="${esc(t(senate ? 'senate' : 'house'))}">${dots}<text x="190" y="172" font-size="${senate ? 40 : 36}">${n}</text><text class="cap" x="190" y="190">${esc(only ? ({ vacant: t('vacant'), other: t('other') }[only] || only) : t('seats'))}</text></svg>`;
}
export function seatAt(svg, clientX, clientY) {
  let best = null, d = 16; const m = svg.getScreenCTM(); if (!m) return null; const x = (clientX - m.e) / m.a, y = (clientY - m.f) / m.d;
  for (const c of svg.querySelectorAll('[data-seat]')) { const k = Math.hypot(c.cx.baseVal.value - x, c.cy.baseVal.value - y); if (k < d) { d = k; best = c; } }
  return best;
}
export const sinceYears = c => led(c);
export { L };
