// node tests/browser.cjs [name...] : drives the real page in Chromium. Needs Playwright.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = http.createServer((q, a) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; fs.readFile(path.join(ROOT, u), (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(u)] || 'application/octet-stream' }); a.end(e ? '' : d); }); });

const at = (p, layer, id) => p.evaluate(([l, i]) => { const s = mandate.scene, f = s.byId.get(l + ':' + i), a = s.where(l, f), q = s.view.project(a.lon, a.lat, s.view.lift); return [q.x, q.y]; }, [layer, id]);
const centre = p => p.evaluate('[mandate.scene.view.lon, mandate.scene.view.lat]');
const rest = p => p.waitForFunction('!mandate.scene.view.moving && !mandate.scene.goal && (!mandate.scene.raf || mandate.scene.spin)', null, { timeout: 30000 }); // standing still, and drawn
const h2 = p => p.locator('#body h2').innerText();

const tests = {
  async map(p) { // hover, click, escape, drag, wheel
    await p.evaluate('mandate.scene.setSpin(false)'); await rest(p);
    await p.mouse.move(...await at(p, 'africa', 'KEN')); await p.waitForTimeout(150);
    assert.match(await p.locator('#tip.on').innerText(), /Kenya[\s\S]*Ruto/); await p.mouse.down(); await p.mouse.up(); await rest(p);
    assert.equal(await h2(p), 'Kenya'); assert.equal(new URL(p.url()).hash, '#ken');
    await p.keyboard.press('Escape'); await rest(p); assert.equal(await h2(p), 'Who governs Africa');
    const a = await p.evaluate('mandate.scene.view.lon'); await p.mouse.move(450, 400); await p.mouse.down(); await p.mouse.move(300, 400, { steps: 6 }); await p.mouse.up(); await rest(p);
    assert(await p.evaluate('mandate.scene.view.lon') - a > 10, 'dragging left should turn the globe east');
    const d = await p.evaluate('mandate.scene.view.dist'); await p.mouse.wheel(0, 300); await p.waitForTimeout(100); await rest(p); assert(await p.evaluate('mandate.scene.view.dist') > d * 1.2, 'wheel zooms out');
  },
  async deeper(p) { // zooming in opens Nigeria, then a state; zooming out climbs back
    await p.evaluate('mandate.scene.setSpin(false)'); await rest(p);
    const [x, y] = await at(p, 'africa', 'NGA'), m = await p.evaluate('mandate.scene.middle()'); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(...m, { steps: 5 }); await p.waitForTimeout(120); await p.mouse.up(); await rest(p);
    await p.mouse.move(...m); await p.mouse.wheel(0, -1450); await p.waitForFunction("location.hash==='#nga'", null, { timeout: 15000 }); assert.equal(await h2(p), 'Nigeria');
    await p.mouse.wheel(0, -1500); await p.waitForFunction("location.hash.startsWith('#ng-')", null, { timeout: 15000 });
    await p.mouse.wheel(0, 1500); await p.waitForTimeout(150); await p.mouse.wheel(0, 1200); await p.waitForFunction("/^#nga|^#africa/.test(location.hash)", null, { timeout: 15000 });
  },
  async flat(p) { // the flat map wraps for ever
    await p.evaluate('mandate.scene.setSpin(false)'); await p.click('[data-view="2d"]'); await rest(p); assert.equal(await p.evaluate('mandate.scene.view.k'), 0);
    await p.evaluate("mandate.go('#world')"); await rest(p);
    const from = await p.evaluate('mandate.scene.view.lon'); for (let i = 0; i < 6; i++) { await p.mouse.move(520, 450); await p.mouse.down(); await p.mouse.move(60, 450, { steps: 3 }); await p.waitForTimeout(90); await p.mouse.up(); await rest(p); }
    const lon = await p.evaluate('mandate.scene.view.lon'); assert(lon >= -180 && lon <= 180 && lon !== from); await p.evaluate("mandate.go('#africa')"); await rest(p);
    await p.mouse.move(...await at(p, 'africa', 'TCD')); await p.waitForTimeout(150); assert.match(await p.locator('#tip.on').innerText(), /Chad/);
    await p.click('[data-view="3d"]'); await rest(p); assert.equal(await p.evaluate('mandate.scene.view.k'), 1);
  },
  async nigeria(p) { // states, chambers, party filter, seats, search
    await p.evaluate("mandate.go('#nga')"); await rest(p); await p.mouse.move(...await at(p, 'states', 'KN')); await p.waitForTimeout(150); await p.evaluate("document.querySelector('#body').dispatchEvent(new Event('scroll'))"); assert.equal(await p.locator('#tip.on').count(), 1, 'a panel still scrolling leaves the card of the map alone'); assert.match(await p.locator('#tip.on').innerText(), /Kano/);
    await p.mouse.down(); await p.mouse.up(); await rest(p); assert.equal(await h2(p), 'Kano'); assert.equal(await p.locator('#body [id^="seat-KN-S"]').count(), 3);
    await p.click('#body [data-act=chamber][data-key=house]'); assert.equal(await p.locator('#body [id^="seat-KN-H"]').count(), 24);
    await p.mouse.move(...await at(p, 'house', 'KN-H05')); await p.waitForTimeout(150); assert((await p.locator('#tip.on').innerText()).length > 10);
    await p.evaluate("mandate.go('#nga-assembly')"); await p.click('#body [data-act=chamber][data-key=senate]'); assert.equal(await p.locator('.hemi circle').count(), 109);
    await p.click('#body [data-act=chamber][data-key=house]'); assert.equal(await p.locator('.hemi circle').count(), 360);
    const adc = await p.locator('#body .key[data-key=ADC] .n').innerText(); await p.click('#body .key[data-key=ADC]'); assert.equal(await p.locator('#members .item').count(), +adc);
    await p.keyboard.press('Control+k'); await p.keyboard.type('akpabio'); await p.waitForTimeout(80); assert.match(await p.locator('#hits').innerText(), /Akpabio/i); await p.keyboard.press('Enter'); await rest(p); assert.match(new URL(p.url()).hash, /^#ng/);
  },
  async words(p) { // every page in both languages, with nothing missing
    for (const l of ['en', 'fr']) {
      await p.click(`[data-lang=${l}]`);
      const bad = await p.evaluate(() => {
        const out = [], look = h => { mandate.go(h, { fly: false }); for (const el of [document.querySelector('#body'), document.querySelector('#legend'), document.querySelector('#crumbs')]) { const m = /undefined|NaN|\bnull\b|\[object|Invalid Date|\{\w+\}/.exec(el.innerText + [...el.querySelectorAll('[aria-label],[title]')].map(x => [x.getAttribute('title'), x.getAttribute('aria-label')].join(' ')).join(' ')); if (m) out.push(h + ': ' + m[0]); } };
        const twice = /(chef(fe)? d[ue] [^·\n]{4,30}|head of [a-z]+)[^\n]*·[^\n]*\1/i; look('#africa'); look('#esh'); for (const c of mandate.db.countries) { look('#' + c.iso3.toLowerCase()); for (const r of document.querySelectorAll('.person .role')) if (twice.test(r.textContent)) out.push(c.iso3 + ' says it twice: ' + r.textContent); } for (const t of ['', '-states', '-assembly', '-elections', '-history']) look('#nga' + t); for (const c of ['senate', 'house']) { mandate.ui.chamber = c; look('#nga-assembly'); for (const s of mandate.db.states) look('#ng-' + s.slug); } return out;
      });
      assert.equal(bad.join('; '), '', l);
    }
    assert.equal(await p.evaluate('document.documentElement.lang'), 'fr'); await p.evaluate("mandate.go('#ng-plateau')"); assert.match(await p.locator('#body').innerText(), /Vice-gouverneure\s+Josephine Piyo/); await p.evaluate("mandate.go('#ng-lagos')"); assert.match(await p.locator('#body').innerText(), /Vice-gouverneur\s/); await p.evaluate("mandate.go('#nga-states')"); assert.match(await p.locator('#states').innerText(), /Adjointe\s:\sJosephine Piyo/);
    const same = await p.evaluate(async () => { const { keys } = await import('./js/i18n.js'); return Object.entries(keys).filter(([, v]) => v.length !== 2 || !v[0] || !v[1]).map(([k]) => k); }); assert.deepEqual(same, []);
  },
  async phone(p) { // the sheet moves, nothing spills sideways
    await p.evaluate('mandate.scene.setSpin(false)'); await rest(p); assert(await p.evaluate('document.documentElement.scrollWidth <= innerWidth')); assert.equal(await p.evaluate('document.body.dataset.sheet'), 'half');
    await p.tap('#grip'); await p.waitForTimeout(500); assert.equal(await p.evaluate('document.body.dataset.sheet'), 'full'); await p.tap('#grip'); await p.waitForTimeout(500);
    const [x, y] = await at(p, 'africa', 'DZA'); await p.touchscreen.tap(x, y); await rest(p); assert.equal(await h2(p), 'Algeria');
    const wide = await p.evaluate(() => { const b = document.querySelector('#body'); const out = []; for (const h of ['#africa', '#nga', '#nga-assembly', '#nga-elections', '#ng-lagos', '#cod']) { mandate.go(h, { fly: false }); if (b.scrollWidth > b.clientWidth) out.push(h); } return out; }); assert.deepEqual(wide, []);
    await p.evaluate("mandate.go('#ng-delta', { fly: false })"); const ab = p.locator('#body abbr').first(); await ab.scrollIntoViewIfNeeded(); await ab.tap(); assert.equal(await p.locator('#tip.on p').innerText(), await ab.getAttribute('title'));
    await p.tap('#q'); await p.waitForTimeout(200); await p.fill('#q', 'maroc'); assert.match(await p.locator('#hits').innerText(), /Morocco/); await p.locator('#hits li').first().tap(); await p.waitForTimeout(500); assert.equal(await h2(p), 'Morocco');
  },
  async fingers(p) { // on a phone: search results scroll and do not leak the tap, a flick moves the sheet, a list filter gets the room it needs
    const cdp = await p.context().newCDPSession(p), send = (type, timestamp, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, timestamp, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }), hash = () => p.evaluate('location.hash'), at0 = () => p.evaluate('document.body.dataset.sheet');
    const swipe = async (x, y, to) => { const t = Date.now() / 1000 - 0.1; await send('touchStart', t, [x, y]); for (let i = 1; i <= 6; i++) await send('touchMove', t + i * 0.012, [x, y + ((to - y) * i) / 6]); await send('touchEnd', t + 0.08); await p.waitForTimeout(500); }; // a quick flick, however slow the machine
    await p.setViewportSize({ width: 360, height: 560 }); await p.waitForTimeout(300); await p.evaluate("mandate.go('#tcd')"); await rest(p); await p.tap('#q'); await p.fill('#q', 'obi'); const b = await p.locator('#hits').boundingBox(); await swipe(b.x + 80, b.y + b.height - 20, b.y + 20); assert.equal(await hash(), '#tcd'); assert(await p.evaluate("document.querySelector('#hits').scrollTop") > 10, 'the list scrolls');
    for (const i of [2, 5]) { await p.evaluate("mandate.go('#africa')"); await p.tap('#q'); await p.fill('#q', 'ma'); const li = p.locator('#hits li').nth(i), want = await li.locator('b').innerText(); await li.scrollIntoViewIfNeeded(); await li.tap(); await p.waitForTimeout(500); assert.notEqual(await hash(), '#africa', want); assert.equal(await p.evaluate('mandate.ui.lens'), 'years'); }
    await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(300); assert.equal(await at0(), 'half'); const g = await p.locator('#grip').boundingBox(); await swipe(195, g.y + 12, g.y - 110); assert.equal(await at0(), 'full'); await swipe(195, 74, 190); assert.equal(await at0(), 'half');
    await p.evaluate("mandate.go('#africa')"); await rest(p); await swipe(195, (await p.locator('#grip').boundingBox()).y + 12, 660); await swipe(195, (await p.locator('#grip').boundingBox()).y + 12, 790); assert.equal(await at0(), 'peek'); await p.touchscreen.tap(...await at(p, 'africa', 'DZA')); await rest(p); assert.equal(await at0(), 'half');
    await p.evaluate("mandate.go('#nga-states')"); await p.locator('.find').scrollIntoViewIfNeeded(); await p.tap('.find'); await p.waitForTimeout(500); assert.equal(await at0(), 'full'); await p.fill('.find', 'ek'); assert((await p.locator('#states .item:visible').first().boundingBox()).y < 330);
    await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate("mandate.ui.chamber = 'house'; mandate.go('#nga-assembly')"); await p.locator('.find').scrollIntoViewIfNeeded(); await p.tap('.find'); await p.waitForTimeout(300); await p.fill('.find', 'datti'); await p.locator('#members .item:visible').first().tap(); await p.waitForTimeout(400); const row = await p.locator('.item.flash').boundingBox(); assert(row && row.y > 400 && row.y + row.height <= 844, 'the member picked is on screen');
    await p.setViewportSize({ width: 320, height: 640 }); await p.click('[data-lang=fr]'); assert.deepEqual(await p.evaluate(() => { const b = document.querySelector('#body'), out = []; mandate.ui.chamber = 'house'; mandate.go('#nga-assembly', { fly: false }); if (b.scrollWidth > b.clientWidth) out.push('house'); for (const h of [...mandate.db.countries.map(c => '#' + c.iso3.toLowerCase()), ...mandate.db.states.map(s => '#ng-' + s.slug), '#nga', '#nga-history', '#nga-elections']) { mandate.go(h, { fly: false }); if (b.scrollWidth > b.clientWidth) out.push(h); } return out; }), []);
  },
  async pinch(p) { // two fingers open Nigeria, and spreading them back out climbs to Africa
    await p.evaluate('mandate.scene.setSpin(false)'); await rest(p); const cdp = await p.context().newCDPSession(p);
    const two = (type, dx) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 190 + dx, y: 230, id: 1 }, { x: 290 + dx, y: 230, id: 2 }] }), [was] = await centre(p); await two('touchStart', 0); for (let i = 1; i <= 10; i++) await two('touchMove', -10 * i); await two('touchEnd'); await p.waitForTimeout(400); await rest(p); assert((await centre(p))[0] - was > 18, 'two fingers move the map as far as one: ' + ((await centre(p))[0] - was)); await p.evaluate("mandate.go('#world'); mandate.go('#africa')"); await rest(p);
    const [x, y] = await at(p, 'africa', 'NGA');
    const spread = async (cx, cy, from, to) => { const pts = d => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }], send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints }); await send('touchStart', pts(from)); for (let i = 1; i <= 8; i++) await send('touchMove', pts(from + ((to - from) * i) / 8)); await send('touchEnd', [pts(to)[0]]); await send('touchEnd', []); await p.waitForTimeout(400); await rest(p); };
    for (let i = 0; i < 4 && (await p.evaluate('location.hash')) !== '#nga'; i++) await spread(x, y, 15, 60); assert.equal(await h2(p), 'Nigeria');
    for (let i = 0; i < 6 && (await p.evaluate('location.hash')) !== '#africa'; i++) await spread(x, y, 90, 25); assert.equal(await h2(p), 'Who governs Africa');
    await p.evaluate("mandate.go('#world')"); await rest(p); await p.touchscreen.tap(...await p.evaluate("mandate.scene.view.setCentre(30, 45); mandate.scene.view.matrices(); (q => [q.x, q.y])(mandate.scene.view.project(30, 50))")); await p.waitForTimeout(300); assert.match(await p.locator('#tip.on').innerText(), /Not mapped yet/);
  },
  async narrow(p) { // a small step in must never throw you out, however far away the page had to frame its subject
    await p.setViewportSize({ width: 700, height: 700 }); await p.waitForTimeout(300);
    for (const [h, l, id] of [['#nga', 'africa', 'NGA'], ['#dza', 'africa', 'DZA'], ['#ng-borno', 'states', 'BO']]) { await p.evaluate(h => mandate.go(h), h); await rest(p); await p.mouse.move(...await at(p, l, id)); await p.mouse.wheel(0, -60); await p.waitForTimeout(500); await rest(p); assert.equal(await p.evaluate('location.hash'), h); }
  },
  async aim(p) { // zooming opens the state under the pointer, not its neighbour
    for (const c of ['LA', 'RI', 'OG', 'KE']) { await p.evaluate("mandate.go('#nga')"); await rest(p); await p.mouse.move(...await at(p, 'states', c)); await p.mouse.wheel(0, -1500); await p.waitForFunction("location.hash.startsWith('#ng-')", null, { timeout: 15000 }); assert.equal(await p.evaluate("mandate.db.slug[location.hash.slice(4)].code"), c); }
    await p.evaluate("mandate.scene.setSpin(false); mandate.go('#africa')"); await rest(p); const m = await at(p, 'africa', 'MUS'); await p.mouse.move(...m); for (let i = 0; i < 14; i++) { await p.mouse.wheel(0, -120); await p.waitForTimeout(40); } await p.waitForTimeout(200); await rest(p); const n = await at(p, 'africa', 'MUS'); assert(await p.evaluate('mandate.scene.view.dist') < 0.6 && Math.hypot(n[0] - m[0], n[1] - m[1]) < 50, 'Mauritius ran off by ' + Math.hypot(n[0] - m[0], n[1] - m[1]));
  },
  async glide(p) { // with motion on: the state under a resting mouse is the one that opens, although the map makes room for the key on the way
    for (const c of ['AB', 'OY', 'RI']) {
      await p.evaluate("mandate.scene.setSpin(false); mandate.go('#africa', { ms: 0 })"); await rest(p); await p.waitForTimeout(400); await p.mouse.move(...await at(p, 'states', c));
      for (let i = 0; i < 12 && !(await p.evaluate("location.hash.startsWith('#ng-')")); i++) { await p.mouse.wheel(0, -480); await p.waitForTimeout(200); await rest(p); await p.waitForTimeout(250); } assert.equal(await p.evaluate("mandate.db.slug[location.hash.slice(4)]?.code"), c);
    }
  },
  async cycle(p) { // zooming in and out again and again never rolls Africa away
    for (const v of ['3d', '2d']) {
      await p.click(`[data-view="${v}"]`); await p.evaluate("mandate.go('#africa')"); await rest(p); await p.mouse.move(180, 250);
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { for (let j = 0; j < 5; j++) await p.mouse.wheel(0, 120 * s); await p.waitForTimeout(120); await rest(p); }
      assert(Math.abs(await p.evaluate('mandate.scene.view.lon') - 15) < 12, v + ' ends at ' + await p.evaluate('mandate.scene.view.lon'));
    }
    await p.evaluate("mandate.go('#nga')"); await rest(p); await p.mouse.move(560, 420); for (let i = 0; i < 14; i++) { await p.mouse.wheel(0, 120); await p.waitForTimeout(60); } await rest(p); assert(Math.abs(await p.evaluate('mandate.scene.view.lon') - 12) < 15, 'flat map, out from Nigeria');
    await p.click('[data-view="3d"]'); await p.evaluate("mandate.scene.setSpin(false); mandate.go('#world')"); await rest(p); for (let i = 0; i < 6 && (await centre(p))[0] > -45; i++) { await p.mouse.move(200, 330); await p.mouse.down(); await p.mouse.move(420, 330, { steps: 5 }); await p.waitForTimeout(120); await p.mouse.up(); await rest(p); }
    const [lon] = await centre(p); assert(lon < -45); for (const s of [-1, 1]) { await p.mouse.wheel(0, 120 * s); await p.waitForTimeout(120); await rest(p); } assert(Math.abs((await centre(p))[0] - lon) < 4, 'a globe you turned to Brazil stays there: ' + await centre(p));
  },
  async turning(p) { // a phone turned on its side, or a sheet pulled up again, keeps the place you had moved to
    const size = async (w, h) => { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); await rest(p); };
    const nudge = async () => { await p.mouse.move(180, 200); await p.mouse.down(); await p.mouse.move(198, 200, { steps: 3 }); await p.waitForTimeout(120); await p.mouse.up(); await rest(p); };
    for (const v of ['3d', '2d']) for (const h of ['#nga', '#africa']) {
      await size(390, 844); await p.click(`[data-view="${v}"]`); await p.evaluate(h => { mandate.scene.setSpin(false); mandate.go('#world'); mandate.go(h); }, h); await rest(p); await nudge(); const a = await centre(p);
      for (const s of [[844, 390], [390, 844], [1000, 700], [390, 844]]) { await size(...s); const b = await centre(p); assert(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1, `${v} ${h} at ${s}: ${a} became ${b}`); }
      await p.focus('#grip'); const to = async k => { for (let i = 0; i < 4 && (await p.evaluate('document.body.dataset.sheet')) !== k; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(60); } }; await to('full'); await to('half'); await rest(p); const c = await centre(p); assert(Math.hypot(a[0] - c[0], a[1] - c[1]) < 1, `${v} ${h} sheet: ${a} became ${c}`);
    }
  },
  async sizes(p) { // a larger phone never shows a smaller Africa, every colouring can be reached sideways, and the key keeps clear of the buttons
    const size = async (w, h) => { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); }; let last = 0;
    for (const [w, h] of [[360, 640], [390, 844], [412, 892], [412, 915], [430, 932]]) { await size(w, h); const px = await p.evaluate(() => { const v = mandate.scene.view; mandate.go('#world'); mandate.go('#africa'); v.matrices(); return v.project(50, 5).x - v.project(-15, 5).x; }); assert(px >= last - 1, `Africa is ${px} px wide at ${w}x${h}, ${last} on a smaller phone`); last = px; }
    for (const [w, h] of [[844, 390], [932, 430], [667, 375], [720, 450]]) { await size(w, h); for (const l of ['en', 'fr']) { await p.click(`[data-lang=${l}]`); for (const at of ['#africa', '#cod', '#caf']) { const cut = await p.evaluate(at => { mandate.go(at); const row = document.querySelector('#lenses').getBoundingClientRect(); return [...document.querySelectorAll('#lenses .pill')].filter(e => { const r = e.getBoundingClientRect(); return (Math.min(r.right, row.right, innerWidth) - Math.max(r.left, row.left)) / r.width < 0.9; }).length; }, at); assert.equal(cut, 0, `${cut} buttons cut at ${w}x${h} ${l} ${at}`); } } }
    for (const [w, h] of [[320, 568], [344, 700], [360, 640]]) { await size(w, h); for (const l of ['en', 'fr']) { await p.click(`[data-lang=${l}]`); for (const at of ['#nga', '#nga-assembly', '#africa']) assert(await p.evaluate(at => { mandate.go(at); const k = document.querySelector('#legend').getBoundingClientRect(); return [...document.querySelectorAll('#tools .card')].map(e => e.getBoundingClientRect()).filter(r => r.width).every(r => r.left >= k.right || r.top >= k.bottom || r.bottom <= k.top); }, at), `the key runs under the buttons at ${w}x${h} ${l} ${at}`); } }
    await size(320, 568); await p.evaluate("mandate.go('#africa')"); await p.click('#lenses [data-lens=system]'); assert(await p.evaluate("document.querySelector('#legend').offsetHeight") < 120);
  },
  async resting(p) { // a card never outlives the country it is about
    await p.evaluate('mandate.scene.setSpin(false)'); await rest(p); await p.mouse.move(...await at(p, 'africa', 'EGY')); await p.waitForTimeout(150); assert.match(await p.locator('#tip.on').innerText(), /Egypt/);
    await p.evaluate("for (let i = 0; i < 3; i++) document.querySelector('canvas').dispatchEvent(new KeyboardEvent('keydown', { key: '+', bubbles: true }))"); await rest(p); await p.waitForTimeout(400); assert.equal(await p.locator('#tip.on').count(), 0); assert.equal(await p.evaluate('mandate.scene.over'), false);
  },
  async names(p) { // no name on the map is cut in half by the window, or lies under the title; and a name gives way to its short form before it gives up
    for (const [w, h] of [[1000, 640], [1440, 900], [844, 390]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); for (const hash of ['#africa', '#nga', '#ken', '#tcd', '#nga-states']) {
      await p.evaluate(h => mandate.go(h), hash); await rest(p); await p.waitForTimeout(300);
      const bad = await p.evaluate(() => { const no = [...document.querySelectorAll('.brand')].map(e => e.getBoundingClientRect()); return [...document.querySelectorAll('.tag.on:not(.dot)')].filter(e => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight || no.some(n => r.left < n.right && r.right > n.left && r.top < n.bottom && r.bottom > n.top); }).map(e => e.textContent); }); assert.deepEqual(bad, [], `${w}x${h} ${hash}`);
      if (hash === '#nga-states' && w === 1440) assert.equal(await p.locator('.tag.state.on').count(), 37);
    } }
  },
  async twice(p) { // a double click opens a country and stops there
    for (const c of ['NGA', 'ZAF']) { await p.evaluate("mandate.go('#africa')"); await p.mouse.dblclick(...await at(p, 'africa', c)); await p.waitForTimeout(500); await rest(p); assert.equal(await p.evaluate('location.hash'), '#' + c.toLowerCase()); assert(Math.abs(await p.evaluate('mandate.scene.view.dist - mandate.scene.framedDist')) < 0.01, c); }
  },
  async hands(p) { // the map under rough handling
    const v = k => p.evaluate(k => mandate.scene.view[k], k);
    await p.evaluate("mandate.go('#nga')"); await rest(p); await p.mouse.move(560, 420); for (let i = 0; i < 14; i++) { await p.mouse.wheel(0, 120); await p.waitForTimeout(60); } await rest(p); await p.waitForFunction("location.hash==='#africa'", null, { timeout: 8000 }); assert(Math.abs(await v('lon') - 10) < 20, 'zooming out keeps Africa in view, not ' + await v('lon'));
    await p.evaluate("mandate.go('#africa')"); await rest(p); await p.mouse.move(...await at(p, 'africa', 'NGA')); for (let i = 0; i < 6; i++) await p.mouse.wheel(0, -240); await p.waitForTimeout(80); await p.mouse.down(); await p.mouse.move(350, 330, { steps: 3 }); await p.waitForTimeout(90); await p.mouse.up(); await p.waitForFunction("location.hash==='#nga'", null, { timeout: 8000 });
    const d = await v('dist'); await p.evaluate("document.querySelector('canvas').focus()"); const taken = await p.evaluate(() => ['=', '-', 'ArrowLeft'].map((key, i) => !document.querySelector('canvas').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ctrlKey: i < 2, altKey: i === 2 })))); assert.deepEqual(taken, [false, false, false], 'the browser keeps its own shortcuts'); await rest(p); assert.equal(await v('dist'), d);
    await p.goto('about:blank'); await p.goto(`${p.base}#world`); await p.waitForFunction('window.mandate'); await rest(p); assert(Math.abs(await v('lon') - 17) < 1, 'the world opens on Africa');
  },
  async sahara(p) { // Western Sahara is one disputed territory, not a strip of it
    const on = await p.evaluate(async () => { const { contains } = await import('./js/geo.js'), at = (x, y) => mandate.scene.f.africa.find(f => contains(f, x, y))?.id; return [at(-13.2, 27.15), at(-14.5, 23.7), at(-10.5, 26.2), at(-12.9, 27.93)]; }); assert.deepEqual(on, ['ESH', 'ESH', 'ESH', 'MAR']);
  },
  async covered(p, errors, sizes = [[390, 844], [360, 640], [720, 450], [667, 375]]) { // nothing you may want to tap starts out under the key, the buttons or the sheet: every size, shape, colouring and language
    for (const [w, h] of sizes) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
      const bad = await p.evaluate(() => {
        const s = mandate.scene, out = [], press = q => document.querySelector(q).click();
        const look = (layer, what) => { const boxes = [...document.querySelectorAll('#legend,#lenses .pill,#tools .card,#panel')].map(e => e.getBoundingClientRect()).filter(r => r.width), hid = s.f[layer].filter(f => { const a = s.where(layer, f), q = s.view.project(a.lon, a.lat, 0); return !q.visible || boxes.some(r => q.x > r.left && q.x < r.right && q.y > r.top && q.y < r.bottom); }).map(f => f.id); if (hid.length) out.push(`${what}: ${hid}`); };
        for (const v of ['3d', '2d']) for (const l of ['en', 'fr']) {
          press(`[data-view="${v}"]`); press(`[data-lang=${l}]`); mandate.go('#world'); mandate.go('#africa'); press(`[data-view="${v === '3d' ? '2d' : '3d'}"]`); press(`[data-view="${v}"]`); look('africa', `${v} ${l} just switched`); for (const k of ['years', 'system', 'election']) { press(`#lenses [data-lens=${k}]`); look('africa', `${v} ${l} ${k}`); }
          for (const t of ['', '-elections']) { mandate.go('#nga' + t); look('states', `${v} ${l} nga${t}`); } mandate.go('#nga-assembly'); for (const c of ['senate', 'house']) { press(`#body [data-act=chamber][data-key=${c}]`); look(c, `${v} ${l} ${c}`); }
        } return out;
      }); assert.deepEqual(bad, [], `${w}x${h}`);
    }
  },
  uncovered: (p, errors) => tests.covered(p, errors, [[844, 390], [1280, 720], [1100, 700]]),
  async back(p) { // Back leaves, or returns to the last page; it is never trapped
    const base = p.url(); await p.goto('about:blank'); await p.goto(base); await p.waitForFunction('window.mandate'); const hash = () => p.evaluate('location.hash');
    await p.evaluate("mandate.go('#ken')"); await p.goBack(); await p.waitForTimeout(150); assert.equal(await h2(p), 'Who governs Africa');
    await p.goBack(); assert.equal(p.url(), 'about:blank'); await p.goto(base + '#ken'); await p.waitForFunction('window.mandate'); await p.evaluate("location.hash = '#nonsense'"); await p.waitForTimeout(150); assert.equal(await h2(p), 'Who governs Africa'); await p.goBack(); await p.waitForTimeout(150); assert.equal(await h2(p), 'Kenya'); assert.equal(await hash(), '#ken');
  },
  async place(p) { // coming back from a member finds the list as it was: chamber, party, words typed and scroll position
    const leave = [() => p.goBack(), () => p.click('#body .back'), () => p.keyboard.press('Escape')];
    for (const go of leave) {
      await p.evaluate("mandate.go('#nga-states'); mandate.go('#nga-assembly')"); await p.click('#body [data-act=chamber][data-key=house]'); await p.click('#body .key[data-key=NDC]'); await p.fill('.find', 'e'); await p.evaluate("document.querySelector('#body').scrollTop = 900"); const y = await p.evaluate("document.querySelector('#body').scrollTop"), n = await p.locator('#members .item:visible').count(); assert(y > 300 && n > 1);
      await p.evaluate("document.querySelector('#members .item:not([hidden])').click()"); await p.waitForFunction("location.hash.startsWith('#ng-')"); await go(); await p.waitForFunction("location.hash === '#nga-assembly'");
      assert.deepEqual(await p.evaluate("[mandate.ui.chamber, mandate.ui.party, document.querySelector('.find').value, document.querySelector('#body').scrollTop]"), ['house', 'NDC', 'e', y]); assert.equal(await p.locator('#members .item:visible').count(), n); await p.click('#body .key[data-key=NDC]');
    }
    const back = async h => { await p.goBack(); await p.waitForFunction(h => location.hash === h, h); await p.waitForTimeout(100); };
    await p.evaluate("mandate.go('#ng-lagos')"); await p.click('#body [data-act=chamber][data-key=house]'); await p.evaluate("mandate.go('#nga-assembly'); document.querySelector('#body [data-act=chamber][data-key=senate]').click(); mandate.go('#ng-kano')"); await back('#nga-assembly'); await back('#ng-lagos'); assert.equal(await p.locator('#body .list [id^=seat-]').count(), 24);
    await p.evaluate("mandate.go('#nga-elections')"); await p.click('#legend [data-act=bin][data-key="1"]'); await p.evaluate("mandate.go('#ng-imo')"); await back('#nga-elections'); assert.equal(await p.evaluate('mandate.ui.bin'), 1);
    await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate("mandate.go('#africa')"); await p.click('#grip'); await p.waitForTimeout(100); assert.equal(await p.evaluate('document.body.dataset.sheet'), 'full'); await p.evaluate(`{ const b = document.querySelector('#body'), r = document.querySelector('#countries [data-go="#com"]'); b.scrollTop += r.getBoundingClientRect().bottom - innerHeight + 4; }`); await p.click('#countries [data-go="#com"]'); await p.waitForFunction("location.hash === '#com'"); await back('#africa');
    const r = await p.evaluate(`(r => [r.top, r.bottom])(document.querySelector('#countries [data-go="#com"]').getBoundingClientRect())`); assert(r[0] > 400 && r[1] <= 846, 'the row you opened is in view again: ' + r);
  },
  async finding(p) { // search and list filters forgive apostrophes, hyphens and accents, and say so when nothing matches
    const top = async q => { await p.fill('#q', q); return p.locator('#hits li').first().innerText(); };
    for (const [q, r] of [['nairobi', /Kenya/], ['abuja', /^Abuja/], ['peter obi', /2027 presidential candidate/], ['gowon', /1966/], ['lagos ouest', /Vacant/], ['cote d\'ivoire', /Côte/]]) assert.match(await top(q), r, q);
    await p.fill('#q', 'amupitan'); await p.keyboard.press('Enter'); await p.waitForFunction(() => { const r = document.getElementById('seat-o11')?.getBoundingClientRect(); return r && r.top > 60 && r.bottom < innerHeight; }, null, { timeout: 8000 });
    await p.evaluate("mandate.go('#africa')"); for (const [q, n] of [["cote d'ivoire", 1], ['guinea bissau', 1], ["n'guesso", 1], ['cote d ivoire', 1], ['zzz', 0]]) { await p.fill('.find', q); assert.equal(await p.locator('#countries .item:visible').count(), n, q); assert.equal(await p.locator('.none').innerText(), n ? '' : 'No match.'); }
    await p.evaluate("mandate.go('#nga-assembly')"); await p.fill('.find', 'lagos'); assert.match(await p.locator('#body').innerText(), /3 of 109/); await p.fill('.find', 'lagos ouest'); assert.match(await p.locator('#body').innerText(), /1 of 109/); await p.fill('.find', 'vacant'); assert.match(await p.locator('#body').innerText(), /1 of 109/);
  },
  async dots(p) { // in the time-in-power chart, pointing at a dot names that dot
    await p.evaluate("mandate.go('#ken')"); await p.locator('.strip').scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
    const wrong = await p.evaluate(async () => { const { stripAt } = await import('./js/charts.js'), s = document.querySelector('.strip'); return [...s.querySelectorAll('[data-iso]')].filter(c => { const r = c.getBoundingClientRect(); return stripAt(s, Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2))?.iso3 !== c.dataset.iso; }).length; }); assert.equal(wrong, 0); assert.equal(await p.locator('.strip [data-iso]').count(), 54);
    const b = await p.locator('.strip [data-iso=KEN]').boundingBox(); await p.mouse.move(b.x - 30, b.y); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); assert.equal(await p.locator('#tip.on').count(), 1); await p.evaluate("document.querySelector('#body').dispatchEvent(new Event('scroll'))"); assert.equal(await p.locator('#tip.on').count(), 0, 'scrolling the panel hides its own cards');
  },
  async time(p) { // one length of time is never told two ways
    const r = await p.evaluate(async () => { const { dur, yearsBetween, cut } = await import('./js/i18n.js'); return [dur('2026-12-08', '2027-02-06'), dur('2026-12-07', '2027-02-06'), dur('2026-12-06', '2027-02-06'), dur('2007-05-29', '2010-05-05'), ...[['2011-01-02', '2026-12-23'], ['2017-01-20', '2026-12-23'], ['2025-12-23', '2026-12-23'], ['2020-12-23', '2026-12-23']].map(([a, b]) => cut(yearsBetween(a, b)))]; });
    assert.deepEqual(r, ['60 days', '61 days', '2 months', '2 years, 11 months', 15, 9.9, 1, 6]);
    const left = await p.evaluate(async () => { const { termEnd } = await import('./js/data.js'); return Object.fromEntries(['SEN', 'EGY', 'UGA', 'CPV', 'KEN', 'DZA'].map(i => [i, termEnd(mandate.db.country[i])])); }); assert.deepEqual(left, { SEN: '2029-03-24', EGY: '2030-01-01', UGA: '2031-01-15', CPV: '2031-05-17', KEN: '2027-08-10', DZA: '2029-09-30' }); await p.evaluate("mandate.go('#swz')"); assert.doesNotMatch(await p.locator('#body').innerText(), /This mandate/); await p.evaluate("mandate.go('#sen')"); assert.doesNotMatch(await p.locator('#body').innerText(), /3 years left/);
    for (const c of ['mdg', 'gnb', 'ssd', 'som', 'mar']) { await p.evaluate(c => mandate.go('#' + c), c); assert.doesNotMatch(await p.locator('#body').innerText(), /This mandate/, c); } await p.evaluate("mandate.go('#ken')"); assert.match(await p.locator('#body').innerText(), /This mandate/);
    await p.evaluate("mandate.go('#africa')"); await p.click('#body [data-act=sort][data-key=vote]'); assert.match(await p.locator('#countries [data-go="#swz"]').innerText(), /—/);
  },
  async broken(p, errors) { // a file that does not load is said out loud, with a way to try again
    await p.route('**/data/africa.json', r => r.abort()); await p.goto('about:blank'); await p.goto(p.base); await p.waitForTimeout(600); assert.match(await p.locator('#body').innerText(), /could not be loaded[\s\S]*Try again/); assert.equal(await p.locator('#boot').count(), 0); errors.length = 0;
    await p.unroute('**/data/africa.json'); await p.click('#body button'); await p.waitForFunction('window.mandate'); assert.equal(await h2(p), 'Who governs Africa');
  },
  async filters(p) { // the grouped key for small parties works, and filters do not leak between pages
    await p.evaluate("mandate.go('#nga-assembly')"); const key = p.locator('#legend [data-key=other]'), n = +(await key.locator('.n').innerText()); assert(n > 1); await key.click(); assert.equal(await p.locator('#members .item').count(), n); assert.equal(await p.locator('.hemi circle:not([opacity])').count(), n);
    await p.evaluate("mandate.go('#nga-states')"); const g = p.locator('#legend [data-key=other]'), m = +(await g.locator('.n').innerText()); await g.click(); assert.equal(await p.locator('#states .item').count(), m); assert.equal(await p.locator('#states section:not(:has(.item))').count(), 0);
    await p.evaluate("mandate.go('#africa')"); await p.click('#legend [data-act=bin][data-key="4"]'); await p.evaluate("mandate.go('#nga-elections')"); assert.equal(await p.evaluate('mandate.ui.bin'), null);
    await p.evaluate("mandate.go('#nga')"); await p.click('#body .key[data-key=APM]'); assert.equal(await p.locator('#states .item').count(), 2); await p.goBack(); await p.waitForFunction("location.hash === '#nga'"); await p.waitForTimeout(100); assert.equal(await p.evaluate('mandate.ui.gov'), null); assert.equal(await p.locator('#legend [aria-pressed=true]').count(), 0);
    await p.evaluate("mandate.go('#africa')"); await p.fill('.find', 'ken'); await p.click('#body .key[data-key=monarchy]'); assert.equal(await p.locator('#countries .item:visible').count(), 1); await p.click('#lenses [data-lens=years]'); assert.equal(await p.inputValue('.find'), 'ken');
  },
  async keyboard(p) { // focus survives every redraw
    const on = () => p.evaluate(() => { const e = document.activeElement; return e.dataset.key || e.dataset.go || e.dataset.lens || e.tagName; });
    await p.focus('#legend [data-act=bin][data-key="2"]'); await p.setViewportSize({ width: 980, height: 620 }); await p.waitForTimeout(150); assert.equal(await on(), '2');
    await p.evaluate("mandate.go('#nga-assembly')"); await p.focus('#body .key[data-key=PDP]'); await p.keyboard.press('Enter'); assert.equal(await on(), 'PDP');
    await p.focus('.tabs [data-go="#nga-history"]'); await p.keyboard.press('Enter'); assert.equal(await on(), '#nga-history'); await p.focus('#body .back'); await p.keyboard.press('Enter'); assert.equal(await on(), 'H2');
    await p.evaluate("mandate.go('#nga-states')"); await p.focus('#body .key[data-key=APC]'); await p.keyboard.press('Enter'); assert(await p.evaluate("document.activeElement.classList.contains('key')")); await p.evaluate("mandate.go('#africa')");
    await p.focus('#lenses [data-lens=system]'); await p.keyboard.press('Enter'); assert.equal(await on(), 'system');
    for (const back of [() => p.keyboard.press('Escape'), () => p.goBack()]) { await p.evaluate("mandate.go('#africa')"); await p.focus('#countries [data-go="#mli"]'); const y = await p.evaluate("document.querySelector('#body').scrollTop"); assert(y > 500); await p.keyboard.press('Enter'); assert.equal(await on(), 'H2'); await back(); await p.waitForFunction("location.hash === '#africa'"); await p.waitForTimeout(100); assert(await p.evaluate("document.activeElement.matches('#countries [data-go=\"#mli\"]')")); assert.equal(await p.evaluate("document.querySelector('#body').scrollTop"), y); }
  },
  async bottom(p) { // on a phone the last line of a page can be read with the sheet half open
    for (const h of ['#ng-lagos', '#africa', '#cod']) { await p.evaluate(h => { mandate.go(h, { fly: false }); const b = document.querySelector('#body'); b.scrollTop = 1e6; }, h); await p.waitForTimeout(100); assert(await p.evaluate(() => document.querySelector('#body').lastElementChild.getBoundingClientRect().bottom <= innerHeight), h); }
  },
  async calendar(p) { // the days around a vote
    const base = p.url().split(/[?#]/)[0], see = async (d, h) => { await p.goto('about:blank'); await p.goto(`${base}?today=${d}${h}`); await p.waitForFunction('window.mandate'); return p.locator('#body').innerText(); };
    assert.match(await see('2027-01-15', '#nga'), /1\s+day until Nigeria votes/); assert.match(await see('2027-01-16', '#nga'), /today\s+Nigeria votes/); const after = await see('2027-01-17', '#nga'); assert.doesNotMatch(after, /until Nigeria votes/); assert.match(after, /may have changed/);
    const ken = await see('2027-08-11', '#ken'); assert.match(ken, /10 August 2027 date passed/); assert.match(ken, /may have changed/); assert.match(await see('2027-02-10', '#ng-kaduna'), /6 February 2027 date passed/);
    const nov = (await see('2027-11-02', '#nga-elections')).split('Past dates'); assert.match(nov[0], /Imo governorship election/); assert.doesNotMatch(nov[1], /Imo governorship election/);
  },
  async nogl(p) { assert(await p.locator('.nogl').isVisible()); await p.click('[data-lang=fr]'); assert.match(await p.locator('.nogl').innerText(), /Ce navigateur/); assert.equal(await p.locator('[data-group=view]').isVisible(), false); await p.click('[data-lang=en]'); await p.evaluate("mandate.go('#ng-lagos')"); assert.equal(await h2(p), 'Lagos'); },
  async motion(p) { // the intro flight lands on Africa, then the globe keeps turning by itself until you touch it
    await rest(p); assert(Math.abs(await p.evaluate('mandate.scene.view.lon') - 17) < 25); const turns = async () => { const a = await p.evaluate('mandate.scene.idleAt = 0, mandate.scene.wake(), mandate.scene.view.lon'); await p.waitForFunction(a => mandate.scene.view.lon > a + 0.4, a, { timeout: 15000 }); };
    await p.evaluate("document.querySelector('canvas').dispatchEvent(new PointerEvent('pointermove', { clientX: 300, clientY: 330, pointerType: 'mouse' }))"); await turns(); // a mouse that merely rests there
    const [x, y] = await at(p, 'africa', 'TCD'); await p.mouse.move(x - 40, y); await p.mouse.move(x, y); await p.waitForTimeout(300); const still = await p.evaluate('mandate.scene.idleAt = 0, mandate.scene.wake(), mandate.scene.view.lon'); await p.waitForTimeout(900); assert.equal(await p.evaluate('mandate.scene.view.lon'), still, 'holds still while you read a card'); assert.equal(await p.locator('#tip.on').count(), 1);
    const sea = await p.evaluate(() => { const v = mandate.scene.view, q = v.project(-12, -12, 0); return [q.x, q.y]; }); await p.mouse.move(...sea); assert.equal(await p.locator('#tip.on').count(), 0); await turns();
    await p.click('[data-act=spin]'); await p.waitForTimeout(400); const b = await p.evaluate('mandate.scene.view.lon'); await p.waitForTimeout(800); assert.equal(await p.evaluate('mandate.scene.view.lon'), b);
  },
  async calm(p) { await p.waitForTimeout(600); assert.equal(await p.evaluate('mandate.scene.spin'), false); const a = await p.evaluate('mandate.scene.view.lon'); await p.waitForTimeout(500); assert.equal(await p.evaluate('mandate.scene.view.lon'), a); },
  async later(p) { // opened after the votes of early 2027
    await p.evaluate("mandate.go('#nga')"); assert.match(await p.locator('#body .note').first().innerText(), /may have changed/);
    const see = async (d, h) => { await p.goto('about:blank'); await p.goto(`${p.base}?today=${d}${h}`); await p.waitForFunction('window.mandate'); }, tile = async d => { await see(d, '#africa'); return +(await p.locator('.kpi[data-lens=election] .num').innerText()); };
    await see('2027-02-07', '#nga-elections'); assert.match(await p.locator('#legend').innerText(), /Vote date passed\s*28/); await see('2027-01-20', '#africa'); await p.click('#lenses [data-lens=election]'); assert.match(await p.locator('#legend').innerText(), /No vote set, or date passed\s*8/);
    assert.deepEqual([await tile('2026-12-23'), await tile('2026-12-31'), await tile('2027-01-20'), await tile('2028-06-01')], [7, 7, 6, 8]);
  },
};

(async () => {
  await new Promise(r => server.listen(0, r)); const url = `http://localhost:${server.address().port}/index.html`, pick = process.argv.slice(2), names = Object.keys(tests).filter(n => !pick.length || pick.includes(n));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let failed = 0;
  const touch = n => ['phone', 'pinch', 'bottom', 'fingers'].includes(n), run = async n => {
    const c = await browser.newContext({ viewport: touch(n) ? { width: 390, height: 800 } : { width: 1000, height: 640 }, isMobile: touch(n), hasTouch: touch(n), deviceScaleFactor: /covered|cycle|glide|names|turning|sizes/.test(n) ? 0.25 : 1, /* these measure places, not pixels */ reducedMotion: ['motion', 'glide'].includes(n) ? 'no-preference' : 'reduce', locale: 'en-GB' }), p = await c.newPage(), errors = []; p.base = url;
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('requestfailed', r => errors.push('failed ' + r.url())); p.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); if (!r.url().startsWith('http://localhost')) errors.push('outside request ' + r.url()); });
    if (n === 'nogl') await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return k === 'webgl2' ? null : g.call(this, k, ...a); }; });
    try { await p.goto(url + (n === 'later' ? '?today=2027-02-01' : '')); await p.waitForFunction('window.mandate', null, { timeout: 15000 }); await tests[n](p, errors); assert.deepEqual(errors, []); console.log('ok   ' + n); } catch (e) { failed++; console.log('FAIL ' + n + '\n     ' + (e.actual || '') + ' ' + e.message.split('\n').slice(0, 6).join('\n     ')); }
    await c.close();
  };
  const queue = [...names]; await Promise.all([0, 1, 2].map(async () => { while (queue.length) await run(queue.shift()); }));
  await browser.close(); server.close(); process.exit(failed ? 1 : 0);
})();
