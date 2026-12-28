import * as THREE from 'three';
import type { PerfTier } from '../../utils/devicePerf';

export type ProbeColor = 'red' | 'black';

export interface TestProbe {
  color: ProbeColor;
  group: THREE.Group;
  /** Lays the probe on the mat, or stands it with its tip on a contact */
  setPose(tip: THREE.Vector3, standing: boolean): void;
}

const LENGTH = 4.1;
const UP = new THREE.Vector3(0, 1, 0);

/** Multimeter test lead: metal needle, moulded handle with finger guard, and a silicone cable */
export function createProbe(color: ProbeColor, tier: PerfTier): TestProbe {
  const group = new THREE.Group();
  group.name = `probe_${color}`;
  const shadows = tier !== 'low';
  const segs = tier === 'low' ? 10 : 18;
  const side = color === 'red' ? 1 : -1;

  const plastic = new THREE.MeshStandardMaterial({ color: color === 'red' ? 0xc81e1e : 0x1a1b1e, roughness: 0.42 });
  const needle = new THREE.MeshStandardMaterial({ color: 0xd9dde1, metalness: tier === 'low' ? 0.25 : 0.95, roughness: 0.18 });

  // Local +y runs from the tip to the cable
  const body = new THREE.Group();
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.012, 0.85, 10), needle);
  tip.position.y = 0.425;
  const profile: [number, number][] = [
    [0.07, 0.75], [0.12, 0.8], [0.15, 1.25], [0.34, 1.3], [0.34, 1.4], [0.2, 1.48], [0.24, 1.9],
    [0.24, 3.2], [0.17, 3.5], [0.1, 3.56], [0.1, LENGTH], [0, LENGTH],
  ];
  const handle = new THREE.Mesh(
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segs),
    plastic
  );
  // Generous invisible grip so a fingertip can pick the probe up
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, LENGTH + 0.6, 8),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  grip.position.y = LENGTH / 2;
  body.add(tip, handle, grip);
  group.add(body);

  const cable = new THREE.Mesh(new THREE.BufferGeometry(), plastic);
  cable.raycast = () => {};
  group.add(cable);
  for (const m of [tip, handle, cable]) m.castShadow = shadows;
  group.traverse((o) => {
    o.userData.probe = color;
  });

  return {
    color,
    group,
    setPose(at, standing) {
      const dir = standing
        ? new THREE.Vector3(side * 0.34, 1, 0.62).normalize()
        : new THREE.Vector3(side * 0.12, 0.012, 1).normalize();
      body.position.copy(at);
      body.quaternion.setFromUnitVectors(UP, dir);

      const tail = at.clone().addScaledVector(dir, LENGTH - 0.05);
      const curve = new THREE.CatmullRomCurve3([
        tail,
        tail.clone().addScaledVector(dir, standing ? 0.9 : 0.6),
        new THREE.Vector3(tail.x + side * 0.9, standing ? 0.9 : 0.12, tail.z + 2.4),
        new THREE.Vector3(tail.x + side * 0.3, 0.1, tail.z + 5),
        new THREE.Vector3(tail.x + side * 0.8, 0.1, tail.z + 14),
      ]);
      cable.geometry.dispose();
      cable.geometry = new THREE.TubeGeometry(curve, tier === 'low' ? 18 : 36, 0.1, tier === 'low' ? 5 : 8, false);
    },
  };
}
