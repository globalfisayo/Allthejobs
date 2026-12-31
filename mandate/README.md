# Mandate (Mandat): who governs, until when

An interactive 3D globe and flat map of who holds power. Africa is switched on first: 54 countries with their
head of state, head of government, deputy, form of government, last and next election, and time in power.
Nigeria goes all the way down: president, 36 governors and their deputies, 109 senators, 360 representatives,
vacant seats, terms and election dates. English and French.

**Live:** https://globalfisayo.github.io/Allthejobs/mandate/

## Finding your way

| You want to | Do this |
|---|---|
| Turn or move the map | Drag, or arrow keys. Right-drag tilts the globe |
| Zoom | Scroll, pinch, `+` / `-`. Zooming into Nigeria or a state opens it; zooming out climbs back |
| Open something | Click it on the map, in the panel, or search (Ctrl K, or ⌘K on a Mac) for a country, leader, state or seat |
| Go back up | `Esc`, or the World › Africa › Nigeria trail |
| Single out a group | Click a colour in the legend, or a party in the seat chart |

Links are shareable: `#ken` is Kenya, `#nga-assembly` the National Assembly, `#ng-lagos` Lagos State.

## Keeping it true

Everything the app says lives in two files, one record per line so changes are easy to see:

- `data/africa.json`: the 54 countries
- `data/nigeria.json`: federal offices and calendar, then states, then all 469 seats

Time in office, countdowns and "longest in power" are worked out in the browser from the dates, so they never need
editing. After changing a person, set `since`, update `asOf`, and run:

```bash
python3 scripts/fetch_portraits.py     # fetches a free portrait for anyone new (needs Pillow)
python3 tests/check_data.py            # 54 countries, 109 + 360 seats, dates, sources, credits
node tests/browser.cjs                 # drives the real page (needs Playwright)
```

Useful fields on a seat: `status` (`sitting`, `vacant`, `disputed`), `party` with `partyAsOf` (the last month that
party was seen in print), `elected` (who won in 2023, and for which party), `confidence` (`low` shows a `~`).

When a scheduled election date passes and the data is older than it, the app says so by itself.
**Nigeria votes on 16 January and 6 February 2027**, so most of `nigeria.json` will need a fresh pass after
the winners are sworn in on 29 May and 13 June 2027.

## How it is built

Static files, no framework, no build step, no tracking, no requests to other sites.

```
index.html  css/app.css          page and design tokens (light and dark)
js/app.js                        addresses, controls, colours, hover cards, search
js/panels.js  js/charts.js       what the side panel says; meters, seat chart, comparisons
js/data.js    js/i18n.js         questions about the data; every interface word in both languages
js/scene.js                      the map: layers, gestures, hit testing, labels, idle spin
js/view.js    js/gl.js           camera and projection; WebGL2 drawing
js/geo.js     vendor/earcut.js   shapes into triangles
data/geo/*.json                  borders and the best spot for each name (TopoJSON), made by scripts/build_geo.mjs
```

The globe and the flat map are one surface. Picture peeling the label off a bottle: the label is the map, the bottle
is the globe, and one number (curvature, from 1 to 0) says how far it has been peeled. The same formula runs in the
shader and in `view.js`, which is why hovering and labels stay exact while it unrolls.

To switch on another continent: add its shapes to a layer like `africa` in `scene.js`, and its records to a file
shaped like `africa.json`.

## Sources and limits

- **People, parties, elections:** each country and seat lists its own sources; checked on the date shown in the app.
  Party switching in Nigeria was heavy in 2025 and 2026. Where a member's party could not be confirmed recently, it is marked with a `~`.
- **Borders:** [Natural Earth](https://www.naturalearthdata.com/) (public domain) and Nigerian local government areas
  from OCHA / Office of the Surveyor General (CC BY-IGO). They show where things are and take no side:
  Western Sahara is drawn whole, up to 27°40′ N, and hatched as disputed; Somaliland is within Somalia.
- **Senate districts and House seats** are joined up from local government areas. Five areas (Lagos Island, Mushin,
  Oshodi-Isolo, Surulere, Port Harcourt) each hold two House seats, drawn as one shape.
- **Portraits:** Wikimedia Commons, free licences only, cropped and resized. Photographer and licence for each are in
  `data/credits.json` and in the app. **Flags:** [flag-icons](https://github.com/lipis/flag-icons) (MIT).
  **Triangulation:** [earcut](https://github.com/mapbox/earcut) (ISC).
