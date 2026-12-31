// Every word the interface says, in both languages, plus dates, durations and numbers.
const S = {
  brand: ['Mandate', 'Mandat'], tagline: ['Who governs, until when', 'Qui gouverne, jusqu’à quand'],
  world: ['World', 'Monde'], africa: ['Africa', 'Afrique'], back: ['Back to {x}', 'Retour : {x}'], colon: [': ', ' : '],
  search: ['Country, leader or seat', 'Pays, dirigeant ou siège'], searchLabel: ['Search', 'Rechercher'], noHits: ['Nothing matches “{q}”. Try a surname, a country or a state.', 'Aucun résultat pour « {q} ». Essayez un nom, un pays ou un État.'],
  view3d: ['3D: show the globe', '3D : afficher le globe'], view2d: ['2D: show the flat map', '2D : afficher la carte à plat'], mode: ['Switch light or dark', 'Basculer entre thème clair et thème sombre'],
  g_view: ['Shape of the map', 'Forme de la carte'], g_lang: ['Language', 'Langue'], g_lens: ['Colour the map by', 'Colorer la carte selon'], g_chamber: ['Chamber', 'Chambre'], g_hits: ['Search results', 'Résultats de la recherche'], g_crumbs: ['You are here', 'Vous êtes ici'], sheet: ['Expand the panel', 'Agrandir le panneau'],
  zoomIn: ['Zoom in', 'Zoomer'], zoomOut: ['Zoom out', 'Dézoomer'], home: ['Fit to view', 'Recadrer'], spinStop: ['Stop the rotation', 'Arrêter la rotation'], spinGo: ['Let the globe turn', 'Laisser tourner le globe'],
  mapLabel: ['Map. Arrow keys move it, plus and minus zoom. Everything on it is also listed in the panel.', 'Carte. Les flèches la déplacent, plus et moins font varier le zoom. Tout figure également dans le panneau.'],
  noGl: ['This browser cannot draw the 3D map. Every country, state and seat is still in the panel.', 'Ce navigateur ne peut pas afficher la carte 3D. Pays, États et sièges restent accessibles dans le panneau.'],
  later: ['Not mapped yet. Africa comes first.', 'Pas encore couvert. L’Afrique d’abord.'],
  // lenses
  lens_years: ['Years in power', 'Années au pouvoir'], lens_system: ['Form of government', 'Régime politique'], lens_election: ['Next election', 'Prochaine élection'],
  lens_years_sub: ['How long the head of state has led', 'Depuis combien de temps le chef de l’État dirige'], lens_system_sub: ['Pick one to single it out', 'Choisissez-en un pour l’isoler'], lens_election_sub: ['Next vote for the national leader', 'Prochain scrutin pour la direction du pays'],
  y0: ['<2', '<2'], y1: ['2–5', '2–5'], y2: ['5–10', '5–10'], y3: ['10–20', '10–20'], y4: ['20+', '20+'],
  e0: ['6 months', '6 mois'], e1: ['1 year', '1 an'], e2: ['3 years', '3 ans'], e3: ['later', 'plus tard'], eNone: ['No vote set', 'Aucun scrutin fixé'], eLate: ['No vote set, or date passed', 'Aucun scrutin fixé, ou date passée'], notLeader: ['parliament only', 'Parlement seulement'],
  s_presidential: ['Presidential republic', 'République présidentielle'], s_semi: ['Semi-presidential republic', 'République semi-présidentielle'], s_parliament: ['Parliamentary republic', 'République parlementaire'], s_monarchy: ['Monarchy', 'Monarchie'], s_military: ['Military or transitional rule', 'Régime militaire ou de transition'],
  l_presidential: ['Presidential', 'Présidentiel'], l_semi: ['Semi-presidential', 'Semi-présidentiel'], l_parliament: ['Parliamentary', 'Parlementaire'], l_monarchy: ['Monarchy', 'Monarchie'], l_military: ['Military, transitional', 'Militaire, transition'],
  disputed: ['Disputed territory', 'Territoire disputé'],
  // Africa panel
  af_title: ['Who governs Africa', 'Qui gouverne l’Afrique'], af_lede: ['54 countries: who leads each one, how they got there and when voters next decide. Turn the globe, or pick a country.', '54 pays : qui dirige, comment chacun est arrivé au pouvoir et quand les électeurs se prononceront. Faites tourner le globe ou choisissez un pays.'],
  kpi_median: ['median time in power of a head of state', 'durée médiane au pouvoir d’un chef d’État'], kpi_20: ['heads of state in power for 20 years or more', 'chefs d’État au pouvoir depuis 20 ans ou plus'], kpi_12: ['countries due to choose a leader within 12 months', 'pays appelés à choisir leur dirigeant d’ici 12 mois'], kpi_mil: ['countries under military or transitional rule', 'pays sous régime militaire ou de transition'],
  soon: ['Next to vote', 'Prochains scrutins'], longest: ['Longest in power', 'Au pouvoir depuis le plus longtemps'], forms: ['Forms of government', 'Régimes politiques'], all54: ['All 54 countries', 'Les 54 pays'], filter: ['Filter this list', 'Filtrer la liste'], nobody: ['No match.', 'Aucun résultat.'], noData: ['The data could not be loaded.', 'Les données n’ont pas pu être chargées.'], retry: ['Try again', 'Réessayer'],
  sort_name: ['A–Z', 'A–Z'], sort_years: ['Years', 'Années'], sort_vote: ['Next vote', 'Scrutin'], sort: ['Sort by', 'Trier par'],
  // people
  hos: ['Head of state', 'Chef de l’État'], hog: ['Head of government', 'Chef du gouvernement'], both: ['Head of state and government', 'Chef de l’État et du gouvernement'], deputy: ['Deputy', 'Adjoint'], hos_f: ['Head of state', 'Cheffe de l’État'], hog_f: ['Head of government', 'Cheffe du gouvernement'], both_f: ['Head of state and government', 'Cheffe de l’État et du gouvernement'], deputy_f: ['Deputy', 'Adjointe'], since: ['since {d}', 'depuis le {d}'], sinceCapM: ['Since {d}', 'Depuis {d}'], sinceCap: ['Since {d}', 'Depuis le {d}'], inPower: ['{x} in power', 'Au pouvoir depuis {x}'],
  noParty: ['No party', 'Sans parti'], age: ['{n} years old', '{n} ans'], realPower: ['Holds the main executive power', 'Détient l’essentiel du pouvoir exécutif'],
  // country panel
  capital: ['Capital', 'Capitale'], lastVote: ['Last election', 'Dernière élection'], nextVote: ['Next election', 'Prochaine élection'], term: ['Term', 'Mandat'], legislature: ['Legislature', 'Parlement'], years: ['{n} years', '{n} ans'], turnout: ['turnout {n}', 'participation {n}'], won: ['{x} won with {n}', '{x} l’a emporté avec {n}'], published: ['Compare with the totals reported on {d}', 'Comparer avec les totaux publiés au {d}'], ourCount: ['The count above is newer and made seat by seat, so the two differ.', 'Le décompte ci-dessus est plus récent et fait siège par siège : les deux diffèrent donc.'],
  winShare: ['{n} for the winner', '{n} pour le vainqueur'], wonBy: ['{x} won', '{x} l’a emporté'], none: ['None', 'Aucun'], unknown: ['No date set', 'Aucune date fixée'],
  secondRound: ['run-off {d}', 'second tour le {d}'], in_x: ['in {x}', 'dans {x}'], ago_x: ['{x} ago', 'il y a {x}'], today: ['today', 'aujourd’hui'], tomorrow: ['tomorrow', 'demain'], overdue: ['date passed', 'date dépassée'], 
  compare: ['Time in power, next to every other African head of state', 'Durée au pouvoir, comparée aux autres chefs d’État africains'], median: ['median', 'médiane'], yr: ['{n} yr', '{n} an'], yrs: ['{n} yrs', '{n} ans'],
  mandate: ['This mandate', 'Ce mandat'], mandate_left: ['{x} left', 'encore {x}'], mandate_about: ['about {n} years left', 'encore {n} ans environ'], until: ['until {d}', 'jusqu’en {d}'], sources: ['Sources', 'Sources'], checked: ['Checked {d}', 'Vérifié le {d}'], lowconf: ['Some details here could not be confirmed by two independent sources.', 'Certains détails n’ont pas pu être confirmés par deux sources indépendantes.'], 
  stale: ['An election date has passed since this was checked on {d}. The people shown may have changed.', 'Une date d’élection est passée depuis la vérification du {d}. Les personnes affichées ont pu changer.'],
  esh_name: ['Western Sahara', 'Sahara occidental'], esh_note: ['A territory whose status is unresolved. Morocco administers most of it; the Polisario Front, which proclaimed the Sahrawi Arab Democratic Republic (an African Union member), controls the rest. The United Nations lists it as a non-self-governing territory.', 'Territoire au statut non résolu. Le Maroc en administre la majeure partie ; le Front Polisario, qui a proclamé la République arabe sahraouie démocratique (membre de l’Union africaine), contrôle le reste. L’ONU le classe parmi les territoires non autonomes.'],
  // Nigeria
  nigeria: ['Nigeria', 'Nigeria'], t_overview: ['Overview', 'Aperçu'], t_states: ['States', 'États'], t_assembly: ['Assembly', 'Assemblée'], natAssembly: ['National Assembly', 'Assemblée nationale'], t_elections: ['Elections', 'Élections'], t_history: ['History', 'Histoire'],
  ng_lede: ['A federal republic of 36 states and Abuja, the capital territory. Voters choose the president, their governor and a two-chamber National Assembly.', 'République fédérale formée de 36 États et d’Abuja, le territoire de la capitale. Les électeurs choisissent le président, leur gouverneur et une Assemblée nationale à deux chambres.'],
  president: ['President', 'Président'], vp: ['Vice-president', 'Vice-président'], governor: ['Governor', 'Gouverneur'], dgov: ['Deputy governor', 'Vice-gouverneur'], minister: ['Minister of the FCT', 'Ministre du Territoire de la capitale fédérale'], dminister: ['Minister of State', 'Ministre d’État'],
  daysTo: ['days until Nigeria votes for president and National Assembly', 'jours avant l’élection du président et de l’Assemblée nationale'], voteToday: ['Nigeria votes for president and National Assembly', 'le Nigeria élit son président et son Assemblée nationale'], dayTo: ['day until Nigeria votes for president and National Assembly', 'jour avant l’élection du président et de l’Assemblée nationale'],
  result: ['How the president was elected', 'L’élection du président'], officers: ['Who runs the institutions', 'À la tête des institutions'], career: ['Career', 'Parcours'], gov_by_party: ['Governors by party', 'Gouverneurs par parti'], ballot: ['On the 2027 presidential ballot', 'Candidats à la présidentielle de 2027'], with_x: ['with {x}', 'avec {x}'], cand: ['2027 presidential candidate, {p}', 'Candidature à la présidentielle de 2027, {p}'], mate: ['2027 running mate, {p}', 'Colistier ou colistière en 2027, {p}'], rules: ['How the rules work', 'Les règles du jeu'],
  senate: ['Senate', 'Sénat'], house: ['House of Representatives', 'Chambre des représentants'], houseShort: ['House', 'Chambre'], senateLede: ['109 seats: three for each state, one for Abuja.', '109 sièges : trois par État, un pour Abuja.'], houseLede: ['360 seats, shared out by population.', '360 sièges, répartis selon la population.'],
  seats: ['seats', 'sièges'], seats_n: ['{n} seats', '{n} sièges'], vacant: ['Vacant', 'Vacant'], mixed: ['Two seats, two parties', 'Deux sièges, deux partis'], vacants: ['Vacant seats', 'Sièges vacants'], noVacant: ['No vacant seat found in this chamber.', 'Aucun siège vacant recensé dans cette chambre.'], vacantSince: ['Vacant since {d}', 'Vacant depuis le {d}'], disputedSeat: ['Contested in court', 'Contesté en justice'], everyMember: ['Every member', 'Tous les élus'], tapSeat: ['Each dot is a seat. Pick a party to see where it sits.', 'Chaque point est un siège. Choisissez un parti pour voir où il siège.'], partyNote: ['Parties are as last confirmed for each member; many changed party in 2025 and 2026. Unconfirmed ones are marked with ~.', 'Les partis sont les derniers confirmés pour chaque élu ; beaucoup en ont changé en 2025 et 2026. Ceux à confirmer portent un ~.'],
  term_assembly: ['Members serve four years. This Assembly, the 10th, first sat on {a} and ends on {b}.', 'Les élus siègent quatre ans. Cette Assemblée, la 10e, a débuté le {a} et s’achève le {b}.'],
  nextSeats: ['Next Senate and House vote: {d}.', 'Prochaines élections au Sénat et à la Chambre : {d}.'], lastGov: ['Last vote for governor', 'Dernière élection du gouverneur'], nextGov: ['Next vote for governor', 'Prochaine élection du gouverneur'],
  elected_as: ['elected as {p}', 'élection sous l’étiquette {p}'], by_byelection: ['won a by-election', 'élection partielle'], by_court: ['seated by a court ruling', 'siège attribué par décision de justice'], by_rerun: ['won a rerun', 'élection lors d’un nouveau scrutin'], unconfirmed: ['party not confirmed recently', 'parti non confirmé récemment'],
  zone_NC: ['North Central', 'Centre-Nord'], zone_NE: ['North East', 'Nord-Est'], zone_NW: ['North West', 'Nord-Ouest'], zone_SE: ['South East', 'Sud-Est'], zone_SS: ['South South', 'Sud-Sud'], zone_SW: ['South West', 'Sud-Ouest'],
  assembly: ['State assembly', 'Assemblée de l’État'], speaker: ['Speaker {x}', 'Président : {x}'], termEnds: ['Term ends', 'Fin du mandat'], offcycle: ['Votes on its own calendar', 'Vote selon son propre calendrier'], representatives: ['Representatives', 'Représentants'], senators: ['Senators', 'Sénateurs'], secondTerm: ['Second term', 'Second mandat'], firstTerm: ['First term', 'Premier mandat'],
  done: ['Past dates', 'Dates passées'], ahead: ['Ahead', 'À venir'], leg_gov: ['Next governorship vote', 'Prochain scrutin pour le poste de gouverneur'], leg_late: ['Vote date passed', 'Date du scrutin passée'], leg_fct: ['Abuja: no governor', 'Abuja : pas de gouverneur'], noVote: ['Appointed, not elected', 'Nommé, non élu'],
  history: ['Every leader since independence', 'Tous les dirigeants depuis l’indépendance'], k_elected: ['Elected', 'Élu'], k_military: ['Military', 'Militaire'], k_other: ['Monarch, ceremonial or interim', 'Monarchie, présidence honorifique ou intérim'], split: ['Years under each kind of rule', 'Années sous chaque type de régime'],
  more: ['More', 'Plus'], other: ['Other parties', 'Autres partis'], reads: ['{n} of {m}', '{n} sur {m}'], photos: ['Photo credits', 'Crédits photo'], method: ['Borders: Natural Earth and OCHA/OSGOF. They show where things are, not a view on disputed lines. Senate districts and House seats are drawn from local government areas; constituencies sharing one area are drawn together.', 'Frontières : Natural Earth et OCHA/OSGOF, à titre indicatif et sans prise de position. Les circonscriptions sont dessinées à partir des collectivités locales ; celles qui en partagent une sont regroupées.'],
};
export let lang = 'en';
export const setLang = l => { lang = l === 'fr' ? 'fr' : 'en'; };
/** French punctuation: curly apostrophes, and spaces that never leave a colon or a quote mark alone on a line. */
const typo = s => s.replace(/'/g, '’').replace(/ ([:;!?»%])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0');
export const t = (k, v) => { const s = S[k]; if (!s) return k; const x = lang === 'fr' ? typo(s[1]) : s[0]; return v ? x.replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '') : x; };
export const keys = S;
/** Text that comes with the data as { en, fr }. */
export const L = o => (o == null ? '' : typeof o === 'string' ? o : lang === 'fr' && o.fr ? typo(o.fr) : o.en || o.fr || '');
const loc = () => (lang === 'fr' ? 'fr-FR' : 'en-GB');
export const num = (n, d = 0) => new Intl.NumberFormat(loc(), { maximumFractionDigits: d }).format(n);
export const pct = (n, d = 1) => new Intl.NumberFormat(loc(), { style: 'percent', maximumFractionDigits: d }).format(n / 100);
const F = { day: { day: 'numeric', month: 'long', year: 'numeric' }, short: { day: 'numeric', month: 'short', year: 'numeric' }, month: { month: 'long', year: 'numeric' }, mon: { month: 'short' }, year: { year: 'numeric' } };
export const date = (iso, f = 'day') => { if (!iso) return ''; const s = new Intl.DateTimeFormat(loc(), { ...F[f], timeZone: 'UTC' }).format(new Date(iso.length === 7 ? iso + '-01' : iso)); return lang === 'fr' && (f === 'day' || f === 'short') ? s.replace(/^1 /, '1er ') : s; };

// ---- time
const q = new URLSearchParams(location.search).get('today');
export const today = () => (/^\d{4}-\d\d-\d\d$/.test(q || '') ? q : new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10));
export const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export function span(a, b = today()) {
  if (a > b) [a, b] = [b, a];
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
  let m = (y2 - y1) * 12 + m2 - m1; if (d2 < d1) m--;
  return { y: Math.floor(m / 12), m: m % 12, d: days(a, b) };
}
/** Whole years counted by the calendar, plus the part of the year since, so that "15 years" and "15.9 yrs" can never disagree. */
export function yearsBetween(a, b = today()) {
  const { y } = span(a, b), [Y, M, D = 1] = a.split('-').map(Number);
  return y + Math.min(0.999, Math.max(0, (Date.parse(b) - Date.UTC(Y + y, M - 1, D)) / 864e5 / 366));
}
/** Years as shown: never rounded up to a birthday that has not come. One decimal under ten. */
export const cut = v => { const p = v < 10 ? 10 : 1; return Math.floor(v * p + 1e-9) / p; };
const unit = (n, en, fr) => (lang === 'fr' ? `${n} ${fr}${n > 1 && !/s$/.test(fr) ? 's' : ''}` : `${n} ${en}${n === 1 ? '' : 's'}`);
/** "3 years, 6 months" / "3 ans et 6 mois"; days when it is under two months, years alone from ten up. */
export function dur(a, b) {
  const { y, m, d } = span(a, b);
  if (!y && m < 2) return unit(d, 'day', 'jour');
  const Y = y && unit(y, 'year', 'an'), M = m && unit(m, 'month', 'mois');
  if (!Y || !M || y >= 10) return Y || M;
  return lang === 'fr' ? `${Y} et ${M}` : `${Y}, ${M}`;
}
export const rel = iso => { const n = days(today(), iso); return n === 0 ? t('today') : n === 1 ? t('tomorrow') : n > 0 ? t('in_x', { x: dur(today(), iso) }) : t('ago_x', { x: dur(iso, today()) }); };
/** A date only as precise as we know it. */
export const soft = (iso, precision) => (precision === 'year' ? date(iso, 'year') : precision === 'month' ? date(iso, 'month') : date(iso));
