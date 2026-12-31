// The map as a thing you can hold: layers, gestures, hit testing, labels and the idle spin.
import { decode, contains, anchor, area, RAD } from './geo.js';
import { View } from './view.js';
import { Renderer, Layer, oceanFeature, graticule, hex } from './gl.js';

const AFRICA = [-20, -36, 53, 38], LAND = 0.013, STATE = 0.022;
const wrap = d => ((((d + 180) % 360) + 360) % 360) - 180;
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const luma = c => { const f = x => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };

export class Scene {
  /** @param on { hover(hit|null, x, y), pick(hit|null), zoomed(), spin(on) } */
  constructor(stage, geo, on) {
    this.stage = stage; this.on = on; this.view = new View();
    this.canvas = stage.querySelector('canvas'); this.labels = stage.querySelector('.labels');
    this.r = new Renderer(this.canvas); this.r.onrestore = () => this.wake();
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.f = { world: decode(geo.world, 'shapes'), africa: decode(geo.africa, 'shapes'), states: decode(geo.nigeria, 'states'), senate: decode(geo.nigeria, 'senate'), house: decode(geo.nigeria, 'house') };
    const L = this.l = {
      ocean: new Layer([oceanFeature()], { walls: false, max: 6, limb: 0.05 }), grid: graticule(),
      world: new Layer(this.f.world, { walls: false, limb: 0.16 }), africa: new Layer(this.f.africa, { limb: 0.14 }),
      states: new Layer(this.f.states, { max: 0.8, limb: 0 }),
    };
    L.ocean.lineWidth = 0; L.world.lineWidth = 0.8; L.africa.lineWidth = 1.25; L.states.lineWidth = 1.25;
    this.r.layers = Object.values(L);
    for (const k of ['ocean', 'grid', 'world', 'africa']) { L[k].alpha = L[k].alphaWant = 1; }
    this.byId = new Map(); for (const k of ['africa', 'states', 'senate', 'house']) for (const f of this.f[k]) this.byId.set(k + ':' + f.id, f);
    this.dots = this.f.africa.filter(f => area(f) < 0.45).map(f => f.id); // island states too small to click
    this.anchors = new Map(); this.level = { name: 'africa' }; this.paint = {}; this.hot = null; this.hotSeats = null;
    this.spin = !this.still.matches; this.idleAt = performance.now() + 2600; this.over = false;
    this.goal = 0; this.inset = { top: 0, right: 0, bottom: 0, left: 0 }; this.insetWant = { ...this.inset };
    this.makeLabels(); this.gestures();
    new ResizeObserver(() => this.resize()).observe(stage); this.resize();
  }

  // ---- layers that are only needed inside Nigeria are built on first use
  seatLayer(k) {
    if (!this.l[k]) {
      const l = this.l[k] = new Layer(this.f[k], { max: 0.8, limb: 0 }); l.lineWidth = 1;
      const o = this.l.outline || (this.l.outline = Object.assign(new Layer(this.f.states, { max: 0.8, limb: 0, walls: false }), { linesOnly: true, lineWidth: 1.6 }));
      this.r.layers = [...this.r.layers.filter(x => x !== o), l, o];
    }
    return this.l[k];
  }

  setTheme(t) {
    this.t = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, typeof v === 'string' && v[0] === '#' ? hex(v) : v]));
    this.l.ocean.look('ocean', { fill: this.t.ocean, line: this.t.ocean });
    this.l.grid.look('grid', { fill: this.t.ocean, line: this.t.grid, lineAlpha: 0.9 });
    for (const f of this.f.world) this.l.world.look(f.id, { fill: this.t.land, line: this.t.ocean, lineAlpha: 0.9 });
    this.refresh();
  }

  /** paint: { africa(id), states(id), senate(id), house(id) } each -> { color:'#hex', hatch, dim } */
  setPaint(paint) { Object.assign(this.paint, paint); this.refresh(); }

  /** level: { name: world|africa|country|nigeria|state, id, seats: null|'senate'|'house' } */
  setLevel(level) { this.level = level; this.view.land = ['nigeria', 'state'].includes(level.name) ? STATE : LAND; if (level.seats) this.seatLayer(level.seats); this.hot = this.seen = this.hotSeats = null; this.over = false; this.refresh(); this.labelSet(); }
  setHot(hit) { const k = h => (h ? h.layer + h.id : ''); if (k(hit) === k(this.hot)) return; this.hot = hit; this.refresh(); }
  /** Seats to lift on the map while their row or dot is hovered in the panel. */
  setHotSeats(ids) { this.hotSeats = ids && new Set(ids); this.refresh(); }

  refresh() {
    if (!this.t) return;
    const { t, l, level, hot } = this, inNg = level.name === 'nigeria' || level.name === 'state';
    const isHot = (k, id) => hot && hot.layer === k && hot.id === id;
    const rest = mix(t.land, t.ocean, inNg ? 0.3 : 0), dimmed = c => mix(c, rest, inNg ? 0.94 : 0.88);
    for (const f of this.f.africa) {
      const p = this.paint.africa?.(f.id) || { color: t.none }, c = typeof p.color === 'string' ? hex(p.color) : p.color, h = isHot('africa', f.id);
      const sel = level.name === 'country' && level.id === f.id, away = inNg || (level.name === 'country' && !sel) || p.dim;
      const fill = away && !h ? dimmed(c) : c;
      l.africa.look(f.id, { fill, height: inNg ? (h ? LAND * 1.4 : 0) : LAND * (sel ? 2.1 : h ? 2 : 1), hatch: p.hatch && !inNg ? (away && !h ? 0.25 : 0.62) : 0, line: sel || h ? t.ink : t.gap, lineWidth: sel || h ? 1.35 : 1 });
      f.fillNow = fill;
    }
    l.states.show(inNg ? 1 : 0);
    const seats = level.seats, st = level.name === 'state' ? level.id : null;
    if (inNg) for (const f of this.f.states) {
      const p = this.paint.states?.(f.id) || { color: t.none }, c = hex(p.color), h = isHot('states', f.id);
      const under = seats && (!st || st === f.id), away = (st && st !== f.id) || p.dim, fill = under ? t.none : away && !h ? dimmed(c) : c;
      l.states.look(f.id, { fill, height: under ? 0 : STATE * (h ? 1.6 : 1) * (st ? 0.6 : 1), hatch: p.hatch && !under ? 0.6 : 0, line: h ? t.ink : t.gap, lineWidth: h ? 1.35 : 1 });
      f.fillNow = fill;
    }
    for (const k of ['senate', 'house']) {
      if (!l[k]) continue;
      const on = inNg && seats === k; l[k].show(on ? 1 : 0);
      if (!on) continue;
      for (const f of this.f[k]) {
        const p = this.paint[k]?.(f.id) || { color: t.none }, c = hex(p.color), mine = !st || f.props.st === st;
        const h = isHot(k, f.id) || this.hotSeats?.has(f.id), quiet = p.dim || (this.hotSeats && !h), fill = quiet ? dimmed(c) : c;
        l[k].look(f.id, { fill, alpha: mine ? 1 : 0, height: mine ? STATE * (h ? 1.7 : 1) : 0, hatch: p.hatch ? 0.62 : 0, line: h ? t.ink : t.gap, lineAlpha: mine ? 1 : 0, lineWidth: h ? 1.5 : 1 });
        f.fillNow = fill;
      }
    }
    if (l.outline) {
      l.outline.show(inNg && seats ? 1 : 0);
      for (const f of this.f.states) l.outline.look(f.id, { fill: t.gap, height: STATE, line: st === f.id ? t.ink : t.gap, lineAlpha: !st || st === f.id ? 1 : 0, lineWidth: st === f.id ? 0.9 : 1 });
    }
    this.tint(); this.wake();
  }

  // ---- labels: plain HTML so they stay crisp, translatable and selectable by theme
  makeLabels() {
    this.tags = new Map();
    const add = (layer, f, cls) => { const el = document.createElement('span'); el.className = 'tag ' + cls; this.labels.append(el); this.tags.set(layer + ':' + f.id, { el, layer, f, text: '', w: 0, on: false }); };
    this.f.africa.forEach(f => add('africa', f, this.dots.includes(f.id) ? 'dot' : 'land'));
    this.f.states.forEach(f => add('states', f, 'state'));
    this.pen = document.createElement('canvas').getContext('2d');
  }
  /** names: (layer, id) -> { full, short, code }; the longest that fits is shown */
  setNames(names) { this.names = names; for (const g of this.tags.values()) { const n = names(g.layer, g.f.id); if (n) { Object.assign(g, { short: '', code: '' }, n); g.sized = false; } } this.labelSet(); this.wake(); }
  labelSet() {
    const want = this.level.name === 'state' && this.level.seats ? this.f[this.level.seats].filter(f => f.props.st === this.level.id).map(f => [this.level.seats, f]) : [];
    for (const [k, g] of this.tags) if (g.seat && !want.some(([l, f]) => k === l + ':' + f.id)) { g.el.remove(); this.tags.delete(k); }
    for (const [layer, f] of want) {
      const k = layer + ':' + f.id; let g = this.tags.get(k);
      if (!g) { const el = document.createElement('span'); el.className = 'tag seat'; this.labels.append(el); g = { el, layer, f, on: false, seat: true }; this.tags.set(k, g); }
      const n = this.names?.(layer, f.id); if (n) { Object.assign(g, { short: '', code: '' }, n); g.sized = false; }
    }
    this.tint();
  }
  tint() {
    const on = this.level.seats;
    for (const g of this.tags.values()) {
      let f = g.f; // a state's name may sit on top of a coloured district
      if (on && g.layer === 'states' && (this.level.name === 'nigeria' || this.level.id === g.f.id)) { const k = on + g.f.id; this.beneath ||= {}; const a = this.where('states', g.f); f = this.beneath[k] ||= this.f[on].find(x => contains(x, a.lon, a.lat)) || g.f; }
      const c = f.fillNow; if (c) { const v = luma(c) < 0.18; if (g.light !== v) { g.light = v; g.el.classList.toggle('on-dark', v); } if (g.el.classList.contains('dot')) g.el.style.setProperty('--c', `rgb(${c.map(x => Math.round(x * 255))})`); }
    }
  }
  /** Best spot for a name: worked out when the map files were built, or here for a shape that came without one. */
  where(layer, f) { const k = layer + ':' + f.id; if (!this.anchors.has(k)) { const a = f.props.at; this.anchors.set(k, a ? { lon: a[0], lat: a[1], room: a[2], half: a[3] } : anchor(f)); } return this.anchors.get(k); }

  placeLabels() {
    const v = this.view, inNg = this.level.name === 'nigeria' || this.level.name === 'state', used = [...(this.keepOut || [])], cos = Math.cos(v.tilt);
    const active = inNg ? (this.level.seats && this.level.name === 'state' ? ['africa', 'states', this.level.seats] : ['africa', 'states']) : ['africa'];
    const list = [];
    for (const g of this.tags.values()) {
      const isDot = g.el.classList.contains('dot');
      let show = active.includes(g.layer) && g.full;
      if (inNg && g.layer === 'africa' && (g.f.id === 'NGA' || isDot)) show = false;
      if (g.layer === 'states' && this.level.name === 'state' && g.f.id === this.level.id && this.level.seats) show = false;
      if (g.layer === 'states' && this.level.name === 'nigeria' && this.level.seats === 'house') show = show && true;
      if (!show) { this.hide(g); continue; }
      const a = this.where(g.layer, g.f), p = v.project(a.lon, a.lat, (Math.min(v.dist, 2.6) / 2.6) * (inNg ? STATE : LAND));
      if (!p.visible || p.facing < 0.12 || p.x < -40 || p.y < 40 || p.x > v.w + 40 || p.y > v.h + 10) { this.hide(g); continue; }
      if (!g.sized) { this.pen.font = '600 11px Inter, system-ui, sans-serif'; g.sizes = [g.full, g.short, g.code].filter(Boolean).map(s => [s, this.pen.measureText(s).width]); g.sized = true; }
      const px = RAD / v.perPixel, squash = v.k * Math.cos(a.lat * RAD) + 1 - v.k; list.push({ g, p, isDot, room: a.room * px, half: a.half * px * squash * (v.k > 0.5 ? Math.max(0.3, Math.cos((a.lon - v.lon) * RAD * v.k)) : 1) });
    }
    list.sort((a, b) => b.room - a.room);
    for (const { g, p, isDot, room, half } of list) {
      if (isDot) { if (room > 7) this.hide(g); else this.put(g, '', p); continue; } // the ring gives way once the island itself is big enough
      // the longest name that fits its shape, touches no other name and is not cut off by the window
      const boxOf = w => [p.x - w / 2 - 3, p.y - 8, p.x + w / 2 + 3, p.y + 8], free = b => b[0] > 0 && b[2] < v.w && b[3] < v.h && !used.some(u => u[0] < b[2] && u[2] > b[0] && u[1] < b[3] && u[3] > b[1]);
      const best = room * cos > 5 && g.sizes.find(([, w]) => w / 2 < half + 1 && free(boxOf(w)));
      if (!best) { this.hide(g); continue; }
      used.push(boxOf(best[1])); this.put(g, best[0], p);
    }
  }
  hide(g) { if (g.on) { g.on = false; g.el.classList.remove('on'); } }
  put(g, text, p) {
    if (g.text !== text) { g.text = text; g.el.textContent = text; }
    g.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`;
    if (!g.on) { g.on = true; g.el.classList.add('on'); }
  }

  // ---- what is under the pointer
  hit(x, y) {
    const v = this.view, { name, seats, id } = this.level, inNg = name === 'nigeria' || name === 'state';
    if (!inNg) {
      let best = null, bd = 15;
      for (const d of this.dots) { const a = this.where('africa', this.byId.get('africa:' + d)), p = v.project(a.lon, a.lat); if (p.visible) { const m = Math.hypot(p.x - x, p.y - y); if (m < bd) { bd = m; best = d; } } }
      if (best) return { layer: 'africa', id: best };
    }
    const lift = (Math.min(v.dist, 2.6) / 2.6) * (inNg ? STATE : LAND), at = v.unproject(x, y, lift);
    if (!at) return null;
    const find = (k, ok = () => true) => { const f = this.f[k].find(f => ok(f) && contains(f, at[0], at[1])); return f && { layer: k, id: f.id }; };
    return (inNg && seats && find(seats, f => name !== 'state' || f.props.st === id)) || (inNg && find('states')) || find('africa', f => !inNg || f.id !== 'NGA') || find('world') || null;
  }

  // ---- camera moves
  frame(which, ms) {
    if (this.still.matches) ms = 0;
    const v = this.view; v.inset = { ...this.insetWant }; this.due = false; this.framed = which; this.own = true; // own: nobody has moved the camera since
    if (which === 'world') { const w = v.flat ? { lon: 12, lat: 12 } : { lon: 17, lat: 8 }; v.flyTo({ ...w, dist: v.worldDist }, ms); }
    else if (which === 'africa') { const room = v.h - v.inset.top - v.inset.bottom, f = v.fit(AFRICA, v.flat ? 1.04 : Math.min(1.24, Math.max(1.02, room / 294))); // where room is short, Africa gets it rather than the rest of the globe; more room never makes it smaller
      v.flyTo(v.flat ? f : { lon: 17, lat: 2, dist: Math.min(f.dist, v.worldDist) }, ms); }
    else {
      const f = this.byId.get(which); if (!f) return;
      const small = this.dots.includes(f.id) && which.startsWith('africa:');
      const main = f.polys.length < 2 ? f.bbox : this.mainBox(f);
      const g = v.fit(main, which.startsWith('africa:') && f.id !== 'NGA' ? 2.1 : 1.16);
      v.flyTo({ ...g, dist: Math.max(g.dist, small ? 0.05 : 0.02) }, ms);
    }
    this.framedDist = v.fly ? v.fly.dist : v.dist; this.hold(6000); this.wake();
  }
  mainBox(f) { // ignore far-flung islands when framing a country
    const at = this.dots.includes(f.id) && this.where('africa', f); // small island states: stay with the island that carries the name
    const big = f.polys.filter(p => !at || Math.abs(p[0][0][0] - at.lon) < 4).map(p => ({ p, a: area({ polys: [p] }) })).sort((a, b) => b.a - a.a), out = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { p, a } of big) if (a > big[0].a * 0.08) for (const [x, y] of p[0]) { out[0] = Math.min(out[0], x); out[1] = Math.min(out[1], y); out[2] = Math.max(out[2], x); out[3] = Math.max(out[3], y); }
    return out;
  }
  setFlat(flat) {
    const v = this.view; if (v.flat === flat) return;
    v.setFlat(flat, this.still.matches ? 0 : 1500); this.wake();
  }
  /** recentre: the window or the sheet has changed, so what was in the middle belongs in the middle of the new room */
  setInset(i, recentre = false) { this.insetWant = i; this.recentre = recentre; if (!this.ready || this.still.matches) this.moveInset({ ...i }); this.wake(); }
  /** The part of the screen the map may use has changed. A map you placed by hand stays put under the pointer. */
  moveInset(i) {
    const v = this.view, set = () => { v.inset = this.inset = i; }, close = v.flat || v.dist < 1.6;
    if (this.ready && !this.recentre && close && !this.own && !v.fly) v.pin(...(this.at || [v.w / 2, v.h / 2]), set); else set();
  }
  zoom(factor) { this.own = false; if (this.still.matches) { const v = this.view; v.zoomAt(factor, ...(this.at = this.middle())); this.wake(); this.zoomEnd(); } else { this.goal += Math.log(factor); this.at = this.middle(); this.wake(); } this.hold(); }
  middle() { const { w, h } = this.view, i = this.insetWant; return [(i.left + w - i.right) / 2, (i.top + h - i.bottom) / 2]; }
  setSpin(on) { this.spin = on; if (on && !this.canSpin && !this.view.flat) this.frame(this.level.name, 900); this.idleAt = on ? 0 : Infinity; this.on.spin?.(on); this.wake(); }
  hold(ms = 5000) { this.idleAt = Math.max(this.idleAt === Infinity ? 0 : this.idleAt, performance.now() + ms); }
  /** Close up, a turning globe would only take the map away from you. */
  get canSpin() { const v = this.view; return this.spin && !v.flat && (v.fly ? v.fly.dist : v.dist) > 2 && ['africa', 'world'].includes(this.level.name); }

  resize() {
    const w = this.stage.clientWidth, h = this.stage.clientHeight; if (!w || !h) return;
    const v = this.view, same = v.w === w && v.h === h; v.resize(w, h); this.size = [w, h, Math.min(2, devicePixelRatio || 1)]; // the canvas itself is resized just before it is redrawn
    if (!same && this.framed && this.own) this.frame(this.framed, v.fly ? 600 : 0);
    this.wake();
  }

  wake() { if (!this.raf) { this.last = 0; this.raf = requestAnimationFrame(t => this.tick(t)); } }
  tick(now) {
    this.raf = 0;
    const dt = this.last ? Math.min(100, now - this.last) : 16; this.last = now;
    const v = this.view; let busy = v.moving;
    if (this.goal) {
      const s = this.goal * (1 - Math.exp(-dt / 70)); this.goal -= s; if (Math.abs(this.goal) < 0.002) this.goal = 0;
      v.zoomAt(Math.exp(s), ...this.at); busy = true; if (!this.goal) this.zoomEnd();
    }
    const next = {}; let eases = false;
    for (const k in this.inset) { const d = this.insetWant[k] - this.inset[k]; if (Math.abs(d) > 0.5) { next[k] = this.inset[k] + d * (1 - Math.exp(-dt / 110)); eases = true; } else next[k] = this.insetWant[k]; }
    if (eases) busy = true; this.moveInset(next);
    // seats shrink faster than their borders: thin those before they cover the colours
    for (const [k, px] of [['senate', 15], ['house', 26]]) if (this.l[k]) this.l[k].lineWidth = Math.max(0.35, Math.min(1, RAD / v.perPixel / px));
    if (this.canSpin && !v.moving && !this.down && !this.over) {
      const wait = this.idleAt - now;
      if (wait <= 0) { // slower while Africa faces you
        const far = Math.min(1, Math.abs(wrap(v.lon - 17)) / 90); this.pace = (this.pace || 0) + (1 - (this.pace || 0)) * Math.min(1, dt / 900);
        const { lon, lat } = v; v.setCentre(lon + (dt / 1000) * (1.6 + 8 * far * far) * this.pace, lat); v.carry(lon, lat); busy = true;
      } else { this.pace = 0; clearTimeout(this.nap); this.nap = setTimeout(() => this.wake(), wait + 20); }
    } else this.pace = 0;
    v.step(dt); v.matrices();
    const q = Math.min(2, devicePixelRatio || 1); if (this.r.dpr !== q && v.w > 1) this.size = [v.w, v.h, q];
    if (this.size) { this.r.resize(...this.size); this.size = null; }
    let eased = false; for (const l of this.r.layers) eased = l.tick(dt) || eased;
    const t = this.t;
    if (t) this.r.render(v, { surface: t.gap, glow: t.glow, glowAlpha: t.glowAlpha, glowFall: t.glowFall, glowDrop: t.glowDrop });
    this.placeLabels(); this.on.frame?.();
    if (busy || eased || v.moving) this.raf = requestAnimationFrame(t => this.tick(t)); else this.last = 0;
    if (!busy && !v.moving) this.recheck();
  }
  /** The map moved under a resting mouse: a card about what used to be there has to go. */
  recheck() {
    if (!this.seen || !this.mouse || this.down) return;
    const h = this.hit(...this.mouse); if (h && h.layer + h.id === this.seen) return;
    this.seen = null; this.over = false; this.setHot(null); this.on.hover(null); this.wake();
  }
  /** After a hands-on zoom, tell the app where we ended up so that it can go a level deeper or shallower. */
  zoomEnd() { this.due = true; clearTimeout(this.ze); this.ze = setTimeout(() => { if (!this.due || this.down || this.view.fly) return; this.due = false; this.on.zoomed?.(); }, 160); }
  under() { return this.hit(...(this.at || this.middle())); }

  gestures() {
    const el = this.canvas, v = this.view, pts = new Map(); let start = null, trail = [], pinch = null, pinched = false, moved = false;
    const xy = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const grab = (x, y) => { const hold = v.dist < 1.6 && v.unproject(x, y); return hold || null; };
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => {
      const was = this.picked, r = xy(e); if (was && e.timeStamp - was.t < 350 && Math.hypot(r[0] - was.x, r[1] - was.y) < 12) return; // second half of a double click
      if (pts.size === 2) return; // a third finger changes nothing
      if (el.matches(':focus-visible')) el.blur(); // the keyboard ring goes once the mouse takes over
      if (this.goal) this.due = true; // grabbed in mid-zoom: still say where it ended
      el.setPointerCapture?.(e.pointerId); const p = xy(e); pts.set(e.pointerId, p); this.down = true; v.fly = null; v.vel = null; this.goal = 0; this.hold();
      if (pts.size === 1) { start = p; moved = false; trail = [[...p, e.timeStamp]]; this.tilting = e.button === 2 || e.ctrlKey; }
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; moved = true; }
      this.wake();
    });
    el.addEventListener('pointermove', e => {
      const p = xy(e), q = pts.get(e.pointerId);
      if (!q) {
        if (e.pointerType === 'touch' || (!e.movementX && !e.movementY)) return; // zero movement: the page changed under a resting mouse
        const h = this.hit(...p); this.mouse = p; this.seen = h && h.layer + h.id; this.over = !!h; this.setHot(h && h.layer !== 'world' ? h : null); el.style.cursor = h && h.layer !== 'world' ? 'pointer' : 'grab'; this.on.hover(h, ...p);
        if (!h) { this.hold(1800); this.wake(); } return; // over open sea the globe only pauses
      }
      pts.set(e.pointerId, p); this.hold();
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        v.matrices(); v.zoomAt(pinch.d / Math.max(d, 1), ...m); v.pan(m[0] - pinch.m[0], m[1] - pinch.m[1]); pinch = { d, m }; pinched = true; this.own = false; this.at = m; this.wake(); return;
      }
      if (!moved && Math.hypot(p[0] - start[0], p[1] - start[1]) < 5) return;
      if (!moved) { moved = true; this.own = false; this.setHot(null); this.on.hover(null); el.style.cursor = 'grabbing'; }
      if (this.tilting) { if (!v.flat) v.userTilt = Math.max(-v.autoTilt(), Math.min(65 * RAD - v.autoTilt(), v.userTilt + (q[1] - p[1]) * 0.005)); }
      else {
        v.matrices(); const from = grab(...q), to = from && grab(...p);
        if (to) { const { lon, lat } = v; v.setCentre(v.lon + wrap(from[0] - to[0]), v.lat + from[1] - to[1]); v.carry(lon, lat); } else v.pan(p[0] - q[0], p[1] - q[1]);
      }
      trail.push([...p, e.timeStamp]); if (trail.length > 6) trail.shift(); this.wake();
    });
    const up = e => {
      if (!pts.delete(e.pointerId)) return;
      if (pts.size) { pinch = null; start = [...pts.values()][0]; trail = []; return; }
      this.down = false; el.style.cursor = 'grab'; this.hold();
      if (pinched) { pinch = null; pinched = false; this.zoomEnd(); }
      else if (!moved && e.type === 'pointerup' && e.button === 0) { const h = this.hit(...start); this.on.pick(h, ...start); if (h && h.layer !== 'world') this.picked = { t: performance.now(), x: start[0], y: start[1] }; }
      else if (moved && !this.tilting && trail.length > 2 && !this.still.matches) {
        const a = trail[0], b = trail[trail.length - 1], dt = Math.max(8, b[2] - a[2]);
        if (e.timeStamp - b[2] < 60) v.vel = { x: Math.max(-3, Math.min(3, (b[0] - a[0]) / dt)), y: Math.max(-3, Math.min(3, (b[1] - a[1]) / dt)) };
      }
      if (this.due) this.zoomEnd();
      this.wake();
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'touch') return; this.over = false; this.mouse = this.seen = null; this.setHot(null); this.on.hover(null); this.hold(1800); this.wake(); });
    el.addEventListener('wheel', e => {
      e.preventDefault(); const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1); if (!px) return;
      this.goal = Math.max(-2.5, Math.min(2.5, this.goal + px * (e.ctrlKey ? 0.009 : 0.0016))); this.at = xy(e); v.fly = null; this.own = false; this.hold(); this.wake();
    }, { passive: false });
    el.addEventListener('dblclick', e => { if (this.picked && e.timeStamp - this.picked.t < 600) return; /* the first click already opened something */ const p = xy(e), h = this.hit(...p); if (!h || h.layer === 'world') { this.goal -= 0.8; this.at = p; this.own = false; this.wake(); } });
    el.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return; // the browser's own zoom and Back
      const s = v.w * 0.12, k = { ArrowLeft: [s, 0], ArrowRight: [-s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key];
      if (k) { v.matrices(); v.pan(...k); this.own = false; } else if (e.key === '+' || e.key === '=') this.zoom(0.7); else if (e.key === '-') this.zoom(1.43); else return;
      e.preventDefault(); this.hold(); this.wake();
    });
  }
}
