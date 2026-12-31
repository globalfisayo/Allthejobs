#!/usr/bin/env python3
"""Fetches freely licensed portraits for the people in data/*.json and records who took them.

    python3 scripts/fetch_portraits.py            only people without a picture yet
    python3 scripts/fetch_portraits.py --list     say who is missing, fetch nothing

Uses the lead image of each person's Wikipedia article (the "wiki" field), and only when Wikimedia
marks it as free. Needs Pillow. Pictures are cropped and resized, never altered.
"""
import io, json, pathlib, re, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request
from PIL import Image, ImageOps

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT, CREDITS = ROOT / 'img' / 'people', ROOT / 'data' / 'credits.json'
# Ask for 500 px: it is one of Wikimedia's standard widths, which are cached; odd widths get throttled.
UA = {'User-Agent': 'mandate-map-portraits/1.0 (static site build script)'}
W, H = 176, 208
SKIP = {'Alex Otti'}  # lead picture shows two people and nothing says which one is meant


def get(url, tries=8):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or i == tries - 1:
                raise
            time.sleep(max(int(e.headers.get('Retry-After') or 0), min(90, 15 * (i + 1))))


def api(host, **q):
    q.update(format='json', formatversion=2, maxlag=5)
    return json.loads(get(f'https://{host}/w/api.php?' + urllib.parse.urlencode(q)))


def people():
    """wiki title -> True for everyone the app shows with a face."""
    found = {}
    def walk(o):
        if isinstance(o, dict):
            if o.get('wiki') and o.get('name'):
                found[o['wiki']] = True
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    for f in ('africa', 'nigeria'):
        walk(json.loads((ROOT / 'data' / f'{f}.json').read_text('utf-8')))
    return list(found)


def crop(raw):
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert('RGB')
    w, h = im.size
    if w / h > W / H:  # too wide: keep the middle
        nw = h * W / H
        im = im.crop((round((w - nw) / 2), 0, round((w + nw) / 2), h))
    else:  # too tall: faces sit near the top
        nh = w * H / W
        top = min(h - nh, (h - nh) * 0.12)
        im = im.crop((0, round(top), w, round(top + nh)))
    return im.resize((W, H), Image.LANCZOS)


def save(credits):
    lines = ',\n'.join(f'{json.dumps(k, ensure_ascii=False)}:{json.dumps(v, ensure_ascii=False)}' for k, v in sorted(credits.items()))
    CREDITS.write_text('{\n' + lines + '\n}\n', 'utf-8')


def main():
    credits = json.loads(CREDITS.read_text('utf-8')) if CREDITS.exists() else {}
    want = [t for t in people() if t not in credits and t not in SKIP]
    if '--list' in sys.argv:
        return print('\n'.join(want) or 'nobody missing')
    OUT.mkdir(parents=True, exist_ok=True)
    clean = lambda s: re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', s or '')).strip()[:120]
    for i in range(0, len(want), 40):
        batch = want[i:i + 40]
        q = api('en.wikipedia.org', action='query', titles='|'.join(batch), redirects=1, prop='pageimages', piprop='name|thumbnail', pithumbsize=500, pilicense='free', pilimit=50)['query']
        alias = {t: t for t in batch}
        for step in ('normalized', 'redirects'):
            m = {x['from']: x['to'] for x in q.get(step, [])}
            alias = {k: m.get(v, v) for k, v in alias.items()}
        pages = {p['title']: p for p in q['pages'] if p.get('pageimage')}
        files = {t: pages[a] for t, a in alias.items() if a in pages}
        if not files:
            continue
        info = api('commons.wikimedia.org', action='query', titles='|'.join({'File:' + p['pageimage'] for p in files.values()}), prop='imageinfo', iiprop='extmetadata|url')['query']
        norm = {x['from']: x['to'] for x in info.get('normalized', [])}
        meta = {p['title']: p['imageinfo'][0] for p in info['pages'] if p.get('imageinfo')}
        for title, page in files.items():
            m = meta.get(norm.get('File:' + page['pageimage'], 'File:' + page['pageimage']))
            if not m or not re.search(r'\.(jpe?g|png|webp|tiff?)$', page['pageimage'], re.I):
                continue
            x = m['extmetadata']
            slug = re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFD', title).encode('ascii', 'ignore').decode().lower()).strip('-')
            try:
                crop(get(page['thumbnail']['source'])).save(OUT / f'{slug}.webp', quality=80, method=6)
            except Exception as e:
                print('skipped', title, e, file=sys.stderr)
                continue
            credits[title] = {'file': f'{slug}.webp', 'by': clean(x.get('Artist', {}).get('value')) or 'Unknown', 'licence': clean(x.get('LicenseShortName', {}).get('value')), 'url': m['descriptionurl']}
            time.sleep(2)
            save(credits)
        print(f'{min(i + 40, len(want))}/{len(want)} looked up, {len(credits)} portraits')


if __name__ == '__main__':
    main()
