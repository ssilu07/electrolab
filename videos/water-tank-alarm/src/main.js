// Timeline: everything is a pure function of t (seconds), cued from the narration's word timings.
import * as THREE from 'three';
import { V, lerp, clamp, prog, ease, smooth, outBack, hash, makePost, INK } from './kit.js';
import { buildWorld, TANK, BOARD, YARD } from './world.js';
import CARDS from './captions.json';

const W = 1080, H = 1920; export const DURATION = 90.2;
const out = document.getElementById('out'); out.width = W; out.height = H; const g2 = out.getContext('2d');
const glc = document.createElement('canvas'); const renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: false, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(42, W / H, 0.1, 80); let w, post, icon;

const b2w = (p) => V(p[0], p[1], p[2]).add(BOARD);
const win = (t, a, b, f = 0.15) => Math.min(ease(t, a, a + f), 1 - ease(t, b - f, b)); // 0..1..0 window

// ---------------------------------------------------------------- camera: [start, mode, from(pos,look), to(pos,look), fov]
const S = [
  [0.0, 'cut', [[-2.6, 1.0, 6.4], [0, 2.7, -0.8]], [[-1.0, 1.5, 5.6], [0, 3.0, -0.8]], 46],
  [1.95, 'whip', [[YARD - 0.9, 1.5, 6.4], [YARD, 2.2, 0]], [[YARD + 0.3, 1.35, 5.3], [YARD, 1.9, 0]], 46],
  [5.45, 'whip', [[1.6, 3.6, 9.2], [0, 2.35, 0]], [[0.4, 3.5, 8.8], [0, 2.3, 0]], 42],
  [8.55, 'move', [[-0.5, 3.0, 6.4], [-0.45, 1.5, 2.0]], [[-0.2, 2.9, 6.2], [-0.4, 1.5, 2.0]], 42],
  [10.2, 'move', [[0.5, 3.4, 8.6], [0, 2.4, 0.4]], [[0.2, 3.6, 7.4], [0, 2.9, 0]], 42],
  [12.0, 'move', [[0.5, 3.5, 4.7], [0, 2.95, -0.7]], [[0.25, 3.35, 4.0], [0, 3.05, -0.7]], 42],
  [14.05, 'whip', [[0.2, 2.5, 5.0], [-0.05, 1.4, 1.75]], [[0.0, 2.35, 4.5], [-0.05, 1.42, 1.75]], 40],
  [17.85, 'whip', [[-0.5, 3.45, 3.7], [0, 3.1, -0.6]], [[0.4, 3.35, 3.1], [0, 3.1, -0.6]], 42],
  [22.5, 'move', [[3.6, 2.8, 5.6], [1.2, 2.1, 1.4]], [[3.1, 2.4, 5.6], [1.0, 1.5, 2.1]], 42],
  [23.65, 'move', [[-0.4, 2.5, 4.4], [-0.05, 1.45, 1.7]], [[-0.3, 2.35, 4.0], [-0.05, 1.48, 1.7]], 40],
  [25.88, 'move', [[0.5, 2.9, 5.6], [0.2, 1.4, 2.1]], [[0.6, 2.6, 5.2], [0.3, 1.45, 2.1]], 40],
  [27.76, 'move', [[0.35, 1.95, 4.35], [0.55, 1.45, 2.2]], [[0.75, 1.85, 4.1], [0.55, 1.45, 2.2]], 38],
  [30.9, 'move', [[1.1, 2.4, 4.7], [0.35, 1.45, 2.1]], [[0.1, 2.4, 4.7], [0.35, 1.45, 2.1]], 40],
  [33.25, 'whip', [[0.3, 3.6, 4.6], [0, 3.0, -0.6]], [[0.2, 3.5, 4.3], [0, 3.0, -0.6]], 42],
  [35.15, 'whip', [[-1.7, 2.9, 5.2], [-0.45, 1.5, 2.0]], [[-1.0, 2.8, 5.1], [-0.35, 1.5, 2.0]], 40],
  [37.55, 'move', [[0.0, 2.3, 4.1], [-0.05, 1.45, 1.7]], [[0.05, 2.1, 3.7], [-0.05, 1.5, 1.7]], 42],
  [40.25, 'whip', [[0.4, 3.4, 3.4], [0, 3.15, -0.5]], [[0.1, 3.3, 2.7], [0, 3.15, -0.5]], 42],
  [42.8, 'whip', [[2.5, 2.8, 5.5], [0.9, 1.6, 2.0]], [[1.1, 2.1, 4.4], [0.6, 1.45, 2.2]], 40],
  [47.3, 'move', [[1.2, 2.9, 5.6], [0.8, 1.35, 2.4]], [[1.1, 2.7, 5.1], [0.85, 1.3, 2.4]], 38],
  [50.5, 'move', [[1.6, 2.2, 4.8], [0.8, 1.35, 2.4]], [[0.7, 2.1, 4.6], [0.7, 1.4, 2.3]], 38],
  [53.85, 'whip', [[-1.4, 3.0, 9.0], [0, 2.6, 0]], [[-0.8, 3.0, 8.4], [0, 2.6, 0]], 44],
  [56.45, 'move', [[-0.4, 2.9, 7.0], [0, 2.2, 0.6]], [[-0.2, 2.9, 6.6], [0, 2.2, 0.6]], 44],
  [59.8, 'whip', [[-0.5, 3.4, 3.8], [0, 3.05, -0.5]], [[0.2, 3.3, 3.2], [0, 3.05, -0.5]], 42],
  [62.95, 'whip', [[0.3, 2.9, 5.2], [0.15, 1.3, 2.35]], [[0.1, 2.7, 4.9], [0.15, 1.3, 2.35]], 38],
  [65.15, 'move', [[-0.6, 2.7, 5.5], [-0.3, 1.45, 2.3]], [[-0.8, 2.5, 5.0], [-0.35, 1.5, 2.3]], 40],
  [69.55, 'whip', [[1.9, 3.0, 5.4], [0.85, 1.45, 1.8]], [[1.6, 2.5, 4.7], [0.95, 1.5, 1.7]], 40],
  [73.8, 'move', [[-0.9, 2.3, 5.2], [-1.0, 1.75, 2.0]], [[-1.0, 2.2, 4.7], [-1.05, 1.75, 2.0]], 40],
  [76.85, 'whip', [[0.6, 3.6, 5.2], [0, 3.6, -0.4]], [[0.3, 3.6, 4.8], [0, 3.6, -0.4]], 44],
  [78.6, 'whip', [[1.8, 3.3, 8.8], [0, 2.35, 0.2]], [[1.2, 3.4, 7.8], [0, 2.6, 0]], 42],
  [80.3, 'move', [[0.3, 3.4, 4.4], [0, 3.05, -0.6]], [[0.2, 3.35, 4.1], [0, 3.05, -0.6]], 42],
  [81.25, 'whip', [[0.9, 2.2, 4.6], [0.55, 1.45, 2.2]], [[0.75, 2.1, 4.3], [0.55, 1.45, 2.2]], 38],
  [82.3, 'move', [[0.7, 2.9, 6.0], [0.35, 1.6, 1.7]], [[0.3, 2.7, 5.6], [0.35, 1.6, 1.7]], 42],
  [83.7, 'move', [[-0.8, 3.9, 6.2], [-0.2, 3.1, -0.6]], [[-0.7, 3.9, 5.9], [-0.2, 3.1, -0.6]], 42],
  [84.7, 'whip', [[YARD + 0.4, 1.6, 6.0], [YARD, 1.9, 0]], [[YARD, 1.55, 5.4], [YARD, 1.85, 0]], 46],
  [85.82, 'whip', [[2.6, 3.4, 7.6], [0, 2.3, 0.6]], [[-1.4, 3.3, 7.9], [0, 2.35, 0.6]], 42],
];
// dolly back on the bench shots so whole parts fit the narrow 9:16 frame
const DOLLY = { 8.55: 1.42, 10.2: 1.3, 14.05: 1.3, 23.65: 1.32, 25.88: 1.3, 27.76: 1.42, 30.9: 1.45, 33.25: 1.05, 35.15: 1.4, 37.55: 1.5, 40.25: 1.15, 42.8: 1.38, 47.3: 1.35, 50.5: 1.5, 56.45: 1.12, 59.8: 1.12, 62.95: 1.5, 65.15: 1.5, 69.55: 1.4, 73.8: 1.35, 81.25: 1.42, 82.3: 1.45, 1.95: 1.12, 84.7: 1.1, 85.82: 1.14 };
for (const s of S) { const k = DOLLY[s[0]]; if (k) for (const q of [s[2], s[3]]) q[0] = q[0].map((v, i) => q[1][i] + (v - q[1][i]) * k); }
const pose = (i, t) => { const s = S[i], e = S[i + 1]?.[0] ?? DURATION, k = lerp(prog(t, s[0], e), smooth(prog(t, s[0], e)), 0.6); return { p: V(...s[2][0]).lerp(V(...s[3][0]), k), l: V(...s[2][1]).lerp(V(...s[3][1]), k), f: s[4] }; };
function camAt(t) {
  let i = S.length - 1; while (i > 0 && t < S[i][0]) i--; const c = pose(i, t), s = S[i]; let blur = 0, yaw = 0;
  if (s[1] === 'move') { const D = Math.min(0.75, ((S[i + 1]?.[0] ?? DURATION) - s[0]) * 0.6), k = smooth(prog(t, s[0], s[0] + D)); if (k < 1) { const q = pose(i - 1, t); c.p.lerpVectors(q.p, c.p, k); c.l.lerpVectors(q.l, c.l, k); c.f = lerp(q.f, c.f, k); } }
  const inn = s[1] === 'whip' ? 1 - prog(t, s[0], s[0] + 0.2) : 0; const n = S[i + 1]; const o = n && n[1] === 'whip' ? prog(t, n[0] - 0.13, n[0]) : 0; const dir = i % 2 ? 1 : -1;
  if (inn > 0) { yaw = -0.55 * inn ** 2.2 * dir; blur = inn ** 1.2 * 0.13; } if (o > 0) { yaw = 0.55 * o ** 2 * -dir * -1; blur = Math.max(blur, o ** 1.2 * 0.13); }
  c.yaw = yaw; c.blur = blur; return c;
}
// impacts: [time, strength, decay]
const HITS = [[6.25, 0.05, 6], [9.15, 0.05, 9], [9.98, 0.04, 9], [27.0, 0.05, 9], [41.95, 0.08, 6], [46.25, 0.2, 4], [48.95, 0.04, 9], [64.75, 0.04, 9], [71.3, 0.04, 9], [77.45, 0.09, 6], [82.4, 0.06, 5]];

// alarm state: is the buzzer screaming?
const ALARM = [[37.95, 40.2], [56.5, 57.9], [58.0, 66.6], [82.4, 83.75]];
const alarmOn = (t) => ALARM.some(([a, b]) => t >= a && t < b); const LEDON = [[71.9, 73.75], [82.4, 83.75]];
const isNight = (t) => ease(t, 53.72, 53.86) * (1 - ease(t, 69.42, 69.56));
// water level (y), piecewise eased
const LV = [[0, 3.6], [5.45, 3.6], [6.1, 3.6], [7.2, 1.95], [11.95, 1.95], [13.35, 3.24], [47.2, 3.24], [47.4, 2.85], [53.7, 2.85], [53.85, 1.95], [78.7, 1.95], [80.35, 3.24], [90.2, 3.24]];
const level = (t) => { for (let i = LV.length - 1; i >= 0; i--) if (t >= LV[i][0]) { const n = LV[i + 1]; return n ? lerp(LV[i][1], n[1], ease(t, LV[i][0], n[0])) : LV[i][1]; } return 2; };

// ---------------------------------------------------------------- tags pinned to 3D points: [t0,t1,text,point,dx,dy,color]
const C = { y: '#ffd84a', r: '#ff5b47', b: '#8fe3ff', g: '#7ee08a', w: '#fff6e0' }; const bp = (x, y, z) => b2w([x, y, z]);
const TAGS = [
  [7.5, 8.6, '₹30', bp(0, 0.1, 0), 0, -150, C.y, 92], [9.0, 10.3, '9V battery', bp(-1.22, 1.0, -0.15), 60, -130, C.w], [9.8, 10.7, 'buzzer', bp(-0.04, 0.5, -0.5), 130, -150, C.w],
  [16.4, 17.8, 'silent...', bp(-0.04, 0.55, -0.5), 190, -190, C.w], [24.7, 25.8, 'Zzz', bp(0.1, 0.6, -0.5), 150, -210, C.b, 80],
  [20.95, 22.4, 'bahut kam current', V(0, 3.2, -0.45), 0, 330, C.b],
  [28.1, 29.0, 'E', bp(0.37, 0.12, 0.02), -130, 170, C.w, 66], [28.25, 30.7, 'B', bp(0.55, 0.12, 0.02), 0, 230, C.b, 66], [28.4, 29.0, 'C', bp(0.73, 0.12, 0.02), 130, 170, C.w, 66],
  [31.5, 33.1, 'ON', bp(0.55, 0.88, 0), 120, -150, C.g, 80], [34.2, 35.05, 'ishaara', V(0, 3.2, -0.45), 0, 340, C.b], [35.5, 37.45, 'asli taakat', bp(-1.22, 1.0, -0.15), 90, -170, C.y],
  [48.95, 53.4, '1 kΩ', bp(0.975, 0.2, 0.55), 40, 250, C.y, 72], [52.4, 53.7, 'safe', bp(0.55, 0.88, 0), -90, -160, C.g],
  [59.1, 60.6, 'nami = halka current', V(0, 3.3, -0.45), 0, 380, C.b], [64.7, 69.4, '10 kΩ', bp(0.125, 0.2, 0.55), 40, 260, C.y, 72], [66.85, 69.4, 'minus', bp(-1.06, 1.05, -0.15), 80, -160, C.w],
  [71.3, 72.6, 'LED', bp(1.41, 0.7, -0.5), 40, -190, C.r, 72], [72.6, 73.7, '330 Ω', bp(0.93, 0.25, -0.88), -170, -200, C.y], [75.6, 76.8, '9V = safe', bp(-1.22, 1.0, -0.15), 120, -200, C.g, 66], [77.35, 78.45, '230V = khatra', V(0, 3.9, 0.3), 0, 640, C.r, 66],
  [81.4, 82.3, 'ON', bp(0.55, 0.88, 0), 120, -150, C.g, 80], [83.85, 84.6, 'motor OFF', V(-0.5, 3.86, -1.9), 160, -170, C.g, 66],
];

// ---------------------------------------------------------------- helpers
const mode = (o, a, b = 1e9) => (t) => (t >= a && t < b); // readability only
function dropIn(o, t, a, base, h = 0) { o.visible = t >= a; const k = outBack(prog(t, a, a + 0.28)); o.scale.setScalar(Math.max(0.001, k)); o.position.y = base; }
/** Hand carries `obj` in, lands at `land`, then leaves. Object rests at restY. */
function place(hand, obj, t, land, rest, grip, { from = [2.6, 2.8, 2.2], rot = [0.5, -0.35, -0.5], lead = 0.55, leave = 0.5 } = {}) {
  if (t < land - lead) { obj.visible = false; return; } obj.visible = true; obj.scale.setScalar(1);
  if (t > land + leave) { obj.position.set(...rest); const j = prog(t, land, land + 0.2); return; }
  const k = 1 - (1 - prog(t, land - lead, land)) ** 2.4, q = ease(t, land + 0.08, land + leave); const off = V(...from).multiplyScalar(1 - k); off.y += Math.sin(k * 3.14) * 0.25;
  obj.position.set(rest[0] + off.x, rest[1] + off.y, rest[2] + off.z); const sq = win(t, land, land + 0.2, 0.08); obj.scale.set(1 + sq * 0.06, 1 - sq * 0.1, 1 + sq * 0.06);
  hand.visible = true; hand.scale.setScalar(0.85); const hp = V(rest[0] + grip[0], rest[1] + grip[1], rest[2] + grip[2]).add(BOARD).add(off); hp.add(V(...from).multiplyScalar(q * 1.25)); hand.position.copy(hp); hand.rotation.set(rot[0], rot[1], rot[2]);
}
const tmp = V(0, 0, 0);
/** March dots along a chain of wires/segments. dir -1 walks a wire backwards. */
function flow(pool, chain, t, t0, t1, { speed = 1.6, gap = 0.22, size = 0.05, jitter = 0 } = {}) {
  if (t < t0 || t > t1) return; const segs = chain.map((c) => { if (Array.isArray(c) && c[0].userData) return { cv: c[0].userData.curve, L: c[0].userData.len, r: true }; if (c.userData) return { cv: c.userData.curve, L: c.userData.len }; const cv = new THREE.LineCurve3(V(...c[0]), V(...c[1])); return { cv, L: cv.getLength() }; });
  const T = segs.reduce((a, s) => a + s.L, 0), head = (t - t0) * speed; const fade = Math.min(1, (t1 - t) / 0.15);
  for (let s = head % gap; s < Math.min(T, head); s += gap) { let d = s, i = 0; while (d > segs[i].L && i < segs.length - 1) d -= segs[i++].L; const u = clamp(d / segs[i].L); segs[i].cv.getPointAt(segs[i].r ? 1 - u : u, tmp); const edge = Math.min(1, s / 0.12, (T - s) / 0.12); const p = tmp.clone().add(BOARD); if (jitter) p.add(V(Math.sin(s * 9 + t * 3), Math.cos(s * 7 + t * 4), Math.sin(s * 5)).multiplyScalar(jitter)); pool.put(p, size * Math.max(0.05, edge) * fade); }
}
function splashAt(p, t, n, spread, up, size, seed) { for (let i = 0; i < n; i++) { const h = hash(seed + i), per = 0.45 + h * 0.35, u = ((t + hash(seed + i * 3) * per) % per) / per, a = hash(seed + i * 7) * 6.28, r = spread * (0.3 + hash(seed + i * 5)); w.drops.put(V(p.x + Math.cos(a) * r * u, p.y + up * (0.5 + h) * 4 * u * (1 - u) + 0.02, p.z + Math.sin(a) * r * u), size * (0.5 + h) * (1 - u * 0.5)); } }

export function update(t) {
  const W_ = w.W, day = !(t < 0), alarm = alarmOn(t), night = isNight(t), yard = (t >= 1.95 && t < 5.45) || (t >= 84.7 && t < 85.82); w.pools.forEach((p) => { p.count = 0; });
  // light + sky
  w.nightSky.material.opacity = night; w.nightSky.visible = w.moon.visible = night > 0.01; w.sky.material.opacity = 1 - night; w.hemi.intensity = lerp(1.5, 1.05, night); w.hemi.color.set('#dff0ff').lerp(new THREE.Color('#6f8bff'), night); w.hemi.groundColor.set('#c98a66').lerp(new THREE.Color('#3a3f80'), night); w.sun.intensity = lerp(2.7, 1.7, night); w.sun.color.set('#fff0d0').lerp(new THREE.Color('#9db4ff'), night); w.windows.forEach((m, i) => { m.emissive.set(i % 3 ? '#ffb52e' : '#000000'); m.emissiveIntensity = night * 0.9; });
  const cx = yard ? YARD : 0; w.sun.position.set(cx - 5, 11, 8); w.sun.target.position.set(cx, 1.2, 0.4); w.sun.target.updateMatrixWorld();
  w.flag.rotation.y = Math.sin(t * 2.2) * 0.35;
  // tank
  const L = level(t) + Math.sin(t * 3) * 0.006; w.setLevel(L); const open = prog(t, 6.15, 6.75); w.panel.visible = w.lid.visible = open < 1; w.panel.position.set(2.4 * open, 3.4 * open - 1.5 * open * (1 - open), 1.6 * open); w.panel.rotation.set(open * 1.2, open * 0.9, -open * 1.4); w.lid.position.set(-3 * open, TANK.y1 + 4 * open, 0.6 * open); w.lid.rotation.z = open * 2;
  const pour = t < 5.6 || (t > 11.8 && t < 13.4) || (t > 78.4 && t < 83.9); const cut = t > 83.8 ? prog(t, 83.8, 84.05) : 0; w.inlet.visible = pour; const top = 3.76, bot = Math.max(L, 1.6); w.inlet.scale.set(1, (top - bot) * (1 - cut), 1); w.inlet.position.y = bot + ((top - bot) * (1 - cut)) / 2;
  if (pour && t > 6) for (let i = 0; i < 1; i++) splashAt(V(-0.5, L, -1.9), t, 10, 0.25, 0.12, 0.035, 70);
  w.stTex.offset.y = (t * 2.6) % 1; w.over.visible = t < 6.0; const os = 1 - ease(t, 5.6, 6.0); w.over.scale.set(1, 1, 1); if (w.over.visible && !yard) w.splash.forEach((p, i) => splashAt(p, t, 26, 0.55, 0.32, 0.055, i * 40)); if (os < 1) w.over.scale.set(1, Math.max(0.01, os), 1);
  w.puddle.scale.setScalar(t < 6.5 ? 1.15 : 0.62); w.puddle.position.x = t < 6.5 ? 0.4 : 2.3; w.puddle.position.z = t < 6.5 ? 1.0 : 3.9;
  // bench pops up
  const bk = outBack(prog(t, 5.75, 6.15)); w.board.visible = t > 5.75; w.legs.forEach((l) => { l.visible = t > 5.75; }); w.board.scale.setScalar(Math.max(0.01, bk)); w.solder.visible = t > 27.1; for (const c of w.solder.children) c.visible = true;
  // probes; short-circuit gag
  w.probes.visible = t > 10.3; w.probes.position.y = 1.4 * (1 - outBack(prog(t, 10.3, 10.75))); const lean = ease(t, 41.35, 41.95) * (1 - ease(t, 47.2, 47.35)); w.probe[0].rotation.z = lean * 0.33; w.probe[1].rotation.z = -lean * 0.33;
  const touching = L > 3.06; const glow = (touching && ((t > 13.3 && t < 14.1) || (t > 80.2 && t < 84))) || (t > 41.95 && t < 46.4) ? 0.55 + 0.35 * Math.sin(t * 22) : 0; w.probe.forEach((p) => { p.tip.material.emissive.set('#ff9a20'); p.tip.material.emissiveIntensity = glow; });
  // hands default hidden
  for (const h of [w.pinch, w.point, w.pinch2, w.wag, w.thumb]) h.visible = false;
  // parts, in story order
  place(w.pinch, w.battery, t, 9.15, [-1.22, 0, -0.15], [0.1, 1.0, 0], { from: [1.8, 3.0, 2.0] });
  place(t < 9.5 ? w.pinch2 : w.pinch, w.buzzer, t, 9.98, [-0.04, 0, -0.52], [0.12, 0.5, 0.1], { from: [2.2, 3.0, 1.6], lead: 0.45 });
  place(w.pinch, w.trans, t, 27.0, [0.55, 0, 0], [0.05, 0.88, 0], { from: [1.6, 3.0, 2.0] });
  place(w.pinch, w.r1, t, 48.95, [0.975, 0, 0.55], [0.05, 0.24, 0], { from: [2.0, 3.0, 2.0] }); place(w.pinch, w.r2, t, 64.75, [0.125, 0, 0.55], [0.05, 0.24, 0], { from: [2.4, 3.0, 2.0] });
  place(w.pinch, w.led, t, 71.3, [1.41, 0, -0.5], [0, 0.68, 0], { from: [1.6, 3.0, 2.2] }); if (t > 72.45) place(w.pinch, w.r3, t, 72.95, [0.93, 0, -0.88], [0, 0.24, 0], { from: [2.0, 3.0, 2.0], lead: 0.45 }); else w.r3.visible = false;
  // hands: poke the dead buzzer; nudge the probes together
  if (t > 16.2 && t < 17.95) { const k = ease(t, 16.25, 16.65) * (1 - ease(t, 17.55, 17.9)), tap = Math.abs(Math.sin(clamp(t - 16.7, 0, 0.9) * 10.47)) * 0.22; w.point.visible = true; w.point.position.copy(bp(0.05, 0.5 + tap, -0.42)).add(V(2.6, 2.6, 2.2).multiplyScalar(1 - k)); w.point.rotation.set(0.45, -0.35, -0.85); w.point.scale.setScalar(0.8); w.buzzer.rotation.z = tap < 0.05 && t > 16.7 && t < 17.6 ? 0.06 : 0; } else w.buzzer.rotation.z = 0;
  if (t > 40.6 && t < 42.7) { const k = ease(t, 40.7, 41.25) * (1 - ease(t, 42.2, 42.65)); w.pinch2.visible = true; w.pinch2.position.set(0.36 - lean * 0.2, 3.36, -0.38).add(V(2.4, 1.6, 2.2).multiplyScalar(1 - k)); w.pinch2.rotation.set(0.35, -0.3, -0.95); }
  // wires
  const gr = (n, a, d = 0.45, off = 1e9) => W_[n].grow(ease(t, a, a + d) * (1 - ease(t, off, off + 0.22))); gr('A', 10.75, 0.8); W_.B.grow(ease(t, 10.75, 11.55)); gr('s2b', 11.4, 0.4, 25.95); gr('s2c', 11.5, 0.45, 25.95);
  gr('w1', 27.05, 0.4); gr('w2', 27.2, 0.4); gr('w3', 27.3, 0.45); gr('nb', 27.3, 0.25); gr('j0', 27.4, 0.3, 48.35); gr('w4', 65.3, 1.3); gr('w5', 72.95, 0.35); gr('w6', 73.05, 0.3); gr('w7', 73.05, 0.3);
  // transistor mood
  const p = w.pads, leg = (i, c, k) => { w.legMat[i].emissive.set(c); w.legMat[i].emissiveIntensity = k; }; const base = win(t, 29.15, 33.2) || win(t, 81.3, 83.7); leg(0, '#ffb000', win(t, 31.2, 33.2) * 0.6); leg(1, '#18b8ff', base * (0.6 + 0.3 * Math.sin(t * 14))); leg(2, '#ffb000', win(t, 31.2, 33.2) * 0.6);
  const hot = ease(t, 43.6, 45.9) * (t < 46.22 ? 1 : 0); const burnt = t >= 46.22 && t < 47.45; w.trMat.emissive.set(hot > 0 ? '#ff2a08' : '#1f9a3a'); w.trMat.emissiveIntensity = hot > 0 ? hot * (0.9 + 0.3 * Math.sin(t * 40)) : (win(t, 31.3, 33.2) + win(t, 81.35, 83.7)) * 0.35; w.trMat.color.set(burnt ? '#5c4a40' : '#ffffff'); w.trLabel.visible = !burnt;
  w.trans.rotation.z = 0; if (hot > 0.2) w.trans.position.x = 0.55 + Math.sin(t * 90) * 0.016 * hot; if (burnt) { w.trans.rotation.z = -0.25 * outBack(prog(t, 46.22, 46.5)); } if (t >= 47.45 && t < 47.9) w.trans.scale.setScalar(Math.max(0.01, outBack(prog(t, 47.45, 47.75))));
  if (t > 46.2 && t < 48.2) { const u = t - 46.2; for (let i = 0; i < 26; i++) { const a = hash(i) * 6.28, r = (0.15 + hash(i + 40) * 0.55) * (1 - Math.exp(-u * 5)), life = 0.9 + hash(i + 9) * 0.9; const s = 0.2 * Math.min(1, u * 9) * (0.5 + hash(i + 70)) * clamp(1 - u / life); if (s > 0.004) w.puffs.put(bp(0.55 + Math.cos(a) * r, 0.65 + u * (0.5 + hash(i + 5) * 0.8), Math.sin(a) * r * 0.7), s); } if (u < 0.35) for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.28, r = u * 4.5; w.sparks.put(bp(0.55 + Math.cos(a) * r, 0.65 + Math.sin(a) * r, 0.3), 0.07 * (1 - u / 0.35)); } }
  if (t > 41.95 && t < 42.8) for (let i = 0; i < 12; i++) { const u = ((t - 41.95) * 3 + hash(i)) % 1, a = hash(i + Math.floor(t * 3) * 7) * 6.28; w.sparks.put(V(Math.cos(a) * u * 0.55, 3.1 + Math.sin(a) * u * 0.55, -0.4), 0.045 * (1 - u)); }
  // buzzer shake
  w.bzBody.position.set(alarm ? Math.sin(t * 130) * 0.014 : 0, alarm ? Math.abs(Math.sin(t * 60)) * 0.03 : 0, 0); w.bzBody.scale.setScalar(alarm ? 1 + 0.025 * Math.sin(t * 45) : 1);
  // LED
  const led = LEDON.some(([a, b]) => t >= a && t < b) ? (Math.sin(t * 19) > -0.35 ? 1 : 0.35) : 0; const ledV = t > 72.4 && t < 73.3 ? 0 : t < 73.3 ? 0 : t < 73.75 ? 1 : led; w.ledMat.emissiveIntensity = ledV * 1.4; w.ledMat.color.set(ledV > 0 ? '#ff4a3a' : '#b3211c'); w.halo.visible = ledV > 0; w.halo.material.opacity = ledV * 0.9; w.ledLight.intensity = ledV * 2.6; w.halo.quaternion.copy(cam.quaternion);
  // -------- currents
  const pA = [-0.24, 1.98, -2.65], pB = [0.24, 1.98, -2.65], tipA = [-0.24, 2.12, -2.65], tipB = [0.24, 2.12, -2.65]; const rodA = [[-0.24, 2.69, -2.65], tipA], rodB = [tipB, [0.24, 2.69, -2.65]], water = [tipA, tipB]; const y = w.dots.y, b = w.dots.b, r = w.dots.r;
  const c1 = [[p.C, [0.73, 0.55, 0]], [[0.73, 0.55, 0], [0.37, 0.55, 0]], [[0.37, 0.55, 0], p.E]]; const main = [W_.w1, [p.zp, [-0.2, 0.3, -0.35]], [[-0.2, 0.3, -0.35], [0.12, 0.3, -0.35]], [[0.12, 0.3, -0.35], p.zn], W_.w2, ...c1, W_.w3], sig = [W_.nb, [p.Bs, [0.55, 0.5, 0]]]; const small = { speed: 0.55, gap: 0.42, size: 0.045 }, big = { speed: 2.6, gap: 0.19, size: 0.05 };
  if (t > 17.8 && t < 25.8) { flow(b, [rodA, water, rodB], t, 15.5, 25.7, { speed: 0.28, gap: 0.26, size: 0.05, jitter: 0.012 }); flow(b, [W_.A], t, -30, 25.7, { ...small }); flow(b, [W_.B], t, 16.5, 25.7, { speed: 0.75, gap: 1.1, size: 0.06 }); }
  if (t > 29.2 && t < 40.25) { flow(b, sig, t, 29.35, 40.5, small); flow(b, [W_.j0], t, 28.6, 40.5, small); flow(b, [W_.B], t, 20, 40.5, { speed: 0.6, gap: 0.45, size: 0.045 }); flow(b, [rodA, water, rodB], t, 25, 40.5, { speed: 0.4, gap: 0.2, size: 0.045, jitter: 0.012 }); flow(b, [W_.A], t, 10, 40.5, small); flow(y, main, t, 31.0, 40.5, big); }
  if (t > 41.95 && t < 46.25) { const hard = { speed: 5.5, gap: 0.16, size: 0.056 }; flow(r, [W_.A, W_.B, W_.j0, ...sig], t, 41.2, 46.22, hard); }
  if (t > 50.55 && t < 53.8) { flow(r, [W_.B], t, 47, 53.8, { speed: 1.2, gap: 0.15, size: 0.055 }); flow(b, [[p.P, [1.24, 0.13, 0.55]], [[1.24, 0.13, 0.55], [0.7, 0.13, 0.55]], [[0.7, 0.13, 0.55], p.N], ...sig], t, 50.7, 53.8, small); }
  if (t > 59.8 && t < 69.5) { const leak = { speed: 0.4, gap: 0.42, size: 0.04 }; for (let i = 0; i < 46; i++) { const a = hash(i) * 6.28 + t * 0.25 * (hash(i + 3) - 0.5), rr = 0.2 + hash(i + 11) * 0.75; if (t < 63) w.drops.put(V(Math.cos(a) * rr, 2.75 + ((hash(i + 20) + t * 0.06) % 1) * 0.9, -0.5 + Math.sin(a) * rr * 0.6), 0.018 + hash(i + 30) * 0.022); } flow(b, [rodA, [tipA, tipB], rodB], t, 58, 63, { speed: 0.4, gap: 0.3, size: 0.045, jitter: 0.03 }); flow(b, [W_.B], t, 55, 69.4, leak); flow(b, [[p.P, p.N]], t, 58, 69.4, leak); if (t < 66.6) flow(b, sig, t, 58, 66.6, leak); flow(b, [[p.N, [0.42, 0.13, 0.55]], [[0.42, 0.13, 0.55], [-0.16, 0.13, 0.55]], [[-0.16, 0.13, 0.55], p.M], W_.w4], t, 66.5, 69.4, { speed: 1.1, gap: 0.3, size: 0.055 }); }
  if (t > 73.2 && t < 73.78) flow(y, [W_.w5, W_.w6], t, 72.6, 73.78, big);
  if (t > 80.25 && t < 84.3) { flow(b, [W_.A], t, 70, 84.3, small); flow(b, [rodA, water, rodB], t, 79.6, 84.3, { speed: 0.6, gap: 0.2, size: 0.045, jitter: 0.012 }); flow(b, [W_.B], t, 76, 84.3, small); flow(b, [[p.P, p.N], ...sig], t, 80.6, 84, small); flow(y, main, t, 81.4, 83.8, big); flow(y, [W_.w5, W_.w6], t, 81.4, 83.8, big); }
  if (t > 86.3) { flow(b, [W_.A], t, 70, 95, small); flow(b, [W_.B], t, 76, 95, small); }
  // ghost
  const gk = outBack(prog(t, 55.6, 56.0)) * (1 - ease(t, 58.35, 58.6)); w.ghost.visible = gk > 0.01; w.ghost.scale.setScalar(Math.max(0.01, gk * 1.25)); w.ghost.position.set(0.02 + Math.sin(t * 2.2) * 0.25, 2.4 + Math.sin(t * 5) * 0.07, -1.1); w.ghost.rotation.set(0, -0.2, Math.sin(t * 4) * 0.12); if (t > 58.38 && t < 59.2) for (let i = 0; i < 12; i++) { const u = (t - 58.38) / 0.8, a = (i / 12) * 6.28; w.puffs.put(V(Math.cos(a) * u * 0.8, 2.75 + Math.sin(a) * u * 0.8, -0.9), 0.2 * (1 - u)); }
  // plug
  const pk = outBack(prog(t, 76.95, 77.45)); w.plug.visible = t > 76.9 && t < 78.6; w.plug.position.set(Math.sin(t * 3) * 0.05, 4.05 + (1 - pk) * 3, 0.2); w.plug.rotation.y = -0.25; w.plug.scale.setScalar(1.25); w.probes.visible = w.probes.visible && !w.plug.visible;
  // courtyard
  if (yard) { const wet = t < 6; w.fall.visible = wet; w.saris.forEach((q, i) => { q.material.color.set('#ffffff').lerp(new THREE.Color('#8f93ad'), wet ? ease(t, 2.35 + i * 0.25, 3.1 + i * 0.25) : 0); q.wave(t, wet ? 0.45 : 1.25); }); if (wet) { [-1.5, -0.75, 0.15, 0.95, 1.55].forEach((x, i) => { splashAt(V(YARD + x, 2.72, 0.12), t, 34, 0.55, 0.26, 0.065, 300 + i * 30); splashAt(V(YARD + x, 0.02, 0.2), t, 14, 0.5, 0.25, 0.055, 500 + i * 30); }); for (let i = 0; i < 50; i++) { const u = (t * 0.9 + hash(i)) % 1; w.drops.put(V(YARD - 1.8 + hash(i + 60) * 3.5, 0.95 * (1 - u * u), 0.1), 0.035, 0.06); } const k = ease(t, 3.7, 4.1) * (1 - ease(t, 5.3, 5.45)); w.wag.visible = k > 0; w.wag.position.set(0.45 + (1 - k) * 2.6, 1.75, 1.6); w.wag.rotation.set(0, 0.25, 2.55 + Math.sin(t * 15) * 0.22); w.wag.scale.setScalar(0.8); } else { const k = outBack(prog(t, 84.85, 85.2)); w.thumb.visible = true; w.thumb.position.set(0.75 + (1 - k) * -4, 1.5, 1.8); w.thumb.rotation.set(0.1, 0.15, 1.57 + Math.sin(t * 9) * 0.05); w.thumb.scale.setScalar(0.72); } }
  // camera
  const c = camAt(t); let sx = 0, sy = 0; for (const [a, s, d] of HITS) if (t >= a && t < a + 1.2) { const k = s * Math.exp(-(t - a) * d); sx += Math.sin(t * 71) * k; sy += Math.cos(t * 83) * k; } if (alarm) { sx += Math.sin(t * 67) * 0.009; sy += Math.cos(t * 79) * 0.009; }
  cam.fov = c.f; cam.position.copy(c.p).add(V(Math.sin(t * 0.9) * 0.03 + sx, Math.sin(t * 1.3 + 1) * 0.025 + sy, 0)); cam.lookAt(c.l.add(V(sx * 0.4, sy * 0.4, 0))); cam.rotateY(c.yaw); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); w.sky.position.copy(cam.position); w.nightSky.position.copy(cam.position); w.moon.position.set(cam.position.x + 8.6, 14.5, -34);
  post.u.blur.value.set(c.blur, 0); post.u.night.value = night * 0.6; post.u.flash.value = t > 46.2 && t < 46.4 ? 0.75 * (1 - (t - 46.2) / 0.2) : t > 41.93 && t < 42.03 ? 0.4 : 0;
}

// ---------------------------------------------------------------- 2D overlay
function drawTag([t0, t1, text, pt, dx, dy, col, size = 54], t) {
  if (t < t0 || t > t1) return; const k = outBack(prog(t, t0, t0 + 0.24)) * (1 - ease(t, t1 - 0.14, t1)); if (k <= 0.02) return; const v = pt.clone().project(cam); if (v.z > 1) return; const ax = (v.x * 0.5 + 0.5) * W, ay = (-v.y * 0.5 + 0.5) * H; g2.font = `800 ${size}px Poppins`; const tw = g2.measureText(text).width + size * 0.9, th = size * 1.5; let x = clamp(ax + dx, tw / 2 + 36, W - tw / 2 - 36), y = clamp(ay + dy, 520, H - 330);
  g2.save(); g2.lineCap = 'round'; const ex = lerp(ax, x, 1), ey = lerp(ay, y, 1); g2.globalAlpha = Math.min(1, k); if (Math.hypot(x - ax, y - ay) > th * 0.7) { for (const [c, lw] of [[INK, 13], [col, 6]]) { g2.strokeStyle = c; g2.lineWidth = lw; g2.beginPath(); g2.moveTo(ax, ay); g2.lineTo(lerp(ax, ex, k), lerp(ay, ey, k)); g2.stroke(); } g2.fillStyle = col; g2.strokeStyle = INK; g2.lineWidth = 5; g2.beginPath(); g2.arc(ax, ay, 11, 0, 7); g2.fill(); g2.stroke(); }
  g2.translate(x, y); g2.rotate(-0.025); g2.scale(k, k); g2.fillStyle = 'rgba(40,20,12,.35)'; g2.beginPath(); g2.roundRect(-tw / 2 + 7, -th / 2 + 10, tw, th, 20); g2.fill(); g2.fillStyle = col; g2.strokeStyle = INK; g2.lineWidth = 7; g2.beginPath(); g2.roundRect(-tw / 2, -th / 2, tw, th, 20); g2.fill(); g2.stroke(); g2.fillStyle = '#2a1710'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(text, 0, size * 0.06); g2.restore();
}
function captions(t) {
  let i = CARDS.findIndex((c, i) => t >= c[0].s - 0.05 && t < Math.min(c.at(-1).e + 0.3, (CARDS[i + 1]?.[0].s ?? 1e9) - 0.05)); if (i < 0) return; const c = CARDS[i], size = 86; g2.font = `800 ${size}px Poppins`; g2.textBaseline = 'alphabetic'; g2.textAlign = 'left'; const sp = 30, lines = [[]]; let x = 0;
  for (const q of c) { const m = g2.measureText(q.w).width; if (x + m > 880 && lines.at(-1).length) { lines.push([]); x = 0; } lines.at(-1).push({ ...q, m }); x += m + sp; }
  const pop = outBack(prog(t, c[0].s - 0.05, c[0].s + 0.12)); g2.save(); g2.translate(W / 2, 330); g2.scale(0.86 + 0.14 * pop, 0.86 + 0.14 * pop);
  lines.forEach((ln, li) => { let px = -(ln.reduce((a, q) => a + q.m + sp, 0) - sp) / 2; const py = li * 104; for (const q of ln) { const on = t >= q.s - 0.04, act = on && t < q.e + 0.04, s = act ? 1.06 : 1; g2.save(); g2.translate(px + q.m / 2, py); g2.scale(s, s); g2.globalAlpha = on ? 1 : 0.5; g2.lineJoin = 'round'; g2.strokeStyle = 'rgba(38,18,10,.92)'; g2.lineWidth = 17; g2.strokeText(q.w, -q.m / 2, 0); g2.fillStyle = q.k ? '#ffd93b' : '#ffffff'; g2.fillText(q.w, -q.m / 2, 0); g2.restore(); px += q.m + sp; } }); g2.restore();
}
function rays(t) { // sound rings around the buzzer, screen space, inked
  if (!alarmOn(t) || (t > 59.8 && t < 62.95) || (t >= 84.7)) return; const v = bp(-0.04, 0.35, -0.5).project(cam), x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H, d = cam.position.distanceTo(bp(-0.04, 0.35, -0.5)), u = 1500 / d; g2.lineCap = 'round';
  for (let k = 0; k < 3; k++) { const q = (t * 3.2 + k / 3) % 1, R = u * (0.42 + q * 0.55); for (const s of [0, Math.PI]) for (const [c, lw] of [[INK, 20], ['#ffd93b', 11]]) { g2.globalAlpha = (1 - q) ** 0.6; g2.strokeStyle = c; g2.lineWidth = (lw * u) / 330; g2.beginPath(); g2.arc(x, y, R, s - 0.62 - 0.25, s + 0.62 - 0.25 + (s ? 0.5 : 0)); g2.stroke(); } } g2.globalAlpha = 1;
}
function stamp(t) { if (t < 77.75 || t > 78.42) return; const k = 1 + 1.2 * (1 - ease(t, 77.75, 77.92)); g2.save(); g2.translate(W / 2, H * 0.5); g2.scale(k, k); g2.rotate(-0.06); g2.lineCap = 'round'; for (const [c, lw] of [[INK, 74], ['#ff3b2a', 50]]) { g2.strokeStyle = c; g2.lineWidth = lw; g2.beginPath(); g2.moveTo(-230, -230); g2.lineTo(230, 230); g2.moveTo(230, -230); g2.lineTo(-230, 230); g2.stroke(); } g2.restore(); }
function endCard(t) { const k = outBack(prog(t, 87.45, 87.8)); if (k <= 0) return; g2.save(); g2.translate(W / 2, 1490); g2.scale(k, k); g2.rotate(-0.012); const bw = 830, bh = 230; g2.fillStyle = 'rgba(40,20,12,.35)'; g2.beginPath(); g2.roundRect(-bw / 2 + 10, -bh / 2 + 14, bw, bh, 44); g2.fill(); g2.fillStyle = '#fff6e0'; g2.strokeStyle = INK; g2.lineWidth = 9; g2.beginPath(); g2.roundRect(-bw / 2, -bh / 2, bw, bh, 44); g2.fill(); g2.stroke(); g2.save(); g2.beginPath(); g2.roundRect(-bw / 2 + 30, -85, 170, 170, 36); g2.clip(); g2.drawImage(icon, -bw / 2 + 30, -85, 170, 170); g2.restore(); g2.fillStyle = '#2a1710'; g2.textAlign = 'left'; g2.textBaseline = 'alphabetic'; g2.font = '800 88px Poppins'; g2.fillText('ElectroLab', -bw / 2 + 232, 8); g2.font = '700 42px Poppins'; g2.fillStyle = '#c2461f'; g2.fillText('Khud banao, khud seekho', -bw / 2 + 236, 66); g2.restore(); }

export function frame(t) { update(t); post.render(scene, cam); g2.globalAlpha = 1; g2.drawImage(glc, 0, 0); if (camAt(t).blur < 0.02) { rays(t); TAGS.forEach((q) => drawTag(q, t)); } stamp(t); endCard(t); captions(t); }
window.boot = async () => { await Promise.all(['700', '800'].map((x) => document.fonts.load(`${x} 40px Poppins`))); icon = new Image(); icon.src = 'app-icon.png'; await icon.decode(); w = buildWorld(scene); post = makePost(renderer, W, H); update(8); return DURATION; };
window.shot = (t, q = 0.95) => { frame(t); return out.toDataURL('image/jpeg', q); };
