// ============================================================================
// Explosions, fire and smoke on the 3D bench. Every moving piece is made once
// and reused, so a blast never allocates or compiles in the middle of a frame.
// ============================================================================

import * as THREE from 'three';
import type { PerfTier } from '../../utils/devicePerf';
import { getSoftTexture } from './benchScene';

/** A part that keeps smoking */
export interface SmokeSource {
  x: number;
  z: number;
  /** Puffs per second */
  rate: number;
  /** 0 = thin grey wisp, 1 = thick black smoke with glowing embers */
  heat: number;
}

type PuffKind = 'smoke' | 'fire' | 'flash';

interface Puff {
  sprite: THREE.Sprite;
  kind: PuffKind;
  velocity: THREE.Vector3;
  age: number;
  life: number;
  size: number;
  growth: number;
  opacity: number;
  spin: number;
  /** Seconds to wait before it shows */
  delay: number;
}

interface Chunk {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  rotation: THREE.Euler;
  spin: THREE.Vector3;
  scale: THREE.Vector3;
  age: number;
  life: number;
}

const FIRE = [
  [0, new THREE.Color(0xfff6cf)],
  [0.25, new THREE.Color(0xffc23d)],
  [0.55, new THREE.Color(0xf2600c)],
  [1, new THREE.Color(0x4a1206)],
] as const;

const LIMITS: Record<PerfTier, { puffs: number; sparks: number; chunks: number }> = {
  low: { puffs: 26, sparks: 18, chunks: 8 },
  mid: { puffs: 54, sparks: 40, chunks: 16 },
  high: { puffs: 90, sparks: 64, chunks: 24 },
};

const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const between = (a: number, b: number) => a + Math.random() * (b - a);

let puffTexture: THREE.CanvasTexture | null = null;

/** Lumpy cloud: many soft blobs, so smoke does not look like blurred circles */
function getPuffTexture(): THREE.CanvasTexture {
  if (puffTexture) return puffTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  for (let i = 0; i < 46; i++) {
    const angle = Math.random() * Math.PI * 2;
    const reach = Math.sqrt(Math.random()) * 34;
    const r = between(12, 27);
    const x = 64 + Math.cos(angle) * reach;
    const y = 64 + Math.sin(angle) * reach;
    const shade = Math.round(between(165, 255));
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${shade},${shade},${shade},0.34)`);
    g.addColorStop(1, `rgba(${shade},${shade},${shade},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  puffTexture = new THREE.CanvasTexture(canvas);
  puffTexture.colorSpace = THREE.SRGBColorSpace;
  puffTexture.userData = { shared: true };
  return puffTexture;
}

export class BlastFx {
  readonly group = new THREE.Group();
  private readonly puffs: Puff[] = [];
  private readonly sparks: Chunk[];
  private readonly chunks: Chunk[];
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly chunkMesh: THREE.InstancedMesh;
  private readonly ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly floorGlow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly bolts: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private blastAge = Infinity;
  private blastPower = 1;
  private sources: SmokeSource[] = [];
  private owed: number[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly quaternion = new THREE.Quaternion();
  private readonly direction = new THREE.Vector3();
  private readonly stretch = new THREE.Vector3();

  constructor(tier: PerfTier) {
    const limits = LIMITS[tier];
    this.group.name = 'blast_fx';

    for (let i = 0; i < limits.puffs; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: getPuffTexture(), transparent: true, depthWrite: false }));
      sprite.visible = false;
      sprite.raycast = () => {};
      this.group.add(sprite);
      this.puffs.push({ sprite, kind: 'smoke', velocity: new THREE.Vector3(), age: 1, life: 0, size: 1, growth: 0, opacity: 0, spin: 0, delay: 0 });
    }

    const chunk = (): Chunk => ({
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      rotation: new THREE.Euler(),
      spin: new THREE.Vector3(),
      scale: new THREE.Vector3(1, 1, 1),
      age: 1,
      life: 0,
    });
    this.sparks = Array.from({ length: limits.sparks }, chunk);
    this.chunks = Array.from({ length: limits.chunks }, chunk);

    const glow = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    this.sparkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1, 0.05), new THREE.MeshBasicMaterial({ color: 0xffd27a, ...glow }), limits.sparks);
    this.chunkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), limits.chunks);
    const shades = [0x17181a, 0x2a211c, 0x8d9299, 0x6e1f14].map((c) => new THREE.Color(c));
    for (let i = 0; i < limits.chunks; i++) this.chunkMesh.setColorAt(i, shades[i % shades.length]);

    const ringGeo = new THREE.RingGeometry(0.93, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffe2b0, ...glow }));
    const glowGeo = new THREE.PlaneGeometry(1, 1);
    glowGeo.rotateX(-Math.PI / 2);
    this.floorGlow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ map: getSoftTexture(), color: 0xff8a2b, ...glow }));
    const boltGeo = new THREE.BufferGeometry();
    boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9 * 6 * 2 * 3), 3));
    this.bolts = new THREE.LineSegments(boltGeo, new THREE.LineBasicMaterial({ color: 0xbfe6ff, ...glow }));

    for (const mesh of [this.sparkMesh, this.chunkMesh, this.ring, this.floorGlow, this.bolts]) {
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.raycast = () => {};
      this.group.add(mesh);
    }
  }

  /** True while anything moves or is about to */
  get active(): boolean {
    return (
      this.sources.length > 0 ||
      this.blastAge < 3 ||
      this.puffs.some((p) => p.age < p.life) ||
      this.sparks.some((s) => s.age < s.life) ||
      this.chunks.some((c) => c.age < c.life)
    );
  }

  /** The fast part of an explosion, which deserves every frame */
  get blasting(): boolean {
    return this.blastAge < 1.5;
  }

  /** Parts that smoke from now on; replaces the earlier list */
  setSmoke(sources: SmokeSource[]): void {
    this.sources = sources;
    this.owed.length = sources.length;
    for (let i = 0; i < sources.length; i++) this.owed[i] ??= 0;
  }

  explode(x: number, z: number, power = 1): void {
    this.blastAge = 0;
    this.blastPower = power;
    this.ring.position.set(x, 0.06, z);
    this.floorGlow.position.set(x, 0.05, z);

    this.puff('flash', x, 1, z, { life: 0.16, size: 5 * power, growth: 10, opacity: 1 });
    for (let i = 0; i < 9; i++) {
      const angle = Math.random() * Math.PI * 2;
      const out = between(0.8, 3.2) * power;
      this.puff('fire', x + Math.cos(angle) * 0.3, between(0.5, 1.2), z + Math.sin(angle) * 0.3, {
        velocity: [Math.cos(angle) * out, between(1.2, 4.6) * power, Math.sin(angle) * out],
        life: between(0.5, 1.1),
        size: between(0.9, 1.6) * power,
        growth: between(2.2, 3.8) * power,
        opacity: 0.95,
      });
    }
    // Black smoke rolls out of the fireball
    for (let i = 0; i < 16; i++) {
      const angle = Math.random() * Math.PI * 2;
      const out = between(0.3, 1.5) * power;
      this.puff('smoke', x + Math.cos(angle) * 0.4, between(0.6, 1.6), z + Math.sin(angle) * 0.4, {
        velocity: [Math.cos(angle) * out, between(1.4, 3.6), Math.sin(angle) * out],
        life: between(1.8, 3.4),
        size: between(1, 1.7) * power,
        growth: between(1, 1.7),
        opacity: between(0.6, 0.85),
        delay: between(0.08, 0.45),
        shade: between(0.05, 0.2),
      });
    }

    for (const s of this.sparks) {
      const angle = Math.random() * Math.PI * 2;
      const speed = between(3, 11) * power;
      s.position.set(x, 0.9, z);
      s.velocity.set(Math.cos(angle) * speed, between(2, 10) * power, Math.sin(angle) * speed);
      s.age = 0;
      s.life = between(0.45, 1.1);
    }
    for (const c of this.chunks) {
      const angle = Math.random() * Math.PI * 2;
      const speed = between(1.5, 6) * power;
      c.position.set(x, 0.9, z);
      c.velocity.set(Math.cos(angle) * speed, between(3, 8.5) * power, Math.sin(angle) * speed);
      c.rotation.set(between(0, 6), between(0, 6), between(0, 6));
      c.spin.set(between(-14, 14), between(-14, 14), between(-14, 14));
      c.scale.set(between(0.1, 0.34), between(0.03, 0.1), between(0.08, 0.26)).multiplyScalar(power);
      c.age = 0;
      c.life = between(2, 3);
    }
    this.strikeBolts(x, z, power);
  }

  private strikeBolts(x: number, z: number, power: number): void {
    const points = this.bolts.geometry.getAttribute('position') as THREE.BufferAttribute;
    const at = new THREE.Vector3();
    let n = 0;
    for (let b = 0; b < 9; b++) {
      const heading = new THREE.Vector3(between(-1, 1), between(-0.15, 1), between(-1, 1)).normalize().multiplyScalar(0.5 * power);
      at.set(x, 1, z);
      for (let i = 0; i < 6; i++) {
        points.setXYZ(n++, at.x, at.y, at.z);
        at.add(heading);
        at.x += between(-0.28, 0.28);
        at.y = Math.max(0.08, at.y + between(-0.28, 0.28));
        at.z += between(-0.28, 0.28);
        points.setXYZ(n++, at.x, at.y, at.z);
      }
    }
    points.needsUpdate = true;
  }

  private puff(
    kind: PuffKind,
    x: number,
    y: number,
    z: number,
    o: { velocity?: [number, number, number]; life: number; size: number; growth: number; opacity: number; delay?: number; shade?: number }
  ): void {
    // Take a finished one, or the oldest smoke when all are busy
    let slot: Puff | null = null;
    for (const p of this.puffs) {
      if (p.age >= p.life) {
        slot = p;
        break;
      }
      if (p.kind === 'smoke' && kind !== 'smoke' && (!slot || p.age / p.life > slot.age / slot.life)) slot = p;
    }
    if (!slot) return;
    const mat = slot.sprite.material;
    slot.kind = kind;
    slot.sprite.position.set(x, y, z);
    slot.sprite.visible = false;
    slot.velocity.set(...(o.velocity ?? [0, 0, 0]));
    slot.age = 0;
    slot.life = o.life;
    slot.size = o.size;
    slot.growth = o.growth;
    slot.opacity = o.opacity;
    slot.delay = o.delay ?? 0;
    slot.spin = between(-0.7, 0.7);
    mat.rotation = Math.random() * Math.PI * 2;
    mat.map = kind === 'flash' ? getSoftTexture() : getPuffTexture();
    mat.blending = kind === 'smoke' ? THREE.NormalBlending : THREE.AdditiveBlending;
    slot.sprite.renderOrder = kind === 'smoke' ? 20 : 21;
    if (kind === 'flash') mat.color.set(0xfff3d6);
    if (kind === 'smoke') mat.color.setScalar(o.shade ?? 0.4);
  }

  update(delta: number): void {
    this.sources.forEach((s, i) => {
      this.owed[i] = Math.min(3, this.owed[i] + s.rate * delta);
      while (this.owed[i] >= 1) {
        this.owed[i]--;
        this.puff('smoke', s.x + between(-0.35, 0.35), between(0.9, 1.5), s.z + between(-0.25, 0.25), {
          velocity: [between(-0.25, 0.25), between(1.1, 2.1) + s.heat * 0.8, between(-0.25, 0.25)],
          life: between(1.5, 2.6),
          size: between(0.8, 1.2) + s.heat * 0.7,
          growth: between(0.7, 1.2) + s.heat * 0.5,
          opacity: 0.6 + s.heat * 0.3,
          shade: 0.62 - s.heat * 0.52,
        });
        if (Math.random() < s.heat * 0.4) {
          this.puff('fire', s.x + between(-0.5, 0.5), between(0.8, 1.6), s.z + between(-0.3, 0.3), {
            velocity: [0, between(1, 2), 0],
            life: between(0.2, 0.4),
            size: between(0.35, 0.8),
            growth: 0.8,
            opacity: 0.9,
          });
        }
      }
    });

    for (const p of this.puffs) {
      if (p.age >= p.life) continue;
      if (p.delay > 0) {
        p.delay -= delta;
        continue;
      }
      p.age += delta;
      const t = p.age / p.life;
      const { sprite } = p;
      const mat = sprite.material;
      sprite.visible = t < 1;
      if (t >= 1) continue;
      sprite.position.addScaledVector(p.velocity, delta);
      const drag = Math.exp(-delta * (p.kind === 'fire' ? 3.2 : 1.1));
      p.velocity.x *= drag;
      p.velocity.z *= drag;
      p.velocity.y *= Math.exp(-delta * 0.7);
      sprite.scale.setScalar(p.size + p.growth * p.age);
      mat.rotation += p.spin * delta;
      if (p.kind === 'smoke') {
        mat.opacity = p.opacity * Math.min(1, t * 7) * (1 - t) ** 1.2;
      } else {
        mat.opacity = p.opacity * (1 - t) ** (p.kind === 'fire' ? 0.8 : 1.5);
        if (p.kind === 'fire') {
          const next = FIRE.findIndex(([at]) => at >= t);
          const [from, a] = FIRE[Math.max(0, next - 1)];
          const [to, b] = FIRE[Math.max(1, next)];
          mat.color.lerpColors(a, b, (t - from) / (to - from));
        }
      }
    }

    this.moveSparks(delta);
    this.moveChunks(delta);

    this.blastAge += delta;
    const age = this.blastAge;
    this.ring.visible = age < 0.45;
    this.ring.scale.setScalar((0.6 + age * 15) * this.blastPower);
    this.ring.material.opacity = Math.max(0, 1 - age / 0.45) * 0.5;
    this.floorGlow.visible = age < 0.9;
    this.floorGlow.scale.setScalar(13 * this.blastPower);
    this.floorGlow.material.opacity = Math.max(0, 1 - age / 0.9) ** 1.6;
    this.bolts.visible = age < 0.24 && Math.random() < 0.8;
  }

  private moveSparks(delta: number): void {
    let alive = false;
    this.sparks.forEach((s, i) => {
      s.age += delta;
      if (s.age >= s.life) {
        this.sparkMesh.setMatrixAt(i, ZERO);
        return;
      }
      alive = true;
      s.velocity.y -= 17 * delta;
      s.position.addScaledVector(s.velocity, delta);
      if (s.position.y < 0.06) {
        s.position.y = 0.06;
        s.velocity.y *= -0.4;
        s.velocity.x *= 0.7;
        s.velocity.z *= 0.7;
      }
      // Streak along the way it flies, thinner as it cools
      const fade = 1 - s.age / s.life;
      const speed = s.velocity.length();
      this.quaternion.setFromUnitVectors(UP, this.direction.copy(s.velocity).divideScalar(speed || 1));
      this.stretch.set(fade, 0.08 + speed * 0.045, fade);
      this.sparkMesh.setMatrixAt(i, this.matrix.compose(s.position, this.quaternion, this.stretch));
    });
    this.sparkMesh.visible = alive;
    if (alive) this.sparkMesh.instanceMatrix.needsUpdate = true;
  }

  private moveChunks(delta: number): void {
    let alive = false;
    this.chunks.forEach((c, i) => {
      c.age += delta;
      if (c.age >= c.life) {
        this.chunkMesh.setMatrixAt(i, ZERO);
        return;
      }
      alive = true;
      c.velocity.y -= 19 * delta;
      c.position.addScaledVector(c.velocity, delta);
      if (c.position.y < 0.08) {
        c.position.y = 0.08;
        c.velocity.multiplyScalar(0.5);
        c.velocity.y = Math.abs(c.velocity.y) > 0.8 ? Math.abs(c.velocity.y) : 0;
        c.spin.multiplyScalar(0.45);
      }
      c.rotation.x += c.spin.x * delta;
      c.rotation.y += c.spin.y * delta;
      c.rotation.z += c.spin.z * delta;
      const shrink = Math.min(1, (c.life - c.age) / 0.4);
      this.stretch.copy(c.scale).multiplyScalar(shrink);
      this.chunkMesh.setMatrixAt(i, this.matrix.compose(c.position, this.quaternion.setFromEuler(c.rotation), this.stretch));
    });
    this.chunkMesh.visible = alive;
    if (alive) this.chunkMesh.instanceMatrix.needsUpdate = true;
  }
}
