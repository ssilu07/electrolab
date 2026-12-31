// Timeline: everything is a pure function of t (seconds), cued from the narration's word timings (see voice.py).
import * as THREE from 'three';
import { V, lerp, clamp, prog, ease, smooth, outBack, hash, INK } from '../../water-tank-alarm/src/kit.js';
import { makePost } from '../../emergency-light/src/post.js';
import { buildWorld, BOARD, P, TR, LEDP, FIN } from './world.js';
import CARDS from './captions.json';
const W = 1080, H = 1920; export const DURATION = 100.8;
const out = document.getElementById('out'); out.width = W; out.height = H; const g2 = out.getContext('2d');
const glc = document.createElement('canvas'), renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: false, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, W / H, 0.1, 140); let w, post, icon;
const bp = (x, y, z) => V(x, y, z).add(BOARD);
const win = (t, a, b, f = 0.15) => Math.min(ease(t, a, a + f), 1 - ease(t, b - f, b)), inn = (t, L) => L.some(([a, b]) => t >= a && t < b);

// ---------------------------------------------------------------- story state
const DARK = [[0, 10.95], [74.75, 200]], mains = (t) => (inn(t, DARK) ? 0 : 1);
const HOLD = 85.55;                                                          // the two hands meet
const LAMP = [[3.62, 7.12], [HOLD + 0.05, 200]];                              // the finished lamp glows
const LED = [[46.45, 47.6], [57.0, 57.55], [57.85, 59.0], [67.75, 68.42], [70.15, 70.95]]; // the bare LED glows
const T1 = [10.95, 63.0], MOD = [63.0, 74.75], isLamp = (t) => t < 10.95 || t >= 74.75, fade = (t, L, d = 0.12) => { const q = L.find(([a, b]) => t >= a && t < b); return q ? 0.3 + 0.7 * prog(t, q[0], q[0] + d) : 0; };

// ---------------------------------------------------------------- camera: [start, mode, from(pos,look), to(pos,look), fov]
const S = [
  [0.0, 'cut', [[0.9, 3.0, 6.6], [0, 1.85, 2.5]], [[0.15, 2.8, 5.7], [0, 1.8, 2.5]], 42],
  [4.75, 'whip', [[0.7, 3.2, 9.2], [0.05, 2.6, 0.8]], [[0.1, 3.1, 8.6], [0.05, 2.6, 0.8]], 44],
  [7.12, 'cut', [[0.55, 3.2, 6.2], [0.5, 3.05, 0.2]], [[0.75, 3.2, 5.7], [0.6, 3.1, 0.2]], 44],
  [9.36, 'whip', [[0.3, 3.2, 6.8], [0.0, 3.05, -0.4]], [[0.0, 3.2, 6.4], [-0.1, 3.05, -0.4]], 44],
  [10.95, 'whip', [[0.8, 3.4, 8.8], [0, 2.5, 1.2]], [[0.3, 3.4, 8.3], [0, 2.45, 1.3]], 42],
  [15.0, 'move', [[-0.2, 3.6, 8.9], [0, 2.25, 1.7]], [[0.0, 3.5, 8.6], [0, 2.25, 1.7]], 42],
  [17.25, 'whip', [[1.5, 2.6, 5.9], [1.0, 1.9, 1.9]], [[1.4, 2.5, 5.5], [1.0, 1.9, 1.9]], 42],
  [18.75, 'whip', [[-1.3, 2.9, 5.6], [-0.7, 1.45, 2.9]], [[-0.9, 2.6, 5.2], [-0.72, 1.4, 2.95]], 42],
  [22.35, 'whip', [[1.3, 2.4, 5.0], [1.15, 1.7, 2.0]], [[1.2, 2.3, 4.7], [1.18, 1.7, 2.0]], 42],
  [24.2, 'whip', [[1.2, 2.7, 6.2], [0.5, 1.7, 2.4]], [[0.8, 2.4, 5.4], [0.5, 1.6, 2.4]], 42],
  [27.0, 'move', [[0.7, 2.4, 5.5], [0.45, 1.55, 2.45]], [[0.5, 2.4, 5.3], [0.45, 1.55, 2.45]], 42],
  [30.85, 'whip', [[0.0, 2.3, 6.4], [0.62, 1.75, 2.4]], [[0.4, 2.2, 5.9], [0.7, 1.75, 2.4]], 42],
  [34.0, 'whip', [[0.7, 4.3, 7.7], [0, 1.65, 2.2]], [[0.2, 4.2, 7.5], [0, 1.65, 2.2]], 42],
  [35.6, 'move', [[-1.3, 3.5, 6.6], [-0.85, 1.55, 2.3]], [[-1.0, 3.5, 6.4], [-0.85, 1.55, 2.3]], 42],
  [37.6, 'move', [[-0.2, 3.5, 6.0], [0.0, 1.45, 2.55]], [[0.1, 3.4, 5.8], [0.05, 1.45, 2.55]], 42],
  [39.85, 'move', [[0.9, 3.7, 6.5], [0.55, 1.6, 2.1]], [[1.0, 3.6, 6.3], [0.65, 1.6, 2.1]], 42],
  [42.6, 'move', [[-0.5, 3.8, 6.7], [-0.4, 1.6, 2.2]], [[-0.4, 3.8, 6.6], [-0.45, 1.6, 2.2]], 42],
  [45.2, 'move', [[0.1, 3.7, 8.8], [0, 2.3, 1.7]], [[0.0, 3.6, 8.4], [0, 2.3, 1.7]], 42],
  [47.58, 'whip', [[0.6, 3.4, 9.2], [0.1, 2.45, 1.4]], [[0.2, 3.2, 8.7], [0.05, 2.4, 1.5]], 44],
  [49.45, 'whip', [[-1.0, 3.2, 6.0], [-0.55, 1.45, 2.7]], [[-0.7, 3.0, 5.7], [-0.45, 1.45, 2.7]], 42],
  [51.6, 'move', [[0.7, 2.5, 5.6], [0.45, 1.6, 2.4]], [[0.6, 2.4, 5.1], [0.48, 1.6, 2.4]], 42],
  [53.62, 'whip', [[0.3, 3.2, 6.1], [0.15, 1.5, 2.55]], [[0.1, 3.0, 5.7], [0.1, 1.45, 2.6]], 42],
  [56.5, 'move', [[-0.2, 3.6, 9.0], [0, 2.3, 1.7]], [[0.0, 3.5, 8.7], [0, 2.3, 1.7]], 42],
  [58.93, 'whip', [[-0.9, 2.6, 5.4], [-1.15, 1.7, 2.0]], [[-1.1, 2.5, 5.1], [-1.15, 1.7, 2.0]], 42],
  [61.17, 'whip', [[0.4, 3.0, 7.6], [0.1, 2.7, 1.6]], [[0.2, 3.0, 7.2], [0.1, 2.75, 1.6]], 44],
  [62.95, 'whip', [[0.5, 3.7, 9.8], [0, 2.35, 1.7]], [[0.1, 3.5, 9.2], [0, 2.35, 1.7]], 42],
  [65.35, 'move', [[-0.4, 3.5, 9.6], [0, 2.3, 1.7]], [[0.1, 3.4, 9.3], [0, 2.3, 1.7]], 42],
  [68.42, 'whip', [[0.4, 3.4, 9.6], [0, 2.35, 1.7]], [[-0.1, 3.4, 9.3], [0, 2.35, 1.7]], 42],
  [70.95, 'whip', [[-0.4, 3.5, 9.6], [0, 2.3, 1.7]], [[0.2, 3.4, 9.3], [0, 2.3, 1.7]], 42],
  [74.75, 'cut', [[0.0, 3.5, 9.6], [0, 2.55, 0.9]], [[0.0, 3.3, 9.1], [0, 2.5, 0.9]], 44],
  [80.9, 'move', [[0.0, 3.2, 8.6], [0, 2.5, 0.9]], [[0.0, 3.1, 8.2], [0, 2.5, 0.9]], 44],
  [81.85, 'move', [[0.0, 2.9, 5.9], [0, 2.4, 1.2]], [[0.0, 2.8, 5.1], [0, 2.38, 1.2]], 42],
  [86.0, 'move', [[0.0, 3.0, 8.4], [0, 2.55, 0.9]], [[0.0, 3.1, 8.9], [0, 2.5, 0.9]], 44],
  [91.4, 'move', [[-0.2, 3.1, 7.9], [0, 2.75, 0.6]], [[0.0, 3.1, 7.1], [0, 2.8, 0.6]], 44],
  [95.55, 'move', [[0.5, 3.3, 9.4], [0, 2.4, 1.0]], [[-0.3, 3.2, 9.0], [0, 2.35, 1.0]], 44],
];
const pose = (i, t) => { const s = S[i], e = S[i + 1]?.[0] ?? DURATION, k = lerp(prog(t, s[0], e), smooth(prog(t, s[0], e)), 0.6); return { p: V(...s[2][0]).lerp(V(...s[3][0]), k), l: V(...s[2][1]).lerp(V(...s[3][1]), k), f: s[4] }; };
function camAt(t) {
  let i = S.length - 1; while (i > 0 && t < S[i][0]) i--; const c = pose(i, t), s = S[i]; let blur = 0, yaw = 0;
  if (s[1] === 'move') { const D = Math.min(0.9, ((S[i + 1]?.[0] ?? DURATION) - s[0]) * 0.6), k = smooth(prog(t, s[0], s[0] + D)); if (k < 1) { const q = pose(i - 1, t); c.p.lerpVectors(q.p, c.p, k); c.l.lerpVectors(q.l, c.l, k); c.f = lerp(q.f, c.f, k); } }
  const a = s[1] === 'whip' ? 1 - prog(t, s[0], s[0] + 0.2) : 0, n = S[i + 1], o = n && n[1] === 'whip' ? prog(t, n[0] - 0.13, n[0]) : 0, dir = i % 2 ? 1 : -1;
  if (a > 0) { yaw = -0.5 * a ** 2.2 * dir; blur = a ** 1.2 * 0.12; } if (o > 0) { yaw = 0.5 * o ** 2 * dir; blur = Math.max(blur, o ** 1.2 * 0.12); } c.yaw = yaw; c.blur = blur; return c;
}
const HITS = [[3.62, 0.04, 8], [12.55, 0.05, 9], [13.5, 0.04, 9], [14.65, 0.03, 9], [14.95, 0.03, 9], [24.95, 0.09, 7], [32.98, 0.13, 5], [46.45, 0.05, 8], [49.3, 0.06, 7], [52.88, 0.13, 6], [55.85, 0.05, 9], [62.3, 0.09, 6], [63.2, 0.05, 8], [73.75, 0.07, 6]];

// ---------------------------------------------------------------- tags: [t0,t1,text,point,dx,dy,color,size]
const C = { y: '#ffd84a', r: '#ff5b47', b: '#8fe3ff', g: '#7ee08a', w: '#fff6e0', o: '#ffb45e' };
const legP = (i) => bp(TR[0] + [-0.18, 0, 0.18][i], 0.2, TR[2] + 0.03);
const TAGS = [
  [0.95, 2.5, 'switch kahaan hai?', bp(0, 0.2, 0.9), 0, 330, C.b, 60], [5.1, 7.0, 'Bittu', V(-0.85, 3.85, 0.4), -90, -120, C.w, 54], [5.8, 7.0, 'Dadi', V(0.85, 3.85, 0.4), 90, -120, C.y, 54],
  [8.45, 9.25, 'chashma!', V(0.88, 3.72, 0.55), -230, -110, C.y, 68], [9.85, 10.8, 'switch yahan hai', V(-0.95, 3.0, -2.0), 120, 420, C.b, 58],
  [12.6, 14.2, '9V battery', bp(-1.2, 0.8, -0.2), -20, -200, C.w], [13.55, 15.1, 'LED', bp(LEDP[0], 0.8, 0), 0, -210, C.y], [14.95, 16.1, '2 sikke', bp(-0.76, 0.06, 0.8), 120, 230, C.w, 60],
  [20.2, 22.2, 'bas 0.05 mA', bp(...FIN), 330, 260, C.b, 64], [25.0, 25.95, 'transistor', bp(0.5, 0.8, 0.3), -60, -230, C.y, 76], [26.1, 28.2, 'beech wali = Base', legP(1), -150, 400, C.y, 58],
  [35.95, 37.4, 'battery ka +', bp(-1.36, 1.0, -0.35), 150, -190, C.r, 54], [38.75, 39.8, 'beech wali taang', legP(1), -120, -520, C.b, 54], [40.05, 41.2, '330 Ω (LED ke liye)', bp(0.34, 0.2, -0.5), -80, -300, C.o, 48], [41.4, 42.5, 'Collector', legP(2), 130, 420, C.y, 54], [43.0, 43.9, 'Emitter', legP(0), 180, 360, C.w, 54], [44.35, 45.3, 'battery ka −', bp(-1.04, 1.0, -0.35), 230, -200, C.w, 54],
  [51.0, 52.6, 'bina rok-tok current!', legP(1), -130, 470, C.r, 56], [55.0, 56.5, '10 kΩ', bp(0.03, 0.2, 0.8), -40, 330, C.o, 84], [58.15, 58.92, 'safe!', bp(-0.76, 0.1, 0.8), 160, 340, C.g, 88], [59.95, 61.1, '9V = safe', bp(-1.2, 0.8, -0.1), 130, -230, C.g, 76], [61.55, 62.9, '230V = khatra', V(0.6, 2.75, 2.5), -200, 420, C.r, 64],
  [64.4, 65.3, 'wahi circuit!', bp(0, 0.4, 0.2), 0, 420, C.y, 70], [65.8, 66.95, 'gamle ki mitti', bp(-1.08, 0.5, 0.35), 160, 400, C.w, 54], [67.8, 68.4, 'mitti geeli hai', bp(LEDP[0], 0.95, 0), -60, -130, C.g, 60], [68.75, 69.9, 'taar yahan', bp(-0.98, 0.75, 0.3), 230, -190, C.w, 54], [70.2, 70.92, 'tanki full!', bp(LEDP[0], 0.95, 0), -60, -130, C.g, 66], [71.95, 73.3, 'buzzer', bp(1.12, 0.5, 0.2), -60, -260, C.y, 66],
  [78.05, 78.95, 'sikka 1', bp(1.28, 0.1, -0.6), -90, 330, C.w, 54], [79.5, 80.3, 'sikka 2', bp(-1.28, 0.1, -0.6), 90, 330, C.w, 54], [80.75, 81.6, 'band', bp(0, 0.8, 0.5), 0, 420, C.b, 72],
];
const STEPS = [[34.81, 37.2, '1'], [37.31, 39.7, '2'], [39.78, 42.1, '3'], [42.24, 45.1, '4']];

// ---------------------------------------------------------------- helpers
/** A hand carries `obj` in, lands it at `land`, then leaves. */
function place(hand, obj, t, land, rest, grip, { from = [2.2, 2.6, 2.4], rot = [0.5, -0.35, -0.5], lead = 0.45, leave = 0.4, gone = 1e9, k: big = 1 } = {}) {
  if (t < land - lead || t >= gone) { obj.visible = false; return; } obj.visible = true; obj.scale.setScalar(big); obj.position.set(...rest); if (t > land + leave) return;
  const k = 1 - (1 - prog(t, land - lead, land)) ** 2.4, q = ease(t, land + 0.08, land + leave), off = V(...from).multiplyScalar(1 - k); off.y += Math.sin(k * 3.14) * 0.25; obj.position.add(off); const sq = win(t, land, land + 0.2, 0.08); obj.scale.set(big * (1 + sq * 0.07), big * (1 - sq * 0.12), big * (1 + sq * 0.07));
  if (!hand) return; hand.visible = true; hand.scale.setScalar(0.8); hand.position.set(rest[0] + grip[0], rest[1] + grip[1], rest[2] + grip[2]).add(BOARD).add(off).add(V(...from).multiplyScalar(q * 1.25)); hand.rotation.set(...rot);
}
/** A finger comes to `pt`, presses between a and b, and leaves. */
function finger(h, t, a, b, pt, { from = [-1.5, 1.7, 2.6], rot = [0.75, 0.25, 0.5], k = 0.8, lead = 0.5 } = {}) { if (t < a - lead || t > b + 0.4) return; const q = ease(t, a - lead, a - 0.12) * (1 - ease(t, b + 0.05, b + 0.4)), up = 0.3 * (1 - ease(t, a - 0.14, a)) + 0.3 * ease(t, b, b + 0.12); h.visible = true; h.scale.setScalar(k); h.position.set(pt[0], pt[1] + up, pt[2]).add(BOARD).add(V(...from).multiplyScalar(1 - q)); h.rotation.set(...rot); }
const tmp = V(0, 0, 0);
function flow(pool, chain, t, t0, t1, { speed = 1.4, gap = 0.2, size = 0.04 } = {}) {
  if (t < t0 || t > t1) return; const segs = chain.map((c) => { const rv = Array.isArray(c) && c[0].userData; const o = rv ? c[0] : c; if (o.userData) return { cv: o.userData.curve, L: o.userData.len, r: rv }; const cv = c.length > 2 ? new THREE.CatmullRomCurve3(c.map((q) => V(...q)), false, 'centripetal') : new THREE.LineCurve3(V(...c[0]), V(...c[1])); return { cv, L: cv.getLength() }; });
  const T = segs.reduce((a, s) => a + s.L, 0), head = (t - t0) * speed, fd = Math.min(1, (t1 - t) / 0.12); for (let s = head % gap; s < Math.min(T, head); s += gap) { let d = s, i = 0; while (d > segs[i].L && i < segs.length - 1) d -= segs[i++].L; const u = clamp(d / segs[i].L); segs[i].cv.getPointAt(segs[i].r ? 1 - u : u, tmp); pool.put(tmp.clone().add(BOARD), size * Math.max(0.05, Math.min(1, s / 0.1, (T - s) / 0.1)) * fd); }
}
function poof(p, t, a, n = 14, r = 0.55, s = 0.16, d = 0.8) { const u = t - a; if (u < 0 || u > d) return; for (let i = 0; i < n; i++) { const A = hash(i + a) * 6.28, q = r * (0.4 + hash(i * 3 + a)) * (1 - Math.exp(-u * 7)); w.puffs.put(V(p.x + Math.cos(A) * q, p.y + Math.sin(A) * q * 0.7 + u * 0.45, p.z + 0.15 * Math.cos(i)), s * (0.5 + hash(i + 7)) * clamp(1 - u / d)); } }
function spark(p, t, a, n = 22, r = 0.8, s = 0.075) { const u = t - a; if (u < 0 || u > 0.4) return; for (let i = 0; i < n; i++) { const A = (i / n) * 6.28 + hash(i + a), q = r * (0.35 + hash(i * 5 + a)) * (1 - Math.exp(-u * 11)); w.sparks.put(V(p.x + Math.cos(A) * q, p.y + Math.abs(Math.sin(A)) * q * 1.1 - u * u * 2.2, p.z + Math.sin(A * 2) * q * 0.4), s * (1 - u / 0.4) * (0.5 + hash(i))); } }
const TL = [TR[0], 0.45, TR[2] + 0.15], legIn = (i, z = 0.31) => [[TR[0] + [-0.18, 0, 0.18][i], 0.06, z], [TR[0] + [-0.18, 0, 0.18][i], 0.42, z]];

// ---------------------------------------------------------------- acting
const blinkAt = (t, k) => { const q = (t * 0.31 + k) % 1; return q < 0.045 ? Math.sin((q / 0.045) * Math.PI) : 0; };
function act(p, t, K, base, dark, { amp = 1 } = {}) { let c = K[0]; for (const k of K) if (t >= k[0]) c = k; const [t0, f0, m = {}] = c, f = { ...f0 }, u = p.userData, h = u.head; if (f.talk) f.open = 0.12 + 0.3 * Math.abs(Math.sin(t * 9)) * f.talk; f.lid = Math.max(f.lid || 0, blinkAt(t, base[3])); f.dark = dark; u.pose(f); u.arms(m.arms || 'rest'); const j = m.jump ? Math.abs(Math.sin((t - t0) * 8.5)) * m.jump : 0, sw = m.sway ? Math.sin((t - t0) * m.sway) * 0.05 : 0; h.rotation.set((m.rx || 0) + Math.sin(t * 1.7 + base[3] * 9) * 0.012 * amp, m.ry || 0, (m.rz || 0) + sw); h.position.y = Math.sin(t * 2.1 + base[3] * 5) * 0.012 + j; p.position.set(base[0] + (m.dx || 0), base[1] + j * 0.5, base[2]); }
const BIT = [
  [0, { smile: 0.4, look: [0.3, -0.7], brow: 0.3 }, { rx: 0.1 }], [3.62, { smile: 1, open: 0.5, look: [0.2, -0.5], brow: 0.9 }], [4.75, { smile: 0.9, open: 0.35, look: [0.4, -0.1], brow: 0.6 }, { ry: 0.12 }], [5.75, { smile: 1, look: [0.95, 0.1], brow: 0.6 }, { ry: 0.3 }],
  [10.95, { smile: 0.9, open: 0.5, look: [0, 0], brow: 0.8 }, { arms: 'up', jump: 0.06 }], [12.15, { smile: 0.5, look: [-0.7, -0.8], brow: 0.4 }, { rx: 0.14, ry: -0.12 }], [13.3, { smile: 0.5, look: [0.7, -0.8], brow: 0.4 }, { rx: 0.14, ry: 0.12 }], [14.3, { smile: 0.6, look: [-0.4, -0.9], brow: 0.5 }, { rx: 0.16 }], [16.3, { smile: 0.4, look: [-0.4, -0.95], wide: 1.08, brow: 1 }, { rx: 0.16 }], [17.0, { smile: -0.3, look: [0.5, -0.7], lid: 0.3, brow: 0 }, { rz: 0.08 }],
  [18.75, { smile: -0.2, look: [-0.3, -0.9], brow: 0.4, tilt: -0.4 }, { arms: 'think', rz: 0.1 }], [24.2, { smile: 0.8, open: 0.3, look: [0.3, -0.85], brow: 0.9 }, { rx: 0.14 }], [28.2, { smile: 0.6, open: 0.4, look: [0.3, -0.85], wide: 1.1, brow: 1 }, { rx: 0.14 }], [30.85, { smile: 0.2, look: [0.35, -0.8], lid: 0.25, brow: 0.2 }, { rx: 0.1 }], [32.96, { smile: -0.6, open: 0.8, look: [0.3, -0.6], wide: 1.18, brow: 1, pupil: 0.7 }],
  [34.0, { smile: 0.6, look: [-0.5, -0.9], brow: 0.3 }, { rx: 0.17 }], [39.8, { smile: 0.6, look: [0.6, -0.9], brow: 0.3 }, { rx: 0.17, ry: 0.1 }], [45.2, { smile: 0.4, look: [-0.4, -0.9], wide: 1.1, brow: 1 }, { rx: 0.16 }], [46.45, { smile: 1, open: 0.9, look: [0.5, -0.4], brow: 1 }, { arms: 'up', jump: 0.09 }],
  [47.58, { smile: -0.3, open: 0.3, look: [0.6, -0.4], wide: 1.12, brow: 1 }, { ry: 0.15 }], [49.2, { smile: -0.8, open: 0.8, look: [-0.1, -0.7], wide: 1.18, brow: 1, pupil: 0.7 }], [52.88, { smile: -0.8, teeth: 1, look: [0.3, -0.5], brow: 0.8, tilt: -0.8, sweat: 0.7 }], [53.62, { smile: 0.5, look: [0, -0.9], brow: 0.4 }, { rx: 0.16 }], [56.5, { smile: 0.9, open: 0.3, look: [0.3, -0.7], brow: 0.7 }], [61.17, { smile: -0.7, open: 0.6, look: [0.7, 0.1], wide: 1.16, brow: 1, tilt: -0.7, pupil: 0.65, sweat: 0.8 }, { rz: -0.05 }],
  [62.95, { smile: 0.9, open: 0.45, look: [0, -0.4], brow: 0.9 }, { jump: 0.04 }], [65.35, { smile: 0.6, look: [-0.7, -0.8], brow: 0.5 }, { rx: 0.12, ry: -0.15 }], [67.75, { smile: 1, open: 0.5, look: [0.7, -0.7], brow: 0.9 }, { ry: 0.15 }], [68.42, { smile: 0.6, look: [-0.7, -0.6], brow: 0.5 }, { ry: -0.15 }], [70.15, { smile: 1, open: 0.5, look: [0.7, -0.7], brow: 0.9 }, { ry: 0.15 }], [70.95, { smile: 0.6, look: [0.7, -0.8], brow: 0.5 }, { ry: 0.12 }], [73.72, { smile: 1, open: 0.8, look: [0.5, -0.5], brow: 1, lid: 0.0 }, { arms: 'up', jump: 0.07 }],
  [74.75, { smile: 0.5, look: [0.6, -0.3], brow: 0.4 }, { ry: 0.12 }], [79.35, { smile: 0.5, look: [-0.6, -0.8], brow: 0.4 }, { arms: 'touch', rx: 0.1 }], [80.33, { smile: -0.2, look: [0.5, -0.7], brow: 0.5 }, { arms: 'touch', ry: 0.1 }], [81.85, { smile: 0.1, look: [0.7, -0.7], brow: 0.6 }, { arms: 'hold', ry: 0.2 }], [HOLD + 0.1, { smile: 0.9, open: 0.6, look: [0.2, -0.6], wide: 1.1, brow: 1 }, { arms: 'hold' }], [88.4, { smile: 0.9, look: [0.6, -0.5], brow: 0.6 }, { arms: 'hold', ry: 0.15 }], [91.4, { smile: 1, look: [0.95, 0.05], brow: 0.5 }, { arms: 'hold', ry: 0.34, rz: -0.07 }], [95.55, { smile: 1, open: 0.45, look: [0, 0], brow: 0.7 }, { arms: 'hold', sway: 3 }],
];
const DAD = [
  [0, { smile: 0.6, look: [-0.3, -0.7], brow: 0.3 }, { rx: 0.1 }], [3.62, { smile: 1, open: 0.4, look: [-0.2, -0.5], brow: 0.9 }], [4.75, { smile: 1, look: [-0.7, 0], brow: 0.5, lid: 0.1 }, { ry: -0.2 }], [7.12, { smile: -0.2, look: [-0.7, -0.3], lid: 0.45, brow: 0.2, tilt: -0.5 }, { arms: 'up', rz: 0.05, sway: 5 }], [8.2, { smile: -0.4, look: [0.8, 0.1], lid: 0.45, brow: 0.5, tilt: -0.6 }, { arms: 'up', rz: -0.05, sway: 5 }], [9.36, { smile: -0.4, open: 0.25, look: [0.7, 0], lid: 0.4, brow: 0.5, tilt: -0.6 }, { arms: 'up', ry: 0.2, sway: 5 }],
  [47.58, { smile: 0.8, look: [-0.5, -0.7], brow: 0.5 }, { ry: -0.15 }], [49.2, { smile: -0.1, open: 0.5, look: [-0.5, -0.6], brow: 1, wide: 1.08 }],
  [74.75, { smile: 0.7, look: [-0.7, 0], brow: 0.3, lid: 0.08 }, { ry: -0.15 }], [77.75, { smile: 0.6, look: [0.6, -0.8], brow: 0.3 }, { arms: 'touch', rx: 0.1 }], [80.33, { smile: 0.0, look: [-0.5, -0.7], brow: 0.5 }, { arms: 'touch' }], [81.85, { smile: 0.7, look: [-0.7, -0.6], brow: 0.4 }, { arms: 'hold', ry: -0.2 }], [HOLD + 0.1, { smile: 1, open: 0.5, look: [-0.2, -0.6], wide: 1.06, brow: 1 }, { arms: 'hold' }], [88.4, { smile: 0.9, look: [-0.6, -0.5], brow: 0.5 }, { arms: 'hold', ry: -0.15 }], [91.4, { smile: 1, look: [-0.95, -0.05], brow: 0.4, lid: 0.12 }, { arms: 'hold', ry: -0.34, rz: 0.07 }], [95.55, { smile: 1, look: [0, 0], brow: 0.5, lid: 0.08 }, { arms: 'hold', sway: 3 }],
];

export function update(t) {
  const M = mains(t), dk = 1 - M, lampT = isLamp(t), L = lampT ? fade(t, LAMP, t > 80 ? 0.5 : 0.15) : fade(t, LED), W_ = w.W, circ = t >= T1[0] && t < T1[1], mod = t >= MOD[0] && t < MOD[1], fin = t >= 74.75; w.pools.forEach((p) => { p.count = 0; });
  // -------- light
  const ci = (o, a, b, k) => o.color.set(a).lerp(new THREE.Color(b), k); w.hemi.intensity = lerp(1.45, 0.62 + 0.3 * L, dk); ci(w.hemi, '#fff3df', '#6f86ff', dk * (1 - 0.5 * L)); w.hemi.groundColor.set('#c98f70').lerp(new THREE.Color('#3a3568'), dk); w.sun.intensity = lerp(2.55, 0.85 - 0.25 * L, dk); ci(w.sun, '#ffeccb', '#8ea6ff', dk); w.sun.position.set(-3.6, 9.5, 8.5); w.sun.target.position.set(0, 1.8, 0.6); w.sun.target.updateMatrixWorld(); w.tubeMat.color.setRGB(...(M > 0.5 ? [2.6, 2.6, 2.4] : [0.25, 0.27, 0.4])); w.homes.forEach((m, i) => { m.emissive.set(i % 3 ? '#ffc05a' : '#000'); m.emissiveIntensity = 0.9; });
  const lp = lampT ? bp(0, 0.95, 0.42) : bp(LEDP[0], 0.7, LEDP[2]); w.lamp.position.copy(lp).add(V(0, 0.45, 0.35)); w.lamp.target.position.set(0, 2.6, -1.4); w.lamp.target.updateMatrixWorld(); w.lamp.intensity = L * (lampT ? 11 : 2.5); w.lamp.castShadow = false; w.lampPt.position.copy(lp).add(V(0, 0.5, 0.6)); w.lampPt.intensity = L * (lampT ? 1.05 : 0.5); w.greenPt.intensity = 0; w.sky.position.set(cam.position.x, 0, 0); w.moon.position.set(9.4, 11.5, -46);
  w.led.userData.mat.color.set('#c99a1e').lerp(new THREE.Color('#ffd23a'), L); w.led.userData.mat.emissiveIntensity = lampT ? 0 : L * 0.75; w.halo.visible = L > 0; w.halo.material.opacity = L * (lampT ? 0.42 : 0.42); w.halo.position.set(lampT ? 0 : LEDP[0], lampT ? 0.7 : 0.72, lampT ? 0.85 : LEDP[2] + 0.3); w.halo.scale.setScalar(lampT && !fin ? 1.15 : 1); w.halo.quaternion.copy(cam.quaternion); w.shadeM.emissiveIntensity = L * 0.5;
  for (const h of [w.pinch, w.point, w.pinch2, w.dHand]) h.visible = false;
  // -------- people
  const bx = fin || t < 10.95 ? -0.85 : t >= 47.58 && t < 51 ? -0.62 : 0, gap = fin ? (t < 81.85 ? 0 : t < HOLD ? 0.02 + 0.42 * (1 - smooth(prog(t, 82.1, HOLD))) : 0) : 0, dark = dk * (1 - L) * 0.42;
  const zoom = inn(t, [[17.25, 34.0], [35.6, 45.2], [49.45, 56.5], [58.93, 61.17]]); w.bittu.visible = !zoom && !(t >= 7.12 && t < 10.95) && !(t < 4.62); w.dadi.visible = (t >= 4.62 && t < 10.95) || (t >= 47.45 && t < 49.45) || fin; act(w.bittu, t, BIT, [bx - gap, 2.92, 0.2, 0.35], dark); act(w.dadi, t, DAD, [(t >= 47.4 && t < 50 ? 0.95 : 0.85) + gap, 2.92, 0.2, 0.75], dark);
  { const s = w.dadi.userData.glasses, on = !(t >= 7.12 && t < 10.95); s.position.set(0, on ? 0 : 0.27, on ? 0 : 0.03); s.rotation.x = on ? 0 : -0.42; } w.wsw.visible = t >= 7.12 && t < 10.95;
  // -------- finished lamp
  w.lampG.visible = lampT && !(t >= 7.12 && t < 10.95); w.lampG.scale.setScalar(fin ? 0.8 * (1 + 0.05 * win(t, HOLD, HOLD + 0.4, 0.15)) : 1); w.lampG.position.z = fin ? 0.55 : 0.42; w.far.visible = fin; w.lc1.visible = w.lc2.visible = !fin; finger(w.dHand, t, 3.6, 7.6, [0, 0.35, 0.78], { from: [1.5, 1.7, 2.6], rot: [0.75, -0.25, -0.5], k: 0.62 }); w.dHand.scale.x *= -1; if (t > 4.7) w.dHand.visible = false;
  // -------- circuit parts
  const vis = (o, v) => { o.visible = v; }; for (const o of [w.battery, w.led, w.cA, w.cB, w.tr, w.r10, w.r33, w.kadaG, w.mega, w.mod, w.pot, w.probes, w.tank, w.buz]) vis(o, false); w.rings.forEach((r) => vis(r, false)); w.ledFace.visible = false; const G = (n, a, d = 0.4, z = 1e9) => W_[n].grow(ease(t, a, a + d) * (1 - ease(t, z, z + 0.15))); for (const k in W_) W_[k].grow(0);
  const fing = [[16.85, 22.3], [46.42, 47.5], [56.98, 57.5]].some(([a, b]) => t >= a && t < b), k57 = t >= 57.85 && t < 59.0;
  if (circ) {
    place(w.pinch, w.battery, t, 12.52, [-1.2, 0, -0.35], [0.05, 1.0, 0], { from: [-1.6, 2.8, 2.4], rot: [0.5, 0.35, 0.5] }); place(w.pinch2, w.led, t, 13.48, LEDP, [0, 1.0, 0], { from: [1.6, 2.6, 2.4], k: 1 }); place(w.pinch, w.cA, t, 14.65, [-1.02, 0, 0.8], [0.02, 0.12, 0], { from: [-1.2, 1.8, 2.4], rot: [0.5, 0.3, 0.4], lead: 0.35, leave: 0.25 }); place(w.pinch2, w.cB, t, 14.95, [-0.5, 0, 0.8], [0.02, 0.12, 0], { from: [1.4, 1.8, 2.4], lead: 0.35, leave: 0.25 });
    if (t < 24.2) { G('s1', 15.05, 0.45); G('x2', 15.25, 0.45); G('x3', 15.45, 0.5); }
    finger(w.point, t, 16.85, 22.32, FIN); if (t > 22.35 && t < 24.2) w.ledFace.visible = true;
    const boom = 52.88, fresh = 54.0; if (t < boom + 0.05) place(w.pinch, w.tr, t, 24.93, TR, [0.05, 0.95, 0], { from: [1.4, 2.8, 2.4] }); else if (t < fresh) { w.tr.visible = true; w.tr.position.set(...TR); } else { place(w.pinch2, w.tr, t, 54.2, TR, [0.05, 0.95, 0], { from: [1.4, 2.8, 2.4], lead: 0.2 }); }
    const u = w.tr.userData, hot = t < fresh ? ease(t, 50.7, 52.7) : 0; u.body.emissiveIntensity = t < boom ? hot * 0.55 : 0; u.body.color.set(t >= boom && t < fresh ? '#5a4a48' : '#ffffff'); if (hot && t < boom) w.tr.position.x += Math.sin(t * 95) * 0.012 * hot; if (t >= boom && t < fresh) w.tr.rotation.z = -0.22 * ease(t, boom, boom + 0.2); else w.tr.rotation.z = 0;
    u.legs.forEach((m, i) => { m.emissiveIntensity = Math.max(i === 1 ? win(t, 25.95, 28.2) * 0.8 + win(t, 38.6, 39.9) * 0.8 : 0, i === 2 ? win(t, 41.2, 42.3) * 0.8 : 0, i === 0 ? win(t, 42.8, 44.0) * 0.8 : 0); }); u.eyes.scale.y = t >= boom && t < fresh ? 0.15 : 1; const lx = t > 30.8 && t < 34 ? -0.02 : Math.sin(t * 2.2) * 0.014; u.pup.forEach((p, i) => { p.position.x = (i ? 0.1 : -0.1) + lx; });
    poof(bp(TR[0], 0.8, TR[2] + 0.2), t, boom, 24, 0.75, 0.15, 1.1); spark(bp(TR[0], 0.6, TR[2] + 0.2), t, boom, 30, 1.1, 0.1);
    // wiring, in the narrated order
    if (t >= 24.2) { G('s1', 35.95, 0.8); if (t < 54.6) G('s2', 38.1, 0.9); else { G('s2a', 55.95, 0.25); G('s2b', 56.05, 0.35); } G('s3a', 40.05, 0.45); G('s3b', 40.55, 0.35); G('s3c', 41.2, 0.55); G('s4', 43.2, 1.3); }
    if (t > 39.9) { w.r33.visible = true; w.r33.scale.setScalar(Math.max(0.01, outBack(prog(t, 39.95, 40.2)))); } place(w.pinch, w.r10, t, 55.83, [0.03, 0, 0.8], [0.02, 0.28, 0], { from: [1.4, 2.4, 2.4] });
    finger(w.point, t, 46.42, 47.7, FIN, { lead: 0.8 }); finger(w.point, t, 56.98, 57.48, FIN, { lead: 0.4 });
    // the bangle slips across both coins
    if ((t > 48.6 && t < 53.6) || (t > 57.55 && t < 58.95)) { const a = t < 54 ? 49.28 : 57.85, q = prog(t, a - 0.3, a); w.kadaG.visible = t > a - 0.3; w.kadaG.position.set(-0.76, 0.09 + (1 - q * q) * 1.2, 0.8); w.kadaG.rotation.set(0, 0, (1 - q) * 1.2 + (q >= 1 ? 0.12 * Math.exp(-(t - a) * 7) * Math.cos((t - a) * 40) : 0)); }
    if (t > 47.6 && t < 49.5) { const k = ease(t, 47.7, 48.4); w.dHand.visible = true; w.dHand.scale.setScalar(0.68); w.dHand.rotation.set(0.6, -0.3, -0.6); w.dHand.position.copy(bp(-0.5, 0.5 + 0.06 * Math.sin(t * 9), 0.95)).add(V(1.7, 1.8, 2.4).multiplyScalar(1 - k)); }
    // megaphone
    const mk = outBack(prog(t, 32.7, 32.96)) * (1 - ease(t, 33.8, 33.98)); w.mega.visible = mk > 0.01; w.mega.position.set(0.62, 0.5, 0.62); w.mega.scale.setScalar(mk * 0.95); w.mega.rotation.set(0.75, 0, -1.05 + Math.sin(t * 60) * 0.04 * mk);
    // -------- currents
    const { y, b, r } = w.dots, tiny = { speed: 0.45, gap: 0.3, size: 0.026 }, big = { speed: 2.4, gap: 0.18, size: 0.042 }, fp = [P.cA, [-0.95, 0.12, 0.8], [-0.76, 0.14, 0.8], [-0.56, 0.12, 0.8], P.cB], TE = [[TR[0] + 0.18, 0.42, 0.31], [TR[0] + 0.1, 0.52, 0.42], [TR[0] - 0.1, 0.52, 0.42], [TR[0] - 0.18, 0.42, 0.31]];
    if (t > 16.85 && t < 22.3) flow(b, [W_.s1, fp, W_.x2, [[P.lc[0], 0.04, P.lc[2]], P.lc], W_.x3], t, 12, 22.3, tiny);
    if (t > 27.2 && t < 30.75) { flow(b, [[[0.0, 0.08, 1.0], [0.42, 0.08, 0.62], P.B], legIn(1)], t, 27.2, 30.75, { speed: 0.8, gap: 0.3, size: 0.026 }); flow(y, [[[1.4, 0.08, 0.7], [0.8, 0.08, 0.45], P.C], legIn(2), TE, [...legIn(0)].reverse(), [P.E, [0.1, 0.08, 0.5], [-0.5, 0.08, 0.8]]], t, 28.4, 30.75, { speed: 3, gap: 0.15, size: 0.055 }); }
    const onC = (a, z, ch) => { if (t < a || t >= z) return; flow(b, ch, t, a - 6, z, { speed: 0.8, gap: 0.26, size: 0.026 }); flow(y, [W_.s3a, [[P.qa[0], 0.13, P.qa[2]], [P.qb[0], 0.13, P.qb[2]]], W_.s3b, W_.s3c, legIn(2), TE, [...legIn(0)].reverse(), W_.s4], t, a - 3.5, z, big); };
    onC(46.45, 47.6, [W_.s1, fp, W_.s2, legIn(1)]); const via = [W_.s1, fp, W_.s2a, [[-0.2, 0.13, 0.8], [0.26, 0.13, 0.8]], W_.s2b, legIn(1)]; onC(57.0, 57.55, via); onC(57.85, 59.0, via);
    if (t > 49.3 && t < 52.9) flow(r, [W_.s1, fp, W_.s2, legIn(1), [[TR[0], 0.42, 0.31], [TR[0] - 0.18, 0.42, 0.31]], [...legIn(0)].reverse(), W_.s4], t, 49.3, 52.9, { speed: 5.5, gap: 0.15, size: 0.052 });
  }
  if (mod) {
    // same board in the middle: input on the left, output on the right
    const q = outBack(prog(t, 63.1, 63.45)); w.mod.visible = w.battery.visible = true; w.battery.scale.setScalar(Math.max(0.01, q) * 0.8); w.battery.position.set(0, 0, -0.62); w.mod.scale.setScalar(Math.max(0.01, q) * 1.05); poof(bp(0, 0.4, 0.4), t, 63.05, 24, 1.1, 0.26); const A = t < 68.42, Bk = t >= 68.42 && t < 70.95, D = t >= 70.95;
    const pi = outBack(prog(t, A ? 64.9 : 68.42, A ? 65.2 : 68.5)); w.pot.visible = A && t > 64.9; w.pot.scale.setScalar(1.05 * pi); w.tank.visible = Bk; w.probes.visible = (A && t > 65.9) || Bk; const dp = A ? 1 - ease(t, 66.1, 66.55) : 1 - ease(t, 68.6, 68.95); w.probes.position.set(-0.96, dp * 0.6 + (Bk ? 0.03 : 0), 0.18); w.i1y = dp;
    if (w.probes.visible) { W_.i1.grow(1); W_.i2.grow(1); W_.i1.position.y = W_.i2.position.y = dp * 0.6 * 0.6 + (Bk ? 0.13 : 0.13); }
    const wet = ease(t, 67.2, 67.75); w.soil.color.set('#b98a5c').lerp(new THREE.Color('#4a2a16'), wet); if (A && t > 66.85 && t < 67.9) for (let i = 0; i < 14; i++) { const u = (t * 1.9 + hash(i)) % 1; w.dots.b.put(bp(-1.08 + (hash(i * 3) - 0.5) * 0.4, 1.9 - u * 1.35, 0.2 + (hash(i * 7) - 0.5) * 0.3), 0.032); }
    const lv = Bk ? lerp(0.12, 0.72, ease(t, 68.9, 70.2)) : 0.1; w.water.scale.y = lv; w.water.position.y = 0.03 + lv / 2; w.stream.visible = Bk && t > 68.8 && t < 70.5; w.stream.scale.y = 1.45 - lv; w.stream.position.y = lv + (1.45 - lv) / 2; w.probes.scale.y = Bk ? 1 : 1;
    W_.o1.grow(1); W_.o2.grow(1); w.led.visible = !D && t > 63.3; w.led.position.set(LEDP[0] - 0.12, 0, 0.16); w.led.scale.setScalar(Math.max(0.01, outBack(prog(t, 63.3, 63.6)))); w.halo.position.set(LEDP[0] - 0.12, 0.72, 0.5); if (t < 71.7 && D) { w.led.visible = true; w.led.position.y = ease(t, 71.25, 71.7) * 3; } if (D) { place(w.pinch, w.buz, t, 71.92, [1.12, 0, 0.14], [0, 0.55, 0], { from: [1.6, 2.6, 2.2] }); w.cA.visible = w.cB.visible = true; w.cA.scale.setScalar(1); w.cB.scale.setScalar(1); w.cA.position.set(-1.18, 0, 0.62); w.cB.position.set(-0.66, 0, 0.62); W_.k1.grow(1); W_.k2.grow(1); }
    finger(w.point, t, 73.72, 74.9, [-0.92, 0.09, 0.62], { from: [-1.0, 1.7, 2.6] }); if (D && t > 73.74) { w.buz.position.x += Math.sin(t * 130) * 0.012; w.rings.forEach((g, i) => { const u = ((t - 73.74) * 1.7 + i / 3) % 1; g.visible = true; g.position.set(1.12, 0.55 + u * 0.35, 0.3); g.scale.setScalar(0.7 + u * 1.7); g.rotation.x = 1.2; g.material.opacity = 1 - u; }); }
    const live = L > 0 || (D && t > 73.74); if (live) { flow(w.dots.b, [D ? W_.k1 : W_.i1, D ? W_.k2 : W_.i2].map((x) => [x]).slice(0, 1), t, t - 3, t + 1, { speed: 0, gap: 9 }); const s = t - 5; flow(w.dots.y, [W_.o1], t, s - (0), t + 1, { speed: 1.6 + 0, gap: 0.18, size: 0.036 }); for (const [n, o, sg] of [[D ? W_.k1 : W_.i1, 0, 1], [D ? W_.k2 : W_.i2, 0, -1], [W_.o1, 1, -1], [W_.o2, 1, 1]]) for (let i = 0; i < n.userData.len / 0.18; i++) { let u = ((i * 0.18 + t * (o ? 1.6 : 0.7)) % n.userData.len) / n.userData.len; if (sg < 0) u = 1 - u; n.userData.curve.getPointAt(clamp(u), tmp); w.dots[o ? 'y' : 'b'].put(tmp.clone().add(n.position).add(BOARD), o ? 0.036 : 0.024); } }
  }
  // 230 V plug
  w.plug.visible = false; const pk = outBack(prog(t, 61.25, 61.7)) * (1 - ease(t, 62.8, 62.95)); if (t > 61.2 && t < 62.98) { w.plug.visible = true; w.plug.position.copy(bp(0.68 + Math.sin(t * 3) * 0.05, 1.55 + (1 - pk) * 4, 0.3)); w.plug.rotation.y = -0.25; w.plug.scale.setScalar(0.92); }
  // -------- the current passes through both of them
  if (t > HOLD) { if (t < HOLD + 0.45) spark(V(0, 2.42, 1.4), t, HOLD, 26, 0.75, 0.07); const path = [[-0.5, 0.2, 0.75], [-1.0, 0.09, 0.45], [-1.46, 0.09, -0.3], [-1.3, 0.12, -0.6], [-1.42, 0.35, -1.05], [-1.72, 0.45, -1.4], [-1.42, 0.92, -1.75], [-0.85, 0.9, -1.4], [-0.4, 0.75, -1.3], [-0.2, 0.95, -1.1], [0, 1.25, -0.9]].map(([x, y, z]) => [x, y, z + 0.0]), rev = path.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z]); const on = t > 88.3 && t < 95.6; flow(w.dots.y, [[...path, ...rev]], t, on ? 84 : 1e9, 95.6, { speed: 1.9, gap: 0.21, size: 0.046 }); }
  if (t > HOLD && t < 101) for (let i = 0; i < 22; i++) { const u = (t * 0.1 + hash(i * 3)) % 1; w.dots.y.put(V((hash(i) - 0.5) * 4.6, 1.4 + u * 3.6, -1.2 + hash(i * 5) * 2), 0.017 * Math.sin(u * 3.14) * ease(t, HOLD, HOLD + 1.5)); }
  camera(t);
}
function camera(t) {
  const c = camAt(t); let sx = 0, sy = 0; for (const [a, s, d] of HITS) if (t >= a && t < a + 1.2) { const k = s * Math.exp(-(t - a) * d); sx += Math.sin(t * 71) * k; sy += Math.cos(t * 83) * k; }
  cam.fov = c.f; cam.position.copy(c.p).add(V(Math.sin(t * 0.9) * 0.025 + sx, Math.sin(t * 1.3 + 1) * 0.02 + sy, 0)); cam.lookAt(c.l.add(V(sx * 0.4, sy * 0.4, 0))); cam.rotateY(c.yaw); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const M = mains(t), u = post.u; u.blur.value.set(c.blur, 0); u.night.value = (1 - M) * 0.75; u.focus.value = Math.max(2, c.p.distanceTo(c.l)); u.dof.value = 0.9 * (1 - ease(c.p.distanceTo(c.l), 3.6, 5.8)) + 0.12; const n = 1 - M; u.rim.value.setRGB(lerp(0.3, 0.1, n), lerp(0.26, 0.16, n), lerp(0.2, 0.42, n)); u.glow.value = 0.52; u.seed.value = (t * 7) % 1; u.flash.value = Math.max(0, ...[[32.97, 0.25], [52.88, 0.45], [HOLD, 0.3]].map(([a, k]) => (t >= a && t < a + 0.2 ? k * (1 - (t - a) / 0.2) : 0)));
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
  lines.forEach((ln, li) => { let px = -(ln.reduce((a, q) => a + q.m + sp, 0) - sp) / 2; const py = li * 106; for (const q of ln) { const on = t >= q.s - 0.04, a = on && t < q.e + 0.04, s = a ? 1 + 0.09 * outBack(prog(t, q.s - 0.04, q.s + 0.1)) : 1; g2.save(); g2.translate(px + q.m / 2, py); g2.scale(s, s); g2.globalAlpha = on ? 1 : 0.45; g2.lineJoin = 'round'; g2.strokeStyle = 'rgba(30,14,10,.94)'; g2.lineWidth = 19; g2.strokeText(q.w, -q.m / 2, 5); g2.fillStyle = q.k ? '#ffd93b' : '#ffffff'; g2.fillText(q.w, -q.m / 2, 0); g2.restore(); px += q.m + sp; } }); g2.restore();
}
function panel(x, y, bw, bh, k, rot = -0.02, fill = '#fff8e6') { g2.save(); g2.translate(x, y); g2.rotate(rot); g2.scale(k, k); g2.fillStyle = 'rgba(30,14,10,.4)'; g2.beginPath(); g2.roundRect(-bw / 2 + 9, -bh / 2 + 13, bw, bh, 30); g2.fill(); g2.fillStyle = fill; g2.strokeStyle = INK; g2.lineWidth = 9; g2.beginPath(); g2.roundRect(-bw / 2, -bh / 2, bw, bh, 30); g2.fill(); g2.stroke(); }
function gain(t) { // finger current against LED current, for a ~150k finger and a gain of about 200
  const k = outBack(prog(t, 28.5, 28.8)) * (1 - ease(t, 30.7, 30.84)); if (k <= 0) return; panel(W / 2, 1530, 860, 330, k, -0.012); g2.textBaseline = 'middle'; g2.textAlign = 'left'; const f = ease(t, 28.9, 29.7); [['ungli', '#2f8fe0', 0.012, '0.05 mA', -75], ['LED', '#f0a51c', f, `${Math.max(0.05, 10 * f).toFixed(f < 0.1 ? 2 : 0)} mA`, 75]].forEach(([n, c, q, v, y]) => { g2.fillStyle = '#2a1710'; g2.font = '800 54px Poppins'; g2.fillText(n, -390, y); g2.fillStyle = 'rgba(42,23,16,.13)'; g2.beginPath(); g2.roundRect(-205, y - 34, 360, 68, 20); g2.fill(); g2.fillStyle = c; g2.beginPath(); g2.roundRect(-205, y - 34, Math.max(12, 360 * q), 68, 10); g2.fill(); g2.fillStyle = '#2a1710'; g2.font = '800 48px Poppins'; g2.fillText(v, 178, y); }); g2.restore();
}
function burst(t, a, b, text, x, y, col, size = 120) { if (t < a || t > b) return; const k = outBack(prog(t, a, a + 0.14)) * (1 - ease(t, b - 0.1, b)); if (k <= 0) return; g2.save(); g2.translate(x, y); g2.rotate(-0.1); g2.scale(k, k); g2.font = `800 ${size}px Poppins`; const tw = g2.measureText(text).width / 2 + 110; for (const [r, c] of [[1.07, INK], [1, col]]) { g2.fillStyle = c; g2.beginPath(); for (let i = 0; i < 30; i++) { const q = (i / 30) * 6.283, R = i % 2 ? 0.72 : 1; g2.lineTo(Math.cos(q) * R * tw * r * 1.15, Math.sin(q) * R * size * 1.65 * r); } g2.closePath(); g2.fill(); } g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineJoin = 'round'; g2.strokeStyle = INK; g2.lineWidth = 22; g2.strokeText(text, 0, 8); g2.fillStyle = '#fff'; g2.fillText(text, 0, 8); g2.restore(); }
function whisper(t) { if (t < 31.5 || t > 32.7) return; const v = bp(TR[0], 0.1, TR[2] + 0.1).project(cam), k = win(t, 31.5, 32.7, 0.15); g2.save(); g2.globalAlpha = 0.9 * k; g2.translate((v.x * 0.5 + 0.5) * W - 170, (-v.y * 0.5 + 0.5) * H + 110); g2.font = '700 62px Poppins'; g2.textAlign = 'center'; g2.lineJoin = 'round'; g2.strokeStyle = 'rgba(30,14,10,.8)'; g2.lineWidth = 12; g2.strokeText('jal jaao...', 0, 0); g2.fillStyle = '#cfe6ff'; g2.fillText('jal jaao...', 0, 0); g2.restore(); }
function steps(t) { for (const [a, b, n] of STEPS) { if (t < a || t > b) continue; const k = outBack(prog(t, a, a + 0.2)) * (1 - ease(t, b - 0.12, b)); g2.save(); g2.translate(150, 660); g2.scale(k, k); g2.fillStyle = INK; g2.beginPath(); g2.arc(0, 0, 98, 0, 7); g2.fill(); g2.fillStyle = '#ffd93b'; g2.beginPath(); g2.arc(0, 0, 86, 0, 7); g2.fill(); g2.fillStyle = '#2a1710'; g2.font = '800 128px Poppins'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(n, 0, 8); g2.restore(); } }
function stamp(t) { if (t < 62.25 || t > 62.86) return; const k = 1 + 1.2 * (1 - ease(t, 62.25, 62.4)), v = bp(0.68, 2.0, 0.3).project(cam); g2.save(); g2.translate((v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H); g2.scale(k * 0.85, k * 0.85); g2.rotate(-0.06); g2.lineCap = 'round'; for (const [c, lw] of [[INK, 74], ['#ff3b2a', 50]]) { g2.strokeStyle = c; g2.lineWidth = lw; g2.beginPath(); g2.moveTo(-230, -230); g2.lineTo(230, 230); g2.moveTo(230, -230); g2.lineTo(-230, 230); g2.stroke(); } g2.restore(); }
function recap(t) { // what the same circuit became
  const L = [[68.0, 'Mitti tester'], [70.4, 'Tanki alarm'], [73.9, 'Touch doorbell']]; if (t < 68.0 || t > 74.72) return; L.forEach(([a, s], i) => { const k = outBack(prog(t, a, a + 0.25)); if (k <= 0) return; g2.save(); g2.translate(70, 1560 + i * 92); g2.scale(k, k); g2.font = '800 46px Poppins'; const tw = g2.measureText(s).width; g2.fillStyle = INK; g2.beginPath(); g2.roundRect(-6, -44, tw + 122, 88, 26); g2.fill(); g2.fillStyle = '#fff8e6'; g2.beginPath(); g2.roundRect(2, -36, tw + 106, 72, 20); g2.fill(); g2.strokeStyle = '#2f9b4e'; g2.lineWidth = 11; g2.lineCap = g2.lineJoin = 'round'; g2.beginPath(); g2.moveTo(24, 2); g2.lineTo(38, 17); g2.lineTo(62, -15); g2.stroke(); g2.fillStyle = '#2a1710'; g2.textAlign = 'left'; g2.textBaseline = 'middle'; g2.fillText(s, 82, 3); g2.restore(); }); }
function endCard(t) { const k = outBack(prog(t, 97.75, 98.1)); if (k <= 0) return; panel(W / 2, 1540, 850, 240, k, -0.012); g2.save(); g2.beginPath(); g2.roundRect(-395, -88, 176, 176, 38); g2.clip(); g2.drawImage(icon, -395, -88, 176, 176); g2.restore(); g2.fillStyle = '#2a1710'; g2.textAlign = 'left'; g2.textBaseline = 'alphabetic'; g2.font = '800 90px Poppins'; g2.fillText('ElectroLab', -186, 8); g2.font = '700 43px Poppins'; g2.fillStyle = '#c2461f'; g2.fillText('Khud banao, khud seekho', -182, 68); g2.restore(); }
export function frame(t) { update(t); post.render(scene, cam); g2.globalAlpha = 1; g2.drawImage(glc, 0, 0); if (camAt(t).blur < 0.02) TAGS.forEach((q) => drawTag(q, t)); steps(t); gain(t); whisper(t); burst(t, 32.98, 33.9, 'JAL JAAO!', W * 0.5, 1540, '#ff5b2e', 118); burst(t, 52.9, 53.55, 'PHUSSS!', W * 0.45, 1480, '#8a7f8f', 118); burst(t, 73.78, 74.72, 'TING TONG!', W * 0.73, 1650, '#f0a51c', 74); stamp(t); recap(t); endCard(t); captions(t); }
window.boot = async () => { await Promise.all(['700', '800'].map((x) => document.fonts.load(`${x} 40px Poppins`))); icon = new Image(); icon.src = 'app-icon.png'; await icon.decode(); w = buildWorld(scene); post = makePost(renderer, W, H); update(8); return DURATION; };
window.shot = (t, q = 0.95) => { frame(t); return out.toDataURL('image/jpeg', q); };
