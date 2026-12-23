// Loads the encyclopedia and answers questions about it. No drawing here.
import { L, t, today, yearsBetween, days } from './i18n.js';

const get = async p => { const r = await fetch(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); };
export const db = {};
export async function load() {
  const [africa, ng, credits, ga, gw, gn] = await Promise.all([get('data/africa.json'), get('data/nigeria.json'), get('data/credits.json').catch(() => ({})), get('data/geo/africa.json'), get('data/geo/world.json'), get('data/geo/nigeria.json')]);
  db.asOf = africa.asOf; db.countries = africa.countries; db.country = Object.fromEntries(africa.countries.map(c => [c.iso3, c]));
  db.ng = ng; db.fed = ng.federal; db.states = ng.states; db.state = Object.fromEntries(ng.states.map(s => [s.code, s])); db.slug = Object.fromEntries(ng.states.map(s => [s.slug, s]));
  db.seats = ng.seats; db.seat = Object.fromEntries(ng.seats.map(s => [s.id, s])); db.credits = credits;
  db.world = Object.fromEntries(gw.objects.shapes.geometries.map(g => [g.properties.id, g.properties]));
  // A few federal constituencies share one local government area, so one shape on the map can hold several seats.
  db.shapeSeats = Object.fromEntries(gn.objects.house.geometries.map(g => [g.properties.id, g.properties.id.split('+')]));
  db.seatShape = {}; for (const [k, v] of Object.entries(db.shapeSeats)) for (const id of v) db.seatShape[id] = k;
  for (const s of db.seats) if (s.chamber === 'senate') db.seatShape[s.id] = s.id;
  return { africa: ga, world: gw, nigeria: gn };
}

export const led = c => c.headOfState.inPowerSince || c.headOfState.since;
export const years = c => yearsBetween(led(c));
export const yearBin = y => (y < 2 ? 0 : y < 5 ? 1 : y < 10 ? 2 : y < 20 ? 3 : 4);
export const SYSTEMS = ['presidential', 'semi', 'parliament', 'monarchy', 'military'];
export const system = c => ({ presidential: 'presidential', semi_presidential: 'semi', parliamentary: 'parliament', constitutional_monarchy: 'monarchy', absolute_monarchy: 'monarchy', military: 'military', transitional: 'military' }[c.system]);
/** The last day a vote known only by month or year could fall on. */
export const latest = e => { if (!e?.date || e.precision === 'unknown') return null; if (e.precision === 'year') return e.date.slice(0, 4) + '-12-31'; if (e.precision === 'month') { const [y, m] = e.date.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); } return e.date; };
export const upcoming = c => { const e = c.nextElection; return e && latest(e) && latest(e) >= today() ? e : null; };
export const electionBin = c => { const e = upcoming(c); if (!e) return -1; const n = days(today(), e.date); return n <= 183 ? 0 : n <= 366 ? 1 : n <= 1096 ? 2 : 3; };
export const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// ---- parties
export const BIG = ['APC', 'PDP', 'ADC', 'NDC', 'LP']; // the five with their own colour; the rest share one grey and are always named
export const partyKey = p => (BIG.includes(p) ? p : 'other');
export const partyVar = p => `var(--p-${partyKey(p)})`;
export const partyName = p => L(db.fed.parties.find(x => x.abbr === p)?.name) || p || t('noParty');
/** [{ party, n, ids }] biggest first. */
export function tally(list, key = s => s.party) {
  const m = new Map(); for (const s of list) { const p = key(s); if (!p) continue; if (!m.has(p)) m.set(p, []); m.get(p).push(s.id || s.code); }
  return [...m].map(([party, ids]) => ({ party, n: ids.length, ids })).sort((a, b) => b.n - a.n || a.party.localeCompare(b.party));
}
export const chamber = (k, st) => db.seats.filter(s => s.chamber === k && (!st || s.st === st));

/** Is the data older than a vote that has since taken place? */
export const stale = () => db.fed.calendar.some(e => e.status === 'scheduled' && e.date > db.asOf && e.date < today());

const strip = s => s.normalize('NFD').replace(/[\u0300-\u036f’'`.-]/g, m => (m === '-' ? ' ' : '')).toLowerCase();
export function buildIndex() {
  const out = [], add = (go, title, sub, words, rank, icon) => out.push({ go, title, sub, rank, icon, key: strip([title, ...words].filter(Boolean).join(' | ')) });
  for (const c of db.countries) {
    const id = '#' + c.iso3.toLowerCase(), n = L(c.name);
    add(id, n, c.headOfState.name, [c.name.en, c.name.fr, c.iso3], 0, c.iso2);
    for (const [p, r] of [[c.headOfState, 'hos'], [c.headOfGovernment?.sameAsHeadOfState ? null : c.headOfGovernment, 'hog'], [c.deputy, 'deputy']]) if (p?.name) add(id, p.name, `${L(p.title) || t(r)}, ${n}`, [], 1, c.iso2);
  }
  for (const s of db.states) {
    const id = '#ng-' + s.slug, n = L(s.name);
    add(id, n, `${s.code === 'FC' ? t('minister') : t('governor')}: ${s.governor.name}`, [s.name.en, s.name.fr, L(s.capital)], 0, 'state');
    add(id, s.governor.name, `${s.code === 'FC' ? t('minister') : t('governor')}, ${n}`, [], 1, 'state'); if (s.deputy?.name) add(id, s.deputy.name, `${s.code === 'FC' ? t('dminister') : t('dgov')}, ${n}`, [], 2, 'state');
  }
  for (const s of db.seats) add(`#ng-${db.state[s.st].slug}/${s.id}`, s.name || t('vacant'), `${s.chamber === 'senate' ? t('senate') : t('houseShort')}: ${s.area}, ${L(db.state[s.st].name)}`, [s.area], 3, s.chamber);
  if (db.fed.vicePresident) add('#nga', db.fed.vicePresident.name, `${t('vp')}, Nigeria`, [], 1, 'NG');
  for (const o of db.fed.officers || []) if (o.name) add('#nga', o.name, `${L(o.role)}, Nigeria`, [], 2, 'NG');
  db.index = out;
}
export function search(q, n = 8) {
  const w = strip(q).split(/\s+/).filter(Boolean); if (!w.length) return [];
  const seen = new Set();
  return db.index.map(e => { if (!w.every(x => e.key.includes(x))) return null; const head = strip(e.title); return { e, s: e.rank + (head.startsWith(w[0]) ? 0 : head.includes(' ' + w[0]) ? 0.6 : head.includes(w[0]) ? 2 : 3) }; })
    .filter(Boolean).sort((a, b) => a.s - b.s).filter(({ e }) => { const k = e.go.split('/')[0] + e.title; return !seen.has(k) && seen.add(k); }).slice(0, n).map(x => x.e);
}
