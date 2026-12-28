import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { drawMatTile, MAT_TILE_PX, MAT_TILE_UNITS } from '../../rendering/matTexture';
import type { PerfTier } from '../../utils/devicePerf';
import type { BoardThemeVisuals } from '../../services/gameProgressService';

/** Mat footprint in grid units */
export const MAT_WIDTH = 60;
export const MAT_DEPTH = 48;

/** Draws once into a canvas and wraps it as a colour texture */
export function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Studio reflections so metal, glass and plastic read as real materials */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer, tier: PerfTier): THREE.Texture | null {
  if (tier === 'low') return null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04, 0.1, 100, { size: tier === 'mid' ? 128 : 256 }).texture;
  room.dispose();
  pmrem.dispose();
  return env;
}

function drawWood(ctx: CanvasRenderingContext2D): void {
  const { width: w, height: h } = ctx.canvas;
  const planks = 5;
  const ph = h / planks;
  for (let p = 0; p < planks; p++) {
    const l = 40 + (p * 37) % 9;
    ctx.fillStyle = `hsl(29, 38%, ${l}%)`;
    ctx.fillRect(0, p * ph, w, ph);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, p * ph, w, ph);
    ctx.clip();
    for (let i = 0; i < 70; i++) {
      const y = p * ph + Math.random() * ph;
      ctx.strokeStyle = `rgba(${i % 3 ? '60,34,14' : '255,226,184'},${0.05 + Math.random() * 0.12})`;
      ctx.lineWidth = 0.6 + Math.random() * 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + (Math.random() - 0.5) * 14, w * 0.7, y + (Math.random() - 0.5) * 14, w, y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(30,16,6,0.55)';
    ctx.fillRect(0, p * ph, w, 2);
  }
}

/** Solder spool, screwdriver and an ESD label resting at the back of the mat */
function buildBenchProps(tier: PerfTier): THREE.Group {
  const props = new THREE.Group();
  props.name = 'bench_props';
  const shadows = tier !== 'low';
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadows;
    props.add(m);
    return m;
  };

  // Solder spool
  const spoolPlastic = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5 });
  const solder = new THREE.MeshStandardMaterial({ color: 0xc3c8ce, metalness: tier === 'low' ? 0.3 : 0.9, roughness: 0.34 });
  add(new THREE.CylinderGeometry(1.7, 1.7, 0.16, 32), spoolPlastic, -9, 0.08, -18.5);
  add(new THREE.CylinderGeometry(1.7, 1.7, 0.16, 32), spoolPlastic, -9, 1.78, -18.5);
  const coil: THREE.Vector2[] = [];
  for (let i = 0; i <= 44; i++) coil.push(new THREE.Vector2(1.34 + (i % 2) * 0.06, 0.16 + (i / 44) * 1.54));
  add(new THREE.LatheGeometry(coil, 32), solder, -9, 0, -18.5);

  // Screwdriver
  const driver = new THREE.Group();
  const handleProfile: [number, number][] = [
    [0, 0], [0.34, 0.04], [0.46, 0.3], [0.46, 1.5], [0.34, 1.8], [0.44, 2.2], [0.44, 2.6], [0.2, 2.9], [0, 2.9],
  ];
  const handle = new THREE.Mesh(
    new THREE.LatheGeometry(handleProfile.map(([r, y]) => new THREE.Vector2(r, y)), 14),
    new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.36 })
  );
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.6, 12), solder);
  shaft.position.y = 4.7;
  driver.add(handle, shaft);
  driver.rotation.z = -Math.PI / 2 + 0.02;
  driver.rotation.y = 0.35;
  driver.position.set(2.5, 0.47, -18);
  driver.traverse((o) => {
    o.castShadow = shadows;
  });
  props.add(driver);

  // Printed ESD label on the mat
  const label = makeCanvasTexture(512, 160, (ctx) => {
    ctx.fillStyle = '#e8b400';
    ctx.fillRect(0, 0, 512, 160);
    ctx.fillStyle = '#15171a';
    ctx.beginPath();
    ctx.moveTo(82, 22);
    ctx.lineTo(146, 136);
    ctx.lineTo(18, 136);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8b400';
    ctx.font = 'bold 74px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', 82, 126);
    ctx.fillStyle = '#15171a';
    ctx.textAlign = 'left';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText('ESD SAFE MAT', 168, 74);
    ctx.font = '27px sans-serif';
    ctx.fillText('Ground before handling ICs', 168, 116);
  });
  const labelMesh = add(new THREE.PlaneGeometry(5.4, 1.7), new THREE.MeshStandardMaterial({ map: label, roughness: 0.6 }), -3.6, 0.012, -20.4);
  labelMesh.rotation.x = -Math.PI / 2;
  labelMesh.castShadow = false;
  return props;
}

export interface BenchSurface {
  group: THREE.Group;
  applyTheme(theme: BoardThemeVisuals): void;
}

/** Lab bench: a wooden top with a rubber mat, or the flat themed mats from the Sparks Store */
export function buildBench(tier: PerfTier, maxAnisotropy: number): BenchSurface {
  const shadows = tier !== 'low';
  const group = new THREE.Group();
  group.name = 'workbench_table';

  const matMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const mat = new THREE.Mesh(new THREE.BoxGeometry(MAT_WIDTH, 0.36, MAT_DEPTH), matMat);
  mat.position.y = -0.18;
  mat.receiveShadow = shadows;
  group.add(mat);

  // Themed mats keep the metal frame with standoffs
  const themed = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ metalness: tier === 'low' ? 0.3 : 0.85, roughness: 0.3 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(MAT_WIDTH + 1.8, 0.56, MAT_DEPTH + 1.8), frameMat);
  frame.position.y = -0.38;
  themed.add(frame);
  const dotCoords: number[] = [];
  for (let x = -26; x <= 26; x++) for (let z = -20; z <= 20; z++) dotCoords.push(x, 0.02, z);
  const dotsGeo = new THREE.BufferGeometry();
  dotsGeo.setAttribute('position', new THREE.Float32BufferAttribute(dotCoords, 3));
  const dotsMat = new THREE.PointsMaterial({ size: 0.08, transparent: true });
  themed.add(new THREE.Points(dotsGeo, dotsMat));
  group.add(themed);
  let grid: THREE.GridHelper | null = null;

  // The real bench is only built when it is first shown
  let real: { group: THREE.Group; matTex: THREE.Texture } | null = null;
  const ensureReal = () => {
    if (real) return real;
    const g = new THREE.Group();
    const wood = makeCanvasTexture(1024, 1024, drawWood);
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
    wood.repeat.set(3, 3);
    wood.anisotropy = maxAnisotropy;
    const top = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 150),
      new THREE.MeshStandardMaterial({ map: wood, roughness: 0.55 })
    );
    top.rotation.x = -Math.PI / 2;
    top.position.y = -0.37;
    top.receiveShadow = shadows;
    g.add(top, buildBenchProps(tier));
    group.add(g);

    const matTex = makeCanvasTexture(MAT_TILE_PX, MAT_TILE_PX, drawMatTile);
    matTex.wrapS = matTex.wrapT = THREE.RepeatWrapping;
    matTex.repeat.set(MAT_WIDTH / MAT_TILE_UNITS, MAT_DEPTH / MAT_TILE_UNITS);
    matTex.offset.y = 0.2; // Puts the bold line on z = 0
    matTex.anisotropy = maxAnisotropy;
    matTex.userData = { shared: true };
    real = { group: g, matTex };
    return real;
  };

  return {
    group,
    applyTheme(theme) {
      const realistic = Boolean(theme.realistic);
      themed.visible = !realistic;
      if (realistic) ensureReal();
      if (real) real.group.visible = realistic;

      matMat.map = realistic && real ? real.matTex : null;
      matMat.color.setHex(realistic ? 0xffffff : theme.matHex);
      matMat.metalness = tier === 'low' ? 0 : theme.matMetalness;
      matMat.roughness = theme.matRoughness;
      matMat.envMapIntensity = 0.45;
      matMat.needsUpdate = true;

      frameMat.color.setHex(theme.frameHex);
      dotsMat.color.setHex(theme.dotsHex);
      dotsMat.opacity = theme.dotsOpacity;

      if (grid) {
        themed.remove(grid);
        grid.geometry.dispose();
        (grid.material as THREE.Material).dispose();
        grid = null;
      }
      if (!realistic) {
        grid = new THREE.GridHelper(56, 56, theme.gridPrimaryHex, theme.gridSecondaryHex);
        grid.position.y = 0.012;
        const m = grid.material as THREE.Material;
        m.transparent = true;
        m.opacity = theme.gridOpacity;
        themed.add(grid);
      }
    },
  };
}

let eyeletTexture: THREE.CanvasTexture | null = null;
/** Metal socket seen from above; also used, tinted, to highlight pins while wiring */
export function getEyeletTexture(): THREE.CanvasTexture {
  if (eyeletTexture) return eyeletTexture;
  eyeletTexture = makeCanvasTexture(128, 128, (ctx) => {
    ctx.clearRect(0, 0, 128, 128);
    const halo = ctx.createRadialGradient(64, 64, 30, 64, 64, 62);
    halo.addColorStop(0, 'rgba(255,255,255,0.55)');
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 128, 128);
    const ring = ctx.createLinearGradient(28, 28, 100, 100);
    ring.addColorStop(0, '#ffffff');
    ring.addColorStop(0.5, '#b9b9b9');
    ring.addColorStop(1, '#ededed');
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(64, 64, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#141414';
    ctx.beginPath();
    ctx.arc(64, 64, 17, 0, Math.PI * 2);
    ctx.fill();
  });
  eyeletTexture.userData = { shared: true };
  return eyeletTexture;
}

let softTexture: THREE.CanvasTexture | null = null;
/** Soft round falloff used for light pools, glows, smoke and scorch marks */
export function getSoftTexture(): THREE.CanvasTexture {
  if (softTexture) return softTexture;
  softTexture = makeCanvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.5)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.13)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  softTexture.userData = { shared: true };
  return softTexture;
}
