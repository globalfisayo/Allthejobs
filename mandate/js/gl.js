// WebGL2 drawing. Layers are painted back to front; the far side of the globe is dropped per pixel, so layers
// never fight over depth. Each feature's colour, height and outline live in a small texture that eases to its target.
import { buildMesh } from './geo.js';

const PROJECT = `
uniform mat4 uVP; uniform vec2 uCam; uniform float uK, uShift; uniform vec3 uEye;
const float PI = 3.141592653589793;
float miller(float p) { return 1.25 * log(tan(PI / 4. + .4 * p)); }
void project(vec2 ll, float lift, out vec3 p, out vec3 n, out float lam) {
  lam = ll.x - uCam.x + uShift;
  float flatness = 1. - uK;
  float ph = mix(ll.y, miller(ll.y), flatness), ph0 = mix(uCam.y, miller(uCam.y), flatness);
  if (uK < 1e-3) { n = vec3(0, 0, 1); p = vec3(lam, ph - ph0, lift); return; }
  float a = uK * lam, b = uK * ph, b0 = uK * ph0, sa = sin(a * .5), oc = 2. * sa * sa, cb = cos(b), sd = sin((b - b0) * .5);
  float z = -2. * sd * sd - cb * cos(b0) * oc;
  n = vec3(cb * sin(a), sin(b - b0) + cb * sin(b0) * oc, 1. + z);
  p = vec3(n.xy, z) / uK + n * lift;
}`;
const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n';
const CLIP = `uniform float uClip; in float vLam, vFace; void clipBack() { if (vFace < 0. || (uClip > .5 && abs(vLam) > 3.1415927)) discard; }`;

const FILL_VS = `${HEAD}${PROJECT}
layout(location=0) in vec2 aLL; layout(location=1) in vec3 aMeta; // feature, top, shade
uniform sampler2D uData; uniform float uLift; out float vLam, vFace, vShade, vHatch; out vec4 vFill;
void main() {
  int id = int(aMeta.x + .5); vec4 look = texelFetch(uData, ivec2(id, 1), 0); vec3 p, n;
  project(aLL, look.x * uLift * aMeta.y, p, n, vLam);
  vFill = texelFetch(uData, ivec2(id, 0), 0); vShade = aMeta.z; vHatch = look.z;
  vFace = dot(n, normalize(uEye - p));
  gl_Position = uVP * vec4(p, 1);
}`;
const FILL_FS = `${HEAD}${CLIP}
in float vShade, vHatch; in vec4 vFill; uniform float uAlpha, uDpr, uLimb; uniform vec3 uSurface; out vec4 o;
void main() {
  clipBack();
  vec3 c = vFill.rgb * vShade;
  if (vHatch > .01) {
    float s = abs(fract((gl_FragCoord.x + gl_FragCoord.y) / (9. * uDpr)) - .5) * 2.;
    c = mix(c, uSurface, vHatch * smoothstep(.42, .58, s));
  }
  c *= 1. - uLimb * pow(1. - clamp(vFace, 0., 1.), 2.5);
  float a = vFill.a * uAlpha; o = vec4(c * a, a);
}`;
const LINE_VS = `${HEAD}${PROJECT}
layout(location=0) in vec4 aSeg; layout(location=1) in float aId;
uniform sampler2D uData; uniform float uLift, uWidth, uLineAlpha; uniform vec2 uRes; out float vLam, vFace; out vec4 vCol;
void main() {
  int id = int(aId + .5); vec4 look = texelFetch(uData, ivec2(id, 1), 0); vCol = texelFetch(uData, ivec2(id, 2), 0);
  float w = max(uWidth * look.y, 0.), end = float(gl_VertexID >> 1), side = float(gl_VertexID & 1) * 2. - 1., la, lb;
  vec3 pa, pb, na, nb;
  project(aSeg.xy, look.x * uLift, pa, na, la); project(aSeg.zw, look.x * uLift, pb, nb, lb);
  vec4 A = uVP * vec4(pa, 1), B = uVP * vec4(pb, 1);
  vLam = mix(la, lb, end); vFace = dot(mix(na, nb, end), normalize(uEye - mix(pa, pb, end)));
  if (A.w <= 0. || B.w <= 0. || vCol.a * w < .004) { gl_Position = vec4(2, 2, 2, 1); return; }
  vCol.a *= uLineAlpha * min(1., w); w = max(w, 1.);
  vec2 d = (B.xy / B.w - A.xy / A.w) * uRes; float l = length(d); d = l > 1e-5 ? d / l : vec2(1, 0);
  vec4 P = mix(A, B, end);
  P.xy += (vec2(-d.y, d.x) * side + d * (end * 2. - 1.) * .7) * w / uRes * P.w;
  P.z -= 2e-4 * P.w; gl_Position = P;
}`;
const LINE_FS = `${HEAD}${CLIP} in vec4 vCol; out vec4 o; void main() { clipBack(); o = vec4(vCol.rgb * vCol.a, vCol.a); }`;
const SKY_VS = `${HEAD} out vec2 vUV; void main() { vUV = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(vUV, 0, 1); }`;
const SKY_FS = `${HEAD} in vec2 vUV; uniform vec4 uBasis; uniform vec2 uTilt; uniform vec3 uEye; uniform vec4 uGlow; uniform vec2 uFall; out vec4 o;
void main() { // soft halo: how close does this view ray pass to the globe?
  vec2 q = (vUV - uBasis.zw) * vec2(uBasis.y, 1.) / uBasis.x;
  vec3 d = normalize(vec3(q.x, q.y * uTilt.x + uTilt.y, q.y * uTilt.y - uTilt.x)), e = uEye + vec3(0, 0, 1);
  float h = length(cross(e + vec3(0., uFall.y, 0.), d));
  float a = uGlow.a * exp(-max(h - 1., 0.) * uFall.x); o = vec4(uGlow.rgb * a, a);
}`;

export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

/** A set of features sharing one mesh. `look(id, {...})` sets where a feature is heading; tick() eases it there. */
export class Layer {
  constructor(features, opts = {}) {
    this.features = features; this.mesh = buildMesh(features, opts);
    this.index = new Map(features.map((f, i) => [f.id, i]));
    const n = Math.max(1, features.length);
    this.n = n; this.now = new Float32Array(n * 12); this.want = new Float32Array(n * 12);
    this.alpha = 0; this.alphaWant = 0; this.dirty = true; this.speed = opts.speed || 130;
    this.lineWidth = opts.lineWidth || 1; this.limb = opts.limb ?? 0.1;
    for (let i = 0; i < n; i++) this.want[n * 4 + i * 4 + 1] = 1;
  }
  look(id, { fill, alpha = 1, height = 0, hatch = 0, line, lineAlpha = 1, lineWidth = 1 }) {
    const i = this.index.get(id); if (i === undefined) return;
    const { n, want } = this;
    want.set([...fill, alpha], i * 4); want.set([height, lineWidth, hatch, 0], (n + i) * 4); want.set([...line, lineAlpha], (2 * n + i) * 4);
    this.dirty = true;
  }
  show(a) { if (this.alphaWant !== a) { this.alphaWant = a; this.dirty = true; } }
  height(id) { const i = this.index.get(id); return i === undefined ? 0 : this.now[(this.n + i) * 4]; }
  settle() { this.now.set(this.want); this.alpha = this.alphaWant; this.changed = true; this.dirty = false; }
  tick(dt) {
    if (!this.dirty) return false;
    const t = 1 - Math.exp(-dt / this.speed); let far = 0;
    for (let i = 0; i < this.now.length; i++) { const d = this.want[i] - this.now[i]; this.now[i] += d * t; far = Math.max(far, Math.abs(d)); }
    const da = this.alphaWant - this.alpha; this.alpha += da * t;
    if (Math.max(far, Math.abs(da)) < 0.002) { this.settle(); return true; }
    this.changed = true; return true;
  }
}

export class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.canvas = canvas; this.layers = []; this.init();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.init(); this.layers.forEach(l => { l.gpu = null; l.changed = true; }); this.onrestore?.(); });
  }
  init() {
    this.fill = this.program(FILL_VS, FILL_FS); this.line = this.program(LINE_VS, LINE_FS); this.sky = this.program(SKY_VS, SKY_FS);
    this.empty = this.gl.createVertexArray();
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  upload(l) {
    const gl = this.gl, g = l.gpu = { fill: gl.createVertexArray(), line: gl.createVertexArray(), tex: gl.createTexture(), buffers: [] };
    const buf = (target, data) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); g.buffers.push(b); };
    gl.bindVertexArray(g.fill); buf(gl.ARRAY_BUFFER, l.mesh.vertices);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);
    buf(gl.ELEMENT_ARRAY_BUFFER, l.mesh.indices);
    gl.bindVertexArray(g.line); buf(gl.ARRAY_BUFFER, l.mesh.segments);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(1, 1);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, g.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, l.n, 3);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    l.changed = true;
  }
  remove(l) {
    this.layers = this.layers.filter(x => x !== l);
    if (l.gpu && !this.lost) { const gl = this.gl; l.gpu.buffers.forEach(b => gl.deleteBuffer(b)); gl.deleteTexture(l.gpu.tex); gl.deleteVertexArray(l.gpu.fill); gl.deleteVertexArray(l.gpu.line); }
    l.gpu = null;
  }
  resize(w, h, dpr) { this.dpr = dpr; this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr); }

  render(view, { surface, glow, glowAlpha, glowFall, glowDrop }) {
    if (this.lost) return;
    const gl = this.gl, { width: w, height: h } = this.canvas, b = view.basis, k = view.k;
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    if (k > 0.9) {
      const { p, u } = this.sky; gl.useProgram(p); gl.bindVertexArray(this.empty);
      gl.uniform4f(u.uBasis, b.f, b.asp, b.sx, b.sy); gl.uniform2f(u.uTilt, b.c, b.s); gl.uniform3fv(u.uEye, view.eye);
      gl.uniform4f(u.uGlow, ...glow, glowAlpha * (k - 0.9) * 10); gl.uniform2f(u.uFall, glowFall, glowDrop); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    const copies = k > 0.999 ? [0] : [0, -1, 1], clip = k > 1e-3 && k <= 0.999 ? 1 : 0;
    const lift = Math.min(view.dist, 2.6) / 2.6;
    const common = u => {
      gl.uniformMatrix4fv(u.uVP, false, view.vp); gl.uniform2f(u.uCam, view.lon * Math.PI / 180, view.lat * Math.PI / 180);
      gl.uniform1f(u.uK, k); gl.uniform3fv(u.uEye, view.eye); gl.uniform1f(u.uClip, clip); gl.uniform1f(u.uLift, lift); gl.uniform1i(u.uData, 0);
    };
    for (const l of this.layers) {
      if (l.alpha < 0.004) continue;
      if (!l.gpu) this.upload(l);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, l.gpu.tex);
      if (l.changed) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, l.n, 3, gl.RGBA, gl.FLOAT, l.now); l.changed = false; }
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT);
      if (l.mesh.indices.length && !l.linesOnly) {
        const { p, u } = this.fill; gl.useProgram(p); common(u); gl.bindVertexArray(l.gpu.fill);
        gl.uniform1f(u.uAlpha, l.alpha); gl.uniform1f(u.uDpr, this.dpr); gl.uniform1f(u.uLimb, l.limb * k); gl.uniform3fv(u.uSurface, surface);
        for (const c of copies) { gl.uniform1f(u.uShift, c * 2 * Math.PI); gl.drawElements(gl.TRIANGLES, l.mesh.indices.length, gl.UNSIGNED_INT, 0); }
      }
      if (l.mesh.segments.length && l.lineWidth) {
        const { p, u } = this.line; gl.useProgram(p); common(u); gl.bindVertexArray(l.gpu.line);
        gl.uniform1f(u.uWidth, l.lineWidth * this.dpr); gl.uniform1f(u.uLineAlpha, l.alpha); gl.uniform2f(u.uRes, w, h);
        for (const c of copies) { gl.uniform1f(u.uShift, c * 2 * Math.PI); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, l.mesh.segments.length / 5); }
      }
    }
    gl.bindVertexArray(null);
  }
}

/** Ocean as one big feature: a grid fine enough to look round. */
export function oceanFeature() {
  const ring = []; const lats = [-90, 90];
  ring.push([-180, lats[0]], [180, lats[0]], [180, lats[1]], [-180, lats[1]], [-180, lats[0]]);
  return { id: 'ocean', props: {}, polys: [[ring]], bbox: [-180, -90, 180, 90] };
}

/** Graticule lines as a segments-only layer. */
export function graticule(step = 15) {
  const seg = [], R = Math.PI / 180;
  for (let x = -180; x < 180; x += step) for (let y = -80; y < 80; y += 2) seg.push(x * R, y * R, x * R, (y + 2) * R, 0);
  for (let y = -75; y <= 75; y += step) for (let x = -180; x < 180; x += 2) seg.push(x * R, y * R, (x + 2) * R, y * R, 0);
  const l = new Layer([{ id: 'grid', props: {}, polys: [], bbox: [0, 0, 0, 0] }]);
  l.mesh = { vertices: new Float32Array(0), indices: new Uint32Array(0), segments: new Float32Array(seg) };
  return l;
}
