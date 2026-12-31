// Camera and projection. One surface, two shapes: curvature k = 1 is the globe, k = 0 is the flat map, and
// everything between is the sheet unrolling. The same maths runs in the vertex shader (PROJECT in gl.js).
import { RAD } from './geo.js';

export const FOV = 30 * RAD;
const TAN = Math.tan(FOV / 2), FAR = 16; // no view needs to be farther away than this
export const miller = p => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * p));
const unmiller = y => 2.5 * Math.atan(Math.exp(0.8 * y)) - 0.625 * Math.PI;
const wrap = d => ((((d + 180) % 360) + 360) % 360) - 180;
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class View {
  constructor() {
    this.lon = -70; this.lat = 6; this.dist = 5; this.tilt = 0; this.k = 1; // current camera
    this.flat = false; this.userTilt = 0;
    this.w = this.h = 1; this.inset = { top: 0, right: 0, bottom: 0, left: 0 };
    this.vel = null; this.fly = null; this.morph = null; this.home = null; this.land = 0; this.matrices();
  }
  /** How high the land stands above the sea just now (it is drawn flatter close up). */
  get lift() { return (Math.min(this.dist, 2.6) / 2.6) * this.land; }
  get maxDist() { return this.flat ? Math.max(this.h < 480 ? 8 : 5, 11 / Math.max(0.6, this.w / this.h)) : Math.max(6, this.worldDist); }

  resize(w, h, inset) { this.w = w; this.h = h; if (inset) this.inset = inset; }

  /** Radians of ground per screen pixel at the centre of the view. */
  get perPixel() { return (2 * this.dist * TAN) / this.h; }

  autoTilt(dist = this.dist) {
    if (this.flat) return 0;
    const t = clamp((Math.log(1.9) - Math.log(dist)) / (Math.log(1.9) - Math.log(0.3)), 0, 1);
    return 40 * RAD * t * t * (3 - 2 * t);
  }

  matrices() {
    const { w, h, inset } = this;
    const near = this.dist * 0.06, far = this.dist * 1.6 + 4, f = 1 / TAN, asp = w / h;
    // lens shift: centre the target in the part of the screen the panel leaves free
    const sx = (inset.left - inset.right) / w, sy = (inset.bottom - inset.top) / h;
    const P = [f / asp, 0, 0, 0, 0, f, 0, 0, -sx, -sy, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
    const c = Math.cos(this.tilt), s = Math.sin(this.tilt), d = this.dist;
    const V = [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, -d, 1];
    // V maps the eye (0, -d sin t, d cos t) to the origin, looking at (0, 0, 0)
    const M = new Float64Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let n = 0; n < 4; n++) M[i * 4 + j] += P[n * 4 + j] * V[i * 4 + n];
    this.vp = M;
    this.eye = [0, -d * s, d * c];
    this.basis = { f, asp, sx, sy, c, s };
    return M;
  }

  /** lon/lat (degrees) -> { x, y, visible } in CSS pixels. */
  project(lon, lat, lift = 0) {
    const k = this.k, flat = 1 - k, la0 = this.lat * RAD, la = lat * RAD;
    const lam = wrap(lon - this.lon) * RAD;
    const ph = lerp(la, miller(la), flat), ph0 = lerp(la0, miller(la0), flat);
    let p, n;
    if (k < 1e-3) { p = [lam, ph - ph0, lift]; n = [0, 0, 1]; }
    else {
      const a = k * lam, b = k * ph, b0 = k * ph0, oc = 1 - Math.cos(a);
      n = [Math.cos(b) * Math.sin(a), Math.sin(b - b0) + Math.cos(b) * Math.sin(b0) * oc, Math.cos(b - b0) - Math.cos(b) * Math.cos(b0) * oc];
      p = [n[0] / k + n[0] * lift, n[1] / k + n[1] * lift, (n[2] - 1) / k + n[2] * lift];
    }
    const m = this.vp, W = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    const X = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], Y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const e = this.eye, d = [e[0] - p[0], e[1] - p[1], e[2] - p[2]], facing = (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / Math.hypot(...d);
    return { x: (X / W * 0.5 + 0.5) * this.w, y: (0.5 - Y / W * 0.5) * this.h, visible: W > 0 && facing > 0, facing };
  }

  /** CSS pixels -> [lon, lat] in degrees, or null when the pointer is off the globe. */
  unproject(x, y, lift = 0) {
    const { f, asp, sx, sy, c, s } = this.basis, e = this.eye;
    const nx = ((x / this.w) * 2 - 1 - sx) * asp / f, ny = (1 - (y / this.h) * 2 - sy) / f;
    const d = [nx, ny * c + s, ny * s - c]; // view ray (nx, ny, -1) turned back into the world
    const la0 = this.lat * RAD, k = this.k;
    if (k < 1e-3) {
      const t = (lift - e[2]) / d[2];
      if (!(t > 0)) return null;
      const lat = unmiller(e[1] + d[1] * t + miller(la0)) / RAD, lon = this.lon + (e[0] + d[0] * t) / RAD;
      return Math.abs(lat) > 90 ? null : [wrap(lon), lat];
    }
    const bent = p => k * p + (1 - k) * miller(p), b0 = k * bent(la0), r = 1 / k + lift, o = [e[0], e[1], e[2] + 1 / k];
    const A = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, B = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], C = o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - r * r;
    const q = B * B - A * C;
    if (q < 0) return null;
    const t = (-B - Math.sqrt(q)) / A;
    const p = [(o[0] + d[0] * t) / r, (o[1] + d[1] * t) / r, (o[2] + d[2] * t) / r];
    const sb = p[1] * Math.cos(b0) + p[2] * Math.sin(b0), cz = p[2] * Math.cos(b0) - p[1] * Math.sin(b0);
    const lam = Math.atan2(p[0], cz) / k, ph = Math.asin(clamp(sb, -1, 1)) / k;
    if (Math.abs(lam) > Math.PI + 1e-9 || Math.abs(ph) > bent(Math.PI / 2) + 1e-9) return null; // beyond the edge of the sheet
    let la = clamp(ph, -1.57, 1.57);
    if (k < 0.999) for (let i = 0; i < 5; i++) la = clamp(la - (bent(la) - ph) / (k + (1 - k) / Math.cos(0.8 * la)), -1.57, 1.57);
    return [wrap(this.lon + lam / RAD), la / RAD];
  }

  setCentre(lon, lat) { this.lon = wrap(lon); const m = this.flat ? 78 : 85; this.lat = clamp(lat, -m, m); }

  /** Where zooming out leads back to: Africa, or the place a map seen from afar was turned to by hand. */
  get base() { return this.home || (this.flat ? [12, 12] : [17, 2]); }
  /** The centre was moved by hand (or by the idle spin) from (lon, lat): seen from afar, the way back moves with it. */
  carry(lon, lat) {
    if (this.dist < this.worldDist * (this.flat ? 0.45 : 0.25)) return;
    const b = this.base; this.home = [wrap(b[0] + this.lon - lon), clamp(b[1] + this.lat - lat, -85, 85)];
  }

  pan(dx, dy) {
    const s = this.perPixel / RAD, { lon, lat } = this;
    this.setCentre(this.lon - (dx * s) / Math.max(0.3, Math.cos(this.lat * RAD) * this.k + (1 - this.k)), this.lat + (dy * s * lerp(Math.cos(0.8 * this.lat * RAD), 1, this.k)) / Math.max(0.5, Math.cos(this.tilt)));
    this.carry(lon, lat);
  }

  /** Change the camera, then put the ground that was under (x, y) back there. */
  pin(x, y, change) {
    this.matrices(); const was = this.unproject(x, y, this.lift); change(); this.matrices();
    if (was) for (let i = 0; i < 3; i++) {
      const now = this.unproject(x, y, this.lift); if (!now) break;
      this.setCentre(this.lon + wrap(was[0] - now[0]), this.lat + was[1] - now[1]); this.matrices();
    }
  }

  /** Zoom on the point under (x, y). Far enough out, zooming out lets go of it and drifts back to Africa instead: a shrinking globe would roll away with it, a little more each time. */
  zoomAt(factor, x, y) {
    this.fly = null;
    const was = this.dist, full = this.worldDist, out = factor > 1, free = full * (this.flat ? 0.45 : 0.25);
    const zoom = () => { this.dist = clamp(was * factor, 0.012, this.maxDist); this.tilt = clamp(this.autoTilt() + this.userTilt, 0, 65 * RAD); };
    if (was * factor < (out ? free : this.flat ? Infinity : full)) return this.pin(x, y, zoom);
    zoom();
    const [lon, lat] = this.base, dl = wrap(lon - this.lon);
    if (out && was < full && Math.abs(dl) < 80) { const t = Math.min(1, Math.log(this.dist / was) / Math.log(full / was)); this.setCentre(this.lon + dl * t, lerp(this.lat, lat, t)); }
    this.matrices();
  }

  /** Distance and centre that show a lon/lat box in the free part of the screen. */
  fit([x0, y0, x1, y1], pad = 1.18) {
    const { w, h, inset } = this, fw = Math.max(120, w - inset.left - inset.right), fh = Math.max(120, h - inset.top - inset.bottom);
    const lat = (y0 + y1) / 2, wide = (x1 - x0) * RAD * (this.flat ? 1 : Math.cos(lat * RAD));
    const tall = this.flat ? miller(y1 * RAD) - miller(y0 * RAD) : (y1 - y0) * RAD;
    const span = Math.max((wide * h) / fw, (tall * h) / fh) * pad;
    let dist = span / (2 * TAN);
    if (!this.flat) {
      // big areas curve away, so they need less distance than their arc length suggests; never closer than the globe's edge
      const globe = (1.32 * h) / Math.min(fw, fh) / TAN * 0.86;
      dist = Math.min(dist, globe);
    }
    return { lon: (x0 + x1) / 2, lat, dist: clamp(dist, 0.014, this.maxDist) };
  }

  /** Distance at which the whole globe (or world map) fits. */
  get worldDist() {
    const { w, h, inset } = this, fw = Math.max(120, w - inset.left - inset.right), fh = Math.max(120, h - inset.top - inset.bottom);
    if (this.flat) return clamp(((2 * Math.PI * h) / fw) / (2 * TAN), 2, this.maxDist);
    const half = (Math.min(fw, fh) / h) * TAN * 0.9; // tangent of the globe's angular radius
    return clamp(1 / Math.sin(Math.atan(half)) - 1, 2, FAR);
  }

  flyTo({ lon = this.lon, lat = this.lat, dist = this.dist }, ms = 1300) {
    this.vel = this.home = null; this.userTilt = 0;
    const d = { lon: this.lon, lat: this.lat, dist: this.dist, tilt: this.tilt };
    const dl = wrap(lon - d.lon), gap = Math.hypot(dl * Math.cos(lat * RAD), lat - d.lat) * RAD;
    const hump = clamp(Math.log(1 + gap / Math.max(d.dist, dist)) * 0.7, 0, 1.1);
    if (ms <= 0) { this.setCentre(lon, lat); this.dist = dist; this.tilt = this.autoTilt(); this.fly = null; this.matrices(); return; } // an instant jump must not leave old matrices for the next hit test
    this.fly = { t: 0, ms: ms * (1 + hump * 0.35), from: d, dl, lat, dist, tilt: this.autoTilt(dist), hump };
  }

  /** Switch between globe and flat map. */
  setFlat(flat, ms = 1500) {
    this.flat = flat; this.userTilt = 0;
    const to = flat ? 0 : 1;
    if (ms <= 0) { this.k = to; this.morph = null; this.tilt = this.autoTilt(); this.matrices(); } else this.morph = { t: 0, ms, from: this.k, to };
  }

  get tiltWant() { return clamp(this.autoTilt() + this.userTilt, 0, 65 * RAD); }
  get moving() { return !!(this.fly || this.morph || this.vel || Math.abs(this.tiltWant - this.tilt) > 1e-3); }

  step(dt) {
    if (this.morph) {
      const m = this.morph; m.t = Math.min(1, m.t + dt / m.ms);
      this.k = lerp(m.from, m.to, ease(m.t));
      if (m.t === 1) this.morph = null;
    }
    if (this.fly) {
      const f = this.fly; f.t = Math.min(1, f.t + dt / f.ms);
      const e = ease(f.t);
      this.setCentre(f.from.lon + f.dl * e, lerp(f.from.lat, f.lat, e));
      this.dist = clamp(Math.exp(lerp(Math.log(f.from.dist), Math.log(f.dist), e) + f.hump * Math.sin(Math.PI * e)), 0.012, FAR);
      this.tilt = lerp(f.from.tilt, f.tilt, e);
      if (f.t === 1) this.fly = null;
    } else {
      if (this.vel) {
        const v = this.vel, drop = Math.exp(-dt / 260);
        this.pan(v.x * dt, v.y * dt); v.x *= drop; v.y *= drop;
        if (Math.hypot(v.x, v.y) < 0.01) this.vel = null;
      }
      this.tilt += (this.tiltWant - this.tilt) * (1 - Math.exp(-dt / 140));
    }
  }
}
