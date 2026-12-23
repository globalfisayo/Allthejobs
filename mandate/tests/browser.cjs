// node tests/browser.cjs [name...] : drives the real page in Chromium. Needs Playwright.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = http.createServer((q, a) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; fs.readFile(path.join(ROOT, u), (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(u)] || 'application/octet-stream' }); a.end(e ? '' : d); }); });

const at = (p, layer, id) => p.evaluate(([l, i]) => { const s = mandate.scene, f = s.byId.get(l + ':' + i), a = s.where(l, f), q = s.view.project(a.lon, a.lat, 0); return [q.x, q.y]; }, [layer, id]);
const rest = p => p.waitForFunction('!mandate.scene.view.moving && !mandate.scene.goal', null, { timeout: 30000 });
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
    await p.evaluate("mandate.go('#nga')"); await rest(p); await p.mouse.move(...await at(p, 'states', 'KN')); await p.waitForTimeout(150); assert.match(await p.locator('#tip.on').innerText(), /Kano/);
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
        look('#africa'); look('#esh'); for (const c of mandate.db.countries) look('#' + c.iso3.toLowerCase()); for (const t of ['', '-states', '-assembly', '-elections', '-history']) look('#nga' + t); for (const c of ['senate', 'house']) { mandate.ui.chamber = c; look('#nga-assembly'); for (const s of mandate.db.states) look('#ng-' + s.slug); } return out;
      });
      assert.equal(bad.join('; '), '', l);
    }
    assert.equal(await p.evaluate('document.documentElement.lang'), 'fr');
    const same = await p.evaluate(async () => { const { keys } = await import('./js/i18n.js'); return Object.entries(keys).filter(([, v]) => v.length !== 2 || !v[0] || !v[1]).map(([k]) => k); }); assert.deepEqual(same, []);
  },
  async phone(p) { // the sheet moves, nothing spills sideways
    await p.evaluate('mandate.scene.setSpin(false)'); await rest(p); assert(await p.evaluate('document.documentElement.scrollWidth <= innerWidth')); assert.equal(await p.evaluate('document.body.dataset.sheet'), 'half');
    await p.tap('#grip'); await p.waitForTimeout(500); assert.equal(await p.evaluate('document.body.dataset.sheet'), 'full'); await p.tap('#grip'); await p.waitForTimeout(500);
    const [x, y] = await at(p, 'africa', 'DZA'); await p.touchscreen.tap(x, y); await rest(p); assert.equal(await h2(p), 'Algeria');
    const wide = await p.evaluate(() => { const b = document.querySelector('#body'); const out = []; for (const h of ['#africa', '#nga', '#nga-assembly', '#nga-elections', '#ng-lagos', '#cod']) { mandate.go(h, { fly: false }); if (b.scrollWidth > b.clientWidth) out.push(h); } return out; }); assert.deepEqual(wide, []);
    await p.evaluate("mandate.go('#ng-delta', { fly: false })"); const ab = p.locator('#body abbr').first(); await ab.scrollIntoViewIfNeeded(); await ab.tap(); assert.equal(await p.locator('#tip.on p').innerText(), await ab.getAttribute('title'));
    await p.tap('#q'); await p.waitForTimeout(200); await p.fill('#q', 'maroc'); assert.match(await p.locator('#hits').innerText(), /Morocco/);
  },
  async pinch(p) { // two fingers open Nigeria, and spreading them back out climbs to Africa
    await p.evaluate('mandate.scene.setSpin(false)'); await rest(p); const cdp = await p.context().newCDPSession(p), [x, y] = await at(p, 'africa', 'NGA');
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
  },
  async twice(p) { const q = await at(p, 'africa', 'NGA'); await p.mouse.dblclick(...q); await p.waitForTimeout(500); assert.equal(await p.evaluate('location.hash'), '#nga'); },
  async back(p) { // Back leaves, or returns to the last page; it is never trapped
    const base = p.url(); await p.goto('about:blank'); await p.goto(base); await p.waitForFunction('window.mandate'); const hash = () => p.evaluate('location.hash');
    await p.evaluate("mandate.go('#ken')"); await p.goBack(); await p.waitForTimeout(150); assert.equal(await h2(p), 'Who governs Africa');
    await p.goBack(); assert.equal(p.url(), 'about:blank'); await p.goto(base + '#ken'); await p.waitForFunction('window.mandate'); await p.evaluate("location.hash = '#nonsense'"); await p.waitForTimeout(150); assert.equal(await h2(p), 'Who governs Africa'); await p.goBack(); await p.waitForTimeout(150); assert.equal(await h2(p), 'Kenya'); assert.equal(await hash(), '#ken');
  },
  async filters(p) { // the grouped key for small parties works, and filters do not leak between pages
    await p.evaluate("mandate.go('#nga-assembly')"); const key = p.locator('#legend [data-key=other]'), n = +(await key.locator('.n').innerText()); assert(n > 1); await key.click(); assert.equal(await p.locator('#members .item').count(), n); assert.equal(await p.locator('.hemi circle:not([opacity])').count(), n);
    await p.evaluate("mandate.go('#nga-states')"); const g = p.locator('#legend [data-key=other]'), m = +(await g.locator('.n').innerText()); await g.click(); assert.equal(await p.locator('#states .item').count(), m); assert.equal(await p.locator('#states section:not(:has(.item))').count(), 0);
    await p.evaluate("mandate.go('#africa')"); await p.click('#legend [data-act=bin][data-key="4"]'); await p.evaluate("mandate.go('#nga-elections')"); assert.equal(await p.evaluate('mandate.ui.bin'), null);
  },
  async keyboard(p) { // focus survives every redraw
    const on = () => p.evaluate(() => { const e = document.activeElement; return e.dataset.key || e.dataset.go || e.dataset.lens || e.tagName; });
    await p.evaluate("mandate.go('#nga-assembly')"); await p.focus('#body .key[data-key=PDP]'); await p.keyboard.press('Enter'); assert.equal(await on(), 'PDP');
    await p.focus('.tabs [data-go="#nga-history"]'); await p.keyboard.press('Enter'); assert.equal(await on(), '#nga-history'); await p.focus('#body .back'); await p.keyboard.press('Enter'); assert.equal(await on(), 'H2');
    await p.focus('#lenses [data-lens=system]'); await p.keyboard.press('Enter'); assert.equal(await on(), 'system');
  },
  async bottom(p) { // on a phone the last line of a page can be read with the sheet half open
    for (const h of ['#ng-lagos', '#africa', '#cod']) { await p.evaluate(h => { mandate.go(h, { fly: false }); const b = document.querySelector('#body'); b.scrollTop = 1e6; }, h); await p.waitForTimeout(100); assert(await p.evaluate(() => document.querySelector('#body').lastElementChild.getBoundingClientRect().bottom <= innerHeight), h); }
  },
  async calendar(p) { // the days around a vote
    const base = p.url().split(/[?#]/)[0], see = async (d, h) => { await p.goto('about:blank'); await p.goto(`${base}?today=${d}${h}`); await p.waitForFunction('window.mandate'); return p.locator('#body').innerText(); };
    assert.match(await see('2027-01-15', '#nga'), /1\s+day until Nigeria votes/); assert.match(await see('2027-01-16', '#nga'), /today\s+Nigeria votes/); const after = await see('2027-01-17', '#nga'); assert.doesNotMatch(after, /until Nigeria votes/); assert.match(after, /may have changed/);
    const ken = await see('2027-08-11', '#ken'); assert.match(ken, /10 August 2027 date passed/); assert.match(ken, /may have changed/); assert.match(await see('2027-02-10', '#ng-kaduna'), /6 February 2027 date passed/);
    const nov = (await see('2027-11-02', '#nga-elections')).split('Held'); assert.match(nov[0], /Imo governorship election/); assert.doesNotMatch(nov[1], /Imo governorship election/);
  },
  async nogl(p) { assert(await p.locator('.nogl').isVisible()); await p.evaluate("mandate.go('#ng-lagos')"); assert.equal(await h2(p), 'Lagos'); },
  async motion(p) { // the intro flight lands on Africa, then the globe keeps turning by itself until you touch it
    await rest(p); assert(Math.abs(await p.evaluate('mandate.scene.view.lon') - 17) < 25); const a = await p.evaluate('mandate.scene.view.lon'); await p.evaluate('mandate.scene.idleAt = 0; mandate.scene.wake()'); await p.waitForTimeout(2500); assert(await p.evaluate('mandate.scene.view.lon') > a + 0.4, 'should be turning');
    await p.click('[data-act=spin]'); await p.waitForTimeout(400); const b = await p.evaluate('mandate.scene.view.lon'); await p.waitForTimeout(800); assert.equal(await p.evaluate('mandate.scene.view.lon'), b);
  },
  async calm(p) { await p.waitForTimeout(600); assert.equal(await p.evaluate('mandate.scene.spin'), false); const a = await p.evaluate('mandate.scene.view.lon'); await p.waitForTimeout(500); assert.equal(await p.evaluate('mandate.scene.view.lon'), a); },
  async later(p) { await p.evaluate("mandate.go('#nga')"); assert.match(await p.locator('#body .note').first().innerText(), /may have changed/); }, // opened after the January 2027 vote
};

(async () => {
  await new Promise(r => server.listen(0, r)); const url = `http://localhost:${server.address().port}/index.html`, pick = process.argv.slice(2), names = Object.keys(tests).filter(n => !pick.length || pick.includes(n));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let failed = 0;
  const touch = n => ['phone', 'pinch', 'bottom'].includes(n), run = async n => {
    const c = await browser.newContext({ viewport: touch(n) ? { width: 390, height: 800 } : { width: 1000, height: 640 }, isMobile: touch(n), hasTouch: touch(n), reducedMotion: n === 'motion' ? 'no-preference' : 'reduce', locale: 'en-GB' }), p = await c.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('requestfailed', r => errors.push('failed ' + r.url())); p.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); if (!r.url().startsWith('http://localhost')) errors.push('outside request ' + r.url()); });
    if (n === 'nogl') await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return k === 'webgl2' ? null : g.call(this, k, ...a); }; });
    try { await p.goto(url + (n === 'later' ? '?today=2027-02-01' : '')); await p.waitForFunction('window.mandate', null, { timeout: 15000 }); await tests[n](p); assert.deepEqual(errors, []); console.log('ok   ' + n); } catch (e) { failed++; console.log('FAIL ' + n + '\n     ' + (e.actual || '') + ' ' + e.message.split('\n').slice(0, 6).join('\n     ')); }
    await c.close();
  };
  const queue = [...names]; await Promise.all([0, 1, 2].map(async () => { while (queue.length) await run(queue.shift()); }));
  await browser.close(); server.close(); process.exit(failed ? 1 : 0);
})();
