// Geometry: TopoJSON decoding, triangulation for a curved surface, hit testing, label anchors.
import earcut from '../vendor/earcut.js';

export const RAD = Math.PI / 180;

/** TopoJSON object -> [{ id, props, polys: [[ring, hole...]], bbox }], rings as [[lon, lat], ...] in degrees. */
export function decode(topo, name) {
  const { scale: [kx, ky], translate: [tx, ty] } = topo.transform;
  const arcs = topo.arcs.map(arc => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => [(x += dx) * kx + tx, (y += dy) * ky + ty]);
  });
  const ring = list => {
    const out = [];
    for (const i of list) {
      const pts = i < 0 ? arcs[~i].slice().reverse() : arcs[i];
      for (let k = out.length ? 1 : 0; k < pts.length; k++) out.push(pts[k]);
    }
    return out;
  };
  return topo.objects[name].geometries.filter(g => g.arcs).map(g => {
    const polys = (g.type === 'Polygon' ? [g.arcs] : g.arcs).map(p => p.map(ring));
    return { id: g.properties.id, props: g.properties, polys, bbox: bounds(polys) };
  });
}

export function bounds(polys) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [outer] of polys) for (const [x, y] of outer) {
    if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y;
    if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
  }
  return b;
}

const inRing = (ring, x, y) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

export function contains(f, lon, lat) {
  const b = f.bbox;
  if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) return false;
  return f.polys.some(p => inRing(p[0], lon, lat) && !p.slice(1).some(h => inRing(h, lon, lat)));
}

const ringArea = r => {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return Math.abs(s / 2);
};
export const area = f => f.polys.reduce((s, p) => s + ringArea(p[0]), 0);

/** Point furthest from the edges of the largest part: a good place for a label. */
export function anchor(f) {
  const poly = f.polys.reduce((a, b) => (ringArea(b[0]) > ringArea(a[0]) ? b : a));
  const [x0, y0, x1, y1] = bounds([poly]);
  const edge = (x, y) => {
    let d = Infinity;
    for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[j], [bx, by] = r[i];
      const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
      const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
      d = Math.min(d, (ax + t * dx - x) ** 2 + (ay + t * dy - y) ** 2);
      if (d <= score) return d; // cannot beat the best point so far
    }
    return d;
  };
  let best = [(x0 + x1) / 2, (y0 + y1) / 2], score = -1, span = Math.max(x1 - x0, y1 - y0);
  let cx = best[0], cy = best[1];
  for (let pass = 0; pass < 4; pass++) {
    const n = pass ? 4 : 9;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const x = cx + (i / n) * span / 2, y = cy + (j / n) * span / 2;
      if (!inRing(poly[0], x, y)) continue;
      const s = edge(x, y);
      if (s > score) { score = s; best = [x, y]; }
    }
    [cx, cy] = best; span /= 4;
  }
  // how far a line of text can run left and right of that point before it leaves the shape
  const room = Math.sqrt(Math.max(score, 0)), [bx, by] = best;
  let left = Infinity, right = Infinity;
  for (const dy of [-0.35, 0.35]) for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const y = by + dy * room, [ax, ay] = r[j], [cx2, cy2] = r[i];
    if ((ay > y) === (cy2 > y)) continue;
    const x = ax + ((y - ay) / (cy2 - ay)) * (cx2 - ax);
    if (x < bx) left = Math.min(left, bx - x); else right = Math.min(right, x - bx);
  }
  const l = isFinite(left) ? left : room, q = isFinite(right) ? right : room;
  return { lon: bx + (q - l) / 2, lat: by, room, half: (l + q) / 2 };
}

const densify = (ring, max) => {
  const out = [];
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / max));
    for (let k = 0; k < n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  return out; // open ring: first point is not repeated
};

/**
 * Builds one vertex buffer for many shapes: top faces, side walls, and outline segments.
 * Vertex: lon, lat (radians), feature index, top flag, shade. Segment: lonA, latA, lonB, latB, feature index.
 * `max` (degrees) caps edge length so that flat triangles still hug the sphere.
 */
export function buildMesh(features, { max = 2.5, walls = true } = {}) {
  const v = [], idx = [], seg = [];
  features.forEach((f, id) => {
    for (const poly of f.polys) {
      const rings = poly.map(r => densify(r, max)).filter(r => r.length > 2);
      if (!rings.length) continue;
      const flat = [], holes = [];
      rings.forEach((r, i) => { if (i) holes.push(flat.length / 2); for (const p of r) flat.push(p[0], p[1]); });
      const tris = subdivide(flat, earcut(flat, holes), max);
      const base = v.length / 5;
      for (let i = 0; i < flat.length; i += 2) v.push(flat[i] * RAD, flat[i + 1] * RAD, id, 1, 1);
      for (const t of tris) idx.push(base + t);
      for (const r of rings) for (let i = 0; i < r.length; i++) {
        const a = r[i], b = r[(i + 1) % r.length];
        const ax = a[0] * RAD, ay = a[1] * RAD, bx = b[0] * RAD, by = b[1] * RAD;
        seg.push(ax, ay, bx, by, id);
        if (!walls) continue;
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const shade = 0.72 + 0.12 * ((b[0] - a[0]) / len); // light from the north-west
        const k = v.length / 5;
        v.push(ax, ay, id, 1, shade, bx, by, id, 1, shade, bx, by, id, 0, shade * 0.86, ax, ay, id, 0, shade * 0.86);
        idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      }
    }
  });
  return { vertices: new Float32Array(v), indices: new Uint32Array(idx), segments: new Float32Array(seg) };
}

/** Splits long triangle edges at their midpoints until every edge is short. Neighbours always agree on a split. */
function subdivide(flat, tris, max) {
  const long = (a, b) => {
    const lat = ((flat[2 * a + 1] + flat[2 * b + 1]) / 2) * RAD;
    return Math.hypot((flat[2 * a] - flat[2 * b]) * Math.max(0.25, Math.cos(lat)), flat[2 * a + 1] - flat[2 * b + 1]) > max * 1.02;
  };
  for (let pass = 0; pass < 8; pass++) {
    const mid = new Map(), out = [];
    const half = (a, b) => {
      if (!long(a, b)) return -1;
      const key = a < b ? a * 1e6 + b : b * 1e6 + a;
      if (!mid.has(key)) { mid.set(key, flat.length / 2); flat.push((flat[2 * a] + flat[2 * b]) / 2, (flat[2 * a + 1] + flat[2 * b + 1]) / 2); }
      return mid.get(key);
    };
    for (let i = 0; i < tris.length; i += 3) {
      let a = tris[i], b = tris[i + 1], c = tris[i + 2];
      let ab = half(a, b), bc = half(b, c), ca = half(c, a);
      const n = (ab >= 0) + (bc >= 0) + (ca >= 0);
      if (!n) { out.push(a, b, c); continue; }
      if (n === 3) { out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); continue; }
      // rotate so that the first edge is split (and, for two splits, the third is not)
      while (ab < 0 || (n === 2 && ca >= 0)) { [a, b, c] = [b, c, a]; [ab, bc, ca] = [bc, ca, ab]; }
      if (n === 1) out.push(a, ab, c, ab, b, c);
      else out.push(ab, b, bc, a, ab, bc, a, bc, c);
    }
    tris = out;
    if (!mid.size) break;
  }
  return tris;
}
