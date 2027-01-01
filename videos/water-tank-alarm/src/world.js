// The rooftop, the tank, the circuit parts and aunty's courtyard.
import * as THREE from 'three';
import { V, toon, paint, mesh, box, cyl, ball, rbox, wire, noInk, canvasTex, painterly, wallTex, woodTex, brickTex, floorTex, makeHand, rng, hash, INK } from './kit.js';

const D2R = Math.PI / 180;
export const TANK = { x: 0, z: -1, r: 1.2, y0: 1.55, y1: 3.65, full: 3.24, low: 1.95 };
export const BOARD = V(0, 1.07, 2.2);
export const YARD = 40;
const g3 = () => new THREE.Group();
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

export function plant(seed, flower) {
  const g = g3(), r = rng(seed); g.add(mesh(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.29, 0.42], [0.33, 0.42], [0.33, 0.52], [0.27, 0.52], [0.25, 0.44], [0, 0.44]].map(([a, b]) => new THREE.Vector2(a, b)), 28), paint('#c9603a', 4)));
  const leaf = new THREE.Shape(); leaf.moveTo(0, 0); leaf.quadraticCurveTo(0.09, 0.12, 0, 0.34); leaf.quadraticCurveTo(-0.09, 0.12, 0, 0); const lg = new THREE.ShapeGeometry(leaf, 6);
  const mats = ['#3f9b3a', '#58b545', '#2e7f3a'].map((c) => toon({ color: c, side: THREE.DoubleSide }));
  for (let s = 0; s < 6; s++) { const a = r() * 6.28, h = 0.45 + r() * 0.5, L = 0.05 + r() * 0.16; const st = cyl(0.012, 0.016, h, '#3a8a35', Math.cos(a) * L, 0.44 + h / 2, Math.sin(a) * L, 6); g.add(st);
    for (let i = 0; i < 6; i++) { const m = mesh(lg, mats[i % 3], Math.cos(a) * L, 0.5 + (h * i) / 6, Math.sin(a) * L); m.rotation.set(0.5 + r() * 0.6, r() * 6.28, 0, 'YXZ'); g.add(m); }
    if (flower) g.add(ball(0.055 + r() * 0.03, flower, Math.cos(a) * L, 0.46 + h, Math.sin(a) * L)); }
  return g;
}
export function house(w, h, d, color, seed, { door = false, wins = 2, winColor = '#2a2f45' } = {}) {
  const g = g3(); g.add(box(w, h, d, toon({ map: wallTex(color, seed, { cracks: 6, a: 0.09 }) }), 0, h / 2, 0)); g.add(box(w + 0.25, 0.16, d + 0.25, paint('#e8dcc0', 2), 0, h + 0.08, 0)); g.add(box(w + 0.02, 0.5, d + 0.02, paint('#a8412c', 6), 0, 0.25, 0));
  const glow = []; for (let i = 0; i < wins; i++) { const x = (i - (wins - 1) / 2) * (w / wins); const m = toon({ color: winColor }); glow.push(m); g.add(box(0.72, 0.95, 0.1, paint('#7a4526', 7), x, h * 0.66, d / 2)); g.add(box(0.56, 0.78, 0.12, m, x, h * 0.66, d / 2 + 0.01)); for (let k = -1; k <= 1; k++) g.add(cyl(0.015, 0.015, 0.8, '#3a2a20', x + k * 0.16, h * 0.66, d / 2 + 0.09, 6)); g.add(box(0.9, 0.08, 0.3, paint('#e8dcc0', 2), x, h * 0.66 + 0.56, d / 2 + 0.1)); }
  if (door) { g.add(box(1, 1.9, 0.12, toon({ map: woodTex('#8a4f2a', '#4d2814', 5) }), 0, 0.95, d / 2)); }
  g.userData.glow = glow; return g;
}
function sari(w, h, c1, c2, border, seed) {
  const map = canvasTex(256, 512, (g, W, H) => { g.fillStyle = c1; g.fillRect(0, 0, W, H); const r = rng(seed); g.fillStyle = c2; for (let j = 0; j < 9; j++) for (let i = 0; i < 5; i++) { const x = (i + (j % 2) * 0.5 + 0.25) * 52, y = 34 + j * 50; g.beginPath(); for (let k = 0; k < 6; k++) g.ellipse(x + Math.cos(k * 1.047) * 7, y + Math.sin(k * 1.047) * 7, 4, 4, 0, 0, 7); g.fill(); } g.fillStyle = border; g.fillRect(0, H - 62, W, 62); g.fillStyle = c2; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(i * 30, H - 8); g.lineTo(i * 30 + 15, H - 52); g.lineTo(i * 30 + 30, H - 8); g.fill(); } painterly(g, W, H, seed, { a: 0.07 }); });
  const geo = new THREE.PlaneGeometry(w, h, 30, 24); geo.translate(0, -h / 2, 0); const m = mesh(geo, toon({ map, side: THREE.DoubleSide })); const base = geo.attributes.position.array.slice(); let last = 0;
  m.wave = (t, amp) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = base[i * 3], y = base[i * 3 + 1], k = -y / h; p.setZ(i, Math.sin(x * 9 + seed) * 0.05 + k * amp * (Math.sin(t * 2.6 + x * 2.2 + seed) * 0.16 + Math.sin(t * 4.1 + y * 3) * 0.05)); p.setX(i, x * (1 - 0.06 * k * Math.sin(seed))); } p.needsUpdate = true; geo.computeVertexNormals(); };
  m.wave(0, 1); return m;
}
export function resistor(L, bands) {
  const g = g3(); const pr = [[0, -0.27], [0.07, -0.27], [0.115, -0.22], [0.12, -0.16], [0.095, -0.1], [0.095, 0.1], [0.12, 0.16], [0.115, 0.22], [0.07, 0.27], [0, 0.27]].map(([a, b]) => new THREE.Vector2(a, b)); const b = mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pr).getPoints(36).map((q) => new THREE.Vector2(Math.max(0, q.x), q.y)), 32), paint('#e6c48d', 12)); b.rotation.z = Math.PI / 2; g.add(b);
  bands.forEach((c, i) => { const x = [-0.18, -0.07, 0.02, 0.18][i], rr = i === 0 || i === 3 ? 0.134 : 0.106; const m = cyl(rr, rr, 0.045, c, x, 0, 0, 28); m.rotation.z = Math.PI / 2; g.add(m); });
  for (const s of [-1, 1]) { const l = cyl(0.02, 0.02, L / 2 - 0.26, '#c9ced6', s * (0.26 + (L / 2 - 0.26) / 2), 0, 0, 8); l.rotation.z = Math.PI / 2; g.add(l); const v = cyl(0.02, 0.02, 0.13, '#c9ced6', (s * L) / 2, -0.06, 0, 8); g.add(v); }
  const wrap = g3(); g.position.y = 0.13; wrap.add(g); return wrap;
}
export const flatTag = (txt, bg, fg, w = 256, h = 128, font = 90) => canvasTex(w, h, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = `800 ${font}px Poppins`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + 6); });

function lump(g, cv, seed) { const p = g.attributes.position, n = 51, m = 13, c = V(0, 0, 0); for (let i = 0; i < n; i++) { cv.getPointAt(i / (n - 1), c); const u = i / (n - 1), k0 = 0.75 + 0.5 * u; for (let j = 0; j < m; j++) { const q = i * m + j, a = (j / (m - 1)) * 6.283, k = k0 + 0.2 * Math.sin(u * 13 + seed) + 0.16 * Math.sin(a * 2 + u * 8 + seed); p.setXYZ(q, c.x + (p.getX(q) - c.x) * k, c.y + (p.getY(q) - c.y) * k, c.z + (p.getZ(q) - c.z) * k); } } g.computeVertexNormals(); }
export function buildWorld(scene) {
  const w = {}; const add = (o) => (scene.add(o), o);
  // -------- sky
  const sky = (stops, extra) => { const m = new THREE.Mesh(new THREE.SphereGeometry(60, 40, 24), new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, map: canvasTex(4096, 2048, (g, W, H) => { const gr = g.createLinearGradient(0, 0, 0, H * 0.56); stops.forEach(([p, c]) => gr.addColorStop(p, c)); g.fillStyle = gr; g.fillRect(0, 0, W, H); extra(g, W, H); }) })); return noInk(m); };
  w.sky = add(sky([[0, '#2f7fd6'], [0.6, '#5fb0ee'], [1, '#c9ebf7']], (g, W, H) => { const r = rng(4); for (let i = 0; i < 26; i++) { const x = r() * W, y = H * (0.27 + r() * 0.16), s = 14 + r() * 20; const blobs = Array.from({ length: 7 }, (_, k) => [x + (k - 3) * s * 0.75, y - Math.sin((k / 6) * 3.14) * s * (0.6 + r() * 0.5), s * (0.5 + r() * 0.45)]); for (const [col, gr] of [['#54688a', 2.6], ['#ffffff', 0]]) { g.fillStyle = col; g.beginPath(); blobs.forEach(([a, b, q]) => { g.moveTo(a, b); g.arc(a, b, q + gr, 0, 7); }); g.fill(); } g.fillStyle = 'rgba(150,185,220,.5)'; g.beginPath(); blobs.forEach(([a, b, q]) => { g.moveTo(a, b); g.arc(a, b + q * 0.35, q * 0.62, 0, 3.14); }); g.fill(); } }));
  w.nightSky = add(sky([[0, '#0a1030'], [0.6, '#17235c'], [1, '#3b4a8c']], (g, W, H) => { const r = rng(8); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(255,250,220,${0.4 + r() * 0.6})`; g.beginPath(); g.arc(r() * W, r() * H * 0.48, 0.8 + r() ** 3 * 2.4, 0, 7); g.fill(); } })); w.nightSky.renderOrder = -1; w.sky.renderOrder = -2;
  w.moon = add(noInk(new THREE.Mesh(new THREE.SphereGeometry(1.15, 32, 24), new THREE.MeshBasicMaterial({ color: '#fff3c9', fog: false })))); w.moon.position.set(5.5, 14, -34);
  // -------- light
  w.hemi = add(new THREE.HemisphereLight('#dff0ff', '#c98a66', 1.5)); w.sun = add(new THREE.DirectionalLight('#fff0d0', 2.7)); w.sun.castShadow = true; w.sun.shadow.mapSize.set(2048, 2048); w.sun.shadow.bias = -0.0008; w.sun.shadow.normalBias = 0.03; w.sun.shadow.radius = 2; const sc = w.sun.shadow.camera; sc.left = sc.bottom = -7; sc.right = sc.top = 7; sc.near = 1; sc.far = 40; add(w.sun.target);
  w.ledLight = add(new THREE.PointLight('#ff3020', 0, 5)); w.ledLight.position.set(1.35, 2, 2);
  // -------- rooftop
  const fl = mesh(new THREE.PlaneGeometry(16, 16), toon({ map: floorTex('#cf6a45', '#7d8a45', 21) }), 0, 0, 1); fl.rotation.x = -Math.PI / 2; add(fl);
  const pw = toon({ map: wallTex('#e9b23f', 31, { cracks: 8, a: 0.09 }) }); add(box(16, 1.25, 0.3, pw, 0, 0.62, -3.6)); add(box(16, 0.42, 0.34, paint('#a8412c', 6), 0, 0.21, -3.6)); add(box(16, 0.14, 0.46, paint('#eadfc6', 2), 0, 1.31, -3.6));
  for (const x of [-3.1, 3.1]) { add(box(0.55, 1.75, 0.55, pw, x, 0.87, -3.55)); add(box(0.72, 0.14, 0.72, paint('#eadfc6', 2), x, 1.8, -3.55)); add(ball(0.26, paint('#eadfc6', 2), x, 2.1, -3.55)); }
  w.windows = [];
  const H = (o, x, z, y = -2.5) => { at(o, x, y, z); add(o); w.windows.push(...o.userData.glow); };
  H(house(5, 6.8, 3, '#3f6fc4', 41, { wins: 2 }), -4.3, -9.5); H(house(4.4, 5.6, 3, '#d9708c', 42, { wins: 2 }), 1.3, -11); H(house(4.6, 7.6, 3, '#e08a3c', 43, { wins: 2 }), 6.3, -10); H(house(6, 5.2, 3, '#4fa39a', 44, { wins: 3 }), -10, -13); H(house(6, 6, 3, '#8c6fc0', 45, { wins: 3 }), 11.6, -13);
  const temple = g3(); [[1.5, 1.4], [1.25, 0.9], [1, 0.8], [0.7, 0.7], [0.42, 0.5]].reduce((y, [r, h]) => { temple.add(cyl(r * 0.86, r, h, paint('#f0e2c4', 3), 0, y + h / 2, 0, 8)); return y + h; }, 0); temple.add(cyl(0.02, 0.02, 1.1, '#8a5a2a', 0, 4.8, 0, 6)); const fg = new THREE.Shape(); fg.moveTo(0, 0); fg.lineTo(0.75, 0.22); fg.lineTo(0, 0.44); w.flag = mesh(new THREE.ShapeGeometry(fg), toon({ color: '#f07a1c', side: THREE.DoubleSide }), 0, 4.88, 0); temple.add(w.flag); at(temple, -1.7, 1.2, -15); add(temple);
  [[-2.5, -2.9, 1, '#f2b51d'], [2.35, -2.9, 2, '#e0344f'], [3.3, -2.3, 3, '#f2b51d'], [-3.4, -2.2, 5, '#f07a9c']].forEach(([x, z, s, c]) => add(at(plant(s, c), x, 0, z)));
  { const r = rng(9), lg = new THREE.CircleGeometry(0.1, 7), cs = ['#f2b51d', '#d98a2b', '#7fb13d'].map((c) => toon({ color: c, side: THREE.DoubleSide })); for (let i = 0; i < 26; i++) { const m = mesh(lg, cs[i % 3], (r() - 0.5) * 8, 0.012, r() * 6 - 2); m.rotation.set(-Math.PI / 2 + 0.1, 0, r() * 6); m.scale.set(1, 0.55, 1); add(m); } for (let i = 0; i < 18; i++) { const m = ball(0.03 + r() * 0.05, '#a08672', (r() - 0.5) * 8, 0.02, r() * 6 - 2); m.scale.y = 0.6; add(m); } }
  // puddle
  const ps = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.283, R = 1 + 0.18 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 5); i ? ps.lineTo(Math.cos(a) * R * 1.7, Math.sin(a) * R) : ps.moveTo(Math.cos(a) * R * 1.7, Math.sin(a) * R); }
  w.puddle = add(mesh(new THREE.ShapeGeometry(ps, 6), toon('#6db6ee'), 0.5, 0.016, 1.2)); w.puddle.rotation.x = -Math.PI / 2; w.puddle.castShadow = false;
  // -------- tank
  add(box(2.5, 1.35, 2.3, toon({ map: brickTex('#b8553a', '#d8c3a0', 51, 5, 6) }), 0, 0.675, -1)); add(box(2.75, 0.2, 2.55, paint('#d9cdb4', 13), 0, 1.45, -1));
  const T = add(at(g3(), TANK.x, 0, TANK.z)); w.tank = T; const prof = []; const H0 = TANK.y0, H1 = TANK.y1; for (let i = 0; i <= 60; i++) { const k = i / 60, y = H0 + (H1 - H0) * k; prof.push(new THREE.Vector2(TANK.r + 0.05 * Math.max(0, Math.sin(k * Math.PI * 10)) ** 0.5, y)); }
  const body = toon({ map: wallTex('#39424f', 61, { a: 0.06 }) }), inner = toon({ color: '#a9bccb', side: THREE.BackSide });
  T.add(mesh(new THREE.LatheGeometry(prof, 70, 55 * D2R, 250 * D2R), body)); T.add(mesh(new THREE.CylinderGeometry(TANK.r - 0.07, TANK.r - 0.07, H1 - H0, 60, 1, true, 55 * D2R, 250 * D2R), inner, 0, (H0 + H1) / 2, 0));
  for (const s of [-1, 1]) { const e = box(0.09, H1 - H0, 0.02, '#e9edf2', Math.sin(55 * D2R) * (TANK.r - 0.02) * s, (H0 + H1) / 2, Math.cos(55 * D2R) * (TANK.r - 0.02)); e.rotation.y = s * (55 * D2R - Math.PI / 2); T.add(e); }
  T.add(cyl(TANK.r - 0.08, TANK.r - 0.08, 0.04, '#8fa3b3', 0, H0 + 0.02, 0, 60));
  w.panel = g3(); w.panel.add(mesh(new THREE.LatheGeometry(prof, 40, -55 * D2R, 110 * D2R), body)); const lab = mesh(new THREE.CylinderGeometry(TANK.r + 0.062, TANK.r + 0.062, 0.62, 30, 1, true, -26 * D2R, 52 * D2R), toon({ map: canvasTex(512, 288, (g, W, h) => { g.fillStyle = '#f4e8cb'; g.fillRect(0, 0, W, h); g.fillStyle = '#2d6fd0'; g.fillRect(0, 0, W, 34); g.fillRect(0, h - 34, W, 34); g.fillStyle = '#c8322b'; g.font = '800 128px Poppins'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PAANI', W / 2, h / 2 + 8); painterly(g, W, h, 3, { a: 0.05 }); }) }), 0, 2.65, 0); w.panel.add(lab); T.add(w.panel);
  w.lid = g3(); w.lid.add(mesh(new THREE.LatheGeometry([[TANK.r + 0.06, 0], [TANK.r + 0.07, 0.06], [0.95, 0.26], [0.56, 0.38], [0.52, 0.5], [0.5, 0.56], [0, 0.6]].map(([a, b]) => new THREE.Vector2(a, b)).reverse(), 60), toon({ map: wallTex('#39424f', 61), side: THREE.DoubleSide }))); w.lid.position.y = H1; T.add(w.lid);
  // water: body + bright top + bubbly rim
  const R = TANK.r - 0.085; w.water = g3(); T.add(w.water); w.wBody = noInk(new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1, 60, 1, true), new THREE.MeshBasicMaterial({ color: '#2f95e6', transparent: true, opacity: 0.62, depthWrite: false }))); w.wTop = noInk(new THREE.Mesh(new THREE.CircleGeometry(R, 60), new THREE.MeshBasicMaterial({ color: '#8fd4ff', transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide }))); w.wTop.rotation.x = -Math.PI / 2; w.wRim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.016, 8, 70), new THREE.MeshBasicMaterial({ color: '#ffffff' })); w.wRim.rotation.x = Math.PI / 2; noInk(w.wRim); w.water.add(w.wBody, w.wTop, w.wRim); w.wBody.renderOrder = 2; w.wTop.renderOrder = 3;
  w.setLevel = (y) => { const h = y - H0; w.wBody.scale.y = h; w.wBody.position.y = H0 + h / 2; w.wTop.position.y = w.wRim.position.y = y; };
  // probes on a wooden stick
  w.probes = g3(); T.add(w.probes); const stick = box(2.7, 0.09, 0.14, toon({ map: woodTex('#c98d4e', '#8a5426', 5) }), 0, H1 + 0.06, 0.55); w.probes.add(stick);
  w.probe = [-1, 1].map((s, i) => { const p = at(g3(), s * 0.24, H1 + 0.08, 0.55); p.add(cyl(0.045, 0.045, 0.3, i ? '#2f7de0' : '#e23b34', 0, -0.16, 0, 14)); const tip = cyl(0.034, 0.034, 0.34, toon({ color: '#e8955a' }), 0, -0.47, 0, 14); p.add(tip); p.add(ball(0.036, '#e8955a', 0, -0.64, 0)); w.probes.add(p); p.tip = tip; return p; });
  // inlet pipe + tap stream
  const pipe = toon({ map: wallTex('#dfe6ea', 71) }); [[0.075, 3.9, -1.72, 1.95, -0.9]].forEach(([r, h, x, y, z]) => T.add(cyl(r, r, h, pipe, x, y, z, 18))); { const h = cyl(0.075, 0.075, 1.25, pipe, -1.1, 3.9, -0.9, 18); h.rotation.z = Math.PI / 2; T.add(h); T.add(ball(0.11, pipe, -1.72, 3.9, -0.9)); T.add(cyl(0.1, 0.1, 0.2, '#d9a531', -0.5, 3.86, -0.9, 18)); }
  const stTex = canvasTex(64, 256, (g, W, h) => { g.fillStyle = '#58b2f2'; g.fillRect(0, 0, W, h); const r = rng(5); for (let i = 0; i < 16; i++) { g.fillStyle = i % 3 ? '#a9dcff' : '#ffffff'; const x = r() * W, y = r() * h, L = 30 + r() * 80; for (const o of [0, -h]) { g.beginPath(); g.roundRect(x, y + o, 5, L, 3); g.fill(); } } }); w.stTex = stTex; const stMat = new THREE.MeshToonMaterial({ map: stTex, emissive: '#1d5f94', emissiveIntensity: 0.4 });
  w.inlet = cyl(0.05, 0.06, 1, stMat, -0.5, 3, -0.9, 14); T.add(w.inlet);
  // overflow streams (start under the lid, arc to the floor)
  w.over = g3(); add(w.over); w.splash = []; const mk = (a, wd, out, y1 = 0.02, y0 = H1 + 0.02) => { const c = V(TANK.x + Math.sin(a) * 1.2, 0, TANK.z + Math.cos(a) * 1.2), d = V(Math.sin(a), 0, Math.cos(a)); const pts = [[-0.08, y0 + 0.02], [0.1, y0 + 0.03], [0.16 + out * 0.3, y0 - 0.35], [0.18 + out * 0.6, y0 - 1.1], [0.2 + out * 0.85, 1.4], [0.2 + out, y1]].map(([o, y]) => [c.x + d.x * o, y, c.z + d.z * o]); const cv = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))); const g = new THREE.TubeGeometry(cv, 50, wd, 12); lump(g, cv, a * 9); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) { const x = u.getX(i); u.setXY(i, u.getY(i), -x * 3); } w.over.add(mesh(g, stMat)); w.splash.push(V(...pts[5])); };
  [[-0.95, 0.1, 0.35], [-0.42, 0.17, 0.5], [0.05, 0.12, 0.42], [0.5, 0.2, 0.55], [1.02, 0.12, 0.4], [1.6, 0.14, 0.4]].forEach((q) => mk(...q));
  // -------- workbench (plank on brick stacks)
  const B = add(at(g3(), BOARD.x, BOARD.y, BOARD.z)); w.board = B; B.add(box(3.7, 0.15, 2.35, toon({ map: woodTex('#d79a57', '#8f5a2b', 15, 3) }), 0, -0.075, 0));
  const bk = toon({ map: brickTex('#b8553a', '#d8c3a0', 53, 2, 5) }); w.legs = [-1.35, 1.35].map((x) => add(box(0.6, 0.92, 1.5, bk, x, 0.46, 2.2)));
  const pads = { bp: [-1.38, 0.99, -0.15], bn: [-1.06, 0.99, -0.15], zp: [-0.2, 0.03, -0.2], zn: [0.12, 0.03, -0.2], E: [0.37, 0.03, 0], Bs: [0.55, 0.03, 0], C: [0.73, 0.03, 0], N: [0.55, 0.03, 0.55], P: [1.4, 0.03, 0.55], M: [-0.3, 0.03, 0.55], r3a: [0.62, 0.03, -0.88], r3b: [1.24, 0.03, -0.88], la: [1.5, 0.03, -0.5], lc: [1.32, 0.03, -0.5] }; w.pads = pads;
  // battery
  w.battery = g3(); w.battery.add(rbox(0.66, 0.86, 0.4, 0.05, toon({ map: wallTex('#2458b8', 81) }), 0, 0.43, 0)); w.battery.add(rbox(0.665, 0.14, 0.405, 0.03, '#e8a33a', 0, 0.79, 0)); { const l = mesh(new THREE.PlaneGeometry(0.5, 0.34), toon({ map: flatTag('9V', '#ffd84a', '#1d2b4f', 256, 174, 140) }), 0, 0.42, 0.207); w.battery.add(l); } w.battery.add(cyl(0.075, 0.075, 0.1, '#e23b34', -0.16, 0.91, 0, 20)); w.battery.add(cyl(0.09, 0.075, 0.1, '#2b2f38', 0.16, 0.91, 0, 6)); at(w.battery, -1.22, 0, -0.15); B.add(w.battery);
  // buzzer
  w.buzzer = g3(); w.bzBody = g3(); w.buzzer.add(w.bzBody); w.bzBody.add(cyl(0.34, 0.36, 0.36, toon({ map: wallTex('#2c2f3a', 83) }), 0, 0.24, 0, 48)); w.bzBody.add(cyl(0.3, 0.34, 0.05, '#454a58', 0, 0.44, 0, 48)); w.bzBody.add(cyl(0.085, 0.085, 0.02, '#0c0d12', 0, 0.472, 0, 24)); const plus = mesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshBasicMaterial({ map: flatTag('+', '#454a58', '#ffffff', 64, 64, 70) }), -0.2, 0.468, 0.05); plus.rotation.x = -Math.PI / 2; w.bzBody.add(plus); for (const x of [-0.16, 0.16]) w.buzzer.add(cyl(0.02, 0.02, 0.1, '#c9ced6', x, 0.05, 0.3, 8)); at(w.buzzer, -0.04, 0, -0.52); B.add(w.buzzer);
  // transistor
  w.trans = g3(); const s = new THREE.Shape(); s.moveTo(-0.24, 0.1); s.lineTo(0.24, 0.1); s.absarc(0, 0.02, 0.253, 0.32, Math.PI - 0.32, false); s.lineTo(-0.24, 0.1); const ts = new THREE.Shape(); const n = 26; for (let i = 0; i <= n; i++) { const a = -0.42 + ((Math.PI + 0.84) * i) / n; const x = Math.cos(a) * 0.28, y = Math.sin(a) * 0.28; i ? ts.lineTo(x, y) : ts.moveTo(x, y); }
  const tg = new THREE.ExtrudeGeometry(ts, { depth: 0.46, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }); tg.rotateX(-Math.PI / 2); w.trMat = toon({ map: wallTex('#33353f', 85), emissive: '#000000' }); w.trans.add(mesh(tg, w.trMat, 0, 0.4, 0)); const tl = mesh(new THREE.PlaneGeometry(0.42, 0.22), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(320, 168, (g) => { g.fillStyle = '#f2f4fa'; g.font = '800 76px Poppins'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('2N2222', 160, 88); }) }), 0, 0.64, 0.132); w.trLabel = tl; w.trans.add(tl);
  w.legMat = ['E', 'B', 'C'].map(() => toon({ color: '#d5dae2', emissive: '#000000' })); [-0.18, 0, 0.18].forEach((x, i) => { w.trans.add(box(0.055, 0.42, 0.045, w.legMat[i], x, 0.2, 0)); }); at(w.trans, 0.55, 0, 0); B.add(w.trans);
  // resistors, LED
  const gold = '#d9a531', br = '#7a3f1d', bl = '#1c1c22', rd = '#d5322c', or = '#ef7d1a';
  w.r1 = at(resistor(0.85, [br, bl, rd, gold]), 0.975, 0, 0.55); w.r2 = at(resistor(0.85, [br, bl, or, gold]), 0.125, 0, 0.55); w.r3 = at(resistor(0.62, [or, or, br, gold]), 0.93, 0, -0.88); B.add(w.r1, w.r2, w.r3);
  w.led = g3(); w.ledMat = toon({ color: '#e5322b', emissive: '#ff2a10', emissiveIntensity: 0, transparent: true, opacity: 0.93 }); w.led.add(mesh(new THREE.LatheGeometry([[0, 0.26], [0.19, 0.26], [0.19, 0.32], [0.155, 0.33], [0.155, 0.55], [0.13, 0.65], [0.07, 0.7], [0, 0.715]].map(([a, b]) => new THREE.Vector2(a, b)), 32), w.ledMat)); for (const x of [-0.09, 0.09]) w.led.add(cyl(0.02, 0.02, 0.28, '#c9ced6', x, 0.14, 0, 8)); at(w.led, 1.41, 0, -0.5); B.add(w.led); w.halo = noInk(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: canvasTex(256, 256, (g) => { const q = g.createRadialGradient(128, 128, 0, 128, 128, 128); q.addColorStop(0, 'rgba(255,90,50,.9)'); q.addColorStop(0.35, 'rgba(255,50,30,.35)'); q.addColorStop(1, 'rgba(255,40,20,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); }) }))); w.halo.position.set(1.41, 0.5, -0.35); B.add(w.halo);
  // solder blobs
  w.solder = g3(); for (const k of ['zp', 'zn', 'E', 'Bs', 'C', 'N', 'P']) { const b = ball(0.05, '#c3c9d1', ...pads[k]); b.scale.y = 0.55; w.solder.add(b); } B.add(w.solder);
  // -------- wires. board-local unless noted
  const wl = (pts, c, r) => { const m = wire(pts, c, r); B.add(m); return m; }; const p = pads, red = '#e23b34', blk = '#2b2f38', blue = '#2f7de0', yel = '#f2b51d', grn = '#35a853';
  const wd = (x, y, z) => [x - BOARD.x, y - BOARD.y, z - BOARD.z];
  w.W = {
    A: wl([p.bp, [-1.4, 1.35, -0.2], wd(-1.62, 3.25, 1.1), wd(-1.55, 3.85, 0.1), wd(-1.2, 3.82, -0.45), wd(-0.7, 3.8, -0.45), wd(-0.24, 3.76, -0.45)], red, 0.036),
    B: wl([wd(0.24, 3.76, -0.45), wd(0.7, 3.8, -0.45), wd(1.2, 3.82, -0.45), wd(1.55, 3.85, 0.1), wd(1.78, 3.1, 1.2), wd(1.84, 1.9, 2.3), wd(1.66, 1.2, 2.72), p.P], blue, 0.036),
    s2b: wl([p.P, [1.1, 0.12, 0.45], [0.45, 0.14, 0.2], [0, 0.12, 0.05], p.zp], blue), s2c: wl([p.zn, [0.1, 0.1, 0.12], [-0.4, 0.1, 0.3], [-0.72, 0.5, 0.15], [-0.95, 1.1, -0.05], p.bn], blk),
    w1: wl([p.bp, [-1.3, 1.22, -0.35], [-0.8, 0.95, -0.5], [-0.62, 0.3, -0.35], [-0.4, 0.09, -0.15], p.zp], red), w2: wl([p.zn, [0.22, 0.1, -0.12], [0.42, 0.13, -0.36], [0.68, 0.13, -0.34], p.C], yel),
    w3: wl([p.E, [0.2, 0.09, 0.16], [-0.3, 0.09, 0.2], [-0.66, 0.35, 0.2], [-0.92, 1.12, 0.0], p.bn], blk), nb: wl([p.N, [0.55, 0.1, 0.3], p.Bs], blue), j0: wl([p.P, [1.2, 0.11, 0.55], [0.8, 0.11, 0.55], p.N], blue),
    w4: wl([p.M, [-0.5, 0.1, 0.52], [-0.78, 0.45, 0.35], [-0.98, 1.16, 0.06], p.bn], blk),
    w5: wl([p.zp, [-0.45, 0.09, -0.3], [-0.52, 0.09, -0.8], [-0.1, 0.09, -1.02], [0.4, 0.09, -0.98], p.r3a], red), w6: wl([p.r3b, [1.45, 0.09, -0.85], [1.58, 0.09, -0.65], p.la], red), w7: wl([p.lc, [1.15, 0.1, -0.42], [0.9, 0.1, -0.22], p.C], yel),
  };
  // -------- hands
  w.pinch = add(makeHand('pinch')); w.point = add(makeHand('point')); w.pinch2 = add(makeHand('pinch'));
  // -------- ghost for the 2 a.m. gag, mains plug for the safety line
  w.ghost = g3(); w.ghost.add(mesh(new THREE.LatheGeometry([[0, 0.62], [0.16, 0.59], [0.28, 0.48], [0.33, 0.3], [0.35, 0], [0.4, -0.3], [0.36, -0.36], [0.3, -0.28], [0, -0.28]].map(([a, b]) => new THREE.Vector2(a, b)), 32), new THREE.MeshToonMaterial({ color: '#f4f7ff', emissive: '#8fa6e8', emissiveIntensity: 0.5, side: THREE.DoubleSide }))); for (const x of [-0.11, 0.11]) { const e = ball(0.05, '#16182a', x, 0.34, 0.29); e.scale.y = 1.5; w.ghost.add(e); } { const m = ball(0.06, '#16182a', 0, 0.16, 0.32); m.scale.set(1, 1.3, 0.6); w.ghost.add(m); } add(w.ghost);
  w.plug = g3(); { const c = toon({ map: wallTex('#f2eee4', 91) }); w.plug.add(rbox(0.72, 0.62, 0.42, 0.16, c, 0, 0.45, 0)); for (const [x, y, l] of [[-0.17, 0, 0.34], [0.17, 0, 0.34], [0, 0.0, 0.42]]) w.plug.add(cyl(0.05, 0.05, l, '#d9a531', x, 0.02, x === 0 ? 0.12 : -0.08, 16)); w.plug.add(cyl(0.12, 0.17, 0.25, '#d8d2c2', 0, 0.86, 0, 20)); const c2 = wire([[0, 0.95, 0], [0.05, 1.6, 0], [-0.1, 3, -0.3], [0, 6, -0.6]], '#2b2f38', 0.07); c2.grow(1); w.plug.add(c2); } add(w.plug);
  // -------- aunty's courtyard
  const Y = add(at(g3(), YARD, 0, 0)); w.yard = Y; const yf = mesh(new THREE.PlaneGeometry(16, 14), toon({ map: floorTex('#dfc9a0', '#9c8f5e', 22, 8) }), 0, 0, 1); yf.rotation.x = -Math.PI / 2; Y.add(yf);
  const yh = house(9, 5.4, 1, '#3f6fc4', 46, { wins: 2 }); at(yh, 0, 0, -3.4); Y.add(yh); Y.add(box(1.15, 2.2, 0.14, toon({ map: woodTex('#8a4f2a', '#4d2814', 5, 2) }), 0, 1.1, -2.86)); for (let i = 0; i < 9; i++) Y.add(ball(0.09, i % 2 ? '#f07a1c' : '#f2b51d', -0.6 + i * 0.15, 2.3 - Math.sin((i / 8) * 3.14) * 0.16, -2.75));
  Y.add(box(0.3, 2.2, 6, toon({ map: wallTex('#e9b23f', 32, { cracks: 6, a: 0.09 }) }), -3.4, 1.1, 0)); Y.add(box(0.3, 2.2, 6, toon({ map: brickTex('#b8553a', '#d8c3a0', 54, 6, 6) }), 3.4, 1.1, 0));
  for (const [x, z, q, c] of [[-2.7, -2.2, 11, '#f2b51d'], [2.6, -2.3, 12, '#e0344f'], [1.7, -2.5, 13, '#f07a9c']]) Y.add(at(plant(q, c), x, 0, z));
  for (const x of [-2.1, 2.1]) { Y.add(cyl(0.055, 0.065, 3, toon({ map: woodTex('#a8713c', '#6b4020', 7) }), x, 1.5, 0, 14)); } const rope = wire([[-2.1, 2.85, 0], [-1, 2.74, 0], [0, 2.7, 0], [1, 2.74, 0], [2.1, 2.85, 0]], '#e8dcc0', 0.02); rope.grow(1); Y.add(rope);
  w.saris = [sari(1.15, 1.75, '#e0357e', '#ffd84a', '#7a1fa0', 1), sari(1.15, 1.6, '#18a08a', '#fff0b0', '#e0601c', 2), sari(1.05, 1.8, '#f08a1c', '#fff3c9', '#c01f3f', 3)]; w.saris.forEach((q, i) => { at(q, -1.28 + i * 1.28, 2.72, 0); Y.add(q); for (const dx of [-0.42, 0.42]) Y.add(box(0.05, 0.16, 0.07, i % 2 ? '#e23b34' : '#2f7de0', q.position.x + dx, 2.74, 0)); });
  w.fall = g3(); [[-1.5, 0.1], [-0.75, 0.16], [0.15, 0.2], [0.95, 0.13], [1.55, 0.16]].forEach(([x, r], i) => { const cv = new THREE.CatmullRomCurve3([V(x - 0.1, 7.5, -0.2), V(x, 5.5, 0), V(x + 0.03, 4, 0.06), V(x, 3.2, 0.08), V(x, 2.72, 0.1)]); const g = new THREE.TubeGeometry(cv, 50, r * 0.72, 12); lump(g, cv, i * 2.3); const u = g.attributes.uv; for (let q = 0; q < u.count; q++) { const X = u.getX(q); u.setXY(q, u.getY(q), -X * 4); } w.fall.add(mesh(g, stMat)); }); Y.add(w.fall);
  w.wag = makeHand('point', { bangles: true, sleeve: '#7a1fa0', skin: '#bd7f52' }); w.thumb = makeHand('thumb', { bangles: true, sleeve: '#7a1fa0', skin: '#bd7f52' }); Y.add(w.wag, w.thumb);
  w.bucket = mesh(new THREE.LatheGeometry([[0, 0], [0.26, 0], [0.36, 0.55], [0.39, 0.55], [0.39, 0.6], [0.33, 0.6], [0.25, 0.06], [0, 0.06]].map(([a, b]) => new THREE.Vector2(a, b)), 32), toon({ color: '#e23b34', side: THREE.DoubleSide }), 1.75, 0, 1.1); Y.add(w.bucket);
  // -------- instanced pools: current dots, droplets, puffs
  const pool = (geo, mat, n, ink = true) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; if (!ink) m.layers.set(1); add(m); const o = new THREE.Object3D(); m.put = (v, s, sy = s) => { if (m.count >= n) return; o.position.copy(v); o.scale.set(s, sy, s); o.updateMatrix(); m.setMatrixAt(m.count++, o.matrix); m.instanceMatrix.needsUpdate = true; }; return m; };
  const sp = new THREE.SphereGeometry(1, 14, 10); w.dots = { y: pool(sp, new THREE.MeshBasicMaterial({ color: '#ffe23a' }), 700), b: pool(sp, new THREE.MeshBasicMaterial({ color: '#7af0ff' }), 300), r: pool(sp, new THREE.MeshBasicMaterial({ color: '#ff4a2a' }), 400) }; w.drops = pool(sp, toon({ color: '#8fd0ff', emissive: '#2a7ab8', emissiveIntensity: 0.35 }), 500); w.puffs = pool(new THREE.IcosahedronGeometry(1, 3), toon('#8b8790'), 80); w.sparks = pool(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: '#fff07a', transparent: true }), 60, false);
  w.sparks.renderOrder = 6; w.pools = [w.dots.y, w.dots.b, w.dots.r, w.drops, w.puffs, w.sparks];
  return w;
}
