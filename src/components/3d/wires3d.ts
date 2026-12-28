import * as THREE from 'three';
import { CircuitWire, SimulationResult } from '../../types/circuit';
import type { PerfTier } from '../../utils/devicePerf';
import { measure, pointAlong, roundedRoute, WireRoute } from '../../rendering/wireRouter';
import type { Build3DOptions } from './parts3d';

/**
 * Builds a 3D curved silicone jumper wire between two pin coordinates
 */
function getWireStyleMaterialProps(
  wireStyle: string | undefined,
  baseHex: number,
  isOverheating: boolean
): {
  color: number;
  emissive: number;
  emissiveIntensity: number;
  metalness: number;
  roughness: number;
  animatedMode: 'none' | 'plasma' | 'rgb';
} {
  if (isOverheating) {
    return {
      color: 0xff3b30,
      emissive: 0xff2200,
      emissiveIntensity: 0.9,
      metalness: 0.15,
      roughness: 0.35,
      animatedMode: 'none',
    };
  }

  switch (wireStyle) {
    case 'wire_neon_cyan':
      return {
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.55,
        metalness: 0.25,
        roughness: 0.25,
        animatedMode: 'none',
      };
    case 'wire_cyber_magenta':
      return {
        color: 0xe879f9,
        emissive: 0xa855f7,
        emissiveIntensity: 0.55,
        metalness: 0.25,
        roughness: 0.25,
        animatedMode: 'none',
      };
    case 'wire_gold_trace':
      return {
        color: 0xfbbf24,
        emissive: 0x78350f,
        emissiveIntensity: 0.22,
        metalness: 0.9,
        roughness: 0.22,
        animatedMode: 'none',
      };
    case 'wire_plasma_pulse':
      return {
        color: 0x38bdf8,
        emissive: 0xa855f7,
        emissiveIntensity: 0.72,
        metalness: 0.35,
        roughness: 0.22,
        animatedMode: 'plasma',
      };
    case 'wire_braided_copper':
      return {
        color: 0xd97757,
        emissive: 0x431407,
        emissiveIntensity: 0.16,
        metalness: 0.88,
        roughness: 0.32,
        animatedMode: 'none',
      };
    case 'wire_rgb_flow':
      return {
        color: 0x22d3ee,
        emissive: 0xa855f7,
        emissiveIntensity: 0.85,
        metalness: 0.35,
        roughness: 0.2,
        animatedMode: 'rgb',
      };
    default:
      return {
        // Matte-satin PVC insulation
        color: baseHex,
        emissive: 0x000000,
        emissiveIntensity: 0,
        metalness: 0,
        roughness: 0.42,
        animatedMode: 'none',
      };
  }
}

/** Height where the cable leaves the top of a jumper plug's strain relief */
export const WIRE_PLUG_TOP_Y = 0.86;

/**
 * Path of a flexible jumper cable: it leaves each plug vertically, bends over and
 * relaxes toward the other end. `seed` adds a small, stable sideways lean so that
 * parallel wires don't look like identical copies.
 */
export function createJumperCurve(
  from: { x: number; y: number },
  to: { x: number; y: number },
  seed = ''
): THREE.CubicBezierCurve3 {
  const dx = to.x - from.x;
  const dz = to.y - from.y;
  const dist = Math.hypot(dx, dz);

  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  const r1 = seed ? ((hash >>> 0) % 101) / 50 - 1 : 0; // -1..1
  const r2 = seed ? (((hash >>> 0) * 7 + 37) % 101) / 50 - 1 : 0;

  const inv = dist > 0.001 ? 1 / dist : 0;
  const sideX = -dz * inv;
  const sideZ = dx * inv;
  const lean = Math.min(0.9, dist * 0.09);
  const lift = Math.min(2.6, 0.7 + dist * 0.2);
  const reach = 0.12; // small forward reach keeps the exit from the plug near vertical

  return new THREE.CubicBezierCurve3(
    new THREE.Vector3(from.x, WIRE_PLUG_TOP_Y, from.y),
    new THREE.Vector3(
      from.x + dx * reach + sideX * lean * r1,
      WIRE_PLUG_TOP_Y + lift * (1 + r2 * 0.12),
      from.y + dz * reach + sideZ * lean * r1
    ),
    new THREE.Vector3(
      to.x - dx * reach + sideX * lean * r2,
      WIRE_PLUG_TOP_Y + lift * (1 - r2 * 0.12),
      to.y - dz * reach + sideZ * lean * r2
    ),
    new THREE.Vector3(to.x, WIRE_PLUG_TOP_Y, to.y)
  );
}

const CABLE_RADIUS = 0.085;

/** Cable laid on the mat along its route: down from one plug, over any cable it crosses, up to the other */
function createLaidCurve(route: WireRoute, layer: number): THREE.CatmullRomCurve3 {
  const flat = roundedRoute(route.points, 0.7);
  const lengths = measure(flat);
  const length = lengths[lengths.length - 1];
  // Cables leaving the same pin side by side rest at slightly different heights
  const rest = CABLE_RADIUS + 0.02 + (layer % 4) * 0.025;
  const drop = Math.min(1.5, length / 2);
  const count = Math.max(6, Math.ceil(length / 0.22));
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= count; i++) {
    const d = (i / count) * length;
    const p = pointAlong(flat, lengths, d);
    const t = Math.min(1, Math.min(d, length - d) / drop);
    // Leaves the plug upright, then eases down to the mat
    let y = rest + (WIRE_PLUG_TOP_Y - rest) * (1 - t * t * (3 - 2 * t)) + Math.sin(Math.min(1, t * 3) * Math.PI) * 0.1;
    for (const c of route.crossings) {
      const near = Math.hypot(c.x - p.x, c.y - p.y) / 0.55;
      if (near < 1) y = Math.max(y, rest + 0.27 * (0.5 + 0.5 * Math.cos(near * Math.PI)));
    }
    points.push(new THREE.Vector3(p.x, y, p.y));
  }
  return new THREE.CatmullRomCurve3(points);
}

/** Molded jumper plug silhouette: chamfered housing, then a ribbed, tapering strain relief */
const PLUG_PROFILE: [number, number][] = [
  [0.0, 0.16],
  [0.15, 0.16],
  [0.175, 0.19],
  [0.175, 0.52],
  [0.155, 0.56],
  [0.12, 0.58],
  [0.12, 0.62],
  [0.145, 0.63],
  [0.145, 0.67],
  [0.11, 0.68],
  [0.11, 0.72],
  [0.13, 0.73],
  [0.13, 0.77],
  [0.1, 0.78],
  [0.095, WIRE_PLUG_TOP_Y + 0.02],
  [0.0, WIRE_PLUG_TOP_Y + 0.02],
];

export function buildWire3D(
  wire: CircuitWire,
  fromPos: { x: number; y: number },
  toPos: { x: number; y: number },
  sim: SimulationResult,
  options?: Build3DOptions & { wireStyle?: string; route?: WireRoute; layer?: number }
): { tube: THREE.Group; pulseGroup: THREE.Group } {
  const perfTier: PerfTier = options?.perfTier ?? 'high';
  const current = sim.branchCurrents.get(wire.id) ?? wire.current ?? 0;
  const isOverheating = wire.isOverheating || (sim.hasShortCircuit && Math.abs(current) > 1.5);

  const wireGroup = new THREE.Group();
  wireGroup.name = `wire_${wire.id}`;

  const route = options?.route;
  const span = Math.hypot(toPos.x - fromPos.x, toPos.y - fromPos.y);
  const routeLengths = route ? measure(route.points) : [span];
  const dist = Math.max(span, routeLengths[routeLengths.length - 1]);
  // Neighbouring pins are bridged by a short arch; longer cables lie on the mat
  const curve = route && dist > 1.6 ? createLaidCurve(route, options?.layer ?? 0) : createJumperCurve(fromPos, toPos, wire.id);
  const segsPerUnit = perfTier === 'low' ? 2.5 : perfTier === 'mid' ? 3.5 : 5;
  const tubularSegs = Math.min(180, Math.max(20, Math.ceil(dist * segsPerUnit)));
  const radialSegs = perfTier === 'low' ? 6 : perfTier === 'mid' ? 8 : 12;
  const tubeGeo = new THREE.TubeGeometry(curve, tubularSegs, CABLE_RADIUS, radialSegs, false);

  // Wire color & material (themed by Sparks Store)
  const baseWireColor = parseInt(wire.color.replace('#', '0x'), 16) || 0x3b82f6;
  const styleProps = getWireStyleMaterialProps(options?.wireStyle, baseWireColor, isOverheating);
  const wireMat = new THREE.MeshStandardMaterial({
    color: styleProps.color,
    roughness: styleProps.roughness,
    metalness: styleProps.metalness,
    emissive: styleProps.emissive,
    emissiveIntensity: styleProps.emissiveIntensity,
  });

  const cableMesh = new THREE.Mesh(tubeGeo, wireMat);
  cableMesh.castShadow = perfTier === 'high';
  wireGroup.add(cableMesh);
  wireGroup.userData.wireMat = wireMat;
  wireGroup.userData.baseWireColor = baseWireColor;
  wireGroup.userData.wireStyle = options?.wireStyle ?? 'wire_default';
  wireGroup.userData.animatedWireMode = styleProps.animatedMode;

  // Molded black jumper plug with a gold pin at both ends
  const plugPinMat = new THREE.MeshStandardMaterial({
    color: 0xe0b45a,
    metalness: perfTier === 'low' ? 0.25 : 0.94,
    roughness: 0.16,
  });
  const plugBootMat = new THREE.MeshStandardMaterial({
    color: 0x1b1d22,
    roughness: 0.62,
    metalness: 0,
  });

  const plugSegs = perfTier === 'low' ? 8 : perfTier === 'mid' ? 12 : 18;
  const pinGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.2, perfTier === 'low' ? 6 : 10);
  const bootGeo = new THREE.LatheGeometry(
    PLUG_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
    plugSegs
  );
  for (const pt of [fromPos, toPos]) {
    const pin = new THREE.Mesh(pinGeo, plugPinMat);
    pin.position.set(pt.x, 0.1, pt.y);
    const boot = new THREE.Mesh(bootGeo, plugBootMat);
    boot.position.set(pt.x, 0, pt.y);
    boot.castShadow = perfTier === 'high';
    wireGroup.add(pin, boot);
  }

  // Flowing glowing electrical charge pulses in 3D (pre-allocated & toggled in-place!)
  const pulseGroup = new THREE.Group();
  pulseGroup.name = `wire_pulse_${wire.id}`;
  pulseGroup.userData.wireId = wire.id;

  const absCurrent = Math.abs(current);
  const pulseColor = absCurrent > 1.5 ? 0xef4444 : absCurrent > 0.4 ? 0xfbbf24 : 0x38bdf8;
  const pulseSegs = perfTier === 'low' ? 6 : 8;
  const pulseGeo = new THREE.SphereGeometry(0.095, pulseSegs, pulseSegs);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
  });
  const haloGeo = new THREE.SphereGeometry(0.15, pulseSegs, pulseSegs);
  const haloMat = new THREE.MeshBasicMaterial({
    color: pulseColor,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });

  // Multiple glowing electron pulses travelling along the wire curve
  const maxPulses = perfTier === 'low' ? 3 : 7;
  const pulseCount = Math.max(2, Math.min(maxPulses, Math.floor(dist / 2.4)));
  for (let i = 0; i < pulseCount; i++) {
    const pNode = new THREE.Group();
    const coreMesh = new THREE.Mesh(pulseGeo, pulseMat);
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    pNode.add(haloMesh, coreMesh);
    pNode.userData = {
      progress: i / pulseCount,
      speed:
        absCurrent > 0.0001
          ? Math.sign(current) * Math.max(0.35, Math.min(2.6, Math.log10(absCurrent * 1000 + 1) * 0.9))
          : 0,
      curve,
    };
    const pt = curve.getPoint(pNode.userData.progress);
    pNode.position.copy(pt);
    pulseGroup.add(pNode);
  }
  pulseGroup.userData.haloMat = haloMat;
  pulseGroup.visible = absCurrent > 0.0001;

  return { tube: wireGroup, pulseGroup };
}

/**
 * Fast, zero-allocation in-place visual update for an existing 3D wire & its pulse group.
 */
export function updateWire3DSimState(
  wireGroup: THREE.Object3D,
  pulseGroup: THREE.Object3D,
  wire: CircuitWire,
  sim: SimulationResult
): void {
  const current = sim.branchCurrents.get(wire.id) ?? wire.current ?? 0;
  const absCurrent = Math.abs(current);
  const isOverheating = wire.isOverheating || (sim.hasShortCircuit && absCurrent > 1.5);

  const wireMat = wireGroup.userData.wireMat as THREE.MeshStandardMaterial | undefined;
  const baseWireColor = wireGroup.userData.baseWireColor as number | undefined;
  const wireStyle = wireGroup.userData.wireStyle as string | undefined;
  if (wireMat && baseWireColor !== undefined) {
    const styleProps = getWireStyleMaterialProps(wireStyle, baseWireColor, isOverheating);
    if (styleProps.animatedMode === 'none') {
      wireMat.color.setHex(styleProps.color);
      wireMat.emissive.setHex(styleProps.emissive);
      wireMat.emissiveIntensity = styleProps.emissiveIntensity;
    } else if (isOverheating) {
      wireMat.color.setHex(0xff3b30);
      wireMat.emissive.setHex(0xff2200);
      wireMat.emissiveIntensity = 0.9;
    }
    wireMat.metalness = styleProps.metalness;
    wireMat.roughness = styleProps.roughness;
    wireGroup.userData.animatedWireMode = styleProps.animatedMode;
  }

  const isActive = absCurrent > 0.0001;
  pulseGroup.visible = isActive;
  if (isActive) {
    const pulseColor = absCurrent > 1.5 ? 0xef4444 : absCurrent > 0.4 ? 0xfbbf24 : 0x38bdf8;
    const haloMat = pulseGroup.userData.haloMat as THREE.MeshBasicMaterial | undefined;
    if (haloMat) {
      haloMat.color.setHex(pulseColor);
    }
    const speed = Math.sign(current) * Math.max(0.35, Math.min(2.6, Math.log10(absCurrent * 1000 + 1) * 0.9));
    for (let i = 0; i < pulseGroup.children.length; i++) {
      pulseGroup.children[i].userData.speed = speed;
    }
  }
}
