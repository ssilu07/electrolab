// Timeline: everything is a pure function of t (seconds), cued from the narration's word timings.
import * as THREE from 'three';
import { V, lerp, clamp, prog, ease, smooth, outBack, hash, INK } from '../../water-tank-alarm/src/kit.js';
import { makePost } from './post.js';
import { buildWorld, BOARD, ROAD, RELAY, P } from './world.js';
import CARDS from './captions.json';
const W = 1080, H = 1920; export const DURATION = 91.7;
const out = document.getElementById('out'); out.width = W; out.height = H; const g2 = out.getContext('2d');
const glc = document.createElement('canvas'), renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: false, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, W / H, 0.1, 140); let w, post, icon;
const bp = (x, y, z) => V(x, y, z).add(BOARD), rp = (x, y, z) => V(x + RELAY[0], y + RELAY[1], z + RELAY[2]).add(BOARD), pp = (k, dy = 0) => bp(P[k][0], P[k][1] + dy, P[k][2]);
const win = (t, a, b, f = 0.15) => Math.min(ease(t, a, a + f), 1 - ease(t, b - f, b)), inn = (t, L) => L.some(([a, b]) => t >= a && t < b);

// ---------------------------------------------------------------- story state
const DARK = [[2.45, 10.35], [12.76, 14.45], [20.72, 23.1], [35.85, 40.7], [53.96, 56.9], [77.3, 91.7]];   // the mains is off
const flick = (t) => (t > 2.2 && t < 2.45 ? (Math.sin(t * 90) > 0 ? 1 : 0.35) : t > 10.35 && t < 10.75 ? (Math.sin(t * 70) > -0.2 ? 1 : 0.3) : 1);
const mains = (t) => (inn(t, DARK) ? 0 : 1) * flick(t);
const LAMP = [[13.74, 14.45], [18.45, 19.62], [48.65, 49.62], [54.95, 56.9], [79.75, 91.7]];                 // the yellow LED
const GREEN = [[49.62, 53.96], [56.9, 57.95], [58.1, 58.25], [58.5, 58.7], [58.95, 59.3], [64.1, 77.3]];
// armature: 1 = up (NC, released), 0 = pulled down
const armUp = (t) => { const K = [[0, 1], [34.91, 0], [40.18, 1], [49.62, 0], [54.87, 1], [56.9, 0], [58.0, 1], [58.12, 0], [58.27, 1], [58.52, 0], [58.72, 1], [58.97, 0], [59.32, 1], [64.1, 0], [79.75, 1]]; let i = K.length - 1; while (i > 0 && t < K[i][0]) i--; const [a, v] = K[i], q = prog(t, a, a + 0.055); let u = i ? lerp(K[i - 1][1], v, q) : v; if (q >= 1 && i) u += (v ? -1 : 1) * 0.16 * Math.abs(Math.sin((t - a - 0.055) * 42)) * Math.exp(-(t - a) * 16); if (t > 39.3 && t < 40.18) u += 0.1 * ease(t, 39.3, 40.1) + 0.03 * Math.sin(t * 90) * ease(t, 39.5, 40.1); return clamp(u); };
const MAG = [[32.95, 37.1], [49.7, 53.96], [64.2, 77.3]], street = (t) => (t >= 77.62 && t < 79.6) || (t >= 80.14 && t < 82.38);

// ---------------------------------------------------------------- camera: [start, mode, from(pos,look), to(pos,look), fov]
const RL = [0, 1.75, 2.1];
const S = [
  [0.0, 'cut', [[1.1, 2.7, 7.0], [0, 2.75, 0.4]], [[0.3, 2.9, 5.9], [0, 2.85, 0.4]], 44],
  [3.3, 'move', [[0.25, 3.0, 4.5], [0, 3.1, 0.3]], [[0.1, 3.05, 4.1], [0, 3.1, 0.3]], 42],
  [4.62, 'whip', [[0.9, 4.2, 7.6], [0.2, 2.3, 1.6]], [[0.6, 4.1, 7.2], [0.25, 2.3, 1.6]], 42],
  [6.7, 'move', [[0.5, 3.0, 4.9], [0.05, 3.15, 0.3]], [[0.0, 3.0, 4.4], [0.0, 3.15, 0.3]], 44],
  [10.35, 'whip', [[-1.2, 3.3, 8.6], [0, 2.55, 0.6]], [[-0.4, 3.3, 8.0], [0, 2.5, 0.6]], 42],
  [14.5, 'move', [[1.1, 3.5, 7.9], [0.55, 2.5, 1.4]], [[0.8, 3.4, 7.5], [0.55, 2.5, 1.4]], 42],
  [17.3, 'move', [[0.3, 3.2, 8.4], [0.4, 2.6, 1.2]], [[0.6, 3.1, 7.9], [0.45, 2.6, 1.2]], 42],
  [19.7, 'move', [[0.1, 2.9, 5.2], [0, 3.05, 0.3]], [[0.0, 2.9, 4.9], [0, 3.05, 0.3]], 42],
  [21.3, 'whip', [[-0.6, 3.7, 8.2], [0.15, 2.5, 1.4]], [[0.2, 3.6, 7.9], [0.25, 2.5, 1.4]], 42],
  [23.1, 'whip', [[-1.2, 2.7, 7.2], [0, 2.3, 1.4]], [[-0.4, 2.6, 6.2], [0, 2.15, 1.7]], 42],
  [27.8, 'move', [[0.5, 2.7, 6.0], [0, 2.4, 1.8]], [[0.2, 2.7, 5.8], [0, 2.4, 1.8]], 42],
  [28.7, 'whip', [[1.2, 2.7, 5.6], RL], [[0.5, 2.3, 5.4], RL], 40],
  [31.2, 'move', [[0.15, 2.0, 5.3], [-0.02, 1.8, 2.1]], [[0.0, 2.0, 4.95], [0, 1.8, 2.1]], 40],
  [35.75, 'move', [[-0.35, 2.05, 5.3], [0, 1.8, 2.1]], [[0.15, 1.95, 4.8], [0, 1.8, 2.1]], 40],
  [40.88, 'whip', [[0.5, 3.0, 5.6], [0.02, 3.1, 0.3]], [[0.2, 3.0, 5.2], [0.02, 3.1, 0.3]], 42],
  [42.12, 'whip', [[-1.3, 3.3, 6.6], [-0.75, 1.85, 2.0]], [[-0.8, 3.2, 6.2], [-0.72, 1.8, 2.1]], 42],
  [46.15, 'move', [[1.3, 3.2, 6.5], [0.62, 1.85, 2.0]], [[0.8, 3.0, 6.1], [0.65, 1.8, 2.1]], 42],
  [49.2, 'move', [[-1.2, 3.1, 6.4], [-0.72, 1.7, 2.6]], [[-0.8, 3.0, 6.2], [-0.7, 1.75, 2.5]], 42],
  [51.55, 'whip', [[0.3, 2.1, 5.2], [0, 1.8, 2.1]], [[0.1, 2.05, 4.9], [0, 1.8, 2.1]], 40],
  [52.55, 'whip', [[1.6, 2.6, 5.6], [0.85, 1.9, 2.3]], [[1.4, 2.5, 5.4], [0.85, 1.9, 2.3]], 42],
  [53.5, 'whip', [[-1.0, 3.0, 5.8], [-0.95, 1.6, 2.5]], [[-0.95, 2.9, 5.5], [-0.95, 1.6, 2.5]], 42],
  [54.42, 'whip', [[0.25, 2.05, 5.0], [0.05, 1.8, 2.1]], [[0.15, 2.0, 4.7], [0.05, 1.8, 2.1]], 40],
  [55.42, 'whip', [[1.0, 3.1, 9.0], [0.42, 2.6, 1.2]], [[0.6, 3.0, 8.5], [0.42, 2.6, 1.2]], 44],
  [56.95, 'whip', [[-1.1, 2.7, 5.4], [-1.0, 1.6, 2.6]], [[-1.0, 2.4, 4.7], [-1.0, 1.55, 2.6]], 40],
  [59.38, 'whip', [[-0.2, 2.2, 5.2], [-0.05, 1.8, 2.1]], [[-0.5, 2.3, 5.6], [-0.2, 1.75, 2.2]], 42],
  [61.25, 'move', [[-0.9, 2.7, 5.9], [-0.7, 1.75, 2.4]], [[-0.8, 2.6, 5.7], [-0.68, 1.75, 2.4]], 42],
  [64.05, 'whip', [[-0.1, 2.9, 5.6], [-0.32, 1.7, 2.5]], [[-0.25, 2.6, 5.1], [-0.34, 1.65, 2.5]], 42],
  [66.3, 'move', [[-0.4, 2.2, 4.75], [-0.36, 1.5, 2.7]], [[-0.3, 2.1, 4.55], [-0.36, 1.48, 2.7]], 40],
  [67.4, 'move', [[-0.2, 2.6, 5.2], [-0.3, 1.7, 2.3]], [[-0.05, 2.5, 5.1], [-0.28, 1.7, 2.3]], 42],
  [69.78, 'whip', [[-0.7, 2.5, 5.5], [-1.22, 1.75, 2.0]], [[-1.0, 2.35, 5.0], [-1.25, 1.75, 2.0]], 42],
  [73.3, 'whip', [[0.6, 3.0, 7.6], [0.25, 2.75, 1.9]], [[0.4, 3.0, 7.2], [0.25, 2.8, 1.9]], 44],
  [75.9, 'whip', [[-0.8, 3.0, 7.4], [0, 2.5, 1.0]], [[-0.2, 3.0, 6.6], [0, 2.55, 1.0]], 42],
  [77.62, 'whip', [[ROAD - 1.6, 2.4, 17.5], [ROAD, 5.0, -2]], [[ROAD - 0.6, 2.5, 16.2], [ROAD, 5.0, -2]], 46],
  [79.6, 'cut', [[0.1, 2.0, 4.9], [0.05, 1.8, 2.1]], [[0.12, 1.98, 4.6], [0.05, 1.8, 2.1]], 40],
  [80.14, 'cut', [[ROAD - 0.4, 2.5, 11.4], [ROAD, 4.7, -2]], [[ROAD, 4.2, 4.7], [ROAD, 4.75, -2]], 46],
  [82.38, 'cut', [[0.3, 2.9, 6.6], [0.1, 2.75, 0.8]], [[0.2, 2.9, 6.3], [0.1, 2.75, 0.8]], 42],
  [83.8, 'move', [[0.1, 3.0, 7.0], [0.02, 2.75, 0.8]], [[0.0, 3.0, 6.5], [0.02, 2.75, 0.8]], 42],
  [86.68, 'whip', [[2.0, 3.5, 9.0], [0.3, 2.3, 1.4]], [[-0.4, 3.3, 8.8], [0.15, 2.2, 1.4]], 44],
];
// pull back so whole parts fit the narrow 9:16 frame
const DOLLY = { 27.8: 1.3, 28.7: 1.42, 31.2: 1.5, 35.75: 1.5, 42.12: 1.12, 46.15: 1.2, 49.2: 1.12, 51.55: 1.45, 53.5: 1.3, 56.95: 1.4, 52.55: 1.15, 54.42: 1.45, 59.38: 1.4, 61.25: 1.2, 64.05: 1.15, 66.3: 1.2, 67.4: 1.25, 69.78: 1.15, 79.6: 1.42 };
for (const s of S) { const k = DOLLY[s[0]]; if (k) for (const q of [s[2], s[3]]) q[0] = q[0].map((v, i) => q[1][i] + (v - q[1][i]) * k); }
const AWAY = [[28.7, 40.88], [42.12, 55.42], [56.95, 73.3], [79.6, 80.14]]; // bench close-ups: Bittu steps out of frame
const pose = (i, t) => { const s = S[i], e = S[i + 1]?.[0] ?? DURATION, k = lerp(prog(t, s[0], e), smooth(prog(t, s[0], e)), 0.6); return { p: V(...s[2][0]).lerp(V(...s[3][0]), k), l: V(...s[2][1]).lerp(V(...s[3][1]), k), f: s[4] }; };
function camAt(t) {
  let i = S.length - 1; while (i > 0 && t < S[i][0]) i--; const c = pose(i, t), s = S[i]; let blur = 0, yaw = 0;
  if (s[1] === 'move') { const D = Math.min(0.8, ((S[i + 1]?.[0] ?? DURATION) - s[0]) * 0.6), k = smooth(prog(t, s[0], s[0] + D)); if (k < 1) { const q = pose(i - 1, t); c.p.lerpVectors(q.p, c.p, k); c.l.lerpVectors(q.l, c.l, k); c.f = lerp(q.f, c.f, k); } }
  const a = s[1] === 'whip' ? 1 - prog(t, s[0], s[0] + 0.2) : 0, n = S[i + 1], o = n && n[1] === 'whip' ? prog(t, n[0] - 0.13, n[0]) : 0, dir = i % 2 ? 1 : -1;
  if (a > 0) { yaw = -0.5 * a ** 2.2 * dir; blur = a ** 1.2 * 0.12; } if (o > 0) { yaw = 0.5 * o ** 2 * dir; blur = Math.max(blur, o ** 1.2 * 0.12); } c.yaw = yaw; c.blur = blur; return c;
}
const HITS = [[2.45, 0.05, 6], [5.06, 0.03, 9], [6.0, 0.03, 9], [14.95, 0.05, 9], [15.85, 0.04, 9], [16.75, 0.04, 9], [22.25, 0.06, 7], [24.45, 0.07, 7], [27.89, 0.06, 7], [34.95, 0.07, 8], [40.2, 0.12, 6], [42.6, 0.05, 9], [44.7, 0.04, 9], [54.9, 0.07, 8], [61.3, 0.1, 5], [62.75, 0.06, 6], [65.7, 0.05, 9], [75.1, 0.09, 6], [77.3, 0.05, 6], [79.78, 0.11, 6]];

// ---------------------------------------------------------------- tags: [t0,t1,text,point,dx,dy,color,size]
const C = { y: '#ffd84a', r: '#ff5b47', b: '#8fe3ff', g: '#7ee08a', w: '#fff6e0', o: '#ffb45e' };
const TAGS = [
  [4.72, 5.12, 'kitaab', bp(-0.1, 0.2, -0.1), -60, 420, C.w], [5.86, 6.08, 'pen', bp(1.0, 0.1, 0.05), -60, 330, C.w],
  [14.98, 16.2, '9V battery', bp(1.32, 0.9, -0.3), -60, -170, C.w], [15.9, 17.2, 'LED + 330 Ω', bp(1.3, 0.8, 0.6), -230, 280, C.y, 50], [16.8, 17.9, 'switch', bp(0, 0.25, 0.1), -130, -180, C.w],
  [21.75, 23.0, 'switch kahaan?', bp(0, 0.2, 0.1), -190, 420, C.b, 58],
  [30.41, 31.6, 'coil', rp(-0.26, 0.45, 0.2), -190, 330, C.o, 72], [33.0, 34.2, 'chumbak!', rp(-0.26, 0.76, 0.1), -110, 520, C.b, 72], [34.05, 35.7, 'patti', rp(0.12, 0.84, 0.15), 60, -260, C.y, 72], [37.8, 39.2, 'spring', rp(-0.7, 0.5, 0.05), 40, 420, C.y, 72],
  [42.75, 44.6, 'adapter', bp(-1.29, 0.8, -0.3), 40, -190, C.w], [44.8, 46.1, 'test switch', bp(-1.24, 0.2, 0.42), 90, 330, C.w], [47.85, 49.15, 'upar wala contact', rp(0.5, 1.17, 0.05), -40, -250, C.y, 52],
  [49.9, 51.5, 'bijli hai', bp(-0.71, 0.4, 1.0), 190, 300, C.g, 66], [51.95, 52.5, 'neeche', rp(0.4, 0.84, 0.1), 60, 420, C.b, 72], [52.95, 53.5, 'band', bp(1.3, 0.9, 0.6), -60, -260, C.w, 80], [54.95, 55.4, 'upar', rp(0.4, 1.1, 0.1), -60, -240, C.y, 80], [56.15, 56.9, 'chaalu!', bp(1.3, 1.0, 0.6), -110, 520, C.y, 84],
  [58.7, 59.35, 'chingaari!', bp(-1.24, 0.3, 0.42), 190, -270, C.r, 72], [61.3, 62.4, 'ulta jhatka!', rp(-0.4, 0.6, 0.2), 160, -330, C.r, 72],
  [65.75, 67.3, 'diode 1N4007', bp(-0.3, 0.2, 0.66), 120, 330, C.y, 58], [66.66, 67.38, 'silver patti = plus side', bp(-0.46, 0.2, 0.66), 60, -330, C.w, 46], [69.15, 69.75, 'thanda', bp(-0.37, 0.25, 0.66), 130, 330, C.b, 80],
  [72.45, 73.28, '9V DC = safe', bp(-1.29, 0.75, -0.2), 120, -200, C.g, 72], [73.8, 75.85, '230V = khatra', V(0.68, 2.85, 2.5), -260, 330, C.r, 66],
];

// ---------------------------------------------------------------- helpers
/** A hand carries `obj` in, lands it at `land`, then leaves. */
function place(hand, obj, t, land, rest, grip, { from = [2.2, 2.6, 2.4], rot = [0.5, -0.35, -0.5], lead = 0.5, leave = 0.45, gone = 1e9 } = {}) {
  if (t < land - lead || t >= gone) { obj.visible = false; return; } obj.visible = true; obj.scale.setScalar(gone < 1e9 ? Math.max(0.01, 1 - ease(t, gone - 0.14, gone)) : 1); obj.position.set(...rest); if (t > land + leave) return;
  const k = 1 - (1 - prog(t, land - lead, land)) ** 2.4, q = ease(t, land + 0.08, land + leave), off = V(...from).multiplyScalar(1 - k); off.y += Math.sin(k * 3.14) * 0.25; obj.position.add(off); const sq = win(t, land, land + 0.2, 0.08); obj.scale.set(1 + sq * 0.07, 1 - sq * 0.12, 1 + sq * 0.07);
  hand.visible = true; hand.scale.setScalar(0.85); hand.position.set(rest[0] + grip[0], rest[1] + grip[1], rest[2] + grip[2]).add(BOARD).add(off).add(V(...from).multiplyScalar(q * 1.25)); hand.rotation.set(...rot);
}
/** A finger presses at `pt` at each time in `hits`. */
function press(t, a, b, pt, hits, from = [1.8, 2.2, 2.6]) { if (t < a || t > b) return; const k = ease(t, a, a + 0.32) * (1 - ease(t, b - 0.3, b)); let up = 0.3; for (const h of hits) up = Math.min(up, 0.3 * Math.min(1, Math.abs(t - h) / 0.09)); w.point.visible = true; w.point.position.set(pt[0], pt[1] + up, pt[2]).add(BOARD).add(V(...from).multiplyScalar(1 - k)); w.point.rotation.set(0.55, -0.3, -0.6); w.point.scale.setScalar(t > 49 ? 0.6 : 0.8); }
const tmp = V(0, 0, 0);
function flow(pool, chain, t, t0, t1, { speed = 1.4, gap = 0.2, size = 0.045, loop = false } = {}) {
  if (t < t0 || t > t1) return; const segs = chain.map((c) => { const rv = Array.isArray(c) && c[0].userData; const o = rv ? c[0] : c; if (o.userData) return { cv: o.userData.curve, L: o.userData.len, r: rv }; const cv = c.length > 2 ? new THREE.CatmullRomCurve3(c.map((q) => V(...q)), false, 'centripetal') : new THREE.LineCurve3(V(...c[0]), V(...c[1])); return { cv, L: cv.getLength() }; });
  const T = segs.reduce((a, s) => a + s.L, 0), head = (t - t0) * speed, fade = Math.min(1, (t1 - t) / 0.12); for (let s = head % gap; s < Math.min(T, head); s += gap) { let d = s, i = 0; while (d > segs[i].L && i < segs.length - 1) d -= segs[i++].L; const u = clamp(d / segs[i].L); segs[i].cv.getPointAt(segs[i].r ? 1 - u : u, tmp); const e = loop ? 1 : Math.min(1, s / 0.1, (T - s) / 0.1); pool.put(tmp.clone().add(BOARD), size * Math.max(0.05, e) * fade); }
}
const R3 = (a) => a.map(([x, y, z]) => [x + RELAY[0], y + RELAY[1], z + RELAY[2]]);
const HELIX = R3(Array.from({ length: 57 }, (_, i) => { const a = Math.PI / 2 + (i / 56) * Math.PI * 2 * 7; return [-0.26 + Math.cos(a) * 0.235, 0.2 + (i / 56) * 0.4, Math.sin(a) * 0.235]; }));
const COILIN = [P.C1, [-0.45, 0.16, 0.25], HELIX[0]], COILOUT = [HELIX.at(-1), [-0.2, 0.4, 0.2], [-0.24, 0.12, 0.24], P.C2];
const coilPath = () => [COILIN, HELIX, COILOUT]; const contactPath = () => { const th = 0.222, q = (x, y) => [-0.585 + x * Math.cos(th) - y * Math.sin(th), 0.8 + x * Math.sin(th) + y * Math.cos(th), 0.17]; return [[P.COM, R3([[-0.3, 0.13, 0.19]])[0], R3([[-0.585, 0.16, 0.19]])[0]], [R3([[-0.585, 0.16, 0.19]])[0], R3([[-0.585, 0.8, 0.19]])[0]], R3([q(0, 0.05), q(0.99, 0.08)]), R3([[0.405, 1.14, 0.09], [0.6, 1.17, 0.09]]), R3([[0.6, 1.17, 0.09], [0.6, 0.15, 0.09]]), [R3([[0.6, 0.15, 0.09]])[0], P.NC]]; };
function poof(p, t, a, n = 14, r = 0.55, s = 0.2) { const u = t - a; if (u < 0 || u > 0.8) return; for (let i = 0; i < n; i++) { const A = hash(i + a) * 6.28, q = r * (0.4 + hash(i * 3 + a)) * (1 - Math.exp(-u * 7)); w.puffs.put(V(p.x + Math.cos(A) * q, p.y + Math.sin(A) * q * 0.7 + u * 0.35, p.z + 0.15 * Math.cos(i)), s * (0.5 + hash(i + 7)) * clamp(1 - u / 0.75)); } }
function spark(p, t, a, n = 22, r = 0.8, s = 0.075) { const u = t - a; if (u < 0 || u > 0.4) return; for (let i = 0; i < n; i++) { const A = (i / n) * 6.28 + hash(i + a), q = r * (0.35 + hash(i * 5 + a)) * (1 - Math.exp(-u * 11)); w.sparks.put(V(p.x + Math.cos(A) * q, p.y + Math.abs(Math.sin(A)) * q * 1.1 - u * u * 2.2, p.z + Math.sin(A * 2) * q * 0.4), s * (1 - u / 0.4) * (0.5 + hash(i))); } }

function bittu(t, M, L) {
  const u = w.bittu.userData, h = u.head, blink = (() => { const q = (t * 0.37 + 0.35) % 1; return q < 0.05 ? Math.sin((q / 0.05) * Math.PI) : 0; })(); let f = { smile: 0.35, look: [0.1, -0.5], lid: 0 }, arms = 'rest', rx = 0.1, ry = 0, rz = 0, y = 0;
  const at = (a) => t >= a;
  if (at(0)) { f = { smile: 0.15, look: [Math.sin(t * 3.2) * 0.45, -0.75], lid: 0.22, brow: -0.1 }; rx = 0.22; }
  if (at(2.45)) { f = { smile: -0.4, open: 0.55 * (1 - ease(t, 3.4, 3.8)), look: [0, 0.1], wide: 1.14, brow: 1, pupil: 0.72 }; rx = 0; y = 0.12 * win(t, 2.45, 2.9, 0.1); }
  if (at(3.7)) f = { smile: -0.5, look: [t < 4.15 ? -0.9 : 0.9, 0], wide: 1.1, brow: 0.8, pupil: 0.8 };
  if (at(4.6)) { f = { smile: -0.5, look: [t < 5.7 ? -0.4 : 0.8, -0.9], open: t % 1 < 0.5 ? 0.3 : 0.1, wide: 1.1, brow: 1, tilt: -0.4 }; rx = 0.2; }
  if (at(6.7)) { f = { smile: -0.3, look: [-0.7, 0.75], brow: 0.6, tilt: -0.5 }; rx = -0.05; rz = 0.08; ry = -0.1; }
  if (at(8.5)) { f = { smile: 0.3, teeth: 1, look: [t < 9.4 ? 0.8 : 0, 0.05], brow: 0.8, tilt: -0.7, sweat: ease(t, 8.6, 9.8) }; rz = -0.06; }
  if (at(10.35)) { f = { smile: 0.9, open: 0.35, look: [0, -0.2], brow: 0.7 }; rx = 0.02; } if (at(12.8)) f = { smile: 0.5, look: [0.7, -0.6], brow: 0.8, wide: 1.06 }; if (at(13.74)) { f = { smile: 1, open: 0.6, look: [0.75, -0.6], brow: 1, wide: 1.08 }; ry = 0.18; }
  if (at(14.5)) { f = { smile: 0.5, look: [t < 16.4 ? 0.8 : 0.1, -0.85], brow: 0.4 }; rx = 0.16; ry = t < 16.4 ? 0.15 : 0; }
  if (at(18.45)) { f = { smile: 1, open: 0.7, look: [0.75, -0.6], brow: 1, wide: 1.06 }; ry = 0.15; y = Math.abs(Math.sin((t - 18.45) * 9)) * 0.05 * (1 - prog(t, 18.45, 19.4)); }
  if (at(19.7)) { f = { smile: -0.5, look: [0, 0], brow: -0.3, tilt: -0.5, lid: 0.18 }; rz = 0.09; ry = 0; } if (at(20.72)) f = { smile: -0.6, look: [Math.sin(t * 6) * 0.9, -0.3], wide: 1.14, brow: 1, pupil: 0.75 }; if (at(22.25)) { f = { smile: -0.8, teeth: 1, look: [0.9, -0.7], wide: 1.0, lid: 0.35 * win(t, 22.25, 22.7), brow: 1, tilt: -0.8, sweat: 0.6 }; rz = -0.1; }
  if (at(23.1)) { f = { smile: 0.1, look: [0, -0.8], brow: 0.6, wide: 1.05 }; rx = 0.14; } if (at(24.45)) { f = { smile: 0.1, open: 0.35, look: [0, -0.85], brow: 1, wide: 1.1, pupil: 0.85 }; rx = 0.18; } if (at(26)) f = { smile: 0.6, look: [0, -0.85], brow: 0.5 };
  if (at(40.7)) { arms = 'think'; f = { smile: 0.25, look: [-0.6, 0.7], brow: 0.5, tilt: 0.3 }; rz = 0.12; rx = -0.03; } if (at(42.1)) { arms = 'rest'; f = { smile: 0.4, look: [t < 46.2 ? -0.7 : t < 49.2 ? 0.7 : -0.6, -0.85], brow: 0.4 }; rx = 0.18; ry = t < 46.2 ? -0.15 : t < 49.2 ? 0.15 : -0.12; }
  if (at(53.96)) { f = { smile: -0.2, look: [0.7, -0.6], wide: 1.1, brow: 0.8 }; } if (at(55.3)) { f = { smile: 1, open: 0.75, look: [0.75, -0.65], brow: 1, wide: 1.08 }; ry = 0.16; y = Math.abs(Math.sin((t - 55.4) * 8)) * 0.06; if (at(56.0)) arms = 'up'; }
  if (at(56.95)) { arms = 'rest'; f = { smile: -0.4, open: 0.3, look: [-0.7, -0.8], brow: 1, wide: 1.1 }; } if (at(64)) f = { smile: 0.4, look: [0, -0.9], brow: 0.3 }; if (at(73.3)) { f = { smile: -0.7, open: 0.6, look: [0, 0.35], wide: 1.16, brow: 1, tilt: -0.7, pupil: 0.65, sweat: 0.8 }; rx = -0.06; rz = Math.sin(t * 38) * 0.012; }
  if (at(75.9)) { f = { smile: 0.9, look: [0, 0.1], brow: -0.2, tilt: 0.7 }; rx = 0; rz = Math.sin(t * 5) * 0.05; } if (at(77.3)) f = { smile: 0.5, look: [0, 0.2], wide: 1.12, brow: 0.8 };
  if (at(82.3)) { arms = 'up'; f = { smile: 1, open: 0.95, look: [0, 0], brow: 1, lid: win(t, 82.4, 82.95, 0.08) }; y = Math.abs(Math.sin((t - 82.3) * 8.5)) * 0.1; rz = Math.sin((t - 82.3) * 8.5) * 0.06; } if (at(83.4)) { f = { smile: 0.7, open: 0.4 * (1 - ease(t, 83.5, 83.9)), look: [0, 0], brow: 0.5 }; rz = 0; }
  if (at(84.05)) { arms = 'rest'; f = { smile: lerp(0.4, -0.5, ease(t, 84.2, 84.8)), look: [0, -0.95], wide: 1.08, brow: 0.9, tilt: -0.3 }; rx = 0.16; } if (at(85.3)) { f = { smile: -0.8, look: [0, 0.05], lid: 0.42, brow: -0.2, tilt: -0.9, sweat: 0.7 }; rx = 0.02; rz = 0.1; }
  if (at(86.68)) { f = { smile: 0.9, look: [0.2, -0.2], brow: 0.5, open: t > 88.5 ? 0.35 : 0 }; rx = 0.04; rz = Math.sin(t * 3) * 0.04; }
  f.lid = Math.max(f.lid || 0, blink); f.dark = (1 - M) * (1 - L) * 0.42; u.pose(f); u.arms(arms); h.rotation.set(rx + Math.sin(t * 1.7) * 0.012, ry, rz + Math.sin(t * 1.3) * 0.012); h.position.y = y + Math.sin(t * 2.1) * 0.012; w.bittu.position.y = 2.92 + y * 0.5; w.bittu.scale.y = 1 + Math.sin(t * 2.1) * 0.004;
}

export function update(t) {
  const X = street(t), M = mains(t), L = LAMP.some(([a, b]) => t >= a && t < b) ? Math.min(1, ...LAMP.filter(([a, b]) => t >= a && t < b).map(([a]) => 0.35 + 0.65 * prog(t, a, a + 0.12))) : 0, dk = 1 - M, W_ = w.W, G = inn(t, GREEN) ? 1 : 0; w.pools.forEach((p) => { p.count = 0; });
  // -------- light
  const ci = (o, a, b, k) => o.color.set(a).lerp(new THREE.Color(b), k); const out_ = (t > 77.62 && t < 82.38 && X), sm = out_ ? 1 - ease(t, 78.1, 79.1) : 0;
  w.hemi.intensity = X ? 0.75 : lerp(1.45, 0.62 + 0.2 * L, dk); ci(w.hemi, '#fff3df', '#6f86ff', X ? 1 : dk * (1 - 0.45 * L)); w.hemi.groundColor.set('#c98f70').lerp(new THREE.Color('#3a3568'), X ? 1 : dk); w.sun.intensity = X ? 1.1 : lerp(2.55, 0.85, dk); ci(w.sun, '#ffeccb', '#8ea6ff', X ? 1 : dk);
  const cx = X ? ROAD : 0; w.sun.position.set(cx - 3.6, 9.5, 8.5); w.sun.target.position.set(cx, 1.8, 0.6); w.sun.target.updateMatrixWorld(); w.tubeMat.color.setRGB(...(M > 0.5 ? [2.6, 2.6, 2.4] : [0.25, 0.27, 0.4])); w.homes.forEach((m, i) => { m.emissive.set(i % 3 ? '#ffc05a' : '#000'); m.emissiveIntensity = 1.1 * M; });
  const lp = bp(1.3, 0.62, 0.6); w.lamp.position.copy(lp).add(V(0.05, 0.55, 0.25)); w.lamp.target.position.set(-0.35, 2.55, -1.2); w.lamp.target.updateMatrixWorld(); w.lamp.intensity = X ? 0 : L * lerp(3, 7.5, dk); w.lamp.castShadow = L > 0.01 && dk > 0.5; w.lampPt.position.copy(lp).add(V(-0.1, 0.35, 0.55)); w.lampPt.intensity = X ? 0 : L * lerp(0.4, 0.9, dk); w.greenPt.position.copy(bp(-0.71, 0.5, 1.15)); w.greenPt.intensity = G * 1.1;
  w.sky.position.set(cam.position.x, 0, 0); w.moon.position.set(X ? ROAD + 5.2 : 9.4, X ? 20 : 11.5, -46);
  w.led.userData.mat.color.set('#c99a1e').lerp(new THREE.Color('#ffd23a'), L); w.led.userData.mat.emissiveIntensity = L * 0.75; w.gled.userData.mat.emissiveIntensity = G * 0.55; w.halo.visible = L > 0 && !X; w.halo.material.opacity = L * lerp(0.3, 0.5, dk); w.ghalo.visible = G > 0; w.ghalo.material.opacity = 0.5 * G; w.halo.quaternion.copy(cam.quaternion); w.ghalo.quaternion.copy(cam.quaternion);
  // -------- street
  w.road.visible = X; w.room.visible = w.board.visible = !X; w.bittu.visible = !X && !inn(t, AWAY); const bo = (d) => (t < 80 ? (t < 78.1 + d * 0.95 ? 1 : 0) : 0); w.streetWins.forEach((q) => { q.m.emissiveIntensity = bo(q.d) * 1.25; }); const my = t < 80 ? bo(0.5) * 1.2 : ease(t, 81.22, 81.5); w.myWin.emissive.set(t < 80 ? '#ffe6b0' : '#ffb63a'); w.myWin.emissiveIntensity = my * (t < 80 ? 1 : 1.15); w.lampsM.forEach((m, i) => { m.emissiveIntensity = bo(0.95 + i * 0.04) * 2; }); w.streetPt.intensity = X ? bo(0.95) * 9 : 0; w.myPt.intensity = X && t > 80 ? my * 4 : 0; w.myHalo.visible = X && t > 80 && my > 0; w.myHalo.material.opacity = my * 0.4; w.sil.visible = X; w.silArms.rotation.z = 0; w.silArms.visible = t > 81.5; w.sil.position.y = w.myAt.y + 0.1 + (t > 81.5 ? Math.abs(Math.sin((t - 81.5) * 8.5)) * 0.09 : 0);
  for (const h of [w.pinch, w.point, w.pinch2]) h.visible = false; w.plug.visible = false; if (X) { camera(t, X); return; }
  // -------- stationery
  const bk = t < 5.06 || t > 84.02; w.book.visible = bk; const bd = t > 84 ? outBack(prog(t, 84.02, 84.3)) : 1; w.book.position.set(t > 84 ? -0.02 : -0.08, t > 84 ? 1.0 - (1 - bd) * 1.1 : 0, t > 84 ? 1.0 : -0.3); w.book.rotation.set(t > 84 ? 1.05 : 0, t > 84 ? 0 : 0.08, 0); w.book.scale.setScalar(t > 84 ? 0.9 : 1.15); if (t > 86.68) w.book.visible = false;
  w.pen.visible = t < 6.0; w.pen.position.set(1.0, 0.05, 0.05); w.pen.rotation.set(Math.PI / 2, 0, -0.5); w.pen.scale.setScalar(1.2); if (t < 2.3) { w.pen.position.set(0.25 + Math.sin(t * 9) * 0.03, 0.42, -0.62); w.pen.rotation.set(-0.45, 0, -0.3 + Math.sin(t * 9) * 0.05); }
  poof(bp(-0.08, 0.2, -0.2), t, 5.06, 18, 0.8, 0.24); poof(bp(1.0, 0.12, 0.1), t, 6.0, 12, 0.5, 0.17);
  const gf = t - 22.22; w.glass.visible = t < 23.1; w.glass.position.set(0.5, 0, 0.98); w.glass.rotation.set(0, 0, 0); w.glass.scale.setScalar(1.25); if (t < 10.35) w.glass.position.set(-1.35, 0, -0.35); if (gf > 0) { w.glass.position.set(0.5 + gf * 1.9, Math.max(gf < 0.42 ? 0.14 : -3, gf < 0.42 ? 0.14 : 0.14 - 9 * (gf - 0.42) ** 2), 0.98 + gf * 0.8); w.glass.rotation.set(0.2, gf * 6, -1.57 - gf * 9); }
  // -------- parts in story order
  const teaser = t > 12.1 && t < 14.5; place(w.pinch, w.battery, t, 14.93, [1.32, 0, -0.35], [0.05, 1.0, 0], { from: [1.4, 2.8, 2.4], lead: 0.4 });
  place(w.pinch2, w.led, t, 15.83, [1.3, 0, 0.6], [0, 0.95, 0], { from: [1.4, 2.6, 2.4] }); if (teaser) { w.led.visible = true; w.led.position.set(1.3 * 0.55, 0, 0.3); w.led.scale.setScalar(Math.max(0.01, outBack(prog(t, 12.1, 12.4)) * (1 - ease(t, 14.35, 14.5)))); } w.halo.position.x = teaser ? 0.72 : 1.3; if (teaser) { w.lamp.position.x -= 0.6; w.lampPt.position.x -= 0.6; }
  w.rEm.visible = t > 16.1; w.rEm.scale.setScalar(Math.max(0.01, outBack(prog(t, 16.1, 16.35)))); place(w.pinch, w.sw0, t, 16.72, [0, 0, 0.1], [0.05, 0.3, 0], { gone: 23.35, lead: 0.42 }); w.sw0.userData.set(inn(t, [[18.45, 19.62]]));
  // the watchman
  w.relay.visible = t > 23.9 && !(t > 40.88 && t < 42.12); const rk = prog(t, 23.95, 24.42); w.relay.position.set(RELAY[0], RELAY[1] + (1 - rk ** 1.8) * 4.2, RELAY[2]); const rs = win(t, 24.42, 24.72, 0.12); w.relay.scale.set(1 + rs * 0.12, 1 - rs * 0.16, 1 + rs * 0.12); if (t < 27.89) w.relay.rotation.y = Math.sin((t - 24.5) * 2.4) * 0.22 * ease(t, 24.8, 25.2) * (1 - ease(t, 27.4, 27.8)); else w.relay.rotation.y = 0;
  w.gEyes.forEach((p, i) => { p.position.x = (i ? 0.22 : -0.22) + Math.sin((t - 24.5) * 2.4) * 0.07; p.position.y = 0.84 + (t > 25.2 && t < 27 ? 0.02 : 0); }); const gq = prog(t, 27.85, 28.25); w.guard.visible = t < 27.88; w.caseLabel.visible = t >= 27.88; w.cap.visible = t < 28.5; w.cap.position.y = 1.19 + (t > 27.85 ? gq * 3.2 : Math.abs(Math.sin((t - 24.5) * 4.8)) * 0.03); w.cap.rotation.z = gq * 4; poof(rp(0, 0.7, 0.5), t, 27.86, 16, 0.85, 0.13); const off = ease(t, 28.95, 29.45); w.casing.visible = t < 29.45; w.casing.position.set(off * 1.8, off * 2.6, off * 0.3); w.casing.rotation.z = -off * 0.7; w.relayIn.visible = t > 28.85;
  const up = armUp(t); w.setArm(up); const sg = win(t, 37.7, 40.1); w.springMat.emissiveIntensity = sg * (0.5 + 0.3 * Math.sin(t * 16)); w.armMat.emissive.set('#ffb000'); w.armMat.emissiveIntensity = win(t, 33.95, 35.6) * 0.28; w.leafMat.emissiveIntensity = Math.max(win(t, 33.95, 35.6) * 0.4, L && t > 48 ? 0.35 : 0); w.ncMat.emissiveIntensity = Math.max(win(t, 47.6, 49.4) * 0.8, L && t > 48 ? 0.4 : 0, win(t, 40.2, 40.7) * 0.8);
  const en = (t > 31.55 && t < 36.15) || (G && t > 49) ? 1 : 0; w.coilMat.emissiveIntensity = en * (0.05 + 0.03 * Math.sin(t * 9)); const mg = Math.max(...MAG.map(([a, b]) => win(t, a, b, 0.2))); w.field.visible = mg > 0.02 && (t < 40 || (t > 51.4 && t < 52.8)); w.fieldMat.opacity = mg * (0.55 + 0.35 * Math.sin(t * 11)); w.field.scale.setScalar(0.96 + 0.05 * Math.sin(t * 11)); w.coreMat.emissiveIntensity = mg * 0.7;
  if (t > 40.18 && t < 40.6) spark(rp(0.4, 1.1, 0.2), t, 40.19, 12, 0.5, 0.05);
  place(w.pinch, w.adapter, t, 42.58, [-1.29, 0, -0.32], [0.05, 0.86, 0], { from: [-1.6, 2.6, 2.4], rot: [0.5, 0.35, 0.5], lead: 0.4 }); place(w.pinch, w.sw, t, 44.68, [-1.24, 0, 0.42], [0.05, 0.3, 0], { from: [0.8, 2.6, 2.6] }); w.adLed.emissiveIntensity = M > 0.5 ? 1.8 : 0;
  const swOn = GREEN.some(([a, b]) => t >= a - 0.02 && t < b) || (t >= 49.6 && t < 57.95) || t >= 64.1; w.sw.userData.set(swOn);
  w.rG.visible = t > 49.22; w.rG.scale.setScalar(Math.max(0.01, outBack(prog(t, 49.22, 49.42)))); w.gled.visible = t > 49.3; w.gled.scale.setScalar(Math.max(0.01, outBack(prog(t, 49.3, 49.5))));
  place(w.pinch, w.diode, t, 65.68, [-0.37, 0, 0.66], [0.05, 0.22, 0], { from: [1.6, 2.6, 2.4] }); w.bandMat.emissiveIntensity = win(t, 66.5, 67.4) * (0.6 + 0.4 * Math.sin(t * 18));
  // fingers
  press(t, 17.95, 18.8, [0.08, 0.27, 0.14], [18.45]); press(t, 19.3, 19.95, [-0.08, 0.27, 0.14], [19.62]); press(t, 49.25, 50.1, [-1.15, 0.27, 0.45], [49.62]); press(t, 53.5, 54.4, [-1.33, 0.27, 0.45], [53.97]); press(t, 57.35, 59.7, [-1.24, 0.27, 0.45], [57.95, 58.1, 58.25, 58.5, 58.7, 58.95, 59.3]);
  if (t > 21.25 && t < 23.1) { const k = ease(t, 21.3, 21.7), q = t < 22.2 ? 0 : ease(t, 22.12, 22.3); w.point.visible = true; w.point.scale.setScalar(0.85); w.point.position.copy(bp(-0.95 + 0.35 * Math.sin((t - 21.3) * 7) + 0.55 * ease(t, 21.7, 22.1) + 1.0 * q, 0.2 + Math.abs(Math.sin((t - 21.3) * 11)) * 0.16, 0.8)).add(V(-1.4, 1.6, 2.6).multiplyScalar(1 - k)); w.point.rotation.set(0.75, 0.2, 0.45); }
  // plug
  const pk = outBack(prog(t, 73.4, 73.95)) * (1 - ease(t, 75.72, 75.92)); if (t > 73.35 && t < 75.95) { w.plug.visible = true; w.plug.position.copy(rp(0.68 + Math.sin(t * 3) * 0.05, 1.6 + (1 - pk) * 4, 0.35)); w.plug.rotation.y = -0.25; w.plug.scale.setScalar(0.92); }
  // -------- wires
  const gr = (n, a, d = 0.45, z = 1e9) => W_[n].grow(ease(t, a, a + d) * (1 - ease(t, z, z + 0.2))); gr('t1', 17.3, 0.4, 23.15); gr('t2', 17.45, 0.4, 23.15); gr('t4', 17.6, 0.45, 23.15); if (t < 23.4) gr('b3', 16.3, 0.2); else gr('b3', 0, 0.1);
  gr('m1', 30.9, 0.35, 40.7); gr('m2', 31.0, 0.35, 40.7); gr('a1', 42.95, 0.5); gr('a2', 44.95, 0.4); gr('gc2', 43.2, 0.3); gr('gad', 43.4, 0.6); gr('b1', 46.45, 0.6); gr('b5', 46.95, 0.6); gr('b2', 48.0, 0.35); gr('b4', 48.2, 0.4); gr('g1', 49.35, 0.2); gr('g2', 49.4, 0.15); gr('g3', 49.42, 0.15); gr('d1', 65.75, 0.2); gr('d2', 65.8, 0.2);
  // -------- currents
  const { y, b, r } = w.dots, big = { speed: 2.4, gap: 0.19, size: 0.038 }, std = { speed: 1.1, gap: 0.2, size: 0.038 }, coil = coilPath(), con = contactPath(), RE = [[0.58, 0.13, 0.68], [1.06, 0.13, 0.68]], LE = [P.la, [1.19, 0.4, 0.6]];
  flow(y, [W_.t1, [P.t1, [0, 0.24, 0.1], P.t2], W_.t2, RE, W_.b3, LE, W_.t4], t, 17.6, 19.62, { ...big, speed: t < 18.45 ? 0.001 : 2.4 });
  flow(b, [W_.m1, ...coil, [W_.m2]], t, 31.25, 36.2, { speed: 2.6, gap: 0.17, size: 0.036 });
  const on = [[49.62, 53.96], [64.1, 77.3]].find(([a, z]) => t >= a && t < z); if (on) { flow(b, [W_.a1, [P.s1, P.s2], W_.a2, ...coil, W_.gc2, W_.gad], t, on[0] - 4, on[1], { speed: 1.9, gap: 0.2, size: 0.036 }); flow(b, [W_.g1, [P.ra, P.rb], W_.g2, [P.ga, [-0.76, 0.25, 1.0]]], t, on[0] - 1.5, on[1], std); }
  for (const [a, z] of [[48.65, 49.62], [54.92, 56.9], [79.75, 91.7]]) flow(y, [W_.b1, ...con, W_.b2, RE, W_.b3, LE, W_.b4, [W_.b5]], t < a ? -1 : t, a - 3, z, big);
  // the kick: the coil keeps pushing C1 -> C2, so its current has to jump the open switch
  for (const a of [57.95, 58.25, 58.7, 59.3]) spark(bp(-1.24, 0.25, 0.42), t, a, 26, 0.9, 0.085); if (t > 59.45 && t < 64) { flow(b, [HELIX], t, 58, 61.0, { speed: 2.4 * (1 - 0.5 * prog(t, 59.8, 61)), gap: 0.17, size: 0.036 }); flow(r, [[HELIX].map((h) => h)[0], COILOUT, W_.gc2, W_.gad], t, 60.95, 63.9, { speed: 7, gap: 0.16, size: 0.05 }); flow(r, [[W_.a2].map((q) => q)[0]], t, 60.95, 63.9, { speed: 6, gap: 0.16, size: 0.05 }); for (const a of [61.3, 61.75, 62.2, 62.72, 63.2]) spark(bp(-1.24, 0.25, 0.42), t, a, 28, 1.1, 0.1); }
  if (t > 67.45 && t < 69.78) { const c = 1 - prog(t, 67.6, 69.6), pool = c > 0.55 ? r : c > 0.25 ? y : b; flow(pool, [...coil, [W_.d2], [[-0.12, 0.13, 0.76], [-0.62, 0.13, 0.76]], W_.d1], t, 65, 69.78, { speed: 0.6 + 4 * c, gap: 0.17, size: 0.03 + 0.02 * c, loop: true }); }
  bittu(t, M, L); camera(t, X);
}
function camera(t, X) {
  const c = camAt(t); let sx = 0, sy = 0; for (const [a, s, d] of HITS) if (t >= a && t < a + 1.2) { const k = s * Math.exp(-(t - a) * d); sx += Math.sin(t * 71) * k; sy += Math.cos(t * 83) * k; }
  cam.fov = c.f; cam.position.copy(c.p).add(V(Math.sin(t * 0.9) * 0.025 + sx, Math.sin(t * 1.3 + 1) * 0.02 + sy, 0)); cam.lookAt(c.l.add(V(sx * 0.4, sy * 0.4, 0))); cam.rotateY(c.yaw); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const M = mains(t), u = post.u; u.blur.value.set(c.blur, 0); u.night.value = X ? 0.75 : (1 - M) * 0.75; u.focus.value = Math.max(2, c.p.distanceTo(c.l)); u.dof.value = X ? 0 : 0.9 * (1 - ease(c.p.distanceTo(c.l), 3.6, 5.6)) + 0.12; const n = X ? 1 : 1 - M; u.rim.value.setRGB(lerp(0.3, 0.1, n), lerp(0.26, 0.16, n), lerp(0.2, 0.42, n)); u.glow.value = lerp(0.5, 0.55, n); u.seed.value = (t * 7) % 1; u.flash.value = Math.max(0, ...[[40.19, 0.3], [61.3, 0.45], [62.72, 0.35], [79.76, 0.25]].map(([a, k]) => (t >= a && t < a + 0.16 ? k * (1 - (t - a) / 0.16) : 0)));
}

// ---------------------------------------------------------------- 2D overlay
function drawTag([t0, t1, text, pt, dx, dy, col, size = 54], t) {
  if (t < t0 || t > t1) return; const k = outBack(prog(t, t0, t0 + 0.22)) * (1 - ease(t, t1 - 0.12, t1)); if (k <= 0.02) return; const v = pt.clone().project(cam); if (v.z > 1) return; const ax = (v.x * 0.5 + 0.5) * W, ay = (-v.y * 0.5 + 0.5) * H; g2.font = `800 ${size}px Poppins`; const tw = g2.measureText(text).width + size * 0.9, th = size * 1.5, x = clamp(ax + dx, tw / 2 + 40, W - tw / 2 - 40), y = clamp(ay + dy, 540, H - 360);
  g2.save(); g2.lineCap = 'round'; g2.globalAlpha = Math.min(1, k); if (Math.hypot(x - ax, y - ay) > th * 0.7) { for (const [c, lw] of [[INK, 13], [col, 6]]) { g2.strokeStyle = c; g2.lineWidth = lw; g2.beginPath(); g2.moveTo(ax, ay); g2.lineTo(lerp(ax, x, k), lerp(ay, y, k)); g2.stroke(); } g2.fillStyle = col; g2.strokeStyle = INK; g2.lineWidth = 5; g2.beginPath(); g2.arc(ax, ay, 12, 0, 7); g2.fill(); g2.stroke(); }
  g2.translate(x, y); g2.rotate(-0.025); g2.scale(k, k); g2.fillStyle = 'rgba(30,14,10,.4)'; g2.beginPath(); g2.roundRect(-tw / 2 + 7, -th / 2 + 10, tw, th, 22); g2.fill(); g2.fillStyle = col; g2.strokeStyle = INK; g2.lineWidth = 7; g2.beginPath(); g2.roundRect(-tw / 2, -th / 2, tw, th, 22); g2.fill(); g2.stroke(); g2.fillStyle = '#2a1710'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(text, 0, size * 0.06); g2.restore();
}
function captions(t) {
  const i = CARDS.findIndex((c, i) => t >= c[0].s - 0.05 && t < Math.min(c.at(-1).e + 0.3, (CARDS[i + 1]?.[0].s ?? 1e9) - 0.05)); if (i < 0) return; const c = CARDS[i], size = 88; g2.font = `800 ${size}px Poppins`; g2.textBaseline = 'alphabetic'; g2.textAlign = 'left'; const sp = 28, lines = [[]]; let x = 0;
  for (const q of c) { const m = g2.measureText(q.w).width; if (x + m > 940 && lines.at(-1).length) { lines.push([]); x = 0; } lines.at(-1).push({ ...q, m }); x += m + sp; } const pop = outBack(prog(t, c[0].s - 0.05, c[0].s + 0.12)); g2.save(); g2.translate(W / 2, 330); g2.scale(0.86 + 0.14 * pop, 0.86 + 0.14 * pop);
  lines.forEach((ln, li) => { let px = -(ln.reduce((a, q) => a + q.m + sp, 0) - sp) / 2; const py = li * 106; for (const q of ln) { const on = t >= q.s - 0.04, act = on && t < q.e + 0.04, s = act ? 1 + 0.09 * outBack(prog(t, q.s - 0.04, q.s + 0.1)) : 1; g2.save(); g2.translate(px + q.m / 2, py); g2.scale(s, s); g2.globalAlpha = on ? 1 : 0.45; g2.lineJoin = 'round'; g2.strokeStyle = 'rgba(30,14,10,.94)'; g2.lineWidth = 19; g2.strokeText(q.w, -q.m / 2, 5); g2.fillStyle = q.k ? '#ffd93b' : '#ffffff'; g2.fillText(q.w, -q.m / 2, 0); g2.restore(); px += q.m + sp; } }); g2.restore();
}
function panel(x, y, bw, bh, k, rot = -0.02, fill = '#fff8e6') { g2.save(); g2.translate(x, y); g2.rotate(rot); g2.scale(k, k); g2.fillStyle = 'rgba(30,14,10,.4)'; g2.beginPath(); g2.roundRect(-bw / 2 + 9, -bh / 2 + 13, bw, bh, 30); g2.fill(); g2.fillStyle = fill; g2.strokeStyle = INK; g2.lineWidth = 9; g2.beginPath(); g2.roundRect(-bw / 2, -bh / 2, bw, bh, 30); g2.fill(); g2.stroke(); }
function syllabus(t) { // half of it was never there
  const k = outBack(prog(t, 6.95, 7.25)) * (1 - ease(t, 10.1, 10.3)); if (k <= 0) return; panel(W / 2, 1440, 780, 420, k); g2.fillStyle = '#2a1710'; g2.textAlign = 'left'; g2.textBaseline = 'middle'; g2.font = '800 58px Poppins'; g2.fillText('Syllabus', -335, -145); const N = ['Bijli', 'Chumbak', 'Prakash', 'Dhvani'], f = ease(t, 7.7, 8.5); g2.font = '700 46px Poppins'; N.forEach((s, i) => { const x = -335 + (i % 2) * 335, y = -40 + Math.floor(i / 2) * 105, gone = i % 2 === 1; g2.globalAlpha = gone ? 1 - f : 1; g2.fillStyle = '#3f9b5a'; g2.beginPath(); g2.roundRect(x, y - 25, 50, 50, 10); g2.fill(); g2.strokeStyle = '#fff'; g2.lineWidth = 8; g2.beginPath(); g2.moveTo(x + 11, y); g2.lineTo(x + 22, y + 12); g2.lineTo(x + 40, y - 12); g2.stroke(); g2.fillStyle = '#2a1710'; g2.fillText(s, x + 68, y + 3); if (gone && f > 0.05) { g2.globalAlpha = f; g2.fillStyle = '#d63a2e'; g2.font = '800 84px Poppins'; g2.fillText('?', x + 80, y + 4); g2.font = '700 46px Poppins'; } }); g2.restore(); }
function meter(t) { // voltage trace: calm 9 V, then the spike leaves the paper
  const k = outBack(prog(t, 62.45, 62.7)) * (1 - ease(t, 63.92, 64.05)); if (k <= 0) return; panel(W / 2, 1470, 800, 430, k, -0.015, '#15233f'); g2.strokeStyle = 'rgba(255,255,255,.13)'; g2.lineWidth = 3; for (let i = 1; i < 8; i++) { g2.beginPath(); g2.moveTo(-400 + i * 100, -205); g2.lineTo(-400 + i * 100, 205); g2.stroke(); } for (let i = 1; i < 4; i++) { g2.beginPath(); g2.moveTo(-395, -215 + i * 107); g2.lineTo(395, -215 + i * 107); g2.stroke(); } const f = ease(t, 62.6, 63.0), s = ease(t, 62.95, 63.15); g2.lineJoin = g2.lineCap = 'round'; for (const [c, lw] of [['rgba(255,80,60,.35)', 30], ['#ff5b47', 13]]) { g2.strokeStyle = c; g2.lineWidth = lw; g2.beginPath(); g2.moveTo(-360, 120); g2.lineTo(-360 + 380 * f, 120); if (s > 0) { g2.lineTo(60, 120 - 560 * s); if (s >= 1) { g2.lineTo(105, 120 - 80); g2.quadraticCurveTo(150, 120, 340, 120); } } g2.stroke(); } g2.fillStyle = '#8fe3ff'; g2.font = '800 58px Poppins'; g2.textAlign = 'left'; g2.textBaseline = 'alphabetic'; g2.fillText('9V', -350, 85); if (s > 0.6) { g2.fillStyle = '#ffd93b'; g2.font = '800 66px Poppins'; g2.font = '800 56px Poppins'; g2.fillText('kai guna', 112, -60); g2.fillText('zyaada!', 112, 6); } g2.restore(); }
function tak(t) { for (const a of [40.2, 79.77]) { if (t < a || t > a + (a < 50 ? 0.55 : 0.36)) continue; const k = outBack(prog(t, a, a + 0.14)); g2.save(); g2.translate(W * 0.66, 1330); g2.rotate(-0.12); g2.scale(k, k); for (const [r, c] of [[1.09, INK], [1, '#ffd93b']]) { g2.fillStyle = c; g2.beginPath(); for (let i = 0; i < 26; i++) { const q = (i / 26) * 6.283, R = (i % 2 ? 165 : 250) * r; g2.lineTo(Math.cos(q) * R * 1.12, Math.sin(q) * R * 0.78); } g2.closePath(); g2.fill(); } g2.font = '800 142px Poppins'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineJoin = 'round'; g2.strokeStyle = INK; g2.lineWidth = 24; g2.strokeText('TAK!', 0, 8); g2.fillStyle = '#ff4a2e'; g2.fillText('TAK!', 0, 8); g2.restore(); } }
function stamp(t) { if (t < 75.05 || t > 75.76) return; const k = 1 + 1.2 * (1 - ease(t, 75.05, 75.2)); g2.save(); const v = V(0.68, 3.1, 2.45).project(cam); g2.translate((v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H); g2.scale(k * 0.85, k * 0.85); g2.rotate(-0.06); g2.lineCap = 'round'; for (const [c, lw] of [[INK, 74], ['#ff3b2a', 50]]) { g2.strokeStyle = c; g2.lineWidth = lw; g2.beginPath(); g2.moveTo(-230, -230); g2.lineTo(230, 230); g2.moveTo(230, -230); g2.lineTo(-230, 230); g2.stroke(); } g2.restore(); }
function endCard(t) { const k = outBack(prog(t, 88.6, 88.95)); if (k <= 0) return; panel(W / 2, 1500, 850, 240, k, -0.012); g2.save(); g2.beginPath(); g2.roundRect(-395, -88, 176, 176, 38); g2.clip(); g2.drawImage(icon, -395, -88, 176, 176); g2.restore(); g2.fillStyle = '#2a1710'; g2.textAlign = 'left'; g2.textBaseline = 'alphabetic'; g2.font = '800 90px Poppins'; g2.fillText('ElectroLab', -186, 8); g2.font = '700 43px Poppins'; g2.fillStyle = '#c2461f'; g2.fillText('Khud banao, khud seekho', -182, 68); g2.restore(); }
export function frame(t) { update(t); post.render(scene, cam); g2.globalAlpha = 1; g2.drawImage(glc, 0, 0); if (camAt(t).blur < 0.02) TAGS.forEach((q) => drawTag(q, t)); syllabus(t); meter(t); tak(t); stamp(t); endCard(t); captions(t); }
window.boot = async () => { await Promise.all(['700', '800'].map((x) => document.fonts.load(`${x} 40px Poppins`))); icon = new Image(); icon.src = 'app-icon.png'; await icon.decode(); w = buildWorld(scene); post = makePost(renderer, W, H); update(8); return DURATION; };
window.shot = (t, q = 0.95) => { frame(t); return out.toDataURL('image/jpeg', q); };
