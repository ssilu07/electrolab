// Dadi: Bittu's rig with silver hair, glasses, a sari and bangles. Plus the extra arm poses both of them need.
import * as THREE from 'three';
import { V, toon, mesh, box, cyl, ball, canvasTex, painterly } from '../../water-tank-alarm/src/kit.js';
import { makeBittu } from '../../emergency-light/src/bittu.js';
export const DSKIN = '#cf9468', GOLD = '#e0ad38';
const lerp3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
export function bangles(a, b, r = 0.128, cols = ['#e11d48', GOLD, '#16a34a', GOLD]) { const g = new THREE.Group(), d = V(...b).sub(V(...a)).normalize(); cols.forEach((c, i) => { const t = mesh(new THREE.TorusGeometry(r, 0.02, 10, 32), toon({ color: c })); t.position.set(...lerp3(a, b, 0.62 + i * 0.09)); t.quaternion.setFromUnitVectors(V(0, 0, 1), d); g.add(t); }); return g; }
/** s = which side of the body (screen left -1, right 1) is the outer hand; adds poses 'touch' (outer finger on a coin) and 'hold' (plus inner hand reaching the middle) */
export function couplePoses(p, s, deco) {
  const u = p.userData, out = () => { const sh = [s * 0.54, -0.95, -0.02], el = [s * 0.86, -1.5, 0.45], wr = [s * 0.56, -1.6, 0.92], h = [s * 0.47, -1.63, 1.08]; const a = [u.arm(sh, el, wr, h, [[s * 0.43, -1.79, 1.34], [s * 0.36, -1.75, 1.2], [s * 0.3, -1.72, 1.14], [s * 0.3, -1.64, 1.1]])]; if (deco) a.push(bangles(el, wr)); return a; };
  const i = -s, lift = deco ? 0.05 : -0.05, inner = () => { const sh = [i * 0.54, -0.95, -0.02], el = [i * 0.4, -1.5, 0.5], wr = [i * 0.68, -0.76 + lift, 0.86], h = [i * 0.8, -0.54 + lift, 0.98]; const f = deco ? [[i * 0.98, -0.52, 1.1], [i * 0.99, -0.6, 1.1], [i * 0.97, -0.68, 1.08], [i * 0.86, -0.46, 1.12]] : [[i * 0.95, -0.5, 0.86], [i * 0.96, -0.58, 0.86], [i * 0.94, -0.66, 0.88], [i * 0.84, -0.44, 1.06]]; const a = [u.arm(sh, el, wr, h, f)]; if (deco) a.push(bangles(el, wr)); return a; };
  u.addPose('touch', [...out(), u.flat(i)]); u.addPose('hold', [...out(), ...inner()]);
}
export function makeDadi() {
  const spec = new THREE.Group(); const gm = toon({ color: '#b98221' });
  for (const s of [-1, 1]) { const t = mesh(new THREE.TorusGeometry(0.188, 0.019, 12, 48), gm, s * 0.222, 0.05, 0.585); t.rotation.y = s * 0.2; spec.add(t); const a = box(0.022, 0.022, 0.56, gm, s * 0.52, 0.09, 0.3); a.rotation.y = -s * 0.42; spec.add(a); } { const b = mesh(new THREE.TorusGeometry(0.05, 0.016, 8, 20, Math.PI), gm, 0, 0.06, 0.625); spec.add(b); }
  const p = makeBittu({
    skin: DSKIN, lid: '#b87c52', brow: '#a9a4a6', collar: GOLD,
    tee: toon({ map: canvasTex(512, 1024, (g, W, H) => { g.fillStyle = '#b02a5c'; g.fillRect(0, 0, W, H); g.fillStyle = '#f2c04a'; for (let j = 0; j < 22; j++) for (let i = 0; i < 6; i++) { g.beginPath(); g.arc((i + (j % 2) / 2 + 0.25) * (W / 6), (j + 0.5) * (H / 22), 9, 0, 7); g.fill(); } painterly(g, W, H, 4, { a: 0.04, streak: 80 }); }) }),
    hair: (head, { sdfMesh, smin, ell }) => { const f = (x, y, z) => { let d = Math.max(ell(x, y, z, [0, 0.09, -0.05], [0.654, 0.64, 0.61]), -(y - 0.33 - 0.42 * z + 0.95 * Math.abs(x) ** 1.4)); d = smin(d, ell(x, y, z, [0, 0.63, -0.42], [0.26, 0.25, 0.25]), 0.05); return Math.max(d, -(Math.hypot(x, (y - 0.62) * 0.3) - 0.014 + (z < 0.05 ? 1 : 0))); };
      const c = new THREE.Color('#d9d6d8'); head.add(mesh(sdfMesh(f, [-0.85, -0.5, -0.8], [0.85, 1.05, 0.75], 0.032, (q) => { const k = 0.78 + 0.22 * Math.sin(q[2] * 36 + Math.abs(q[0]) * 5); return [c.r * k, c.g * k, c.b * k * 1.03]; }), toon({ vertexColors: true }))); for (const s of [-1, 1]) { head.add(ball(0.055, toon({ color: GOLD }), s * 0.66, -0.24, 0.06)); } head.add(spec); },
    marks: (g, X, Y) => { g.fillStyle = '#b3172b'; g.beginPath(); g.arc(X(0), Y(0.3), 20, 0, 7); g.fill(); g.strokeStyle = 'rgba(110,52,30,.55)'; g.lineWidth = 7; g.lineCap = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(s * 0.15), Y(-0.17)); g.quadraticCurveTo(X(s * 0.25), Y(-0.215), X(s * 0.34), Y(-0.15)); g.stroke(); g.beginPath(); g.moveTo(X(s * 0.17), Y(-0.21)); g.quadraticCurveTo(X(s * 0.25), Y(-0.27), X(s * 0.235), Y(-0.37)); g.stroke(); } for (const y of [0.4, 0.45]) { g.beginPath(); g.moveTo(X(-0.12), Y(y)); g.quadraticCurveTo(X(0), Y(y + 0.02), X(0.12), Y(y)); g.stroke(); } },
    extra: (root, { sdfMesh, fb }) => { const n = [0.56, 0.83, 0], slab = (x, y) => Math.abs(n[0] * -x + n[1] * y + 1.33) - 0.27, f = (x, y, z) => Math.max(fb(x, y, z) - 0.055, slab(x, y), -(fb(x, y, z) - 0.0)), a = new THREE.Color('#fbeecb'), b = new THREE.Color('#2f8f83'), g = new THREE.Color(GOLD); root.add(mesh(sdfMesh(f, [-0.95, -2.3, -0.8], [0.95, -0.5, 0.8], 0.036, (q) => { const d = -slab(q[0], q[1]); const c = d < 0.055 ? g : d < 0.12 ? b : a; return [c.r, c.g, c.b]; }), toon({ vertexColors: true }))); },
  });
  p.userData.glasses = spec; couplePoses(p, 1, true); return p;
}
