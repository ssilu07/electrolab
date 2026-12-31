// Shared toolkit: painterly toon materials, procedural textures, SDF hands, ink-outline post pass.
import * as THREE from 'three';
export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const prog = (t, a, b) => clamp((t - a) / (b - a));
export const smooth = (k) => k * k * (3 - 2 * k);
export const ease = (t, a, b) => smooth(prog(t, a, b));
export const outBack = (k) => { const c = 1.9; return k <= 0 ? 0 : k >= 1 ? 1 : 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2; };
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const INK = '#3a2418';

// ---------------------------------------------------------------- textures
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** Watercolour blotches + brush streaks over whatever is already on the canvas. */
export function painterly(g, w, h, seed = 1, { blot = 60, streak = 160, a = 0.07 } = {}) {
  const r = rng(seed);
  for (let i = 0; i < blot; i++) {
    const x = r() * w, y = r() * h, R = (0.05 + r() * 0.2) * w, d = r() < 0.5;
    const gr = g.createRadialGradient(x, y, R * 0.2, x, y, R);
    const col = d ? '60,25,20' : '255,240,200';
    gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(0.8, `rgba(${col},${a * 0.8})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - R, y - R, 2 * R, 2 * R);
  }
  g.lineCap = 'round';
  for (let i = 0; i < streak; i++) {
    const x = r() * w, y = r() * h, L = (0.02 + r() * 0.1) * w;
    g.strokeStyle = r() < 0.55 ? `rgba(60,25,20,${a * 1.3})` : `rgba(255,245,215,${a * 1.5})`;
    g.lineWidth = 1 + r() * w * 0.008; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + L / 2, y + (r() - 0.5) * 14, x + L, y + (r() - 0.5) * 18); g.stroke();
  }
}
export function cracks(g, w, h, seed, n) {
  const r = rng(seed); g.strokeStyle = 'rgba(70,30,20,.55)'; g.lineWidth = w / 420;
  for (let i = 0; i < n; i++) { let x = r() * w, y = r() * h, a = r() * 6.28; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { a += (r() - 0.5) * 1.3; x += Math.cos(a) * w * 0.02; y += Math.sin(a) * h * 0.02; g.lineTo(x, y); } g.stroke(); }
}
export const wallTex = (color, seed = 1, o = {}) => canvasTex(512, 512, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); painterly(g, w, h, seed, o); if (o.cracks) cracks(g, w, h, seed + 9, o.cracks); });
export const woodTex = (c1, c2, seed = 3, planks = 1) => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = c1; g.fillRect(0, 0, w, h); const r = rng(seed); g.strokeStyle = c2;
  for (let i = 0; i < 46; i++) { const y = r() * h; g.globalAlpha = 0.25 + r() * 0.5; g.lineWidth = 1 + r() * 4; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.012 + i) * 7 + (r() - 0.5) * 3); g.stroke(); }
  for (let i = 0; i < 4; i++) { const x = r() * w, y = r() * h; g.globalAlpha = 0.6; for (let k = 1; k < 4; k++) { g.beginPath(); g.ellipse(x, y, k * 10, k * 5, 0, 0, 7); g.stroke(); } }
  g.globalAlpha = 1; painterly(g, w, h, seed, { a: 0.05 });
  g.strokeStyle = INK; g.lineWidth = 5; for (let i = 1; i < planks; i++) { g.beginPath(); g.moveTo(0, (i * h) / planks); g.lineTo(w, (i * h) / planks); g.stroke(); }
});
export const brickTex = (c, mortar, seed, nx = 6, ny = 10) => canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = mortar; g.fillRect(0, 0, w, h); const r = rng(seed), bw = w / nx, bh = h / ny, base = new THREE.Color(c);
  for (let j = 0; j < ny; j++) for (let i = -1; i <= nx; i++) { const x = (i + (j % 2) * 0.5) * bw; const cc = base.clone().offsetHSL((r() - 0.5) * 0.02, (r() - 0.5) * 0.1, (r() - 0.5) * 0.07); g.fillStyle = '#' + cc.getHexString(); g.strokeStyle = 'rgba(58,30,22,.85)'; g.lineWidth = 4; g.beginPath(); g.roundRect(x + 5, j * bh + 5, bw - 10, bh - 10, 9); g.fill(); g.stroke(); }
  painterly(g, w, h, seed, { a: 0.06 });
});
export const floorTex = (c, moss, seed, n = 7) => canvasTex(2048, 2048, (g, w, h) => {
  g.fillStyle = moss; g.fillRect(0, 0, w, h); painterly(g, w, h, seed, { a: 0.15 }); const r = rng(seed), s = w / n, base = new THREE.Color(c);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const cc = base.clone().offsetHSL((r() - 0.5) * 0.025, (r() - 0.5) * 0.12, (r() - 0.5) * 0.08); g.fillStyle = '#' + cc.getHexString(); g.strokeStyle = 'rgba(80,35,25,.8)'; g.lineWidth = 5;
    const q = () => (r() - 0.5) * 9, m = 11; g.beginPath(); g.moveTo(i * s + m + q(), j * s + m + q()); g.lineTo((i + 1) * s - m + q(), j * s + m + q()); g.lineTo((i + 1) * s - m + q(), (j + 1) * s - m + q()); g.lineTo(i * s + m + q(), (j + 1) * s - m + q()); g.closePath(); g.fill(); g.stroke();
  }
  painterly(g, w, h, seed + 1, { a: 0.07, blot: 110, streak: 340 }); cracks(g, w, h, seed + 2, 26);
});

// ---------------------------------------------------------------- materials
const ramp = (() => { const d = new Uint8Array([95, 95, 168, 235, 255, 255]); const t = new THREE.DataTexture(d, 6, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
export const toon = (o) => new THREE.MeshToonMaterial({ gradientMap: ramp, ...(typeof o === 'string' ? { color: o } : o) });
const texCache = new Map();
export function paint(color, seed = 5, o = {}) { const k = color + seed; if (!texCache.has(k)) texCache.set(k, wallTex(color, seed, o)); return toon({ map: texCache.get(k) }); }
export function mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, typeof mat === 'string' ? toon(mat) : mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; }
export const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
export const cyl = (r1, r2, h, mat, x, y, z, seg = 40) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z);
export const ball = (r, mat, x, y, z) => mesh(new THREE.SphereGeometry(r, 28, 20), mat, x, y, z);
export const noInk = (m) => { m.traverse((o) => o.layers.set(1)); return m; };
export function rbox(w, h, d, r, mat, x = 0, y = 0, z = 0) {
  const s = new THREE.Shape(); const a = w / 2 - r, b = h / 2 - r; s.moveTo(-a - r, -b); s.absarc(-a, -b, r, Math.PI, 1.5 * Math.PI); s.absarc(a, -b, r, 1.5 * Math.PI, 2 * Math.PI); s.absarc(a, b, r, 0, 0.5 * Math.PI); s.absarc(-a, b, r, 0.5 * Math.PI, Math.PI);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 0.04, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 8 }); g.translate(0, 0, -d / 2 + 0.02); return mesh(g, mat, x, y, z);
}

// ---------------------------------------------------------------- SDF -> mesh (naive surface nets), used for hands
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
function capsule(px, py, pz, c) { const { a, b, ra, rb } = c; const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], x = px - a[0], y = py - a[1], z = pz - a[2]; const h = clamp((x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(x - bx * h, y - by * h, z - bz * h) - (ra + (rb - ra) * h); }
export function sdfMesh(f, min, max, N, colorAt) {
  const [nx, ny, nz] = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / N) + 1); const val = new Float32Array(nx * ny * nz); const id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[id(i, j, k)] = f(min[0] + i * N, min[1] + j * N, min[2] + k * N);
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], nor = [], col = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = []; for (let c = 0; c < 8; c++) v.push(val[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]);
    let n = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const s = v[a] / (v[a] - v[b]); x += lerp(a & 1, b & 1, s); y += lerp((a >> 1) & 1, (b >> 1) & 1, s); z += lerp(a >> 2, b >> 2, s); n++; }
    if (!n) continue; vid[id(i, j, k)] = pos.length / 3;
    const P = [min[0] + (i + x / n) * N, min[1] + (j + y / n) * N, min[2] + (k + z / n) * N]; pos.push(...P); const e = 0.012;
    const g = V(f(P[0] + e, P[1], P[2]) - f(P[0] - e, P[1], P[2]), f(P[0], P[1] + e, P[2]) - f(P[0], P[1] - e, P[2]), f(P[0], P[1], P[2] + e) - f(P[0], P[1], P[2] - e)).normalize(); nor.push(g.x, g.y, g.z); col.push(...colorAt(P));
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = val[id(i, j, k)] < 0;
    if (s !== val[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !s);
    if (s !== val[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !s);
    if (s !== val[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !s);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
// Finger paths: [points, radii]. Hand hangs down (-y); wrist at origin; palm faces +z.
const POSES = {
  pinch: { tip: [0.03, -1.2, 0.34], fingers: [
    [[[0.2, -0.52, 0.02], [0.25, -0.86, 0.16], [0.17, -1.08, 0.3], [0.08, -1.24, 0.36]], [0.105, 0.095, 0.085, 0.07]],
    [[[0.07, -0.58, -0.02], [0.13, -0.96, 0.02], [0.13, -1.16, 0.16], [0.1, -1.27, 0.27]], [0.105, 0.097, 0.085, 0.07]],
    [[[-0.07, -0.56, -0.04], [-0.05, -0.92, -0.06], [-0.03, -1.1, 0.08], [-0.02, -1.14, 0.2]], [0.1, 0.092, 0.08, 0.068]],
    [[[-0.2, -0.5, -0.04], [-0.24, -0.78, -0.08], [-0.24, -0.96, 0.0], [-0.22, -1.02, 0.1]], [0.09, 0.08, 0.07, 0.06]],
    [[[0.12, -0.12, 0.1], [0.1, -0.45, 0.34], [0.06, -0.85, 0.46], [0.03, -1.16, 0.42]], [0.15, 0.125, 0.1, 0.078]]] },
  point: { tip: [0.24, -1.42, 0.06], fingers: [
    [[[0.2, -0.52, 0.02], [0.24, -0.9, 0.06], [0.25, -1.16, 0.07], [0.24, -1.36, 0.06]], [0.105, 0.095, 0.085, 0.072]],
    [[[0.07, -0.58, -0.0], [0.09, -0.82, 0.1], [0.09, -0.72, 0.3], [0.08, -0.52, 0.28]], [0.108, 0.1, 0.09, 0.075]],
    [[[-0.07, -0.56, -0.02], [-0.07, -0.79, 0.08], [-0.06, -0.69, 0.28], [-0.05, -0.5, 0.27]], [0.102, 0.096, 0.086, 0.072]],
    [[[-0.2, -0.5, -0.02], [-0.22, -0.69, 0.07], [-0.2, -0.6, 0.24], [-0.18, -0.45, 0.24]], [0.092, 0.085, 0.076, 0.064]],
    [[[0.14, -0.12, 0.08], [0.26, -0.36, 0.24], [0.18, -0.58, 0.38], [0.04, -0.68, 0.42]], [0.15, 0.122, 0.1, 0.08]]] },
  thumb: { tip: [0.6, -0.4, 0.1], fingers: [
    [[[0.2, -0.52, 0.02], [0.21, -0.8, 0.1], [0.2, -0.7, 0.32], [0.18, -0.48, 0.3]], [0.108, 0.1, 0.09, 0.075]],
    [[[0.07, -0.58, -0.0], [0.08, -0.82, 0.1], [0.08, -0.72, 0.32], [0.07, -0.5, 0.3]], [0.108, 0.1, 0.09, 0.075]],
    [[[-0.07, -0.56, -0.02], [-0.07, -0.79, 0.08], [-0.06, -0.69, 0.3], [-0.05, -0.48, 0.28]], [0.102, 0.096, 0.086, 0.072]],
    [[[-0.2, -0.5, -0.02], [-0.21, -0.69, 0.07], [-0.2, -0.6, 0.26], [-0.18, -0.43, 0.25]], [0.092, 0.085, 0.076, 0.064]],
    [[[0.12, -0.14, 0.06], [0.32, -0.34, 0.14], [0.58, -0.4, 0.14], [0.8, -0.36, 0.1]], [0.15, 0.125, 0.105, 0.088]]] },
};
export function makeHand(pose, { skin = '#c98a5c', sleeve = '#f3c13a', bangles = false } = {}) {
  const P = POSES[pose], cap = (a, b, ra, rb) => ({ a, b, ra, rb });
  const palm = [cap([0, 0.9, 0], [0, 0, 0], 0.2, 0.165), cap([0, 0, 0], [0.17, -0.5, 0], 0.16, 0.12), cap([0, 0, 0], [0.05, -0.55, 0], 0.16, 0.12), cap([0, 0, 0], [-0.07, -0.53, 0], 0.16, 0.115), cap([-0.03, -0.02, 0], [-0.17, -0.47, 0], 0.15, 0.105)];
  const f = (x, y, z) => {
    let d = 9; for (const c of palm) d = smin(d, capsule(x, y, z, c), 0.1);
    P.fingers.forEach(([pts, r], fi) => { let q = 9; for (let i = 0; i < pts.length - 1; i++) q = smin(q, capsule(x, y, z, cap(pts[i], pts[i + 1], r[i], r[i + 1])), 0.03); d = smin(d, q, fi === 4 ? 0.09 : 0.035); });
    return d;
  };
  const base = new THREE.Color(skin), nail = new THREE.Color('#eec3a4'), kn = new THREE.Color(skin).offsetHSL(-0.01, 0.05, -0.05);
  const colorAt = (p) => {
    for (let i = 0; i < 5; i++) { const [pts] = P.fingers[i], t = pts[3], u = pts[2]; const d = V(t[0] - u[0], t[1] - u[1], t[2] - u[2]).normalize(); const back = i === 4 ? V(0.35, 0, pose === 'thumb' ? -1 : 0.9) : V(0, -0.3, -1).add(d.clone().multiplyScalar(0.2)); back.sub(d.clone().multiplyScalar(back.dot(d))).normalize(); const c = V(...t).add(back.multiplyScalar(0.07)); if (c.distanceTo(V(...p)) < 0.052) return [nail.r, nail.g, nail.b]; }
    const c = base.clone().lerp(kn, clamp(Math.sin(p[1] * 23) * 0.35 + 0.1)); return [c.r, c.g, c.b];
  };
  const g = sdfMesh(f, [-0.5, -1.55, -0.32], [1.0, 0.95, 0.72], 0.026, colorAt);
  const hand = new THREE.Group(); hand.add(mesh(g, toon({ vertexColors: true })));
  const sl = new THREE.Mesh(new THREE.LatheGeometry([[0.24, 0.45], [0.27, 0.45], [0.285, 0.52], [0.27, 0.6], [0.29, 1.0], [0.34, 2.0], [0.42, 5.5]].map(([x, y]) => new THREE.Vector2(x, y)), 32), toon({ map: canvasTex(256, 256, (c, w, h) => { c.fillStyle = sleeve; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(160,40,40,.55)'; c.lineWidth = 5; for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, h); c.moveTo(0, i * 32); c.lineTo(w, i * 32); c.stroke(); } painterly(c, w, h, 8, { a: 0.05 }); }), side: THREE.DoubleSide }));
  sl.material.map.repeat.set(2, 4); sl.castShadow = true;
  if (bangles) { ['#e11d48', '#f5b417', '#16a34a', '#f5b417', '#e11d48'].forEach((c, i) => { const b = mesh(new THREE.TorusGeometry(0.225, 0.028, 12, 40), c, 0, 0.1 + i * 0.065, 0); b.rotation.x = Math.PI / 2 + (i % 2 ? 0.08 : -0.05); hand.add(b); }); sl.position.y = 0.35; }
  hand.add(sl);
  const outer = new THREE.Group(); hand.position.set(-P.tip[0], -P.tip[1], -P.tip[2]); outer.add(hand); outer.visible = false; return outer; // origin = working fingertip
}

// ---------------------------------------------------------------- wires (tubes that grow along their length)
export function wire(points, color, r = 0.032) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p)), false, 'centripetal'); const seg = Math.max(24, points.length * 14), g = new THREE.TubeGeometry(curve, seg, r, 10);
  const m = mesh(g, color); m.userData = { curve, total: g.index.count, len: curve.getLength() };
  m.grow = (k) => { m.visible = k > 0.001; g.setDrawRange(0, Math.floor((m.userData.total * clamp(k)) / 60) * 60); }; m.grow(0); return m;
}

// ---------------------------------------------------------------- ink outline + grade
export function makePost(renderer, W, H) {
  const color = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
  const nd = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); nd.depthTexture = new THREE.DepthTexture(W, H, THREE.FloatType); nd.depthTexture.minFilter = nd.depthTexture.magFilter = THREE.NearestFilter;
  const mat = new THREE.ShaderMaterial({
    uniforms: { tC: { value: color.texture }, tN: { value: nd.texture }, tD: { value: nd.depthTexture }, res: { value: new THREE.Vector2(W, H) }, near: { value: 0.1 }, far: { value: 80 }, blur: { value: new THREE.Vector2() }, time: { value: 0 }, night: { value: 0 }, flash: { value: 0 } },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 v;uniform sampler2D tC,tN,tD;uniform vec2 res,blur;uniform float near,far,time,night,flash;
    float iz(vec2 u){float d=texture2D(tD,u).r;return (1.-d)/near+d/far;}
    float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
    float edge(vec2 u,float w){vec2 e=w/res;float c=iz(u);vec3 n=texture2D(tN,u).xyz;float a=0.,b=0.;
      vec2 o[4];o[0]=vec2(1,0);o[1]=vec2(0,1);o[2]=vec2(.7,.7);o[3]=vec2(.7,-.7);
      for(int i=0;i<4;i++){vec2 q=o[i]*e;a+=abs(iz(u+q)+iz(u-q)-2.*c)/c;b=max(b,distance(texture2D(tN,u+q).xyz,texture2D(tN,u-q).xyz));}
      return max(smoothstep(.018,.05,a),smoothstep(.38,.62,b));}
    vec3 px(vec2 u){vec3 c=texture2D(tC,u).rgb;
      vec2 w=vec2(ns(u*res/38.)-.5,ns(u*res/38.+9.)-.5)*2.4/res; float d=1./iz(u);
      float th=clamp(2.3-d*.075,.9,2.0); float e=edge(u+w,th);
      vec3 ink=mix(vec3(.105,.045,.028),vec3(.012,.014,.05),night); return mix(c,ink,e*mix(.95,.45,smoothstep(12.,34.,d)));}
    vec3 sat(vec3 c,float s){float l=dot(c,vec3(.3,.59,.11));return mix(vec3(l),c,s);}
    void main(){vec3 c;float L=length(blur*res);if(L<3.){c=px(v);}else{c=vec3(0);float j=h2(v*res)-.5;for(int i=0;i<16;i++)c+=px(v+blur*((float(i)+j)/15.-.5));c/=16.;}
      float g=ns(v*res/3.)*.6+ns(v*res/90.)*.4; c*=mix(.955,1.045,g);
      vec2 q=v-.5; c*=1.-dot(q,q)*.42; c=sat(c*1.1,1.16); c=mix(c,vec3(1.,.95,.8),flash);
      c=pow(clamp(c,0.,1.),vec3(1./2.2)); gl_FragColor=vec4(c,1.);}`, depthTest: false, depthWrite: false });
  const fs = new THREE.Scene(); fs.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)); const oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const nm = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  return { u: mat.uniforms, render(scene, cam) {
    cam.layers.enableAll(); renderer.setRenderTarget(color); renderer.render(scene, cam);
    cam.layers.set(0); const bg = scene.background; scene.background = null; scene.overrideMaterial = nm; const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x8080ff, 1); renderer.setRenderTarget(nd); renderer.clear(); renderer.render(scene, cam);
    scene.overrideMaterial = null; scene.background = bg; renderer.shadowMap.autoUpdate = au; renderer.setRenderTarget(null); renderer.render(fs, oc);
  } };
}
