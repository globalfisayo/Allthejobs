// Loads the encyclopedia and answers questions about it. No drawing here.
import { L, lang, t, today, yearsBetween, days } from './i18n.js';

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

const COMPASS = { North: 'Nord', South: 'Sud', East: 'Est', West: 'Ouest' };
/** A senatorial district in the reader's language: "Rivers South East" is "Rivers Sud-Est" in French. Constituencies keep the names of their local government areas. */
export const areaName = (s, l = lang) => (l === 'fr' && s.area === 'Federal Capital Territory' ? 'Territoire de la capitale fédérale' : l === 'fr' && s.chamber === 'senate' ? s.area.replace(/ (North|South)(?:[ -](East|West))?$| (East|West)$/, (_, a, b, c) => ' ' + (c ? COMPASS[c] : COMPASS[a] + (b ? '-' + COMPASS[b] : ''))) : s.area);

export const led = c => c.headOfState.inPowerSince || c.headOfState.since;
export const years = c => yearsBetween(led(c));
export const yearBin = y => (y < 2 ? 0 : y < 5 ? 1 : y < 10 ? 2 : y < 20 ? 3 : 4);
export const SYSTEMS = ['presidential', 'semi', 'parliament', 'monarchy', 'military'];
export const system = c => ({ presidential: 'presidential', semi_presidential: 'semi', parliamentary: 'parliament', constitutional_monarchy: 'monarchy', absolute_monarchy: 'monarchy', military: 'military', transitional: 'military' }[c.system]);
/** The last day a vote known only by month or year could fall on. */
export const latest = e => { if (!e?.date || e.precision === 'unknown') return null; if (e.precision === 'year') return e.date.slice(0, 4) + '-12-31'; if (e.precision === 'month') { const [y, m] = e.date.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); } return e.date; };
export const upcoming = c => { const e = c.nextElection; return e && latest(e) && latest(e) >= today() ? e : null; };
/** When this mandate should run out. Known only by year, the best guess is a full term after the last vote, kept inside that year. */
export const termEnd = c => {
  const e = c.nextElection, end = latest(e), a = c.lastElection?.date, n = c.term?.years; if (e.precision !== 'year' || !a || !n) return end;
  const y = e.date.slice(0, 4), d = +a.slice(0, 4) + n + a.slice(4); return d < y ? y + '-01-01' : d > end ? end : d;
};
/** A vote was due and the day has gone by, so this record may be out of date. */
export const passed = c => { const d = latest(c.nextElection); return !!d && d < today(); };
/** Does the next vote decide who leads? In Eswatini it only renews a chamber under the king. */
export const leaderVote = c => { const e = upcoming(c); return e && e.choosesLeader !== false ? e : null; };
export const electionBin = c => { const e = leaderVote(c); if (!e) return -1; const n = days(today(), termEnd(c)); return n <= 183 ? 0 : n <= 366 ? 1 : n <= 1096 ? 2 : 3; };
export const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// ---- parties
export const BIG = ['APC', 'PDP', 'ADC', 'NDC', 'APM']; // the five with their own colour; the rest share one grey and are always named
/** Does party p belong to the one picked in a legend? 'other' stands for all the small ones together. */
export const inParty = (p, pick) => !pick || p === pick || (pick === 'other' && !!p && p !== 'vacant' && !BIG.includes(p));
export const partyKey = p => (BIG.includes(p) ? p : 'other');
export const partyVar = p => `var(--p-${partyKey(p)})`;
export const partyName = p => L(db.fed.parties.find(x => x.abbr === p)?.name) || p || t('noParty');
const OFFICE = { INEC: { en: 'Independent National Electoral Commission', fr: 'Commission électorale nationale indépendante' }, FCT: { en: 'Federal Capital Territory, around Abuja', fr: 'Territoire de la capitale fédérale, autour d’Abuja' }, ECOWAS: { en: 'Economic Community of West African States', fr: 'Communauté économique des États de l’Afrique de l’Ouest' }, CEDEAO: { en: 'Economic Community of West African States', fr: 'Communauté économique des États de l’Afrique de l’Ouest' } };
/** What initials stand for, or '' when they are not ones a Nigerian page uses. */
export const meaning = a => (OFFICE[a] ? L(OFFICE[a]) : a !== 'Accord' && L([...db.fed.parties, ...db.fed.historicParties].find(p => p.abbr === a)?.name)) || '';
/** [{ party, n, ids }] biggest first. */
export function tally(list, key = s => s.party) {
  const m = new Map(); for (const s of list) { const p = key(s); if (!p) continue; if (!m.has(p)) m.set(p, []); m.get(p).push(s.id || s.code); }
  return [...m].map(([party, ids]) => ({ party, n: ids.length, ids })).sort((a, b) => b.n - a.n || a.party.localeCompare(b.party));
}
export const chamber = (k, st) => db.seats.filter(s => s.chamber === k && (!st || s.st === st));

/** Last possible day of a calendar entry, which may be known only by month. */
export const lastDay = e => latest({ date: e.date, precision: e.date.length === 7 ? 'month' : 'day' });
const isVote = e => /election/i.test(e.event.en);
export const nextNational = () => db.fed.calendar.find(e => e.status === 'scheduled' && e.level === 'federal' && isVote(e) && /president/i.test(e.event.en) && e.date >= today());
/** Has a Nigerian polling day gone by since the Nigerian data was checked? */
export const stale = () => db.fed.calendar.some(e => e.status === 'scheduled' && isVote(e) && lastDay(e) > db.fed.asOf && lastDay(e) < today());

// Shorter names for the map, [English, French], and other names people search for.
export const SHORT = { COD: ['DR Congo', 'RD Congo'], CAF: ['CAR', 'RCA'], COG: ['Congo', 'Congo'], GNQ: ['Eq. Guinea', 'Guinée éq.'], SSD: ['S. Sudan', 'Soudan du S.'], ESH: ['W. Sahara', 'Sahara occ.'], CIV: ['Ivory Coast', 'Côte d’Iv.'], ZAF: ['S. Africa', 'Afr. du Sud'], BFA: ['Burkina', 'Burkina'] };
const ALIAS = { COD: ['DRC', 'RDC', 'Congo-Kinshasa', 'Zaire'], COG: ['Congo-Brazzaville'], SWZ: ['Swaziland'], CPV: ['Cape Verde', 'Cap-Vert'], CIV: ['Côte d’Ivoire'], ZAF: ['RSA'] };

/** For matching what people type: no accents, apostrophes or hyphens. */
export const strip = s => s.normalize('NFD').replace(/[\u0300-\u036f’'`.-]/g, m => (m === '-' ? ' ' : '')).toLowerCase();
export function buildIndex() {
  const out = [], add = (go, title, sub, words, rank, icon) => out.push({ go, title, sub, rank, icon, names: rank ? [] : [title, ...words].filter(Boolean).map(strip), key: strip([title, ...words].filter(Boolean).join(' | ')) });
  for (const c of db.countries) {
    const id = '#' + c.iso3.toLowerCase(), n = L(c.name);
    add(id, n, c.headOfState.name, [c.name.en, c.name.fr, ...(c.iso3 === 'NGA' ? [] : [c.capital?.en, c.capital?.fr]), c.iso3, ...(SHORT[c.iso3] || []), ...(ALIAS[c.iso3] || [])], 0, c.iso2);
    for (const [p, r] of [[c.headOfState, 'hos'], [c.headOfGovernment?.sameAsHeadOfState ? null : c.headOfGovernment, 'hog'], [c.deputy, 'deputy']]) if (p?.name) add(id, p.name, `${L(p.title) || t(r)}, ${n}`, [], 1, c.iso2);
  }
  add('#esh', t('esh_name'), t('disputed'), ['Western Sahara', 'Sahara occidental', 'ESH', ...SHORT.ESH], 0, '');
  for (const s of db.states) {
    const id = '#ng-' + s.slug, n = L(s.name);
    add(id, n, `${s.code === 'FC' ? t('minister') : t('governor')}${t('colon')}${s.governor.name}`, [s.name.en, s.name.fr, L(s.capital), s.code === 'FC' ? 'FCT' : ''], 0, 'state');
    add(id, s.governor.name, `${s.code === 'FC' ? t('minister') : t('governor')}, ${n}`, [], 1, 'state'); if (s.deputy?.name) add(id, s.deputy.name, `${s.code === 'FC' ? t('dminister') : t('dgov')}, ${n}`, [], 2, 'state');
  }
  for (const s of db.seats) add(`#ng-${db.state[s.st].slug}/${s.id}`, s.name || t('vacant'), `${s.chamber === 'senate' ? t('senate') : t('houseShort')}${t('colon')}${areaName(s)}, ${L(db.state[s.st].name)}`, [s.area, areaName(s, 'fr')], 3, s.chamber);
  if (db.fed.vicePresident) add('#nga', db.fed.vicePresident.name, `${t('vp')}, Nigeria`, [], 1, 'NG');
  for (const o of db.fed.officers) if (o.name) add('#nga/o' + o.order, o.name, `${L(o.role)}, Nigeria`, [], 2, 'NG');
  for (const b of db.fed.ballot2027) for (const [n, k] of [[b.name, 'cand'], [b.runningMate, 'mate']]) if (n) add('#nga-elections', n, t(k, { p: b.party }), [], 2, 'NG');
  for (const p of db.fed.pastLeaders) add('#nga-history', p.name, `${L(p.title)}, ${p.from.slice(0, 4)}–${p.to?.slice(0, 4) || ''}`, [], 2, 'NG');
  db.index = out;
}
export function search(q, n = 8) {
  const w = strip(q).split(/\s+/).filter(Boolean); if (!w.length) return [];
  const seen = new Set(), whole = w.join(' ');
  return db.index.map(e => { if (!w.every(x => e.key.includes(x))) return null; const head = strip(e.title); return { e, s: e.names.includes(whole) ? -1 : e.rank + (head.startsWith(w[0]) ? 0 : head.includes(' ' + w[0]) ? 0.6 : head.includes(w[0]) ? 2 : 3) }; })
    .filter(Boolean).sort((a, b) => a.s - b.s).filter(({ e }) => { const k = e.go.split('/')[0] + e.title; return !seen.has(k) && seen.add(k); }).slice(0, n).map(x => x.e);
}
