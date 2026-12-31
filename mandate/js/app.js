// Wires the map, the panel, the address bar and the controls together.
import { t, L, lang, setLang, dur, today } from './i18n.js';
import { db, load, years, yearBin, SYSTEMS, system, electionBin, passed, BIG, partyKey, inParty, SHORT, areaName, tally, chamber, strip, buildIndex, search } from './data.js';
import * as P from './panels.js';
import { esc, key, seatAt, stripAt } from './charts.js';
import { Scene } from './scene.js';

const $ = s => document.querySelector(s), root = document.documentElement, body = $('#body'), tip = $('#tip');
const store = { get(k) { try { return localStorage.getItem('mandate-' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('mandate-' + k, v); } catch { /* private window */ } } };
const ui = { flat: store.get('view') === '2d', lens: 'years', only: null, bin: null, sort: 'years', gov: null, chamber: 'senate', party: null };
let route = { level: 'africa' }, scene = null, css = {};
const phone = () => innerWidth <= 820;

// ---- addresses: #africa #world #ken #nga #nga-assembly #ng-lagos (and, inside the app only, #ng-lagos/LA-S1)
function parse(h) {
  const [b, seat] = h.replace(/^#/, '').split('/'), base = b.toLowerCase(), ng = /^nga(?:-(\w+))?$/.exec(base), st = /^ng-(.+)$/.exec(base);
  if (ng && (!ng[1] || P.TABS.includes(ng[1]))) return { level: 'nigeria', tab: ng[1] || 'overview', seat, base: ng[1] ? base : 'nga' };
  if (st && db.slug[st[1]]) return { level: 'state', id: db.slug[st[1]].code, seat, base };
  const iso = base.toUpperCase(); if (iso === 'ESH' || db.country[iso]) return { level: 'country', id: iso, base };
  return { level: base === 'world' ? 'world' : 'africa', base: base === 'world' ? 'world' : 'africa' };
}
/** Redrawing a list destroys the button that was just pressed: put keyboard focus on its replacement, or on the new heading. */
function keepFocus(fn) {
  const el = document.activeElement, box = el?.closest?.('#body,#legend,#lenses,#crumbs'), sel = box && ['act', 'key', 'go', 'lens'].filter(k => el.dataset[k] != null).map(k => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('');
  const kind = el?.classList.contains('key') ? '.key' : ''; // the same filter is also a segment of the bar above
  fn(); if (!box || document.activeElement !== document.body) return;
  const same = sel && (box.querySelector(kind + sel) || box.querySelector(sel)); if (same) same.focus({ preventScroll: true }); else toHeading();
}
function toHeading() { const h = body.querySelector('h2'); h.tabIndex = -1; h.focus({ preventScroll: true }); }
const go = (h, o) => keepFocus(() => show(h, o));
const here = () => (route.level === 'country' ? 'africa:' + route.id : route.level === 'nigeria' ? 'africa:NGA' : route.level === 'state' ? 'states:' + route.id : route.level);
const seen = {}; // how each page was left, so that going back finds it that way
const links = () => [...body.querySelectorAll('[data-go]')];
const leave = () => { if (!route.base) return; const at = links(), i = at.indexOf(document.activeElement); seen[route.base] = { y: body.scrollTop, typed: typed(), gov: ui.gov, party: ui.party, chamber: ui.chamber, bin: ui.bin, row: i < 0 ? null : [i, at[i].dataset.go] }; };
/** Put the keyboard back on the row that was opened, not at the top of the page. */
const refocus = ([i, go]) => { const at = links(); (at[i]?.dataset.go === go ? at[i] : at.find(e => e.dataset.go === go))?.focus({ preventScroll: true }); };
/** write: put the page in the address bar. Off when the address is where we came from, or Back would be trapped. back: return to the page as it was left. */
function show(h, { fly = true, write = true, back, ms, keep } = {}) {
  leave(); const was = route; route = parse(h); const old = back && was.base !== route.base && seen[route.base]; const votes = r => r.level === 'nigeria' && r.tab === 'elections';
  if (votes(was) !== votes(route)) ui.bin = null; // that legend has its own scale
  if (route.seat) ui.chamber = db.seat[route.seat]?.chamber || ui.chamber;
  if (route.level !== 'nigeria') { ui.gov = null; ui.party = null; } else { ui.tab = '#' + route.base; if (route.tab !== was.tab) { ui.gov = null; ui.party = null; } }
  if (old) { ui.gov = old.gov; ui.party = old.party; if (route.level === 'nigeria' || (route.level === 'state' && !route.seat)) ui.chamber = old.chamber; if (votes(route)) ui.bin = old.bin; }
  if (write && location.hash !== '#' + route.base) location.hash = '#' + route.base;
  const same = was.level === route.level && was.id === route.id;
  render(keep || (same && was.tab === route.tab)); if (old) { retype(old.typed); if (old.row) refocus(old.row); body.scrollTop = old.y; const at = document.activeElement; if (old.row && body.contains(at)) at.scrollIntoView({ block: 'nearest' }); }
  chrome(); inset(); mapLevel(); hideTip();
  if (scene && fly && (!(same && route.level === 'nigeria') || scene.own)) { scene.frame(here(), ms ?? 1300); spinButton(); } // tabs of one country share a view, unless the key now needs more room
  if (route.seat) flash(route.seat);
  $('#say').textContent = body.querySelector('h2')?.textContent || '';
}
addEventListener('hashchange', () => { const r = parse(location.hash); if (r.base === route.base && !r.seat) return; /* already there: we wrote it ourselves */ go(location.hash || '#africa', { write: false, back: true }); });

// ---- panel
function render(keepScroll) {
  const y = body.scrollTop;
  body.innerHTML = route.level === 'nigeria' ? P.nigeria(route.tab, ui) : route.level === 'state' ? P.state(route.id, ui) : route.level === 'country' ? P.country(route.id) : P.africa(ui);
  const shown = [...body.querySelectorAll('img.face')].map(i => i.getAttribute('src').split('/').pop()), cr = Object.entries(db.credits).filter(([, c]) => shown.includes(c.file));
  if (cr.length) body.insertAdjacentHTML('beforeend', `<section><details><summary>${t('photos')} (${cr.length})</summary><ul class="src">${cr.map(([n, c]) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(n)}${t('colon')}${esc(c.by)}, ${esc(c.licence)}</a></li>`).join('')}</ul></details></section>`);
  body.scrollTop = keepScroll ? y : 0;
  if (keepScroll) for (const e of body.children) e.style.animation = 'none';
}
function flash(id) {
  requestAnimationFrame(() => { const el = document.getElementById('seat-' + id); if (!el) return; el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); if (db.seat[id]) scene?.setHot({ layer: db.seat[id].chamber, id: db.seatShape[id] }); });
}

// ---- header, breadcrumbs, lenses, legend
const chev = '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg>';
function chrome() {
  root.lang = lang; document.title = route.level === 'country' ? `${route.id === 'ESH' ? t('esh_name') : L(db.country[route.id].name)} · ${t('brand')}` : route.level === 'state' ? `${L(db.state[route.id].name)} · ${t('brand')}` : route.level === 'nigeria' ? `${t('nigeria')} · ${t('brand')}` : `${t('brand')}${t('colon')}${t('af_title').replace(/^./, c => c.toLowerCase())}`;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  const inNg = route.level === 'nigeria' || route.level === 'state', path = [['#world', t('world')]];
  if (route.level !== 'world') path.push(['#africa', t('africa')]);
  if (route.level === 'country') path.push(['', route.id === 'ESH' ? t('esh_name') : L(db.country[route.id].name)]);
  if (inNg) path.push(['#nga', t('nigeria')]); if (route.level === 'state') path.push(['', L(db.state[route.id].name)]);
  $('#crumbs').innerHTML = path.map(([h, n], i) => (i === path.length - 1 ? `<span aria-current="page">${esc(n)}</span>` : `<button data-go="${h}">${esc(n)}</button>${chev}`)).join('');
  $('#lenses').innerHTML = inNg ? '' : ['years', 'system', 'election'].map(k => `<button class="pill" data-lens="${k}" aria-pressed="${ui.lens === k}">${t('lens_' + k)}</button>`).join('');
  for (const b of document.querySelectorAll('[data-view]')) { b.setAttribute('aria-pressed', (b.dataset.view === '2d') === ui.flat); b.setAttribute('aria-label', t('view' + b.dataset.view)); b.title = t('view' + b.dataset.view); }
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang);
  const q = $('#q'); q.placeholder = t('search'); q.setAttribute('aria-label', t('searchLabel'));
  for (const [s, k] of [['#mode', 'mode'], ['[data-act=home]', 'home'], ['[data-act=in]', 'zoomIn'], ['[data-act=out]', 'zoomOut']]) { const e = $(s); e.title = t(k); e.setAttribute('aria-label', t(k)); }
  $('#stage canvas').setAttribute('aria-label', t('mapLabel')); $('#grip').setAttribute('aria-label', t('sheet'));
  for (const [s, k] of [['[data-group=view]', 'g_view'], ['[data-group=lang]', 'g_lang'], ['#lenses', 'g_lens'], ['#hits', 'g_hits'], ['#crumbs', 'g_crumbs']]) $(s).setAttribute('aria-label', t(k));
  spinButton(); legend(); keepOut();
}
/** Map names stay clear of everything that floats above the map. */
function keepOut() {
  if (!scene) return; const c = $('#crumbs').lastElementChild?.getBoundingClientRect(), out = c ? [[0, 0, c.right + 6, c.bottom + 4]] : [];
  for (const e of document.querySelectorAll('.brand,#lenses .pill,#tools .card,#legend,.top .search,.top .seg,.top .pill' + (phone() ? '' : ',#panel'))) { const r = e.getBoundingClientRect(); if (r.width) out.push([r.left - 3, r.top - 1, r.right + 3, r.bottom + 1]); }
  if (phone()) out.push([0, innerHeight - sheet.px(sheet.at), innerWidth, innerHeight]); // the sheet may still be moving
  scene.keepOut = out; scene.wake();
}
function spinButton() {
  const b = $('[data-act=spin]'), on = scene?.canSpin, k = on ? 'spinStop' : 'spinGo'; b.hidden = !scene || ui.flat || !['africa', 'world'].includes(route.level); b.title = t(k); b.setAttribute('aria-label', t(k));
  b.innerHTML = `<svg class="i" viewBox="0 0 16 16" aria-hidden="true">${on ? '<path d="M5.5 3.5v9M10.5 3.5v9"/>' : '<path d="M5 3.2v9.6l7.6-4.8z"/>'}</svg>`;
}
const mapSeats = () => (route.level === 'state' || (route.level === 'nigeria' && route.tab === 'assembly') ? ui.chamber : null);
function legend() {
  const inNg = route.level === 'nigeria' || route.level === 'state', head = (a, b) => `<h2>${a}</h2>${b ? `<p>${b}</p>` : ''}`;
  let h;
  const ramp = (n, pre, val, prefix) => `<div class="ramp">${Array.from({ length: n }, (_, i) => `<button data-act="bin" data-key="${i}" class="${ui.bin != null && ui.bin !== i ? 'off' : ''}" aria-pressed="${ui.bin === i}"><i style="background:var(--${pre}${i})"></i>${t(prefix + i)}</button>`).join('')}</div>`;
  const plain = (label, wide) => key({ label, color: 'var(--none)', hatch: wide, act: 'none', wide }), abuja = plain(t('leg_fct')), sahara = plain(t('disputed'), true);
  if (inNg) {
    if (route.level === 'nigeria' && route.tab === 'elections') {
      const late = db.states.filter(passed).length;
      h = head(t('leg_gov')) + ramp(4, 'e', null, 'e') + `<div class="keys">${late ? key({ label: t('leg_late'), n: late, color: 'var(--mark)', hatch: true, act: 'none' }) : ''}${abuja}</div>`;
    }
    else {
      const k = mapSeats(), list = k ? chamber(k, route.level === 'state' ? route.id : null) : db.states.filter(s => s.code !== 'FC'), of = k ? P.seatKey : P.govParty, raw = tally(list, of), parts = raw.filter(p => BIG.includes(p.party)), rest = raw.filter(p => !BIG.includes(p.party) && p.party !== 'vacant'), vac = raw.find(p => p.party === 'vacant'), mixed = k === 'house' ? Object.values(db.shapeSeats).filter(ids => twoParties(ids.map(i => db.seat[i])) && (route.level !== 'state' || db.seat[ids[0]].st === route.id)).length : 0;
      const act = route.level === 'state' ? 'none' : k ? 'party' : 'gov', cur = k ? ui.party : ui.gov, item = (p, label, color, hatch) => key({ key: p.party, label, n: p.n, color, act, hatch, on: cur === p.party, off: !inParty(p.party, cur) && !(p.party === 'other' && inParty(cur, 'other')) });
      h = head(k ? t(k) : t('gov_by_party')) + `<div class="keys">${parts.map(p => item(p, p.party, `var(--p-${partyKey(p.party)})`)).join('')}${rest.length ? item({ party: rest.length === 1 ? rest[0].party : 'other', n: rest.reduce((a, b) => a + b.n, 0) }, rest.length > 3 && phone() ? t('other') : rest.map(r => r.party).join(', '), 'var(--p-other)') : ''}${vac ? item(vac, t('vacant'), 'var(--mark)', true) : ''}${mixed ? key({ label: t('mixed'), n: mixed, color: 'var(--ink-3)', hatch: true, act: 'none' }) : ''}${k ? '' : abuja}</div>`;
    }
  } else if (ui.lens === 'system') h = head(t('lens_system'), t('lens_system_sub')) + `<div class="keys">${SYSTEMS.map(k => key({ key: k, label: t('l_' + k), n: db.countries.filter(c => system(c) === k).length, color: `var(--s-${k})`, hatch: k === 'military', act: 'system', on: ui.only === k, off: ui.only && ui.only !== k })).join('')}${sahara}</div>`;
  else h = head(t('lens_' + ui.lens), t(`lens_${ui.lens}_sub`)) + (ui.lens === 'years' ? ramp(5, 'y', null, 'y') + `<div class="keys">${sahara}</div>` : ramp(4, 'e', null, 'e') + `<div class="keys"><button class="key${ui.bin != null && ui.bin !== -1 ? ' off' : ''}" data-act="bin" data-key="-1" aria-pressed="${ui.bin === -1}"><span class="sw hatch" style="--c:var(--mark)"></span><span>${t(db.countries.some(passed) ? 'eLate' : 'eNone')}</span><span class="n num">${db.countries.filter(c => electionBin(c) < 0).length}</span></button>${sahara}</div>`);
  $('#legend').innerHTML = h; $('#legend').classList.toggle('tight', inNg);
}

// ---- colours on the map
function theme() {
  const cs = getComputedStyle(root), v = n => cs.getPropertyValue('--' + n).trim(); css = {};
  for (const n of ['y0', 'y1', 'y2', 'y3', 'y4', 'e0', 'e1', 'e2', 'e3', 'none', 'mark', ...SYSTEMS.map(s => 's-' + s), ...[...BIG, 'other'].map(p => 'p-' + p)]) css[n] = v(n);
  scene?.setTheme({ ocean: v('ocean'), grid: v('grid'), land: v('land'), gap: v('gap'), none: v('none'), ink: v('ink'), glow: v('glow'), glowAlpha: +v('glow-a'), glowFall: +v('glow-fall'), glowDrop: +v('glow-drop') });
}
const twoParties = list => new Set(list.map(P.seatKey)).size > 1;
function seatPaint(id) {
  const list = (db.shapeSeats[id] || [id]).map(i => db.seat[i]).filter(Boolean); if (!list.length) return null;
  const on = ui.party ? list.find(s => inParty(P.seatKey(s), ui.party)) : null, s = on || list.find(s => s.status !== 'vacant') || list[0];
  return { color: s.status === 'vacant' ? css.mark : css['p-' + partyKey(s.party)], hatch: s.status === 'vacant' || twoParties(list), dim: ui.party && !on };
}
const paint = {
  africa(id) {
    const c = db.country[id]; if (!c) return { color: css.none, hatch: id === 'ESH' };
    if (ui.lens === 'system') { const s = system(c); return { color: css['s-' + s], hatch: s === 'military', dim: ui.only && ui.only !== s }; }
    if (ui.lens === 'election') { const b = electionBin(c); return { color: b < 0 ? css.mark : css['e' + b], hatch: b < 0, dim: ui.bin != null && ui.bin !== b }; }
    const b = yearBin(years(c)); return { color: css['y' + b], dim: ui.bin != null && ui.bin !== b };
  },
  states(code) {
    const s = db.state[code];
    if (route.level === 'nigeria' && route.tab === 'elections') { const b = electionBin(s), late = passed(s); return { color: late ? css.mark : b < 0 ? css.none : css['e' + b], hatch: late, dim: ui.bin != null && ui.bin !== b }; }
    if (code === 'FC') return { color: css.none, dim: !!ui.gov }; // a minister, not a governor
    const p = s.governor.party; return { color: css['p-' + partyKey(p)], dim: !inParty(p, ui.gov) };
  },
  senate: seatPaint, house: seatPaint,
};
function mapLevel() { if (!scene) return; scene.setLevel({ name: route.level, id: route.id, seats: mapSeats() }); spinButton(); }
function names(layer, id) {
  if (layer === 'africa') { const c = db.country[id]; return { full: id === 'ESH' ? t('esh_name') : c ? L(c.name) : id, short: SHORT[id]?.[lang === 'fr' ? 1 : 0], code: id }; }
  if (layer === 'states') return { full: id === 'FC' ? 'Abuja' : L(db.state[id].name), code: id === 'FC' ? 'FCT' : id };
  const s = (db.shapeSeats[id] || [id]).map(i => db.seat[i]), a = s.map(x => areaName(x)).join(' + ');
  return { full: a, short: s.length > 1 ? s[0].area.replace(/\s+I+$/, '') : layer === 'senate' ? a.split(' ').pop() : a.split(/[/,]/)[0].trim() }; // "Mushin" for Mushin I and II
}

// ---- hover cards
function place(x, y) {
  const w = tip.offsetWidth, h = tip.offsetHeight, X = x + 18 + w > innerWidth - 8 ? x - w - 16 : x + 18, Y = Math.max(8, Math.min(innerHeight - h - 8, y - h / 2));
  tip.style.transform = `translate(${Math.max(8, X)}px,${Y}px)`; tip.classList.add('on');
}
function hideTip() { tip.classList.remove('on'); }
const seatCard = s => (s.status === 'vacant' ? `<h3><span class="sw empty"></span>${t('vacant')}</h3><p>${esc(areaName(s))}, ${esc(L(db.state[s.st].name))}</p><p>${P.seatText(s)}</p>` : `<h3>${esc(s.name)}</h3><p>${esc(areaName(s))}, ${esc(L(db.state[s.st].name))}</p><div class="chips">${P.party(s.party, P.unsure(s) ? ' ~' : '')}</div><p>${P.seatText(s)}</p>`);
function card(h) {
  if (h.layer === 'world') { const w = db.world[h.id]; return `<h3>${esc(lang === 'fr' ? w.fr : w.en)}</h3><p>${t('later')}</p>`; }
  if (h.layer === 'africa') {
    const c = db.country[h.id]; if (!c) return h.id === 'ESH' ? `<h3>${t('esh_name')}</h3><p>${t('disputed')}</p>` : '';
    const hog = c.headOfGovernment;
    return `<h3>${P.flag(c.iso2, 1)}${esc(L(c.name))}</h3><p class="who">${esc(c.headOfState.name)}</p><p style="margin-top:0">${esc(L(c.headOfState.title))}</p>${hog?.name ? `<p class="who">${esc(hog.name)}</p><p style="margin-top:0">${esc(L(hog.title))}</p>` : ''}<dl><dt>${t('lens_years')}</dt><dd>${dur(c.headOfState.inPowerSince || c.headOfState.since, today())}</dd><dt>${t('nextVote')}</dt><dd>${esc(P.nextText(c))}</dd></dl>`;
  }
  if (h.layer === 'states') { const s = db.state[h.id], fc = h.id === 'FC'; return `<h3>${esc(L(s.name))}</h3><p class="who">${esc(s.governor.name)}</p><p style="margin-top:0">${fc ? t('minister') : t('governor')}</p>${s.governor.party ? `<div class="chips">${P.party(s.governor.party)}</div>` : ''}<dl>${s.deputy?.name ? `<dt>${P.agree('deputy', s.deputy.title)}</dt><dd>${esc(s.deputy.name)}</dd>` : ''}<dt>${t('senate')}</dt><dd>${chamber('senate', h.id).length}</dd><dt>${t('houseShort')}</dt><dd>${chamber('house', h.id).length}</dd>${s.nextElection?.date ? `<dt>${t('nextVote')}</dt><dd>${esc(P.nextText(s))}</dd>` : ''}</dl>`; }
  return (db.shapeSeats[h.id] || [h.id]).map(i => seatCard(db.seat[i])).join('<hr style="border:0;border-top:1px solid var(--line);margin:8px 0">');
}
let lastTip = '';
function showTip(html, x, y, id) { if (id !== lastTip || !tip.innerHTML) { tip.innerHTML = html; lastTip = id; } place(x, y); }

let fade = 0;
function picked(h, x, y) {
  if (!h) return hideTip();
  if (h.layer === 'world') { showTip(card(h), x, y, h.id); clearTimeout(fade); fade = setTimeout(hideTip, 2400); return; } // touch has no hover
  if (phone() && sheet.at === 'peek') sheet.to('half'); // show the answer to the tap
  if (h.layer === 'africa') return go(h.id === 'NGA' ? '#nga' : '#' + h.id.toLowerCase());
  if (h.layer === 'states') return go('#ng-' + db.state[h.id].slug);
  const s = db.seat[(db.shapeSeats[h.id] || [h.id])[0]];
  if (route.level === 'state') flash(s.id); else go(`#ng-${db.state[s.st].slug}/${s.id}`);
}
/** Zooming is also navigation: far enough in opens Nigeria or a state, far enough out climbs back up. */
function zoomed() {
  spinButton();
  // Leave only when clearly farther out than the view this page opened with, which on a phone can be far out already.
  const d = scene.view.dist, u = scene.under(), out = (id, min) => d > Math.max(min, scene.framed === id ? Math.min(scene.framedDist * 1.2, scene.view.maxDist * 0.98) : 0);
  if (route.level === 'state') { if (out('states:' + route.id, 0.42)) go(ui.tab || '#nga-states', { fly: false, back: true }); }
  else if (route.level === 'nigeria') { if (out('africa:NGA', 1.25)) go('#africa', { fly: false, back: true }); else if (d < 0.075 && u) { const st = u.layer === 'states' ? u.id : db.seat[(db.shapeSeats[u.id] || [u.id])[0]]?.st; if (st) go('#ng-' + db.state[st].slug, { fly: false }); } }
  else if (d < 0.52 && u?.id === 'NGA') go('#nga', { fly: false });
  else if (route.level === 'country' && out('africa:' + route.id, 2.4)) go('#africa', { fly: false, back: true });
}

// ---- phone sheet
const sheet = {
  at: 'half', px(k) { return k === 'peek' ? 132 : k === 'half' ? Math.round(innerHeight * 0.42) : innerHeight - 60; },
  to(k) { this.at = k; document.body.dataset.sheet = k; root.style.setProperty('--sheet', this.px(k) + 'px'); $('#grip').setAttribute('aria-expanded', k === 'full'); inset(true); },
};
function inset(recentre) {
  if (!scene) return; keepOut(); const inNg = ['nigeria', 'state'].includes(route.level), key = $('#legend').offsetHeight, low = innerHeight < 480, under = $('.sub').getBoundingClientRect().bottom;
  if (phone()) { const s = Math.min(sheet.px(sheet.at), sheet.px('half')); scene.setInset(low ? { top: under + 4, right: 0, bottom: s, left: $('#legend').offsetWidth + 16 } : { top: under + 4, right: 0, bottom: s + key + 14, left: 0 }, recentre); } // held sideways, the key stands beside the map
  else scene.setInset({ top: low || ui.flat ? under : 60, right: (parseFloat(getComputedStyle(root).getPropertyValue('--panel')) || 0) + 24, bottom: inNg || low ? key + 28 : 12, left: 0 }, recentre);
}
/** The key has changed size: measure again, and if the camera is still ours, frame the subject in the room that is left. */
function refit() { const was = JSON.stringify(scene?.insetWant); inset(); if (scene?.own && JSON.stringify(scene.insetWant) !== was) scene.frame(here(), 600); }
{
  const g = $('#grip'), p = $('#panel'), stops = ['peek', 'half', 'full']; let y0 = null, h0 = 0, moved = false, last = null, speed = 0;
  g.addEventListener('pointerdown', e => { y0 = e.clientY; h0 = sheet.px(sheet.at); moved = false; last = null; speed = 0; g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointermove', e => { if (y0 === null) return; const d = y0 - e.clientY; if (Math.abs(d) > 4) moved = true; if (last) speed = (last.clientY - e.clientY) / Math.max(1, e.timeStamp - last.timeStamp); last = e; p.classList.add('drag'); root.style.setProperty('--sheet', Math.max(90, Math.min(innerHeight - 60, h0 + d)) + 'px'); });
  const end = e => { if (y0 === null) return; const h = h0 + y0 - e.clientY; y0 = null; p.classList.remove('drag'); if (!moved) return;
    const flick = Math.abs(speed) > 0.5 && e.timeStamp - last.timeStamp < 80; // pixels per ms
    sheet.to(flick ? stops[Math.max(0, Math.min(2, stops.indexOf(sheet.at) + Math.sign(speed)))] : stops.reduce((a, b) => (Math.abs(sheet.px(b) - h) < Math.abs(sheet.px(a) - h) ? b : a))); };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  g.addEventListener('click', () => { if (!moved) sheet.to(sheet.at === 'half' ? 'full' : 'half'); moved = false; });
}

// ---- controls
function setLens(k) {
  const had = ui.only; ui.lens = k; ui.bin = ui.only = null; if (route.level === 'nigeria' || route.level === 'state') return;
  keepFocus(() => { if (had && ['africa', 'world'].includes(route.level)) redraw(); chrome(); }); refit(); scene?.refresh();
}
/** Redraw the panel but keep what was typed in its list filter. */
const redraw = () => { const v = typed(), y = body.scrollTop; render(true); if (v) { retype(v); body.scrollTop = y; } };
const again = () => { keepFocus(() => { redraw(); legend(); }); scene?.refresh(); };
const acts = {
  spin: () => scene?.setSpin(!scene.canSpin), home: () => { scene?.frame(here(), 900); spinButton(); }, in: () => scene?.zoom(0.62), out: () => scene?.zoom(1.6),
  bin: k => { const n = +k; ui.bin = ui.bin === n ? null : n; keepFocus(legend); scene?.refresh(); },
  system: k => { const on = ui.only === k; ui.lens = 'system'; ui.bin = null; ui.only = on ? null : k; keepFocus(() => { if (['africa', 'world'].includes(route.level)) redraw(); chrome(); }); refit(); scene?.refresh(); },
  sort: k => { ui.sort = k; body.querySelectorAll('[data-act=sort]').forEach(b => b.setAttribute('aria-pressed', b.dataset.key === k)); $('#countries').innerHTML = P.countryRows(ui); filter(body.querySelector('[data-filter]')); },
  gov: k => { if (route.tab === 'states') ui.gov = ui.gov === k ? null : k; else { go('#nga-states'); ui.gov = k; } again(); }, // the page being left keeps no filter of its own
  party: k => { ui.party = ui.party === k ? null : k; again(); },
  chamber: k => { ui.chamber = k; ui.party = null; again(); mapLevel(); refit(); },
};
function filter(input) {
  if (!input) return; const q = strip(input.value).split(/\s+/).filter(Boolean), box = document.getElementById(input.dataset.filter), rows = [...box.querySelectorAll('[data-find]')];
  for (const r of rows) { const s = strip(r.dataset.find); r.hidden = !q.every(w => s.includes(w)); }
  for (const g of box.querySelectorAll('[data-group]')) g.hidden = !g.querySelector('[data-find]:not([hidden])');
  if (!input.nextElementSibling?.matches('.none')) input.insertAdjacentHTML('afterend', '<p class="fine none" role="status"></p>');
  const n = rows.filter(r => !r.hidden).length; input.nextElementSibling.textContent = n ? '' : t('nobody');
  box.style.minHeight = q.length && phone() ? '100vh' : ''; // a list that shrinks must not pull the field down under the keyboard
  if (input.dataset.filter === 'members') box.closest('section').querySelector('header .fine').textContent = t('reads', { n, m: chamber(ui.chamber).length });
}
const typed = () => body.querySelector('[data-filter]')?.value || '', retype = v => { const i = v && body.querySelector('[data-filter]'); if (i) { i.value = v; filter(i); } };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go],[data-act],[data-lens],[data-view],[data-lang]');
  const hemi = e.target.closest('.hemi'); if (hemi) { const c = seatAt(hemi, e.clientX, e.clientY); if (c) { const s = db.seat[c.dataset.seat]; go(`#ng-${db.state[s.st].slug}/${s.id}`); } return; }
  const ab = e.target.closest('abbr'); if (ab && !b) { showTip(`<h3>${esc(ab.textContent)}</h3><p>${esc(ab.title)}</p>`, e.clientX, e.clientY, 'abbr' + ab.textContent); clearTimeout(fade); fade = setTimeout(hideTip, 2400); return; } // a finger cannot hover
  const st = e.target.closest('.strip'); if (st) { const c = stripAt(st, e.clientX, e.clientY); if (c) go('#' + c.iso3.toLowerCase()); return; }
  if (!b) return; const d = b.dataset;
  if (d.go) { if (phone() && b.closest('#panel') && sheet.at === 'full') sheet.to('half'); go(d.go, { back: b.matches('.back') }); }
  else if (d.act) acts[d.act]?.(d.key);
  else if (d.lens) { setLens(d.lens); if (phone() && sheet.at === 'full') sheet.to('half'); }
  else if (d.view) { ui.flat = d.view === '2d'; store.set('view', d.view); scene?.setFlat(ui.flat); chrome(); inset(true); if (scene && ['africa', 'world'].includes(route.level)) scene.frame(route.level, 1500); }
  else if (d.lang && d.lang !== lang) { setLang(d.lang); store.set('lang', lang); lastTip = ''; hideTip(); buildIndex(); redraw(); chrome(); refit(); scene?.setNames(names); }
});
body.addEventListener('input', e => { if (e.target.dataset.filter) filter(e.target); });
// On a phone the keyboard takes half the screen: give the list the other half.
body.addEventListener('focusin', e => { if (!phone() || !e.target.dataset.filter || sheet.at === 'full') return; sheet.to('full'); setTimeout(() => e.target.scrollIntoView({ block: 'start' }), 60); });
body.addEventListener('scroll', () => { if (!scene?.over) hideTip(); }, { passive: true }); // a card about the map is not the panel's to hide
// Rows, dots and the map light each other up.
document.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return; const el = e.target;
  if (!(el instanceof Element && el.closest('.hemi'))) body.querySelector('.hemi .hot')?.classList.remove('hot');
  if (!(el instanceof Element) || el.tagName === 'CANVAS') return;
  const hemi = el.closest('.hemi'), sp = el.closest('.strip'), row = el.closest('[data-hover]');
  if (hemi) { const c = seatAt(hemi, e.clientX, e.clientY); if (c) { const s = db.seat[c.dataset.seat]; scene?.setHot({ layer: s.chamber, id: db.seatShape[s.id] }); showTip(seatCard(s), e.clientX, e.clientY, s.id); if (!c.classList.contains('hot')) { hemi.querySelector('.hot')?.classList.remove('hot'); c.classList.add('hot'); } return; } }
  if (sp) { const c = stripAt(sp, e.clientX, e.clientY); if (c) { showTip(card({ layer: 'africa', id: c.iso3 }), e.clientX, e.clientY, 'a' + c.iso3); scene?.setHot({ layer: 'africa', id: c.iso3 }); return; } }
  hideTip(); if (row) { const [layer, id] = row.dataset.hover.split(':'); scene?.setHot({ layer, id }); } else scene?.setHot(null);
});
document.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') hideTip(); });
$('#mode').addEventListener('click', () => window.setMode(root.dataset.mode === 'dark' ? 'light' : 'dark'));
new MutationObserver(theme).observe(root, { attributes: true, attributeFilter: ['data-mode'] });
addEventListener('resize', () => { keepFocus(legend); sheet.to(sheet.at); });
addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '');
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#search').classList.add('open'); $('#q').focus(); }
  if (e.key === 'Escape' && !typing) { if (route.level === 'state') go(ui.tab || '#nga-states', { back: true }); else if (route.level === 'nigeria' || route.level === 'country') go('#africa', { back: true }); }
});

// ---- search
{
  const q = $('#q'), box = $('#hits'), wrap = $('#search'); let list = [], at = 0;
  const draw = () => {
    const v = q.value.trim(); list = v ? search(v) : []; at = Math.min(at, Math.max(0, list.length - 1)); box.hidden = !v; q.setAttribute('aria-expanded', !!v);
    box.innerHTML = list.length ? list.map((e, i) => `<li role="option" id="hit${i}" data-i="${i}" aria-selected="${i === at}">${e.icon ? P.flag(e.icon.length === 2 ? e.icon : 'NG', 1) : '<span class="flag s"></span>'}<span><b>${esc(e.title)}</b><small>${esc(e.sub)}</small></span></li>`).join('') : `<li class="none" role="presentation">${esc(t('noHits', { q: v }))}</li>`;
    if (v && !list.length) $('#say').textContent = t('noHits', { q: v });
    if (list.length) q.setAttribute('aria-activedescendant', 'hit' + at); else q.removeAttribute('aria-activedescendant');
  };
  const close = () => { box.hidden = true; q.value = ''; q.setAttribute('aria-expanded', false); wrap.classList.remove('open'); q.blur(); }, take = i => { const e = list[i]; if (e) { close(); go(e.go); toHeading(); if (phone() && sheet.at === 'peek') sheet.to('half'); } };
  q.addEventListener('focus', () => { wrap.classList.add('open'); draw(); }); q.addEventListener('input', () => { at = 0; draw(); });
  q.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== q) { box.hidden = true; q.setAttribute('aria-expanded', false); wrap.classList.remove('open'); } }, 160));
  q.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); e.stopPropagation(); } else if (e.key === 'Enter') take(at); else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % Math.max(1, list.length); draw(); $('#hit' + at)?.scrollIntoView({ block: 'nearest' }); } });
  box.addEventListener('mousedown', e => e.preventDefault()); // keep the cursor in the field
  box.addEventListener('click', e => { const li = e.target.closest('[data-i]'); if (li) take(+li.dataset.i); });
  box.addEventListener('pointermove', e => { const li = e.target.closest('[data-i]'); if (li && +li.dataset.i !== at) { at = +li.dataset.i; box.querySelectorAll('[data-i]').forEach((x, i) => x.setAttribute('aria-selected', i === at)); } });
}

// ---- start
if (/Mac|iP(hone|ad)/.test(navigator.platform)) $('#hint').textContent = '⌘K';
setLang(store.get('lang') || (navigator.language || 'en').slice(0, 2));
const geo = await load().catch(e => { $('#boot').remove(); body.innerHTML = `<h2>${t('noData')}</h2><p class="lede"><button class="pill">${t('retry')}</button></p>`; body.querySelector('button').onclick = () => location.reload(); throw e; });
buildIndex();
try {
  scene = new Scene($('#stage'), geo, {
    hover: (h, x, y) => { if (!h) return hideTip(); const r = $('#stage').getBoundingClientRect(); showTip(card(h), x + r.left, y + r.top, h.layer + h.id); },
    pick: picked, zoomed, spin: spinButton,
  });
} catch (e) { console.warn(e); $('#stage canvas').remove(); $('#stage').insertAdjacentHTML('beforeend', '<p class="nogl" data-t="noGl"></p>'); $('#tools').hidden = $('[data-group=view]').hidden = true; $('#stage').insertAdjacentHTML('afterbegin', '<canvas hidden></canvas>'); }
theme(); scene?.setPaint(paint); scene?.setNames(names); sheet.to('half');
if (scene) { if (ui.flat) { scene.view.setFlat(true, 0); } Object.values(scene.l).forEach(l => l.settle()); scene.ready = true; }
const first = parse(location.hash || '#africa'), deep = !['africa', 'world'].includes(first.level);
go(location.hash || '#africa', { ms: deep ? 1700 : 2400, write: false });
$('#boot').classList.add('done'); setTimeout(() => $('#boot').remove(), 600);
window.mandate = { scene, db, go, ui };
