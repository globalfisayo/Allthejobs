// What the side panel says at each level: Africa, a country, Nigeria, a state.
import { t, L, lang, num, cut, pct, date, dur, rel, soft, today, days, span, yearsBetween } from './i18n.js';
import { db, years, areaName, yearBin, SYSTEMS, system, upcoming, leaderVote, latest, median, tally, chamber, partyVar, partyName, inParty, passed, lastDay, nextNational, meaning, stale, termEnd } from './data.js';
import { esc, meter, bars, stack, key, strip, hemicycle } from './charts.js';

const chev = '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="m10 3.5-4.5 4.5 4.5 4.5"/></svg>';
export const flag = (iso2, s) => `<img class="flag${s ? ' s' : ''}" src="img/flags/${iso2.toLowerCase()}.svg" alt="" width="${s ? 20 : 36}" height="${s ? 15 : 27}">`;
const initials = n => n.replace(/^(Dr\.?|Prof\.?|Sen\.?|Hon\.?|King|Gen\.?)\s+/i, '').split(/\s+/).filter(w => /^\p{Lu}/u.test(w)).map(w => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('');
export const face = (p, s) => { const c = db.credits[p.wiki || p.name] || db.credits[p.name]; return c ? `<img class="face${s ? ' s' : ''}" src="img/people/${c.file}" alt="" loading="lazy" width="${s ? 44 : 62}" height="${s ? 52 : 74}">` : `<span class="face none${s ? ' s' : ''}" aria-hidden="true">${esc(initials(p.name || '?'))}</span>`; };
export const party = (p, extra = '') => (p ? `<span class="chip" title="${esc(partyName(p))}"><span class="sw round" style="--c:${partyVar(p)}"></span>${esc(p)}${extra}</span>` : `<span class="chip">${t('noParty')}</span>`);
/** A text about Nigeria: its initials say what they stand for when pointed at or tapped. */
const gloss = o => { const said = new Set(); return esc(L(o)).replace(/(?<![\p{L}\d])[A-Z]{2,6}(?![\p{L}\d])/gu, a => { const m = !said.has(a) && meaning(a); said.add(a); return m ? `<abbr title="${esc(m)}">${a}</abbr>` : a; }); };
const plainParty = p => (p.party || p.partyName ? `<span class="chip" title="${esc(L(p.partyName))}">${esc(p.party || L(p.partyName))}</span>` : '');
const bornText = b => (!b ? '' : /^\d{4}-\d\d-\d\d$/.test(b) ? t('age', { n: span(b).y }) : '');
const section = (title, body, note = '') => `<section><header><h3>${title}</h3>${note ? `<span class="fine">${note}</span>` : ''}</header>${body}</section>`;
const fact = (k, v, small) => (v ? `<div><dt>${k}</dt><dd>${v}${small ? `<small>${small}</small>` : ''}</dd></div>` : '');
const back = (go, x) => `<button class="back" data-go="${go}">${chev}${esc(t('back', { x }))}</button>`;
const sources = (list, asOf) => (list?.length ? `<section><details><summary>${t('sources')} (${list.length})</summary><ul class="src">${list.map(s => { const u = typeof s === 'string' ? s : s.url; return `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc((typeof s === 'string' ? '' : s.title) || u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 70))}</a></li>`; }).join('')}</ul></details><p class="fine" style="margin-top:6px">${t('checked', { d: date(asOf || db.asOf) })}</p></section>` : '');
const oldNote = (on, asOf) => (on ? `<div class="note">${t('stale', { d: date(asOf) })}</div>` : ''), staleNote = () => oldNote(stale(), db.fed.asOf);
/** Cut to size first, then pick singular or plural: French counts anything under 2 as singular. */
const yrs = v => { const r = cut(v); return t((lang === 'fr' ? r < 2 : r === 1) ? 'yr' : 'yrs', { n: num(r, 1) }); };
const overdue = c => (passed(c) ? `${esc(soft(c.nextElection.date, c.nextElection.precision))} <span class="fine">${t('overdue')}</span>` : t('unknown'));
export const nextText = c => { const e = c.nextElection, u = upcoming(c); return u ? soft(e.date, e.precision) + (e.choosesLeader === false ? `, ${t('notLeader')}` : '') : passed(c) ? `${soft(e.date, e.precision)}, ${t('overdue')}` : t('unknown'); };

// ---- Africa
export function africa(ui) {
  const cs = db.countries, all = cs.map(years), soon = cs.filter(c => { return leaderVote(c) && days(today(), termEnd(c)) <= 366; });
  const next = cs.filter(leaderVote).sort((a, b) => latest(a.nextElection).localeCompare(latest(b.nextElection))).slice(0, 6);
  const top = [...cs].sort((a, b) => years(b) - years(a)).slice(0, 8);
  const parts = SYSTEMS.map(k => ({ key: k, label: t('s_' + k), n: cs.filter(c => system(c) === k).length, color: `var(--s-${k})`, hatch: k === 'military', act: 'system', off: ui.only && ui.only !== k, on: ui.only === k }));
  return `<div class="eyebrow">${t('africa')}</div><h2>${t('af_title')}</h2><p class="lede">${t('af_lede')}</p>${oldNote(cs.some(passed), db.asOf)}
  <div class="kpis">
    ${kpi(yrs(median(all)), t('kpi_median'), 'years')}${kpi(all.filter(y => y >= 20).length, t('kpi_20'), 'years')}
    ${kpi(soon.length, t('kpi_12'), 'election')}${kpi(parts[4].n, t('kpi_mil'), 'system')}
  </div>
  ${section(t('soon'), `<div>${next.map((c, i) => when(c.nextElection, L(c.name), `${esc(c.headOfState.name)}, ${yrs(years(c))}`, { next: !i, go: '#' + c.iso3.toLowerCase(), flag: c.iso2 })).join('')}</div>`)}
  ${section(t('longest'), bars(top.map(c => ({ label: c.headOfState.name, sub: L(c.name), value: years(c), text: yrs(years(c)), color: `var(--y${yearBin(years(c))})`, go: '#' + c.iso3.toLowerCase(), hover: 'africa:' + c.iso3 }))))}
  ${section(t('forms'), stack(parts) + `<div class="keys">${parts.map(key).join('')}</div>`)}
  <section><header><h3>${t('all54')}</h3><div class="seg" role="group" aria-label="${t('sort')}">${['name', 'years', 'vote'].map(k => `<button data-act="sort" data-key="${k}" aria-pressed="${ui.sort === k}">${t('sort_' + k)}</button>`).join('')}</div></header>
  <input class="find" data-filter="countries" aria-label="${t('filter')}" placeholder="${t('filter')}"><div class="list" id="countries" style="margin-top:8px">${countryRows(ui)}</div></section>
  <section class="fine"><p>${t('method')}</p><p style="margin-top:6px">${t('checked', { d: date(db.asOf) })}</p></section>`;
}
const kpi = (v, label, lens) => `<button class="kpi" data-lens="${lens}"><span class="num">${v}</span><span>${label}</span></button>`;
export function countryRows(ui) {
  const by = { name: (a, b) => L(a.name).localeCompare(L(b.name), lang), years: (a, b) => years(b) - years(a), vote: (a, b) => (leaderVote(a) ? latest(a.nextElection) : '9').localeCompare(leaderVote(b) ? latest(b.nextElection) : '9') }[ui.sort];
  return [...db.countries].sort(by).map(c => `<button class="item" data-go="#${c.iso3.toLowerCase()}" data-hover="africa:${c.iso3}" data-find="${esc([c.name.en, c.name.fr, c.headOfState.name, c.headOfGovernment?.name].join(' '))}">${flag(c.iso2, 1)}<span><b>${esc(L(c.name))}</b><small>${esc(c.headOfState.name)}</small></span><span class="num">${ui.sort === 'vote' ? (leaderVote(c) ? esc(soft(c.nextElection.date, c.nextElection.precision === 'day' ? 'month' : c.nextElection.precision)) : '—') : yrs(years(c))}</span></button>`).join('');
}
function when(e, title, sub, { next, go, flag: f, hover } = {}) {
  const d = e.date, exact = !e.precision || e.precision === 'day', y = d.slice(0, 4), box = e.precision === 'year' ? `<b>${y}</b>` : exact ? `<b>${+d.slice(8, 10)}</b><span>${date(d, 'mon')} ${y.slice(2)}</span>` : `<b>${date(d, 'mon').replace('.', '')}</b><span>${y}</span>`;
  const T = go ? 'button' : 'div';
  return `<${T} class="when${next ? ' next' : ''}" style="width:100%;text-align:left"${go ? ` data-go="${go}"` : ''}${hover ? ` data-hover="${hover}"` : ''}><time datetime="${d}">${box}</time><span><p>${f ? flag(f, 1) + ' ' : ''}${esc(title)}</p><small>${sub ? sub + (exact ? ' · ' : '') : ''}${exact ? rel(d) : ''}</small></span></${T}>`;
}

// ---- one person
function person(p, role, { main, small, extra = '', ng, power } = {}) {
  const s = p.since;
  return `<article class="person${main ? ' main' : ''}">${face(p, small)}<div><div class="role">${esc(role)}</div><h4>${esc(p.name)}</h4><p>${s ? `${t('sinceCap', { d: date(s) })}<br><b class="num" style="color:var(--ink)">${dur(s, today())}</b>` : ''}${p.born && bornText(p.born) ? ` · ${bornText(p.born)}` : ''}</p><div class="chips">${ng ? party(p.party) : plainParty(p)}${power ? `<span class="chip">${t('realPower')}</span>` : ''}</div></div>${extra ? `<div class="wide">${extra}</div>` : ''}</article>`;
}

/** "Head of state · President", without saying it twice when the title already does. */
const SAID = { hog: /head of government|chef(fe)? du gouvernement/i, hos: /head of state|chef(fe)? de l’état/i, both: /head of state and government|chef(fe)? de l’état et du gouvernement/i };
/** The general word agrees with the title that follows it: "Cheffe de l’État · Présidente". */
export const agree = (k, title) => t(/^(vice-)?(présidente|première|gouverneure)|^cheffe|chargée/i.test(title?.fr || '') ? k + '_f' : k);
const role = (k, title) => { const x = L(title); return !x ? t(k) : SAID[k].test(x) ? x : `${agree(k, title)} · ${x}`; };

// ---- a country
export function country(id) {
  if (id === 'ESH') return `${back('#africa', t('africa'))}<div class="eyebrow">${t('disputed')}</div><h2>${t('esh_name')}</h2><p class="lede">${t('esh_note')}</p>`;
  const c = db.country[id], hos = c.headOfState, hog = c.headOfGovernment, same = !hog || hog.sameAsHeadOfState, sys = system(c), y = years(c);
  const le = c.lastElection, ne = c.nextElection, up = upcoming(c);
  const reign = hos.inPowerSince && hos.inPowerSince !== hos.since ? `<p>${t('inPower', { x: dur(hos.inPowerSince, today()) })} (${t('since', { d: date(hos.inPowerSince) })})</p>` : '';
  let mandate = '';
  if (le && c.term?.years && leaderVote(c) && le.date < today()) { const a = le.date, b = termEnd(c), n = Math.round(yearsBetween(today(), b)), left = ne.precision !== 'year' ? t('mandate_left', { x: dur(today(), b) }) : n > 1 ? t('mandate_about', { n }) : t('until', { d: soft(ne.date, 'year') }), share = days(a, today()) / Math.max(1, days(a, b)); mandate = section(t('mandate'), `${meter(share, 'gold')}<div class="ends"><span><b>${esc(date(a, 'short'))}</b><br>${t('lastVote')}</span><span><b>${esc(ne.precision === 'day' ? date(ne.date, 'short') : soft(ne.date, ne.precision))}</b><br>${t('nextVote')}</span></div>`, left); }
  const win = le?.winner ? (le.winnerPct != null ? t('won', { x: esc(le.winner), n: pct(le.winnerPct) }) : t('wonBy', { x: esc(le.winner) })) : '';
  return `${back('#africa', t('africa'))}<div class="hd">${flag(c.iso2)}<div><h2>${esc(L(c.name))}</h2><p class="fine">${t('capital')}${t('colon')}${esc(L(c.capital))}</p></div></div>${oldNote(passed(c), c.asOf || db.asOf)}
  <div class="chips"><span class="chip"><span class="sw${sys === 'military' ? ' hatch' : ''}" style="--c:var(--s-${sys})"></span>${esc(L(c.systemLabel))}</span></div><p class="lede">${esc(L(c.systemNote))}</p>
  <section style="margin-top:16px">${person(hos, role(same || c.presidentHeadsGovernment ? 'both' : 'hos', hos.title), { main: true, power: !same && c.power === 'hos', extra: `<p style="margin:0">${esc(L(hos.how))}</p>${reign}` })}
  ${same ? '' : person(hog, c.presidentHeadsGovernment ? L(hog.title) : role('hog', hog.title), { power: c.power === 'hog', extra: hog.how ? `<p style="margin:0">${esc(L(hog.how))}</p>` : '' })}
  ${c.deputy ? person(c.deputy, `${agree('deputy', c.deputy.title)} · ${L(c.deputy.title)}`, { small: true }) : `<p class="fine" style="margin-top:9px"><b>${t('deputy')}.</b> ${esc(L(c.deputyNote))}</p>`}
  ${(c.otherDeputies || []).filter(d => d?.name).map(d => person(d, L(d.title) || t('deputy'), { small: true })).join('')}</section>
  ${section(t('compare'), strip(id), yrs(y))}
  ${mandate}
  <section><dl class="facts">
    ${fact(t('lastVote'), le ? `${esc(L(le.type))}, ${date(le.date)}` : t('none'), le ? [win, le.secondRound && t('secondRound', { d: date(le.secondRound) }), le.turnoutPct != null && t('turnout', { n: pct(le.turnoutPct) })].filter(Boolean).join(' · ') + (le.note ? `<br>${esc(L(le.note))}` : '') : esc(L(c.lastElectionNote)))}
    ${fact(t('nextVote'), up ? `${esc(soft(ne.date, ne.precision))}${ne.precision === 'day' ? ` <span class="fine">${rel(ne.date)}</span>` : ''}` : overdue(c), esc(L(ne?.note)))}
    ${fact(t('term'), c.term?.years ? t('years', { n: c.term.years }) : '', esc(L(c.term?.limit)))}
    ${c.legislature ? fact(t('legislature'), esc(L(c.legislature.name)), [c.legislature.lower, c.legislature.upper].filter(Boolean).map(n => (typeof n === 'number' ? t('seats_n', { n }) : esc(L(n)))).join(' + ') + (c.legislature.status ? `<br>${esc(L(c.legislature.status))}` : '')) : ''}
  </dl></section>
  ${c.note ? `<div class="note plain">${esc(L(c.note))}</div>` : ''}${c.confidence === 'low' ? `<div class="note">${t('lowconf')}</div>` : ''}${sources(c.sources, c.asOf)}`;
}

// ---- Nigeria
export const TABS = ['overview', 'states', 'assembly', 'elections', 'history'];
export function nigeria(tab, ui) {
  const body = { overview: ngOverview, states: ngStates, assembly: ngAssembly, elections: ngElections, history: ngHistory }[tab](ui);
  return `${back('#africa', t('africa'))}<div class="hd">${flag('NG')}<div><h2>${t('nigeria')}</h2><p class="fine">${t('capital')}${t('colon')}Abuja · ${esc(L(db.country.NGA?.systemLabel) || '')}</p></div></div>
  <nav class="tabs" aria-label="${t('nigeria')}">${TABS.map(k => `<button data-go="#nga${k === 'overview' ? '' : '-' + k}"${k === tab ? ' aria-current="page"' : ''}>${t('t_' + k)}</button>`).join('')}</nav>${body}`;
}
const partyParts = (list, act, only, keyOf) => tally(list, keyOf).map(p => ({ key: p.party, label: p.party, n: p.n, color: p.party === 'vacant' ? 'transparent' : partyVar(p.party), act, on: only === p.party, off: !inParty(p.party, only), empty: p.party === 'vacant', round: true }));
export const govParty = s => s.governor?.party;

function ngOverview() {
  const f = db.fed, P = f.president, V = f.vicePresident, vote = nextNational(), n = vote && days(today(), vote.date);
  const share = days(P.since, today()) / days(P.since, P.termEnds), E = P.election, gov = partyParts(db.states.filter(s => s.code !== 'FC'), 'gov', null, govParty);
  return `${staleNote()}<p class="lede" style="margin-top:14px">${t('ng_lede')}</p>
  ${vote ? `<button class="kpi" data-go="#nga-elections" style="margin-top:14px;border-left:4px solid var(--gold)"><span class="num">${n || t('today')}</span><span>${t(n === 0 ? 'voteToday' : n === 1 ? 'dayTo' : 'daysTo')} (${date(vote.date)})</span></button>` : ''}
  <section>${person(P, `${t('president')} · ${t('both')}`, { main: true, ng: true, extra: `${meter(share)}<div class="ends"><span><b>${date(P.since, 'short')}</b><br>${t(P.term === 2 ? 'secondTerm' : 'firstTerm')}</span><span><b>${date(P.termEnds, 'short')}</b><br>${P.termEnds > today() ? t('mandate_left', { x: dur(today(), P.termEnds) }) : t('termEnds')}</span></div><p>${gloss(P.bio)}</p>${P.note ? `<p>${gloss(P.note)}</p>` : ''}` })}
  ${person(V, t('vp'), { ng: true, extra: `<p style="margin:0">${gloss(V.bio)}</p>${V.note ? `<p>${gloss(V.note)}</p>` : ''}` })}</section>
  ${section(t('result'), bars(E.candidates.map(c => ({ label: c.name, sub: c.party, value: c.pct, text: pct(c.pct), color: partyVar(c.party) }))) + `<p class="fine" style="margin-top:9px">${gloss(E.note)}</p>`, `${date(E.date)} · ${t('turnout', { n: pct(E.turnoutPct) })}`)}
  ${section(t('gov_by_party'), stack(gov) + `<div class="keys">${gov.map(key).join('')}</div>`)}
  ${section(t('officers'), `<div class="list" role="list">${[...f.officers].sort((a, b) => a.order - b.order).map(o => `<div class="item" role="listitem" id="seat-o${o.order}">${face(o, 1)}<span><b>${esc(o.name || t('vacant'))}</b><small>${esc(L(o.role))}${o.since ? `<br>${t('since', { d: date(o.since) })}` : ''}${o.note ? `<br>${gloss(o.note)}` : ''}</small></span>${o.party ? party(o.party) : ''}</div>`).join('')}</div>`)}
  ${section(t('career'), `<div class="years">${P.career.map(c => `<div class="reign"><span class="num">${c.from}${c.to === c.from ? '' : '–' + (c.to || '')}</span><span>${gloss(c.role)}</span></div>`).join('')}</div>`, esc(P.name))}
  ${section(t('rules'), `<dl class="facts">${[['president', 'president'], ['governor', 'governor'], ['senate', 'senate'], ['houseShort', 'house']].map(([k, r]) => fact(t(k), `<span style="font-weight:400">${gloss(f.rules[r])}</span>`)).join('')}</dl>`)}
  ${sources([...(f.sources || []), ...(db.country.NGA?.sources || [])].filter((s, i, a) => a.findIndex(x => x.url === s.url) === i), f.asOf)}`;
}

function ngStates(ui) {
  const zones = ['NC', 'NE', 'NW', 'SE', 'SS', 'SW'], gov = partyParts(db.states.filter(s => s.code !== 'FC'), 'gov', ui.gov, govParty);
  return `<section style="margin-top:16px">${stack(gov)}<div class="keys">${gov.map(key).join('')}</div></section>
  <section><input class="find" data-filter="states" aria-label="${t('filter')}" placeholder="${t('filter')}"></section>
  <div id="states">${zones.map(z => [z, db.states.filter(s => s.zone === z && inParty(govParty(s), ui.gov))]).map(([z, list]) => (list.length ? `<section data-group><header><h3>${t('zone_' + z)}</h3></header><div class="list">${list.map(s => stateRow(s)).join('')}</div></section>` : '')).join('')}</div>`;
}
const stateRow = s => `<button class="item" data-go="#ng-${s.slug}" data-hover="states:${s.code}" data-find="${esc([L(s.name), L(s.capital), s.governor.name, s.deputy?.name, s.governor.party].join(' '))}">${face(s.governor, 1)}<span><b>${esc(L(s.name))}</b><small>${esc(s.governor.name)}${s.deputy?.name ? `<br>${(s.code === 'FC' ? t('dminister') : agree('deputy', s.deputy.title))}${t('colon')}${esc(s.deputy.name)}` : ''}</small></span>${s.governor.party ? party(s.governor.party) : ''}</button>`;

export const seatKey = s => (s.status === 'vacant' ? 'vacant' : s.party);
export const unsure = s => s.status !== 'vacant' && s.party && s.confidence === 'low';
function ngAssembly(ui) {
  const k = ui.chamber, list = chamber(k), vac = list.filter(s => s.status === 'vacant');
  const parts = tally(list, seatKey).map(p => ({ key: p.party, label: p.party === 'vacant' ? t('vacant') : `${p.party} · ${partyName(p.party)}`, n: p.n, color: partyVar(p.party), act: 'party', on: ui.party === p.party, off: !inParty(p.party, ui.party), empty: p.party === 'vacant', round: true })).sort((a, b) => (a.key === 'vacant') - (b.key === 'vacant') || b.n - a.n);
  const shown = list.filter(s => inParty(seatKey(s), ui.party)), pub = db.fed.composition?.[k];
  return `<section style="margin-top:14px"><header><div class="seg" role="group" aria-label="${t('g_chamber')}"><button data-act="chamber" data-key="senate" aria-pressed="${k === 'senate'}">${t('senate')} · 109</button><button data-act="chamber" data-key="house" aria-pressed="${k === 'house'}">${t('houseShort')} · 360</button></div></header>
  <p class="fine">${t(k === 'senate' ? 'senateLede' : 'houseLede')} ${t('tapSeat')}</p>${hemicycle(list, list.length, ui.party)}<div class="keys">${parts.map(key).join('')}</div>
  <p class="fine" style="margin-top:8px">${sitting()}</p>
  ${pub ? `<details style="margin-top:8px"><summary>${t('published', { d: date(pub.asOf) })}</summary><p class="fine">${Object.entries(pub.parties).map(([p, n]) => `${esc(p)} ${n}`).join(' · ')}. ${gloss(pub.basis)} ${t('ourCount')}</p></details>` : ''}</section>
  ${section(t('vacants'), vac.length ? `<div class="list">${vac.map(s => seatRow(s, true)).join('')}</div>` : `<p class="fine">${t('noVacant')}</p>`, vac.length ? num(vac.length) : '')}
  ${section(t('everyMember'), `<input class="find" data-filter="members" aria-label="${t('filter')}" placeholder="${t('filter')}"><div id="members">${db.states.map(st => { const m = shown.filter(s => s.st === st.code); return m.length ? `<section data-group style="margin-top:16px"><header><h3>${esc(L(st.name))}</h3><span class="fine">${m.length}</span></header><div class="list">${m.map(s => seatRow(s, true)).join('')}</div></section>` : ''; }).join('')}</div>`, t('reads', { n: shown.length, m: list.length }))}`;
}
/** How long members serve, when their seats are next voted on, and how sure the parties are. */
const sitting = () => { const a = db.fed.assembly || {}, v = nextNational(); return [t('term_assembly', { a: date(a.from || '2023-06-13'), b: date(a.to || '2027-06-13') }), v && t('nextSeats', { d: date(v.date) }), t('partyNote')].filter(Boolean).join(' '); };
const HOW = { byelection: 'by_byelection', court: 'by_court', rerun: 'by_rerun' };
export function seatText(s) {
  if (s.status === 'vacant') return [s.vacancy?.since && t('vacantSince', { d: date(s.vacancy.since) }), gloss(s.vacancy?.reason)].filter(Boolean).join('. ');
  const e = s.elected;
  return [s.since && (s.since.length === 7 || s.sinceApprox ? t('sinceCapM', { d: date(s.since, 'month') }) : t('sinceCap', { d: date(s.since) })), HOW[s.how] && t(HOW[s.how]), e?.party && e.party !== s.party && (!e.name || e.name === s.name) && t('elected_as', { p: e.party }), s.status === 'disputed' && t('disputedSeat'), unsure(s) && t('unconfirmed')].filter(Boolean).join(' · ');
}
export function seatRow(s, link) {
  const T = link ? 'button' : 'div', st = db.state[s.st], hv = `${s.chamber}:${db.seatShape[s.id] || s.id}`;
  return `<${T} class="item"${link ? ` data-go="#ng-${st.slug}/${s.id}"` : ` role="listitem" id="seat-${s.id}"`} data-hover="${hv}" data-find="${esc([s.name || t('vacant'), s.area, areaName(s, 'fr'), s.party, L(st.name)].join(' '))}">${s.status === 'vacant' ? '<span class="vac"></span>' : face({ name: s.name, wiki: s.wiki }, 1)}<span><b>${esc(s.name || t('vacant'))}</b><small>${esc(areaName(s))}${seatText(s) ? `<br>${seatText(s)}` : ''}${!link && s.note ? `<br>${gloss(s.note)}` : ''}</small></span>${s.status === 'vacant' ? '' : party(s.party, unsure(s) ? ' ~' : '')}</${T}>`;
}

function ngElections() {
  const f = db.fed, now = today(), cal = [...f.calendar].sort((a, b) => a.date.localeCompare(b.date)), ahead = cal.filter(e => lastDay(e) >= now), done = cal.filter(e => lastDay(e) < now).reverse(), main = f.ballot2027.filter(b => b.main !== false), rest = f.ballot2027.filter(b => b.main === false);
  const row = (e, next) => when({ date: e.date, precision: e.precision || (e.approx ? 'month' : 'day') }, L(e.event), e.result?.note ? gloss(e.result.note) : e.note ? gloss(e.note) : '', { next, go: e.state && db.state[e.state] ? '#ng-' + db.state[e.state].slug : null, hover: e.state ? 'states:' + e.state : null });
  const who = b => `<div class="item" role="listitem">${face(b, 1)}<span><b>${esc(b.name)}</b><small>${b.runningMate ? t('with_x', { x: esc(b.runningMate) }) : ''}${b.note ? `<br>${gloss(b.note)}` : ''}</small></span>${party(b.party)}</div>`;
  return `${staleNote()}${section(t('ahead'), ahead.map((e, i) => row(e, !i)).join(''))}
  ${section(t('ballot'), `<div class="list" role="list">${main.map(who).join('')}</div>${rest.length ? `<details style="margin-top:8px"><summary>${t('more')} (${rest.length})</summary><div class="list" role="list">${rest.map(who).join('')}</div></details>` : ''}`)}
  ${section(t('done'), done.map(e => row(e)).join(''))}`;
}

const RULE = { elected: 'k_elected', military: 'k_military' };
function ngHistory() {
  const l = db.fed.pastLeaders, now = today(), kinds = { k_elected: 0, k_military: 0, k_other: 0 };
  for (const p of l) if (!/prime minister/i.test(p.title.en)) kinds[RULE[p.kind] || 'k_other'] += yearsBetween(p.from, p.to || now);
  const col = { k_elected: 'var(--s-parliament)', k_military: 'var(--s-military)', k_other: 'var(--s-semi)' };
  return `${section(t('split'), bars(Object.entries(kinds).map(([k, v]) => ({ label: t(k), value: v, text: t('yrs', { n: num(v, 1) }), color: col[k] }))))}
  ${section(t('history'), `<div class="years">${[...l].reverse().map(p => `<div class="reign"><span class="num">${p.from.slice(0, 4)}${p.to?.slice(0, 4) === p.from.slice(0, 4) ? '' : '–' + (p.to ? p.to.slice(0, 4) : '')}</span><span><b>${esc(p.name)}</b> <span class="sw round" style="--c:${col[RULE[p.kind] || 'k_other']};display:inline-block"></span><small>${esc(L(p.title))}${p.party ? `, ${gloss(p.party)}` : ''} · ${dur(p.from, p.to || now)}${p.left ? `<br>${gloss(p.left)}` : ''}</small></span></div>`).join('')}</div>`)}`;
}

// ---- a state
export function state(code, ui) {
  const s = db.state[code], fct = code === 'FC', g = s.governor, sen = chamber('senate', code), rep = chamber('house', code), le = s.lastElection, ne = s.nextElection;
  const extra = !fct && s.termEnds && g.since ? (() => { const from = new Date(Date.UTC(+s.termEnds.slice(0, 4) - 4, +s.termEnds.slice(5, 7) - 1, +s.termEnds.slice(8, 10))).toISOString().slice(0, 10); return `${meter(days(from, today()) / days(from, s.termEnds))}<div class="ends"><span><b>${date(from, 'short')}</b><br>${g.term ? t(g.term === 2 ? 'secondTerm' : 'firstTerm') : ''}</span><span><b>${date(s.termEnds, 'short')}</b><br>${s.termEnds > today() ? t('mandate_left', { x: dur(today(), s.termEnds) }) : t('termEnds')}</span></div>`; })() : '';
  const seg = (k, list) => `<button data-act="chamber" data-key="${k}" aria-pressed="${ui.chamber === k}">${t(k === 'senate' ? 'senators' : 'representatives')} · ${list.length}</button>`;
  return `${back(ui.tab || '#nga-states', t('nigeria'))}<div class="eyebrow">${t('zone_' + s.zone)}</div><h2>${esc(L(s.name))}</h2><p class="fine">${fct ? '' : `${t('capital')}${t('colon')}${esc(L(s.capital))}`}</p>${staleNote()}
  <section style="margin-top:14px">${person(g, fct ? L(g.title) || t('minister') : t('governor'), { main: true, ng: true, extra: extra + (g.partyElected && g.partyElected !== g.party ? `<p>${t('elected_as', { p: esc(g.partyElected) })}</p>` : '') + (g.note ? `<p>${gloss(g.note)}</p>` : '') })}
  ${s.deputy?.name ? person(s.deputy, L(s.deputy.title) || t(fct ? 'dminister' : 'dgov'), { small: true, ng: true, extra: s.deputy.note ? `<p style="margin:0">${gloss(s.deputy.note)}</p>` : '' }) : ''}</section>
  <section><dl class="facts">
    ${fct ? fact(t('governor'), t('noVote')) : `${fact(t('lastGov'), le ? date(le.date) : '', le ? [le.winnerPct != null && t('winShare', { n: pct(le.winnerPct) }), gloss(le.note)].filter(Boolean).join(' · ') : '')}
    ${fact(t('nextGov'), upcoming(s) ? `${esc(soft(ne.date, ne.precision))} <span class="fine">${ne.precision && ne.precision !== 'day' ? '' : rel(ne.date)}</span>` : overdue(s), [ne?.offCycle && t('offcycle'), gloss(ne?.note)].filter(Boolean).join('. '))}`}
    ${s.assembly ? fact(t('assembly'), t('seats_n', { n: s.assembly.seats }), s.assembly.speaker ? `${t('speaker', { x: esc(s.assembly.speaker) })}${s.assembly.speakerParty ? ` (${esc(s.assembly.speakerParty)})` : ''}` : '') : ''}
  </dl></section>
  <section><header><h3>${t('natAssembly')}</h3></header><div class="seg" role="group" aria-label="${t('g_chamber')}">${seg('senate', sen)}${seg('house', rep)}</div>
  <div class="list" role="list" style="margin-top:8px">${(ui.chamber === 'senate' ? sen : rep).map(x => seatRow(x)).join('')}</div>
  <p class="fine" style="margin-top:8px">${sitting()}</p></section>
  ${s.note ? `<div class="note plain">${gloss(s.note)}</div>` : ''}${sources([...new Set([...(s.sources || []), ...sen.flatMap(x => x.sources || []), ...rep.flatMap(x => x.sources || [])].map(x => (typeof x === 'string' ? x : x.url)))], db.fed.asOf)}`;
}
