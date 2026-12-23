#!/usr/bin/env python3
"""python3 tests/check_data.py : is the encyclopedia complete and consistent? Exits 1 if not."""
import collections, datetime, json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent
rd = lambda p: json.loads((R / 'data' / p).read_text('utf-8'))
A, N, C, GA, GN = rd('africa.json'), rd('nigeria.json'), rd('credits.json'), rd('geo/africa.json'), rd('geo/nigeria.json')
E, AS_OF = [], A['asOf']
def need(ok, msg): ok or E.append(msg)
def day(x, w, null=False):
    if x is None and null: return
    try: datetime.date.fromisoformat(x)
    except Exception: E.append(f'{w}: bad date {x!r}')
def two(x, w): need(isinstance(x, dict) and x.get('en') and x.get('fr'), f'{w}: needs English and French')

# Africa: 54 countries, each drawable, with leaders, dates and sources
cs = A['countries']; shapes = {g['properties']['id'] for g in GA['objects']['shapes']['geometries']}
need(len(cs) == 54 and len({c['iso3'] for c in cs}) == 54, f'expected 54 countries, found {len(cs)}')
need(shapes == {c['iso3'] for c in cs} | {'ESH'}, f'map and data disagree: {shapes ^ ({c["iso3"] for c in cs} | {"ESH"})}')
for c in cs:
    i = c['iso3']
    for k in ('name', 'capital', 'systemLabel', 'systemNote'): two(c.get(k), f'{i}.{k}')
    need((R / f'img/flags/{c["iso2"].lower()}.svg').exists(), f'{i}: no flag')
    h = c['headOfState']; need(h.get('name'), f'{i}: no head of state'); day(h.get('since'), f'{i}.hos.since'); need(h['since'] <= AS_OF, f'{i}: takes office in the future')
    if h.get('inPowerSince'): need(h['inPowerSince'] <= h['since'], f'{i}: inPowerSince after since')
    need(c.get('deputy') or c.get('deputyNote'), f'{i}: deputy unexplained'); need(c.get('lastElection') or c.get('lastElectionNote'), f'{i}: last election unexplained')
    if c.get('lastElection'): day(c['lastElection']['date'], f'{i}.lastElection'); need(c['lastElection']['date'] <= AS_OF, f'{i}: last election in the future')
    n = c.get('nextElection') or {}
    if n.get('precision') == 'day': need(n['date'] > AS_OF, f'{i}: next election already passed')
    need(c.get('sources'), f'{i}: no sources')

# Polling days the electoral commission has published. Any other governorship date is an estimate.
VOTES = {'governors': '2027-02-06'}

# Nigeria: 36 states and the FCT, 109 senators, 360 representatives, every seat drawable
st, seats = {s['code']: s for s in N['states']}, N['seats']; by = collections.Counter(s['chamber'] for s in seats)
need(len(st) == 37, f'{len(st)} states'); need(by == {'senate': 109, 'house': 360}, f'seats: {dict(by)}'); need(len({s['id'] for s in seats}) == 469, 'seat ids repeat')
need({g['properties']['id'] for g in GN['objects']['states']['geometries']} == set(st), 'state shapes disagree')
for ch in ('senate', 'house'):
    drawn = [i for g in GN['objects'][ch]['geometries'] for i in g['properties']['id'].split('+')]
    need(sorted(drawn) == sorted(s['id'] for s in seats if s['chamber'] == ch), f'{ch}: shapes and seats disagree')
per = collections.Counter(s['st'] for s in seats if s['chamber'] == 'senate'); need(all(per[k] == (1 if k == 'FC' else 3) for k in st), f'senators per state: {per}')
known = {p['abbr'] for p in N['federal']['parties']}
LAST_YEAR = f"{int(N['asOf'][:4]) - 1}{N['asOf'][4:7]}"
for k, s in st.items():
    need(s['governor'].get('name'), f'{k}: no governor'); day(s['governor'].get('since'), f'{k}.governor.since'); need(s.get('deputy', {}).get('name') or k == 'FC' or (s.get('deputy') or {}).get('note'), f'{k}: no deputy')
    if k != 'FC': day(s['lastElection']['date'], f'{k}.last'); day(s['nextElection']['date'], f'{k}.next'); day(s['termEnds'], f'{k}.termEnds'); need(s['nextElection'].get('precision', 'day') != 'day' or s['nextElection']['date'] == VOTES['governors'], f'{k}: {s["nextElection"]["date"]} is not a date INEC has set, so it needs a precision'); need(s['governor']['party'] in known, f'{k}: unknown party {s["governor"]["party"]}')
for s in seats:
    w = s['id']; need(s['status'] in ('sitting', 'vacant', 'disputed'), f'{w}: status'); need(s.get('area'), f'{w}: no area')
    if s['status'] == 'vacant': need(s.get('vacancy', {}).get('reason'), f'{w}: vacancy unexplained')
    else: need(s.get('name') and s.get('party'), f'{w}: no name or party'); need(s.get('party') in known, f'{w}: unknown party {s.get("party")}')
    if s.get('partyAsOf') and s['partyAsOf'] < LAST_YEAR: need(s.get('confidence') == 'low', f'{w}: party last seen {s["partyAsOf"]}, so it must be marked as unconfirmed')
    if s.get('since') and not re.fullmatch(r'\d{4}(-\d\d){1,2}', s['since']): E.append(f'{w}: since {s["since"]}')
names = collections.Counter(s['name'] for s in seats if s.get('name')); need(not [n for n, c in names.items() if c > 1], f'one person in two seats: {[n for n, c in names.items() if c > 1]}')
cand = N['federal']['president']['election']['candidates']; votes = N['federal']['president']['election'].get('validVotes')
if votes: need(all(abs(c['votes'] / votes * 100 - c['pct']) < 0.02 for c in cand), '2023 shares do not match the votes')

# Pictures
for t, c in C.items(): need((R / 'img/people' / c['file']).exists(), f'credit without picture: {t}'); need(c.get('licence') and c.get('url'), f'{t}: licence unknown')
need({p.name for p in (R / 'img/people').glob('*')} == {c['file'] for c in C.values()}, 'pictures and credits disagree')

tally = lambda ch: dict(collections.Counter(s['party'] if s['status'] != 'vacant' else 'vacant' for s in seats if s['chamber'] == ch).most_common())
print('Senate', tally('senate')); print('House ', tally('house')); print('Govs  ', dict(collections.Counter(s['governor'].get('party') for s in st.values()).most_common())); print(len(C), 'portraits')
print('\n'.join(E[:60]) or 'All checks pass'); sys.exit(bool(E))
