import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CircuitComponent, ComponentType, SimulationResult } from '../../types/circuit';
import { COMPONENT_REGISTRY } from '../../engine/ComponentRegistry';
import type { PerfTier } from '../../utils/devicePerf';
import { getSoftTexture, makeCanvasTexture } from './benchScene';

export interface Build3DOptions {
  perfTier?: PerfTier;
  allowPointLight?: boolean;
  /** Icon thumbnails leave out glows and light pools, which would throw off their framing */
  forIcon?: boolean;
}

type Vec3 = [number, number, number];

// ---------------------------------------------------------------------------
// PRINTED LABELS (cached: the same label is reused across rebuilds)
// ---------------------------------------------------------------------------
const MAX_LABELS = 64;
const labelCache = new Map<string, THREE.CanvasTexture>();

function label(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const hit = labelCache.get(key);
  if (hit) return hit;
  if (labelCache.size >= MAX_LABELS) {
    const oldest = labelCache.keys().next().value as string;
    labelCache.get(oldest)?.dispose();
    labelCache.delete(oldest);
  }
  const tex = makeCanvasTexture(w, h, draw);
  tex.userData = { shared: true };
  labelCache.set(key, tex);
  return tex;
}

function text(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'center',
  weight = 'bold'
): void {
  ctx.font = `${weight} ${size}px Arial, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** 0.0001 F -> "100µF" */
function engineering(value: number, unit: string): string {
  const steps: [number, string][] = [[1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
  const [scale, prefix] = steps.find(([s]) => Math.abs(value) >= s * 0.9999) ?? [1, ''];
  return `${parseFloat((value / scale).toPrecision(3))}${prefix}${unit}`;
}

// ---------------------------------------------------------------------------
// RESISTOR COLOUR CODE
// ---------------------------------------------------------------------------
const BAND_COLORS: number[] = [
  0x111827, // 0 Black
  0x78350f, // 1 Brown
  0xdc2626, // 2 Red
  0xea580c, // 3 Orange
  0xeab308, // 4 Yellow
  0x16a34a, // 5 Green
  0x2563eb, // 6 Blue
  0x9333ea, // 7 Violet
  0x64748b, // 8 Gray
  0xf8fafc, // 9 White
];
const GOLD_BAND = 0xc9962e;

export function getResistorColorBands(resistance: number = 330): number[] {
  if (resistance <= 0) return [BAND_COLORS[0], BAND_COLORS[0], BAND_COLORS[0], GOLD_BAND];
  const rStr = Math.round(resistance).toString();
  const digit = (n: number) => BAND_COLORS[Math.min(9, Math.max(0, n))];
  return [
    digit(parseInt(rStr[0], 10) || 1),
    digit(parseInt(rStr[1] ?? '0', 10)),
    digit(Math.max(0, rStr.length - 2)),
    GOLD_BAND, // 5% tolerance
  ];
}

// ---------------------------------------------------------------------------
// SHARED BUILDING BLOCKS
// ---------------------------------------------------------------------------
const LED_COLORS: Record<string, number> = {
  red: 0xef2b2b,
  green: 0x22c55e,
  blue: 0x3b82f6,
  yellow: 0xeab308,
  amber: 0xf97316,
};

/** Everything one component build needs: tier-aware materials and mesh helpers */
class PartKit {
  readonly group = new THREE.Group();
  readonly tier: PerfTier;
  readonly segs: number;
  readonly blown: boolean;
  private leadMat: THREE.MeshStandardMaterial | null = null;

  constructor(tier: PerfTier, blown: boolean) {
    this.tier = tier;
    this.blown = blown;
    this.segs = tier === 'low' ? 12 : tier === 'mid' ? 20 : 32;
  }

  /** Polished metal. Without reflections (low tier) full metalness would render black. */
  metal(color: number, roughness = 0.25): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness: this.tier === 'low' ? 0.25 : 0.95 });
  }

  /** Moulded body; turns to charred plastic once the part has burnt out */
  body(color: number, roughness = 0.45): THREE.MeshStandardMaterial {
    if (this.blown) return new THREE.MeshStandardMaterial({ color: 0x191412, roughness: 0.95 });
    return new THREE.MeshStandardMaterial({ color, roughness });
  }

  printed(map: THREE.Texture, roughness = 0.5): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ map, roughness, color: this.blown ? 0x3a3230 : 0xffffff });
  }

  get lead(): THREE.MeshStandardMaterial {
    if (!this.leadMat) this.leadMat = this.metal(0xd3d6da, 0.24);
    return this.leadMat;
  }

  add(
    geo: THREE.BufferGeometry,
    mat: THREE.Material | THREE.Material[],
    x = 0,
    y = 0,
    z = 0,
    parent: THREE.Object3D = this.group
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  cyl(r1: number, r2: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, segs = this.segs): THREE.Mesh {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, segs), mat, x, y, z);
  }

  box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0, radius = 0.06): THREE.Mesh {
    const geo =
      this.tier === 'low' || radius === 0
        ? new THREE.BoxGeometry(w, h, d)
        : new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2.1, h / 2.1, d / 2.1));
    return this.add(geo, mat, x, y, z);
  }

  /** Lathe from [radius, height] pairs */
  turned(profile: [number, number][], mat: THREE.Material, y = 0, segs = this.segs): THREE.Mesh {
    return this.add(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), segs), mat, 0, y, 0);
  }

  /** Decal lying flat, facing up; canvas top points away from the viewer (-z) */
  topDecal(w: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(w, d);
    geo.rotateX(-Math.PI / 2);
    return this.add(geo, mat, x, y, z);
  }

  /** Wire bent through the given points with rounded corners */
  wire(points: Vec3[], mat: THREE.Material = this.lead, radius = 0.05, bend = 0.16): THREE.Mesh {
    const pts = points.map((p) => new THREE.Vector3(...p));
    const path = new THREE.CurvePath<THREE.Vector3>();
    let from = pts[0];
    for (let i = 1; i < pts.length - 1; i++) {
      const corner = pts[i];
      const r = Math.min(bend, corner.distanceTo(from) * 0.49, corner.distanceTo(pts[i + 1]) * 0.49);
      const a = corner.clone().lerp(from, r / corner.distanceTo(from));
      const b = corner.clone().lerp(pts[i + 1], r / corner.distanceTo(pts[i + 1]));
      path.add(new THREE.LineCurve3(from, a));
      path.add(new THREE.QuadraticBezierCurve3(a, corner, b));
      from = b;
    }
    path.add(new THREE.LineCurve3(from, pts[pts.length - 1]));
    const segs = (this.tier === 'low' ? 6 : 12) * (pts.length - 1);
    return this.add(new THREE.TubeGeometry(path, segs, radius, this.tier === 'low' ? 5 : 8, false), mat);
  }
}

/** Dog-bone resistor body radius at distance x from the centre */
function resistorRadius(x: number): number {
  const t = Math.abs(x);
  if (t < 0.38) return 0.3;
  if (t < 0.56) return 0.3 + 0.09 * ((t - 0.38) / 0.18);
  if (t < 0.74) return 0.39;
  return Math.sqrt(Math.max(0, 1 - ((t - 0.74) / 0.18) ** 2)) * 0.39;
}

/** 5 mm LED lens; `y` is the underside of the flange */
function ledLens(kit: PartKit, mat: THREE.Material, y: number, r = 0.42): THREE.Mesh {
  const profile: [number, number][] = [[0, 0], [r * 1.2, 0], [r * 1.2, 0.12], [r, 0.14], [r, 0.68]];
  const steps = kit.tier === 'low' ? 5 : 9;
  for (let i = 1; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2);
    profile.push([Math.cos(a) * r, 0.68 + Math.sin(a) * r]);
  }
  return kit.turned(profile, mat, y);
}

function ledDie(kit: PartKit, y: number): void {
  // Lead frame seen through the lens: anvil with its cup, and the thinner post
  kit.box(0.2, 0.42, 0.08, kit.lead, 0.12, y + 0.36, 0, 0);
  kit.cyl(0.14, 0.08, 0.12, kit.lead, 0.08, y + 0.6, 0, 10);
  kit.box(0.09, 0.4, 0.06, kit.lead, -0.15, y + 0.34, 0, 0);
}

interface LedGlow {
  halo: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  sprite: THREE.Sprite;
}

/** Coloured pool of light on the mat plus a glow around the lens */
function ledGlow(kit: PartKit, y: number): LedGlow {
  const haloMat = new THREE.MeshBasicMaterial({ map: getSoftTexture(), transparent: true, depthWrite: false });
  const halo = kit.topDecal(5, 5, haloMat, 0, 0.03, 0);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: getSoftTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  sprite.position.y = y;
  sprite.raycast = () => {};
  halo.raycast = () => {};
  kit.group.add(sprite);
  return { halo, haloMat, sprite };
}

function setLedGlow(glow: LedGlow, color: THREE.Color, level: number): void {
  const on = level > 0.01;
  glow.halo.visible = on;
  glow.sprite.visible = on;
  if (!on) return;
  glow.haloMat.color.copy(color);
  glow.haloMat.opacity = Math.min(0.7, 0.15 + level * 0.55);
  glow.sprite.material.color.copy(color);
  glow.sprite.material.opacity = Math.min(1, 0.25 + level * 0.75);
  glow.sprite.scale.setScalar(1.6 + level * 1.8);
}

/** 0 (dark) .. 1 (full rated brightness). The eye responds roughly to the square root of current. */
export function ledBrightness(current: number, rated = 0.02): number {
  const i = Math.abs(current);
  return i < 0.0002 ? 0 : Math.min(1, Math.sqrt(i / rated));
}

function setLedLens(mat: THREE.MeshStandardMaterial, color: THREE.Color, level: number): void {
  mat.emissive.copy(color);
  mat.emissiveIntensity = level * 1.5;
  mat.opacity = 0.66 + Math.min(1, level * 2) * 0.28;
}

// ---------------------------------------------------------------------------
// PARTS
// ---------------------------------------------------------------------------
type PartBuilder = (kit: PartKit, comp: CircuitComponent, sim: SimulationResult, opts: Build3DOptions) => void;

const buildIc: PartBuilder = (kit, comp) => {
  const names: Partial<Record<ComponentType, string>> = {
    timer_555: 'NE555P',
    gate_and: '74HC08',
    gate_or: '74HC32',
    gate_not: '74HC04',
    gate_xor: '74HC86',
  };
  const name = names[comp.type] ?? 'IC';
  const pins = COMPONENT_REGISTRY[comp.type].pins;
  const rows = pins.map((p) => p.yOffset);
  const depth = Math.max(...rows) - Math.min(...rows) + 1.5;
  const width = 2.9;
  const y = 0.62;

  kit.box(width, 0.72, depth, kit.body(0x1d1e21, 0.62), 0, y, 0, 0.07);
  // Laser-etched top: part number, pin-1 notch and dot, and the pin names
  const px = 128;
  const tex = label(`ic:${comp.type}`, Math.round(width * px), Math.round(depth * px), (ctx) => {
    const { width: w, height: h } = ctx.canvas;
    ctx.fillStyle = '#1d1e21';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0c0d0e';
    ctx.beginPath();
    ctx.arc(w / 2, 0, 34, 0, Math.PI);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(46, 34, 13, 0, Math.PI * 2);
    ctx.fill();
    const mid = pins.length === 8 ? h / 2 : h * 0.5;
    text(ctx, name, w / 2, mid - 14, 52, '#c9ccd1');
    text(ctx, comp.type === 'timer_555' ? 'TIMER' : comp.type.replace('gate_', '').toUpperCase(), w / 2, mid + 30, 26, '#8f949b');
    for (const p of pins) {
      const left = p.xOffset < 0;
      text(ctx, p.label, left ? 16 : w - 16, h / 2 + p.yOffset * px, 27, '#a9aeb5', left ? 'left' : 'right');
    }
  });
  kit.topDecal(width - 0.14, depth - 0.14, kit.printed(tex, 0.6), 0, y + 0.364, 0);

  for (const p of pins) {
    const side = Math.sign(p.xOffset);
    // Wide shoulder, then the narrow part that goes into the socket
    kit.box(0.62, 0.08, 0.42, kit.lead, side * 1.7, y, p.yOffset, 0);
    kit.box(0.08, 0.36, 0.42, kit.lead, p.xOffset, y - 0.15, p.yOffset, 0);
    kit.box(0.07, 0.36, 0.18, kit.lead, p.xOffset, 0.17, p.yOffset, 0);
  }
};

const PARTS: Record<ComponentType, PartBuilder> = {
  battery: (kit, comp) => {
    const volts = `${parseFloat((comp.properties.voltage ?? 9).toFixed(1))}V`;
    const front = label(`battery:${volts}`, 512, 384, (ctx) => {
      ctx.fillStyle = '#16181c';
      ctx.fillRect(0, 0, 512, 384);
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 0, 512, 92);
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(0, 92, 512, 6);
      text(ctx, '−', 118, 46, 84, '#ffffff');
      text(ctx, '+', 394, 46, 84, '#ffffff');
      text(ctx, volts, 256, 208, 150, '#f8fafc');
      text(ctx, 'ALKALINE BATTERY', 256, 308, 34, '#d1d5db');
      text(ctx, 'ELECTROLAB · DO NOT SHORT', 256, 350, 22, '#9ca3af', 'center', 'normal');
    });
    const steel = kit.metal(0xc4c8cd, 0.3);
    const skin = kit.body(0x16181c, 0.35);
    const print = kit.printed(front, 0.35);
    const can = kit.box(2.4, 1.7, 1.45, skin, 0, 0.93, 0, 0.12);
    const face = kit.add(new THREE.PlaneGeometry(2.2, 1.62), print, 0, 0.93, 0.727);
    const back = kit.add(new THREE.PlaneGeometry(2.2, 1.62), kit.printed(front, 0.35), 0, 0.93, -0.727);
    back.rotation.y = Math.PI;
    kit.box(2.32, 0.06, 1.38, steel, 0, 0.06, 0, 0.02);
    kit.box(2.32, 0.06, 1.38, steel, 0, 1.79, 0, 0.02);
    // Snap terminals: socket on -, stud on +
    kit.cyl(0.32, 0.32, 0.22, steel, -0.58, 1.92, 0, 6);
    kit.cyl(0.25, 0.25, 0.22, steel, 0.58, 1.92, 0);
    // Clip-on connector with its two leads
    const clip = kit.box(1.95, 0.2, 1.0, kit.body(0x141414, 0.7), 0, 2.08, 0, 0.09);
    // The can on its own, so a short circuit can blow it up like a balloon
    const cell = new THREE.Group();
    cell.add(can, face, back);
    kit.group.add(cell);
    kit.group.userData.batteryRefs = { cell, glowing: [skin, print] };
    if (kit.blown) {
      cell.scale.set(1.1, 0.86, 1.5);
      clip.rotation.set(0.25, 0.2, 0.3);
      clip.position.y = 2.2;
    }
    const red = kit.body(0xc81e1e, 0.5);
    const black = kit.body(0x17181a, 0.5);
    kit.wire([[0.7, 2.1, 0], [1.45, 2.1, 0], [2, 1.7, 0], [2, 0.25, 0]], red, 0.075, 0.4);
    kit.wire([[-0.7, 2.1, 0], [-1.45, 2.1, 0], [-2, 1.7, 0], [-2, 0.25, 0]], black, 0.075, 0.4);
    kit.cyl(0.05, 0.05, 0.3, kit.lead, 2, 0.15, 0, 8);
    kit.cyl(0.05, 0.05, 0.3, kit.lead, -2, 0.15, 0, 8);
  },

  ac_source: (kit, comp) => {
    const wave = comp.properties.waveType ?? 'sine';
    const freq = engineering(comp.properties.frequency ?? 60, 'Hz');
    const volts = `${parseFloat((comp.properties.voltage ?? 5).toFixed(1))}Vp`;
    const panel = label(`ac:${wave}:${freq}:${volts}`, 640, 320, (ctx) => {
      ctx.fillStyle = '#d6d8d4';
      ctx.fillRect(0, 0, 640, 320);
      ctx.fillStyle = '#0b1f1a';
      ctx.fillRect(28, 28, 372, 190);
      ctx.strokeStyle = 'rgba(110,231,183,0.16)';
      ctx.lineWidth = 1.5;
      for (let x = 28; x <= 400; x += 37) {
        ctx.beginPath();
        ctx.moveTo(x, 28);
        ctx.lineTo(x, 218);
        ctx.stroke();
      }
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let i = 0; i <= 340; i++) {
        const ph = (i / 340) * Math.PI * 4;
        const s = Math.sin(ph);
        const v = wave === 'square' ? (s >= 0 ? 1 : -1) : wave === 'triangle' ? (Math.asin(s) * 2) / Math.PI : s;
        ctx.lineTo(44 + i, 98 - v * 44);
      }
      ctx.stroke();
      text(ctx, freq, 44, 188, 40, '#a7f3d0', 'left');
      text(ctx, volts, 386, 188, 40, '#a7f3d0', 'right');
      text(ctx, 'FUNCTION GENERATOR', 28, 262, 30, '#30343a', 'left');
      text(ctx, 'FREQ', 480, 190, 24, '#30343a');
      text(ctx, 'AMPL', 580, 190, 24, '#30343a');
    });
    kit.box(3.3, 1.75, 1.6, kit.body(0xbfc2bd, 0.55), 0, 1.0, -0.1, 0.1);
    kit.add(new THREE.PlaneGeometry(3.12, 1.56), kit.printed(panel, 0.45), 0, 1.0, 0.705);
    for (const x of [0.78, 1.27]) {
      const knob = kit.cyl(0.19, 0.21, 0.24, kit.body(0x26282c, 0.5), x, 1.36, 0.82, 18);
      knob.rotation.x = Math.PI / 2;
      kit.box(0.03, 0.15, 0.02, kit.body(0xf8fafc), x, 1.44, 0.945, 0);
    }
    for (const [x, color] of [[1.2, 0xc81e1e], [-1.2, 0x1b1c1f]] as const) {
      const plug = kit.cyl(0.13, 0.13, 0.34, kit.body(color, 0.4), x, 0.42, 0.86, 14);
      plug.rotation.x = Math.PI / 2;
      const side = Math.sign(x);
      kit.wire([[x, 0.42, 1.0], [x, 0.42, 1.3], [side * 2, 0.42, 0.9], [side * 2, 0.42, 0], [side * 2, 0.02, 0]], kit.body(color, 0.5), 0.07, 0.25);
    }
    for (const x of [-1.35, 1.35]) kit.cyl(0.14, 0.16, 0.14, kit.body(0x1a1b1d, 0.9), x, 0.07, 0.4, 10);
  },

  resistor: (kit, comp) => {
    const y = 0.42;
    const profile: [number, number][] = [];
    const steps = kit.tier === 'low' ? 20 : 40;
    for (let i = 0; i <= steps; i++) {
      const x = -0.92 + (i / steps) * 1.84;
      profile.push([resistorRadius(x), x]);
    }
    const body = kit.turned(profile, kit.body(0xd9b98a, 0.42), 0);
    body.rotation.z = -Math.PI / 2;
    body.position.y = y;
    if (!kit.blown) {
      const at: [number, number][] = [[-0.69, 0.13], [-0.3, 0.12], [-0.02, 0.12], [0.56, 0.13]];
      getResistorColorBands(comp.properties.resistance).forEach((color, i) => {
        const [start, w] = at[i];
        const band: [number, number][] = [];
        for (let k = 0; k <= 4; k++) {
          const x = start + (k / 4) * w;
          band.push([resistorRadius(x) + 0.006, x]);
        }
        const mat = i === 3 ? kit.metal(color, 0.35) : kit.body(color, 0.42);
        const mesh = kit.turned(band, mat, 0);
        mesh.rotation.z = -Math.PI / 2;
        mesh.position.y = y;
      });
    }
    for (const s of [-1, 1]) kit.wire([[s * 0.88, y, 0], [s * 2, y, 0], [s * 2, 0, 0]]);
  },

  potentiometer: (kit, comp) => {
    const dial = label('pot-dial', 256, 256, (ctx) => {
      ctx.clearRect(0, 0, 256, 256);
      ctx.fillStyle = '#e5e7eb';
      ctx.beginPath();
      ctx.arc(128, 128, 126, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = i % 5 ? 3 : 6;
        ctx.beginPath();
        ctx.moveTo(128 + c * 88, 128 + s * 88);
        ctx.lineTo(128 + c * 100, 128 + s * 100);
        ctx.stroke();
        if (i % 2 === 0) text(ctx, String(i), 128 + c * 113, 128 + s * 113, 18, '#111827');
      }
    });
    kit.cyl(0.92, 0.92, 0.5, kit.blown ? kit.body(0) : kit.metal(0xb3b8be, 0.36), 0, 0.35, -0.1);
    kit.cyl(1.08, 1.08, 0.06, kit.body(0xe5e7eb, 0.5), 0, 0.63, -0.1);
    kit.topDecal(2.14, 2.14, new THREE.MeshStandardMaterial({ map: dial, transparent: true, roughness: 0.5 }), 0, 0.664, -0.1);

    // Knurled knob; its white line points at the scale
    const knob = new THREE.Group();
    knob.position.set(0, 0.66, -0.1);
    const val = comp.properties.sliderValue ?? 0.5;
    knob.rotation.y = Math.PI * 0.75 - val * Math.PI * 1.5;
    const knobMat = kit.body(0x1c1d20, 0.45);
    knobMat.flatShading = true;
    kit.add(new THREE.CylinderGeometry(0.56, 0.62, 0.62, 28), knobMat, 0, 0.32, 0, knob);
    kit.add(new THREE.CylinderGeometry(0.46, 0.46, 0.03, 28), kit.metal(0xb9bec4, 0.3), 0, 0.64, 0, knob);
    kit.add(new THREE.BoxGeometry(0.07, 0.04, 0.5), kit.body(0xffffff), 0, 0.65, -0.36, knob);
    kit.add(new THREE.BoxGeometry(0.07, 0.5, 0.03), kit.body(0xffffff), 0, 0.33, -0.6, knob);
    kit.group.add(knob);

    kit.wire([[-0.8, 0.2, -0.4], [-2, 0.2, -1], [-2, 0, -1]]);
    kit.wire([[0, 0.2, 0.7], [0, 0.2, 1], [0, 0, 1]]);
    kit.wire([[0.8, 0.2, -0.4], [2, 0.2, -1], [2, 0, -1]]);
  },

  capacitor: (kit, comp) => {
    const value = engineering(comp.properties.capacitance ?? 0.0001, 'F');
    // Sleeve wraps from the back (u=0); the front is u=0.5 and the negative pin (+x) is u=0.75
    const sleeve = label(`cap:${value}`, 768, 256, (ctx) => {
      ctx.fillStyle = '#1b2a4a';
      ctx.fillRect(0, 0, 768, 256);
      ctx.fillStyle = '#cfd6e2';
      ctx.fillRect(526, 0, 100, 256);
      for (const y of [48, 128, 208]) text(ctx, '−', 576, y, 76, '#1b2a4a');
      text(ctx, value, 372, 96, 62, '#e7ecf5');
      text(ctx, '25V 105°C', 372, 160, 34, '#c3ccdc');
    });
    const h = 1.5;
    kit.add(
      new THREE.CylinderGeometry(0.55, 0.55, h, kit.segs, 1, true, -Math.PI),
      kit.printed(sleeve, 0.32),
      0, 0.3 + h / 2, 0
    );
    const alu = kit.blown ? kit.body(0) : kit.metal(0xd6dade, 0.28);
    kit.turned([[0.55, 0], [0.5, 0.05], [0.47, 0.03], [0, 0.03]], alu, 0.3 + h);
    // Pressure vent scored into the top
    const score = kit.body(0x6b7280, 0.6);
    kit.box(0.72, 0.012, 0.035, score, 0, 0.3 + h + 0.034, 0, 0);
    kit.box(0.035, 0.012, 0.72, score, 0, 0.3 + h + 0.034, 0, 0);
    kit.cyl(0.5, 0.5, 0.08, kit.body(0x111111, 0.9), 0, 0.28, 0);
    for (const s of [-1, 1]) kit.wire([[s * 0.22, 0.28, 0], [s * 0.22, 0.14, 0], [s, 0.14, 0], [s, 0, 0]], kit.lead, 0.045, 0.1);
  },

  inductor: (kit) => {
    const R = 0.72;
    const y = 0.42;
    const core = kit.add(new THREE.TorusGeometry(R, 0.22, 12, kit.segs), kit.body(0xd8c25a, 0.7), 0, y, 0);
    core.rotation.x = Math.PI / 2;
    // Enamelled wire wound around the core, leaving a gap at the front
    const turns = kit.tier === 'low' ? 14 : 24;
    const pts: THREE.Vector3[] = [];
    const n = turns * 10;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = Math.PI * 0.6 + t * Math.PI * 1.8; // around the ring
      const b = t * turns * Math.PI * 2; // around the core
      const r = R + Math.cos(b) * 0.28;
      pts.push(new THREE.Vector3(Math.cos(a) * r, y + Math.sin(b) * 0.28, Math.sin(a) * r));
    }
    const copper = kit.blown ? kit.body(0) : kit.metal(0xc26a2d, 0.3);
    const path = new THREE.CatmullRomCurve3(pts);
    kit.add(new THREE.TubeGeometry(path, n, 0.05, kit.tier === 'low' ? 4 : 6, false), copper);
    const [first, last] = [pts[0], pts[pts.length - 1]];
    kit.wire([[first.x, first.y, first.z], [-1.2, 0.3, 0.5], [-2, 0.3, 0], [-2, 0, 0]], copper, 0.05);
    kit.wire([[last.x, last.y, last.z], [1.2, 0.3, 0.5], [2, 0.3, 0], [2, 0, 0]], copper, 0.05);
  },

  led: (kit, comp, sim, opts) => {
    const color = new THREE.Color(LED_COLORS[comp.properties.color ?? 'red'] ?? LED_COLORS.red);
    const y = 0.5;
    const lens = kit.body(0xffffff, 0.12);
    if (!kit.blown) {
      lens.color.copy(color);
      lens.transparent = true;
    }
    ledDie(kit, y);
    ledLens(kit, lens, y);
    for (const s of [-1, 1]) kit.wire([[s * 0.16, y + 0.05, 0], [s * 0.16, 0.24, 0], [s, 0.24, 0], [s, 0, 0]], kit.lead, 0.045, 0.12);
    if (kit.blown) return;

    const level = ledBrightness(sim.branchCurrents.get(comp.id) ?? 0);
    setLedLens(lens, color, level);
    if (opts.forIcon) return;
    const glow = ledGlow(kit, y + 0.65);
    setLedGlow(glow, color, level);
    let light: THREE.PointLight | null = null;
    if (opts.allowPointLight ?? kit.tier === 'high') {
      light = new THREE.PointLight(color, level * 14, 9);
      light.position.y = y + 1.2;
      kit.group.add(light);
    }
    kit.group.userData.ledRefs = { lens, color, glow, light };
  },

  rgb_led: (kit, comp, sim, opts) => {
    const y = 0.5;
    const lens = kit.body(0xf1f5f9, 0.2);
    if (!kit.blown) lens.transparent = true;
    ledDie(kit, y);
    ledLens(kit, lens, y, 0.46);
    for (const p of COMPONENT_REGISTRY.rgb_led.pins) {
      const s = Math.sign(p.xOffset);
      const z = p.yOffset * 0.14;
      kit.wire([[s * 0.16, y + 0.05, z], [s * 0.16, 0.22, z], [p.xOffset, 0.22, p.yOffset], [p.xOffset, 0, p.yOffset]], kit.lead, 0.045, 0.12);
    }
    if (kit.blown || opts.forIcon) return;
    kit.group.userData.rgbLedRefs = { lens, glow: ledGlow(kit, y + 0.65) };
    updateRgbLed(kit.group, comp, sim);
  },

  diode: (kit) => {
    const y = 0.32;
    const body = kit.cyl(0.25, 0.25, 0.95, kit.body(0x1a1b1e, 0.42), 0, y, 0);
    body.rotation.z = Math.PI / 2;
    if (!kit.blown) {
      const band = kit.cyl(0.254, 0.254, 0.14, kit.metal(0xdfe2e6, 0.4), 0.3, y, 0);
      band.rotation.z = Math.PI / 2;
    }
    for (const s of [-1, 1]) kit.wire([[s * 0.45, y, 0], [s, y, 0], [s, 0, 0]], kit.lead, 0.065, 0.14);
  },

  fuse: (kit) => {
    const y = 0.42;
    const glass = new THREE.MeshStandardMaterial({
      color: kit.blown ? 0x3a302a : 0xe8f4fb,
      transparent: true,
      opacity: kit.blown ? 0.72 : 0.28,
      roughness: 0.06,
      depthWrite: false,
    });
    const tube = kit.cyl(0.27, 0.27, 1.5, glass, 0, y, 0);
    tube.rotation.z = Math.PI / 2;
    const cap = kit.metal(0xd2d6da, 0.22);
    for (const s of [-1, 1]) {
      const c = kit.cyl(0.3, 0.3, 0.38, cap, s * 0.86, y, 0);
      c.rotation.z = Math.PI / 2;
      kit.wire([[s * 1.03, y, 0], [s * 2, y, 0], [s * 2, 0, 0]]);
      // A blown fuse shows two stubs instead of one continuous element
      kit.wire(kit.blown ? [[s * 0.7, y, 0], [s * 0.3, y - 0.08, 0]] : [[s * 0.7, y, 0], [0, y, 0]], cap, 0.022);
    }
  },

  switch: (kit, comp) => {
    const on = comp.properties.closed ?? false;
    const chrome = kit.metal(0xd5d9de, 0.18);
    kit.box(1.15, 0.62, 0.86, kit.body(0x1d4ed8, 0.45), 0, 0.4, 0, 0.06);
    kit.box(1.2, 0.07, 0.9, chrome, 0, 0.74, 0, 0.02);
    const plate = label(`switch:${on}`, 256, 190, (ctx) => {
      ctx.fillStyle = '#c9cdd2';
      ctx.fillRect(0, 0, 256, 190);
      text(ctx, 'ON', 224, 95, 34, on ? '#15803d' : '#6b7280');
      text(ctx, 'OFF', 35, 95, 34, on ? '#6b7280' : '#b91c1c');
    });
    kit.topDecal(1.16, 0.86, kit.printed(plate, 0.4), 0, 0.782, 0);
    kit.cyl(0.29, 0.29, 0.1, chrome, 0, 0.83, 0, 6);
    kit.cyl(0.2, 0.2, 0.34, chrome, 0, 0.95, 0, 16);
    const lever = new THREE.Group();
    lever.position.y = 1.05;
    lever.rotation.z = on ? -0.42 : 0.42;
    const bat: [number, number][] = [[0.07, 0], [0.09, 0.4], [0.15, 0.85], [0.13, 0.97], [0, 1.02]];
    kit.add(new THREE.LatheGeometry(bat.map(([r, h]) => new THREE.Vector2(r, h)), 16), chrome, 0, 0, 0, lever);
    kit.group.add(lever);
    for (const s of [-1, 1]) kit.wire([[s * 0.5, 0.2, 0], [s, 0.2, 0], [s, 0, 0]], kit.lead, 0.07, 0.1);
  },

  pushbutton: (kit, comp) => {
    const chrome = kit.metal(0xc9ced3, 0.28);
    kit.box(1.2, 0.36, 1.2, kit.body(0x1b1c1f, 0.55), 0, 0.28, 0, 0.05);
    kit.box(1.14, 0.05, 1.14, chrome, 0, 0.48, 0, 0.02);
    for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) kit.cyl(0.07, 0.07, 0.04, kit.body(0x2a2b2f), x, 0.52, z, 10);
    const pressed = comp.properties.closed ?? false;
    kit.cyl(0.33, 0.35, 0.34, kit.body(0xdc2626, 0.35), 0, pressed ? 0.56 : 0.68, 0);
    for (const s of [-1, 1]) kit.wire([[s * 0.55, 0.2, 0], [s, 0.2, 0], [s, 0, 0]], kit.lead, 0.07, 0.1);
  },

  relay: (kit) => {
    // Relay module: labelled board with the pads at the pins and the relay cube behind the COM pad
    const board = label('relay-board', 640, 448, (ctx) => {
      ctx.fillStyle = '#12457f';
      ctx.fillRect(0, 0, 640, 448);
      ctx.strokeStyle = '#2b66a8';
      ctx.lineWidth = 9;
      for (const [x, y] of [[64, 96], [64, 352], [576, 96], [576, 352]]) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x < 320 ? 190 : 450, y);
        ctx.lineTo(320, 180);
        ctx.stroke();
      }
      const u = 128;
      for (const p of COMPONENT_REGISTRY.relay.pins) {
        const x = 320 + p.xOffset * u;
        const y = 224 + p.yOffset * u;
        ctx.fillStyle = '#d9b45b';
        ctx.beginPath();
        ctx.arc(x, y, 34, 0, Math.PI * 2);
        ctx.fill();
        const below = p.yOffset >= 0;
        text(ctx, p.label, x, below ? y + 58 : y - 56, 32, '#f1f5f9');
      }
      text(ctx, 'RELAY MODULE', 320, 406, 26, '#b9d2ee');
    });
    kit.box(5, 0.08, 3.5, kit.body(0x0e3767, 0.5), 0, 0.045, 0, 0);
    kit.topDecal(5, 3.5, kit.printed(board, 0.45), 0, 0.088, 0);
    const cube = label('relay-cube', 384, 224, (ctx) => {
      ctx.fillStyle = '#1f63c4';
      ctx.fillRect(0, 0, 384, 224);
      text(ctx, 'SPDT RELAY', 192, 56, 42, '#eef4ff');
      text(ctx, 'COIL 5VDC', 192, 114, 34, '#dbe7fb');
      text(ctx, '10A 250VAC', 192, 164, 34, '#dbe7fb');
    });
    kit.box(1.9, 1.15, 1.1, kit.body(0x1f63c4, 0.35), 0, 0.66, -0.92, 0.05);
    kit.topDecal(1.8, 1.0, kit.printed(cube, 0.35), 0, 1.238, -0.92);
    kit.add(new THREE.PlaneGeometry(1.78, 1.04), kit.printed(cube, 0.35), 0, 0.66, -0.368);
  },

  ldr: (kit) => {
    const face = label('ldr', 256, 256, (ctx) => {
      ctx.clearRect(0, 0, 256, 256);
      ctx.fillStyle = '#e4d5b0';
      ctx.beginPath();
      ctx.arc(128, 128, 126, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(128, 128, 104, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#c3c7cb';
      ctx.fillRect(0, 0, 256, 256);
      // Serpentine cadmium sulphide track between the two electrodes
      ctx.strokeStyle = '#a8321c';
      ctx.lineWidth = 13;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const y = 44 + i * 28;
        const half = Math.sqrt(Math.max(0, 92 * 92 - (y - 128) ** 2));
        ctx.lineTo(128 + (i % 2 ? half : -half), y);
        ctx.lineTo(128 + (i % 2 ? -half : half), y);
      }
      ctx.stroke();
      ctx.restore();
    });
    kit.cyl(0.74, 0.74, 0.22, kit.body(0xe4d5b0, 0.5), 0, 0.42, 0);
    kit.topDecal(1.46, 1.46, new THREE.MeshStandardMaterial({ map: face, transparent: true, roughness: 0.18, color: kit.blown ? 0x332b26 : 0xffffff }), 0, 0.535, 0);
    for (const s of [-1, 1]) kit.wire([[s * 0.3, 0.34, 0], [s * 0.3, 0.18, 0], [s, 0.18, 0], [s, 0, 0]], kit.lead, 0.045, 0.1);
  },

  transistor_npn: (kit) => {
    // TO-92: D-shaped epoxy body with the part number on its flat face
    const r = 0.5;
    const flat = 0.26;
    const a = Math.asin(flat / r);
    const shape = new THREE.Shape();
    shape.absarc(0, 0, r, a, Math.PI - a, true);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: kit.segs });
    geo.rotateX(Math.PI / 2); // Extrude downwards; the shape's flat side (+y) becomes +z
    kit.add(geo, kit.body(0x1b1c1f, 0.55), 0, 1.6, 0);
    const face = label('2n2222', 192, 220, (ctx) => {
      ctx.fillStyle = '#1b1c1f';
      ctx.fillRect(0, 0, 192, 220);
      text(ctx, '2N', 96, 72, 56, '#cfd3d8');
      text(ctx, '2222', 96, 132, 56, '#cfd3d8');
      text(ctx, 'B  C  E', 96, 194, 28, '#8f949b');
    });
    kit.add(new THREE.PlaneGeometry(0.82, 0.94), kit.printed(face, 0.55), 0, 1.1, flat + 0.004);
    COMPONENT_REGISTRY.transistor_npn.pins.forEach((p, i) => {
      const x = (i - 1) * 0.22;
      kit.wire([[x, 0.65, 0.06], [x, 0.26, 0.06], [p.xOffset, 0.26, p.yOffset], [p.xOffset, 0, p.yOffset]], kit.lead, 0.045, 0.14);
    });
  },

  buzzer: (kit, _comp, sim, opts) => {
    kit.turned([[0, 0.06], [0.88, 0.06], [0.9, 0.12], [0.9, 0.86], [0.82, 0.95], [0.24, 0.95], [0.2, 0.9], [0.2, 0.6], [0, 0.6]], kit.body(0x17181a, 0.4));
    const top = label('buzzer', 256, 256, (ctx) => {
      ctx.clearRect(0, 0, 256, 256);
      text(ctx, '+', 40, 128, 60, '#e5e7eb');
      text(ctx, 'PIEZO 5V', 128, 216, 24, '#9ca3af');
    });
    kit.topDecal(1.62, 1.62, new THREE.MeshStandardMaterial({ map: top, transparent: true, roughness: 0.5 }), 0, 0.956, 0);
    for (const s of [-1, 1]) kit.wire([[s * 0.5, 0.1, 0], [s, 0.1, 0], [s, 0, 0]], kit.lead, 0.06, 0.05);
    if (kit.blown || opts.forIcon) return;
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
    const ringGeo = new THREE.RingGeometry(0.42, 0.5, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = kit.add(ringGeo, ringMat, 0, 1.15, 0);
    ring.visible = Boolean(sim.buzzerActive);
    kit.group.userData.buzzerRing = ring;
  },

  dc_motor: (kit, comp, sim) => {
    const can = kit.blown ? kit.body(0) : kit.metal(0xc6cacf, 0.3);
    kit.cyl(0.95, 0.95, 0.12, kit.body(0xf1f1ee, 0.6), 0, 0.12, 0);
    kit.turned([[0.86, 0.18], [0.86, 1.12], [0.78, 1.22], [0.26, 1.22], [0.26, 1.32], [0, 1.32]], can);
    const rotor = new THREE.Group();
    rotor.position.y = 1.55;
    rotor.userData = { isMotorRotor: true, motorCurrent: sim.branchCurrents.get(comp.id) ?? 0 };
    kit.add(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), kit.lead, 0, -0.1, 0, rotor);
    const plastic = kit.body(0xf59e0b, 0.4);
    kit.add(new THREE.CylinderGeometry(0.2, 0.23, 0.24, 18), plastic, 0, 0, 0, rotor);
    // Three rounded, pitched blades
    const blade = new THREE.Shape();
    blade.moveTo(0.14, -0.1);
    blade.bezierCurveTo(0.6, -0.42, 1.15, -0.4, 1.28, -0.02);
    blade.bezierCurveTo(1.2, 0.26, 0.6, 0.24, 0.14, 0.12);
    const bladeGeo = new THREE.ExtrudeGeometry(blade, { depth: 0.035, bevelEnabled: false, curveSegments: 8 });
    bladeGeo.rotateX(Math.PI / 2 - 0.36);
    for (let i = 0; i < 3; i++) {
      kit.add(bladeGeo, plastic, 0, 0, 0, rotor).rotation.y = (i * Math.PI * 2) / 3;
    }
    kit.group.add(rotor);
    kit.group.userData.motorRefs = { rotor };
    kit.wire([[-0.8, 0.14, 0], [-1.4, 0.28, 0], [-2, 0.3, 0], [-2, 0, 0]], kit.body(0xc81e1e, 0.5), 0.065);
    kit.wire([[0.8, 0.14, 0], [1.4, 0.28, 0], [2, 0.3, 0], [2, 0, 0]], kit.body(0x17181a, 0.5), 0.065);
  },

  ground: (kit) => {
    // Earth post: brass stud with a green cap, strapped to the socket
    const brass = kit.metal(0xd2a548, 0.3);
    kit.cyl(0.46, 0.5, 0.16, kit.body(0x15803d, 0.45), 0, 0.08, -0.95);
    kit.cyl(0.3, 0.3, 0.14, brass, 0, 0.23, -0.95, 6);
    kit.cyl(0.13, 0.13, 0.5, brass, 0, 0.45, -0.95, 14);
    const cap = kit.body(0x16a34a, 0.4);
    cap.flatShading = true;
    kit.cyl(0.32, 0.36, 0.36, cap, 0, 0.62, -0.95, 14);
    const symbol = label('gnd', 128, 128, (ctx) => {
      ctx.clearRect(0, 0, 128, 128);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 9;
      for (const [x1, y1, x2, y2] of [[64, 24, 64, 60], [32, 60, 96, 60], [44, 78, 84, 78], [55, 96, 73, 96]]) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    });
    kit.topDecal(0.54, 0.54, new THREE.MeshStandardMaterial({ map: symbol, transparent: true, roughness: 0.5 }), 0, 0.806, -0.95);
    kit.wire([[0, 0.23, -0.7], [0, 0.16, -0.25], [0, 0.08, 0]], brass, 0.07);
  },

  timer_555: buildIc,
  gate_and: buildIc,
  gate_or: buildIc,
  gate_not: buildIc,
  gate_xor: buildIc,
};

function updateRgbLed(group: THREE.Object3D, comp: CircuitComponent, sim: SimulationResult): void {
  const { lens, glow } = group.userData.rgbLedRefs as { lens: THREE.MeshStandardMaterial; glow: LedGlow };
  const channel = (id: string) => ledBrightness(Math.max(0, sim.branchCurrents.get(`${comp.id}:${id}`) ?? 0));
  const mixed = new THREE.Color(channel('r'), channel('g'), channel('b'));
  const level = Math.max(mixed.r, mixed.g, mixed.b);
  setLedLens(lens, mixed, level);
  setLedGlow(glow, mixed, level);
}

/**
 * Builds the 3D model of a component, standing on the mat with its leads in its pins
 */
export function buildComponent3D(
  comp: CircuitComponent,
  sim: SimulationResult,
  isSelected: boolean,
  options: Build3DOptions = {}
): THREE.Group {
  const tier = options.perfTier ?? 'high';
  const isBlown = Boolean(comp.properties.isBlown) || sim.blownComponents.has(comp.id);
  const kit = new PartKit(tier, isBlown);
  const { group } = kit;
  group.name = `comp_${comp.id}`;
  group.position.set(comp.x, 0, comp.y);
  group.rotation.y = -(comp.rotation * Math.PI) / 180;

  PARTS[comp.type]?.(kit, comp, sim, options);

  if (tier !== 'low') {
    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.Material;
      if (mat instanceof THREE.MeshBasicMaterial) return;
      mesh.castShadow = !mat.transparent || mesh.geometry instanceof THREE.LatheGeometry;
      mesh.receiveShadow = tier === 'high' && !mat.transparent;
    });
  }

  if (isSelected) {
    const ringGeo = new THREE.RingGeometry(2.3, 2.38, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = kit.add(ringGeo, new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.9 }), 0, 0.02, 0);
    ring.raycast = () => {};
  }

  if (isBlown && !options.forIcon) {
    // Scorch mark burnt into the mat
    const scorch = kit.topDecal(
      4.6, 3.6,
      new THREE.MeshBasicMaterial({ map: getSoftTexture(), color: 0x0a0705, transparent: true, opacity: 0.85, depthWrite: false }),
      0, 0.025, 0
    );
    scorch.raycast = () => {};
  }

  return group;
}

/**
 * Fast in-place visual update of an existing component when the simulation ticks
 * (LED glow, RGB mix, motor speed, buzzer ring).
 */
export function updateComponent3DSimState(group: THREE.Object3D, comp: CircuitComponent, sim: SimulationResult): void {
  if (comp.properties.isBlown || sim.blownComponents.has(comp.id)) return;
  const refs = group.userData;
  if (refs.ledRefs) {
    const { lens, color, glow, light } = refs.ledRefs as {
      lens: THREE.MeshStandardMaterial;
      color: THREE.Color;
      glow: LedGlow;
      light: THREE.PointLight | null;
    };
    const level = ledBrightness(sim.branchCurrents.get(comp.id) ?? 0);
    setLedLens(lens, color, level);
    setLedGlow(glow, color, level);
    if (light) light.intensity = level * 14;
  } else if (refs.rgbLedRefs) {
    updateRgbLed(group, comp, sim);
  } else if (refs.motorRefs) {
    (refs.motorRefs.rotor as THREE.Group).userData.motorCurrent = sim.branchCurrents.get(comp.id) ?? 0;
  } else if (refs.batteryRefs) {
    const { cell, glowing } = refs.batteryRefs as { cell: THREE.Group; glowing: THREE.MeshStandardMaterial[] };
    const heat = sim.batteryHeat?.get(comp.id) ?? 0;
    cell.scale.set(1 + heat * 0.16, 1 + heat * 0.05, 1 + heat * 0.7);
    for (const mat of glowing) mat.emissive.setRGB(heat * heat * 0.55, heat * heat * 0.07, 0);
  } else if (refs.buzzerRing) {
    (refs.buzzerRing as THREE.Mesh).visible = Boolean(sim.buzzerActive);
  }
}
