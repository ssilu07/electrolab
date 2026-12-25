import * as THREE from 'three';
import { CircuitComponent, CircuitWire, SimulationResult } from '../../types/circuit';
import { getComponentPins } from '../../engine/ComponentRegistry';
import type { PerfTier } from '../../utils/devicePerf';

export interface Build3DOptions {
  perfTier?: PerfTier;
  allowPointLight?: boolean;
}

// Shared cache for IC silkscreen CanvasTextures to avoid re-creating & leaking VRAM
const icLabelTextureCache = new Map<string, THREE.CanvasTexture>();

function getIcLabelTexture(labelText: string): THREE.CanvasTexture {
  const cached = icLabelTextureCache.get(labelText);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, 128, 48);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, 64, 24);
  }
  const labelTex = new THREE.CanvasTexture(canvas);
  labelTex.userData = { shared: true };
  icLabelTextureCache.set(labelText, labelTex);
  return labelTex;
}

// Resistor IEC color map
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

export function getResistorColorBands(resistance: number = 330): number[] {
  if (resistance <= 0) return [0x111827, 0x111827, 0x111827, 0xd97706];
  const rStr = Math.round(resistance).toString();
  let d1 = parseInt(rStr[0], 10) || 1;
  let d2 = parseInt(rStr[1] ?? '0', 10);
  let mult = Math.max(0, rStr.length - 2);

  const c1 = BAND_COLORS[Math.min(9, Math.max(0, d1))];
  const c2 = BAND_COLORS[Math.min(9, Math.max(0, d2))];
  const c3 = BAND_COLORS[Math.min(9, Math.max(0, mult))];
  const c4 = 0xd97706; // 5% Gold tolerance

  return [c1, c2, c3, c4];
}

/**
 * Creates 3D procedural mesh for a component
 */
export function buildComponent3D(
  comp: CircuitComponent,
  sim: SimulationResult,
  isSelected: boolean,
  options?: Build3DOptions
): THREE.Group {
  const perfTier: PerfTier = options?.perfTier ?? 'high';
  const allowPointLight = options?.allowPointLight ?? perfTier === 'high';
  const group = new THREE.Group();
  group.name = `comp_${comp.id}`;
  group.position.set(comp.x, 0, comp.y);
  group.rotation.y = -(comp.rotation * Math.PI) / 180;

  const isBlown = comp.properties.isBlown || sim.blownComponents.has(comp.id);
  const current = sim.branchCurrents.get(comp.id) ?? 0;

  // Selection outline / ring on table surface
  if (isSelected) {
    const ringGeo = new THREE.RingGeometry(1.8, 2.1, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.04;
    group.add(ringMesh);
  }

  // Common shared materials (polished copper/gold-plated leads & overload glow)
  const leadMetalMat = new THREE.MeshStandardMaterial({
    color: 0xe6b85c,
    metalness: 0.92,
    roughness: 0.16,
  });

  const charredMat = new THREE.MeshStandardMaterial({
    color: 0x1a1515,
    roughness: 0.85,
    metalness: 0.15,
    emissive: 0xef4444,
    emissiveIntensity: 0.38,
  });

  // Red overload hazard ring on ESD mat when component is blown
  if (isBlown) {
    const hazardRingGeo = new THREE.RingGeometry(1.15, 1.42, 24);
    hazardRingGeo.rotateX(-Math.PI / 2);
    const hazardRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    });
    const hazardRing = new THREE.Mesh(hazardRingGeo, hazardRingMat);
    hazardRing.position.y = 0.035;
    group.add(hazardRing);
  }

  switch (comp.type) {
    case 'battery': {
      // Heavy-Duty 9V Power Cell with Charge Indicator Bars & Polarity Collars
      const bodyMat = isBlown
        ? charredMat
        : new THREE.MeshPhysicalMaterial({
            color: 0x0f172a,
            metalness: 0.55,
            roughness: 0.28,
            clearcoat: perfTier === 'low' ? 0 : 0.7,
            clearcoatRoughness: 0.2,
          });
      const bodyGeo = new THREE.BoxGeometry(2.8, 1.4, 1.65);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.7;
      body.castShadow = true;
      group.add(body);

      if (!isBlown) {
        // Metallic Gold/Amber Energy Band
        const stripeGeo = new THREE.BoxGeometry(2.84, 0.42, 1.69);
        const stripeMat = new THREE.MeshPhysicalMaterial({
          color: 0xf59e0b,
          metalness: 0.6,
          roughness: 0.22,
          clearcoat: perfTier === 'low' ? 0 : 0.6,
        });
        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        stripe.position.y = 0.72;
        group.add(stripe);

        // Glowing Emerald Charge-Level Bars on Top
        const barMat = new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: 1.2,
        });
        [-0.3, 0, 0.3].forEach((bx) => {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.55), barMat);
          bar.position.set(bx, 1.42, 0);
          group.add(bar);
        });

        // Red (+) and Cyan (-) Polarity Collars around Terminals
        const posCollar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.38, 0.38, 0.08, 16),
          new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.5 })
        );
        posCollar.position.set(0.85, 1.43, 0);
        const negCollar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.42, 0.08, 16),
          new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x155e75, emissiveIntensity: 0.5 })
        );
        negCollar.position.set(-0.85, 1.43, 0);
        group.add(posCollar, negCollar);
      }

      // Gold Snap Terminals (+ hexagonal, - circular)
      const termHexGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.36, 6);
      const termHex = new THREE.Mesh(termHexGeo, leadMetalMat);
      termHex.position.set(0.85, 1.6, 0);
      group.add(termHex);

      const termCupGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.3, 16);
      const termCup = new THREE.Mesh(termCupGeo, leadMetalMat);
      termCup.position.set(-0.85, 1.58, 0);
      group.add(termCup);

      // Lead pins entering table holes
      const pin1 = createLeadPin(-2, 0);
      const pin2 = createLeadPin(2, 0);
      group.add(pin1, pin2);
      break;
    }

    case 'ac_source': {
      // Bench Generator Box
      const benchMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            metalness: 0.4,
            roughness: 0.4,
          });
      const benchGeo = new THREE.BoxGeometry(3.2, 1.6, 2.0);
      const bench = new THREE.Mesh(benchGeo, benchMat);
      bench.position.y = 0.8;
      bench.castShadow = true;
      group.add(bench);

      // Glowing LCD Screen
      const screenGeo = new THREE.PlaneGeometry(1.6, 0.8);
      screenGeo.rotateX(-Math.PI / 8); // angled screen
      const screenMat = new THREE.MeshBasicMaterial({
        color: isBlown ? 0x050505 : 0x064e3b,
      });
      const screen = new THREE.Mesh(screenGeo, screenMat);
      screen.position.set(0, 1.0, 1.02);
      group.add(screen);

      // Sine curve trace on screen
      if (!isBlown) {
        const wavePts: THREE.Vector3[] = [];
        for (let i = -0.7; i <= 0.7; i += 0.05) {
          wavePts.push(new THREE.Vector3(i, 0.95 + Math.sin(i * 12) * 0.2, 1.05));
        }
        const waveGeo = new THREE.BufferGeometry().setFromPoints(wavePts);
        const waveMat = new THREE.LineBasicMaterial({ color: 0x34d399 });
        const waveLine = new THREE.Line(waveGeo, waveMat);
        group.add(waveLine);
      }

      // Terminals
      const tPos = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 12), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
      tPos.position.set(0.9, 0.45, 1.05);
      tPos.rotateX(Math.PI / 2);
      const tNeg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 12), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
      tNeg.position.set(-0.9, 0.45, 1.05);
      tNeg.rotateX(Math.PI / 2);
      group.add(tPos, tNeg);

      group.add(createLeadPin(-2, 0), createLeadPin(2, 0));
      break;
    }

    case 'resistor': {
      // 1/4W Axial Ceramic Resistor Body with Bulbous End-Caps
      const bands = getResistorColorBands(comp.properties.resistance);
      const bodyColor = isBlown ? 0x222222 : 0xe3cfab; // warm ceramic beige
      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: bodyColor,
        roughness: 0.38,
        metalness: 0.08,
        clearcoat: isBlown || perfTier === 'low' ? 0 : 0.45,
      });

      const bodyGeo = new THREE.CylinderGeometry(0.35, 0.35, 1.45, 20);
      bodyGeo.rotateZ(Math.PI / 2);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.4;
      body.castShadow = true;
      group.add(body);

      // Rounded Ceramic End-Caps
      [-0.72, 0.72].forEach((cx) => {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.41, 16, 14), bodyMat);
        cap.scale.set(0.65, 1, 1);
        cap.position.set(cx, 0.4, 0);
        cap.castShadow = true;
        group.add(cap);
      });

      // Resistor Color Bands
      if (!isBlown) {
        const bandPositions = [-0.5, -0.2, 0.1, 0.5];
        bandPositions.forEach((posX, idx) => {
          const bGeo = new THREE.CylinderGeometry(0.375, 0.375, 0.12, 16);
          bGeo.rotateZ(Math.PI / 2);
          const bMat = new THREE.MeshStandardMaterial({
            color: bands[idx],
            roughness: 0.4,
            metalness: idx === 3 ? 0.8 : 0.1,
          });
          const bMesh = new THREE.Mesh(bGeo, bMat);
          bMesh.position.set(posX, 0.4, 0);
          group.add(bMesh);
        });
      }

      // Leads: Silver wire extending out left and right then bent down to pin positions
      const leadLeft = createBentLead([-0.8, 0.4, 0], [-2, 0.4, 0], [-2, 0.05, 0]);
      const leadRight = createBentLead([0.8, 0.4, 0], [2, 0.4, 0], [2, 0.05, 0]);
      group.add(leadLeft, leadRight);
      break;
    }

    case 'potentiometer': {
      // Trimpot / Rotary Potentiometer
      const potBaseGeo = new THREE.CylinderGeometry(0.9, 0.9, 0.6, 24);
      const potBaseMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
      const potBase = new THREE.Mesh(potBaseGeo, potBaseMat);
      potBase.position.y = 0.3;
      group.add(potBase);

      // Top rotating knob
      const knobGeo = new THREE.CylinderGeometry(0.65, 0.65, 0.5, 24);
      const knobMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.8,
        roughness: 0.2,
      });
      const knob = new THREE.Mesh(knobGeo, knobMat);
      knob.position.y = 0.75;

      // Pointer notch on knob reflecting sliderValue (0..1 -> -135deg to +135deg)
      const val = comp.properties.sliderValue ?? 0.5;
      knob.rotation.y = -Math.PI * 0.75 + val * Math.PI * 1.5;

      const notchGeo = new THREE.BoxGeometry(0.1, 0.05, 0.55);
      const notchMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const notch = new THREE.Mesh(notchGeo, notchMat);
      notch.position.set(0, 0.26, 0.2);
      knob.add(notch);

      group.add(knob);
      group.add(createLeadPin(-2, -1), createLeadPin(0, 1), createLeadPin(2, -1));
      break;
    }

    case 'capacitor': {
      // Electrolytic Aluminum Can
      const canMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({
            color: 0x1e3a8a, // dark electrolytic blue
            roughness: 0.3,
            metalness: 0.4,
          });
      const canGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.4, 20);
      const can = new THREE.Mesh(canGeo, canMat);
      can.position.y = 0.75;
      can.castShadow = true;
      group.add(can);

      // Aluminum top scored vent
      const topGeo = new THREE.CylinderGeometry(0.53, 0.53, 0.05, 20);
      const topMat = new THREE.MeshStandardMaterial({ color: 0xcfd8dc, metalness: 0.9, roughness: 0.2 });
      const top = new THREE.Mesh(topGeo, topMat);
      top.position.y = 1.47;
      group.add(top);

      // Negative stripe down side
      if (!isBlown) {
        const stripeGeo = new THREE.PlaneGeometry(0.2, 1.35);
        const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        stripe.position.set(-0.555, 0.75, 0);
        stripe.rotateY(-Math.PI / 2);
        group.add(stripe);
      }

      group.add(createLeadPin(-1, 0), createLeadPin(1, 0));
      break;
    }

    case 'inductor': {
      // Toroidal copper wound inductor
      const coreGeo = new THREE.TorusGeometry(0.65, 0.25, 16, 32);
      coreGeo.rotateX(Math.PI / 2);
      const coreMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({
            color: 0xb45309, // shiny enameled copper
            metalness: 0.85,
            roughness: 0.25,
          });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = 0.45;
      group.add(core);

      group.add(createLeadPin(-2, 0), createLeadPin(2, 0));
      break;
    }

    case 'led': {
      // 5mm Diffused / Glossy Dome LED
      const colorKey = comp.properties.color || 'red';
      const colorHexMap: Record<string, number> = {
        red: 0xef4444,
        green: 0x22c55e,
        blue: 0x3b82f6,
        yellow: 0xeab308,
        amber: 0xf97316,
      };
      const baseHex = colorHexMap[colorKey] || 0xef4444;

      // Current flow determines brightness & glow!
      const isLit = !isBlown && Math.abs(current) > 0.001;
      const intensity = Math.min(2.5, Math.abs(current) * 80);

      const ledMat = isBlown
        ? charredMat
        : new THREE.MeshPhysicalMaterial({
            color: baseHex,
            emissive: isLit ? baseHex : 0x000000,
            emissiveIntensity: isLit ? 1.2 * intensity : 0,
            transparent: true,
            opacity: isLit ? 0.94 : 0.82,
            roughness: 0.12,
            metalness: 0.08,
            clearcoat: perfTier === 'low' ? 0 : 0.8,
            clearcoatRoughness: 0.12,
          });

      // Cylindrical base + hemispherical dome
      const cylGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.7, perfTier === 'low' ? 12 : 20);
      const cyl = new THREE.Mesh(cylGeo, ledMat);
      cyl.position.y = 0.55;
      cyl.castShadow = perfTier !== 'low';
      group.add(cyl);

      const domeGeo = new THREE.SphereGeometry(0.38, perfTier === 'low' ? 12 : 20, perfTier === 'low' ? 8 : 14, 0, Math.PI * 2, 0, Math.PI / 2);
      const dome = new THREE.Mesh(domeGeo, ledMat);
      dome.position.y = 0.9;
      group.add(dome);

      // Flange rim at bottom
      const rimGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.1, perfTier === 'low' ? 12 : 20);
      const rim = new THREE.Mesh(rimGeo, ledMat);
      rim.position.y = 0.22;
      group.add(rim);

      // Always allocate lightweight halo ring (toggled via visibility for zero-rebuild sim updates)
      const haloGeo = new THREE.RingGeometry(0.46, 0.96, perfTier === 'low' ? 16 : 24);
      haloGeo.rotateX(-Math.PI / 2);
      const haloMat = new THREE.MeshBasicMaterial({
        color: baseHex,
        transparent: true,
        opacity: isLit ? Math.min(0.65, 0.25 + intensity * 0.2) : 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.y = 0.04;
      halo.visible = isLit;
      group.add(halo);

      let ledLight: THREE.PointLight | null = null;
      if (allowPointLight && !isBlown) {
        ledLight = new THREE.PointLight(baseHex, isLit ? 1.8 * intensity : 0, 7);
        ledLight.position.set(0, 1.15, 0);
        ledLight.visible = isLit;
        group.add(ledLight);
      }

      if (!isBlown) {
        group.userData.ledRefs = { mat: ledMat, halo, haloMat, light: ledLight, baseHex };
      }

      group.add(createLeadPin(-1, 0), createLeadPin(1, 0));
      break;
    }

    case 'diode': {
      // 1N4007 Black Cylinder with Silver Cathode Band
      const dMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 });
      const dGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.3, 16);
      dGeo.rotateZ(Math.PI / 2);
      const dMesh = new THREE.Mesh(dGeo, dMat);
      dMesh.position.y = 0.35;
      group.add(dMesh);

      // Silver band (Cathode)
      if (!isBlown) {
        const bandGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.2, 16);
        bandGeo.rotateZ(Math.PI / 2);
        const bandMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 });
        const band = new THREE.Mesh(bandGeo, bandMat);
        band.position.set(0.4, 0.35, 0);
        group.add(band);
      }

      group.add(createBentLead([-0.65, 0.35, 0], [-1.5, 0.35, 0], [-1.5, 0.05, 0]));
      group.add(createBentLead([0.65, 0.35, 0], [1.5, 0.35, 0], [1.5, 0.05, 0]));
      break;
    }

    case 'switch': {
      // Miniature Toggle Switch with animated lever
      const boxGeo = new THREE.BoxGeometry(1.2, 0.6, 0.9);
      const boxMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.3 });
      const box = new THREE.Mesh(boxGeo, boxMat);
      box.position.y = 0.3;
      group.add(box);

      // Threaded metallic collar + hex nut + status LED on switch housing
      const collarGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.3, 16);
      const collar = new THREE.Mesh(collarGeo, leadMetalMat);
      collar.position.y = 0.7;
      group.add(collar);

      const nutGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.1, 6);
      const nut = new THREE.Mesh(nutGeo, leadMetalMat);
      nut.position.y = 0.62;
      group.add(nut);

      // Flippable lever: tilts forward if closed (ON) or backward if open (OFF)
      const isClosed = comp.properties.closed ?? false;
      const leverGroup = new THREE.Group();
      leverGroup.position.set(0, 0.8, 0);
      leverGroup.rotation.z = isClosed ? -0.45 : 0.45; // Animated tilt!

      const leverGeo = new THREE.CylinderGeometry(0.12, 0.16, 1.0, 16);
      leverGeo.translate(0, 0.5, 0);
      const lever = new THREE.Mesh(leverGeo, leadMetalMat);
      leverGroup.add(lever);

      // Shiny red / chrome tip
      const tipGeo = new THREE.SphereGeometry(0.2, 16, 16);
      tipGeo.translate(0, 1.0, 0);
      const tipMat = new THREE.MeshStandardMaterial({
        color: isClosed ? 0x10b981 : 0xef4444,
        metalness: 0.6,
        roughness: 0.2,
      });
      leverGroup.add(new THREE.Mesh(tipGeo, tipMat));

      group.add(leverGroup);
      group.add(createLeadPin(-1, 0), createLeadPin(1, 0));
      break;
    }

    case 'pushbutton': {
      // Tactile Micro Switch
      const baseGeo = new THREE.BoxGeometry(1.1, 0.4, 1.1);
      const baseMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
      const base = new THREE.Mesh(baseGeo, baseMat);
      base.position.y = 0.2;
      group.add(base);

      // Plunger button (depresses when pressed)
      const isPressed = comp.properties.closed ?? false;
      const plungerGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.35, 16);
      const plungerMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        roughness: 0.3,
      });
      const plunger = new THREE.Mesh(plungerGeo, plungerMat);
      plunger.position.y = isPressed ? 0.38 : 0.48; // moves down when clicked!
      group.add(plunger);

      group.add(createLeadPin(-1, 0), createLeadPin(1, 0));
      break;
    }

    case 'relay': {
      // Sugar Cube Polycarbonate Relay
      const relayGeo = new THREE.BoxGeometry(2.4, 1.4, 1.6);
      const relayMat = isBlown
        ? charredMat
        : new THREE.MeshPhysicalMaterial({
            color: 0x0284c7,
            roughness: 0.18,
            metalness: 0.08,
            clearcoat: perfTier === 'low' ? 0 : 0.7,
            transparent: true,
            opacity: 0.62,
            depthWrite: false,
          });
      const relayMesh = new THREE.Mesh(relayGeo, relayMat);
      relayMesh.position.y = 0.7;
      group.add(relayMesh);

      // Internal electromagnetic copper coil
      const coilGeo = new THREE.CylinderGeometry(0.35, 0.35, 1.2, 16);
      coilGeo.rotateZ(Math.PI / 2);
      const coilMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.8 });
      const coil = new THREE.Mesh(coilGeo, coilMat);
      coil.position.set(0, 0.6, 0);
      group.add(coil);

      group.add(
        createLeadPin(-2, -1),
        createLeadPin(-2, 1),
        createLeadPin(2, -1),
        createLeadPin(2, 0),
        createLeadPin(2, 1)
      );
      break;
    }

    case 'ldr': {
      // Light Dependent Resistor (Cadmium Sulfide sensor)
      const discGeo = new THREE.CylinderGeometry(0.65, 0.65, 0.2, 24);
      const discMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.7 });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.y = 0.3;
      group.add(disc);

      // Red serpentine track on face
      const trackGeo = new THREE.RingGeometry(0.2, 0.5, 16);
      trackGeo.rotateX(-Math.PI / 2);
      const trackMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
      const track = new THREE.Mesh(trackGeo, trackMat);
      track.position.y = 0.41;
      group.add(track);

      group.add(createLeadPin(-1, 0), createLeadPin(1, 0));
      break;
    }

    case 'transistor_npn': {
      // TO-92 Half-Cylinder Package
      const tGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.9, 16, 1, false, 0, Math.PI);
      const tMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 });
      const tMesh = new THREE.Mesh(tGeo, tMat);
      tMesh.position.y = 0.55;
      group.add(tMesh);

      // Flat front face
      const faceGeo = new THREE.PlaneGeometry(0.8, 0.9);
      const face = new THREE.Mesh(faceGeo, tMat);
      face.position.set(0, 0.55, 0);
      group.add(face);

      group.add(createLeadPin(-1, -1), createLeadPin(0, 1), createLeadPin(1, -1));
      break;
    }

    case 'buzzer': {
      // Piezo Sounder Cylinder
      const bGeo = new THREE.CylinderGeometry(0.9, 0.9, 0.7, 24);
      const bMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.3 });
      const bMesh = new THREE.Mesh(bGeo, bMat);
      bMesh.position.y = 0.35;
      group.add(bMesh);

      // Center sound hole
      const holeGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.05, 16);
      const holeMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
      const hole = new THREE.Mesh(holeGeo, holeMat);
      hole.position.y = 0.71;
      group.add(hole);

      // Sound pulsation ring when buzzer active (toggled via visibility for in-place updates)
      if (!isBlown) {
        const ringGeo = new THREE.RingGeometry(0.35, 0.55, 20);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0x06b6d4,
          transparent: true,
          opacity: 0.7,
          depthWrite: false,
        });
        const soundWave = new THREE.Mesh(ringGeo, ringMat);
        soundWave.position.y = 0.85;
        soundWave.visible = Boolean(sim.buzzerActive);
        group.add(soundWave);
        group.userData.buzzerRing = soundWave;
      }

      group.add(createLeadPin(-1, 0), createLeadPin(1, 0));
      break;
    }

    case 'dc_motor': {
      const motorI = sim.branchCurrents.get(comp.id) ?? 0;
      const bodyGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.85, 24);
      const bodyMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.25 });
      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      bodyMesh.position.y = 0.45;
      bodyMesh.castShadow = true;
      group.add(bodyMesh);

      // Rotating fan rotor group
      const rotorGroup = new THREE.Group();
      rotorGroup.position.y = 0.96;
      rotorGroup.userData = { isMotorRotor: true, motorCurrent: motorI };

      const hubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.18, 16);
      const hubMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.8, roughness: 0.2 });
      rotorGroup.add(new THREE.Mesh(hubGeo, hubMat));

      const bladeGeo = new THREE.BoxGeometry(0.78, 0.05, 0.22);
      const bladeMat = new THREE.MeshStandardMaterial({
        color: Math.abs(motorI) > 0.02 ? 0x38bdf8 : 0x94a3b8,
        roughness: 0.3,
        metalness: 0.2,
      });
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        const angle = (i * Math.PI) / 2;
        blade.position.set(Math.cos(angle) * 0.48, 0, Math.sin(angle) * 0.48);
        blade.rotation.y = -angle;
        blade.rotation.x = 0.25;
        rotorGroup.add(blade);
      }
      group.add(rotorGroup);
      group.userData.motorRefs = { rotor: rotorGroup, bladeMat };
      group.add(createLeadPin(-2, 0), createLeadPin(2, 0));
      break;
    }

    case 'rgb_led': {
      const iR = Math.max(0, sim.branchCurrents.get(`${comp.id}:r`) ?? 0);
      const iG = Math.max(0, sim.branchCurrents.get(`${comp.id}:g`) ?? 0);
      const iB = Math.max(0, sim.branchCurrents.get(`${comp.id}:b`) ?? 0);
      const rNorm = Math.min(1, iR / 0.018);
      const gNorm = Math.min(1, iG / 0.018);
      const bNorm = Math.min(1, iB / 0.018);
      const mixedColor = new THREE.Color(rNorm, gNorm, bNorm);
      const isLit = !isBlown && (rNorm > 0.05 || gNorm > 0.05 || bNorm > 0.05);

      const baseGeo = new THREE.CylinderGeometry(0.55, 0.62, 0.25, 20);
      const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.position.y = 0.2;
      group.add(baseMesh);

      const domeGeo = new THREE.SphereGeometry(0.48, 20, 16);
      const domeMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({
            color: isLit ? mixedColor : 0xe2e8f0,
            emissive: isLit ? mixedColor : new THREE.Color(0x000000),
            emissiveIntensity: isLit ? 1.8 : 0,
            transparent: true,
            opacity: isLit ? 0.95 : 0.65,
            roughness: 0.15,
          });
      const domeMesh = new THREE.Mesh(domeGeo, domeMat);
      domeMesh.position.y = 0.55;
      group.add(domeMesh);

      const glowGeo = new THREE.SphereGeometry(0.82, 14, 10);
      const glowMat = new THREE.MeshBasicMaterial({
        color: mixedColor,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      const glowMesh = new THREE.Mesh(glowGeo, glowMat);
      glowMesh.position.y = 0.55;
      glowMesh.visible = isLit;
      group.add(glowMesh);

      if (!isBlown) {
        group.userData.rgbLedRefs = { domeMat, glow: glowMesh, glowMat };
      }

      group.add(createLeadPin(-2, -1), createLeadPin(-2, 0), createLeadPin(-2, 1), createLeadPin(2, 0));
      break;
    }

    case 'fuse': {
      // Glass tube
      const glassGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.5, 16);
      glassGeo.rotateZ(Math.PI / 2);
      const glassMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({
            color: 0xe0f2fe,
            transparent: true,
            opacity: 0.45,
            roughness: 0.1,
          });
      const glassMesh = new THREE.Mesh(glassGeo, glassMat);
      glassMesh.position.y = 0.35;
      group.add(glassMesh);

      // Metal end caps
      const capGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.35, 16);
      capGeo.rotateZ(Math.PI / 2);
      const capMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.2 });
      const capL = new THREE.Mesh(capGeo, capMat);
      capL.position.set(-0.85, 0.35, 0);
      const capR = new THREE.Mesh(capGeo, capMat);
      capR.position.set(0.85, 0.35, 0);
      group.add(capL, capR);

      // Internal filament
      if (!isBlown) {
        const filGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.4, 8);
        filGeo.rotateZ(Math.PI / 2);
        const filMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
        const filMesh = new THREE.Mesh(filGeo, filMat);
        filMesh.position.y = 0.35;
        group.add(filMesh);
      }

      group.add(createLeadPin(-2, 0), createLeadPin(2, 0));
      break;
    }

    case 'timer_555':
    case 'gate_and':
    case 'gate_or':
    case 'gate_not':
    case 'gate_xor': {
      // Real DIP IC Chip (DIP-8 / DIP-14)
      const icLength = comp.type === 'timer_555' ? 2.6 : 3.6;
      const icGeo = new THREE.BoxGeometry(icLength, 0.5, 1.3);
      const icMat = isBlown
        ? charredMat
        : new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 });
      const icMesh = new THREE.Mesh(icGeo, icMat);
      icMesh.position.y = 0.35;
      icMesh.castShadow = true;
      group.add(icMesh);

      // Pin 1 orientation notch at one end
      const notchGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.52, 16, 1, false, 0, Math.PI);
      notchGeo.rotateZ(Math.PI / 2);
      const notch = new THREE.Mesh(notchGeo, new THREE.MeshBasicMaterial({ color: 0x09090b }));
      notch.position.set(-icLength / 2, 0.35, 0);
      group.add(notch);

      // Pin 1 dot
      const dotGeo = new THREE.CircleGeometry(0.08, 12);
      dotGeo.rotateX(-Math.PI / 2);
      const dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0x94a3b8 }));
      dot.position.set(-icLength / 2 + 0.35, 0.61, 0.4);
      group.add(dot);

      // Silkscreen text chip label
      const labelText =
        comp.type === 'timer_555'
          ? 'NE555'
          : comp.type === 'gate_and'
          ? '74HC08'
          : comp.type === 'gate_or'
          ? '74HC32'
          : comp.type === 'gate_not'
          ? '74HC04'
          : '74HC86';

      const labelTex = getIcLabelTexture(labelText);
      const labelMat = new THREE.MeshBasicMaterial({ map: labelTex });
      const labelGeo = new THREE.PlaneGeometry(1.4, 0.5);
      labelGeo.rotateX(-Math.PI / 2);
      const labelMesh = new THREE.Mesh(labelGeo, labelMat);
      labelMesh.position.set(0, 0.61, 0);
      group.add(labelMesh);

      // Add pins from registry
      const pins = getComponentPins(comp);
      pins.forEach((p) => {
        const rx = p.x - comp.x;
        const ry = p.y - comp.y;
        group.add(createLeadPin(rx, ry));
      });
      break;
    }

    case 'ground': {
      // Chassis Ground Stake
      const postGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.8, 16);
      const post = new THREE.Mesh(postGeo, leadMetalMat);
      post.position.y = 0.4;
      group.add(post);

      // Horizontal ground bars
      const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.06), new THREE.MeshStandardMaterial({ color: 0x10b981 }));
      bar1.position.y = 0.45;
      const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.06), new THREE.MeshStandardMaterial({ color: 0x10b981 }));
      bar2.position.y = 0.32;
      const bar3 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.06), new THREE.MeshStandardMaterial({ color: 0x10b981 }));
      bar3.position.y = 0.19;
      group.add(bar1, bar2, bar3);

      group.add(createLeadPin(0, 0));
      break;
    }

    default:
      break;
  }

  // 3D Explosion sparks & smoke puff if blown!
  if (isBlown) {
    const puffCount = 12;
    const puffGeo = new THREE.SphereGeometry(0.2, 8, 8);
    const puffMat = new THREE.MeshBasicMaterial({
      color: 0x374151,
      transparent: true,
      opacity: 0.6,
    });
    for (let i = 0; i < puffCount; i++) {
      const puff = new THREE.Mesh(puffGeo, puffMat);
      puff.position.set(
        (Math.random() - 0.5) * 1.5,
        0.5 + Math.random() * 1.8,
        (Math.random() - 0.5) * 1.5
      );
      group.add(puff);
    }
  }

  return group;
}

/**
 * Creates a metal through-hole lead pin inserting into the breadboard/PCB
 */
function createLeadPin(offsetX: number, offsetZ: number): THREE.Mesh {
  const pinGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.32, 10);
  const pinMat = new THREE.MeshStandardMaterial({
    color: 0xf0c45c, // gold-plated contact pin
    metalness: 0.94,
    roughness: 0.15,
  });
  const pin = new THREE.Mesh(pinGeo, pinMat);
  pin.position.set(offsetX, 0.16, offsetZ);
  return pin;
}

/**
 * Helper to build bent resistor/diode copper-tinned wire leads
 */
function createBentLead(
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number]
): THREE.Mesh {
  const curve = new THREE.CurvePath<THREE.Vector3>();
  const line1 = new THREE.LineCurve3(new THREE.Vector3(...p1), new THREE.Vector3(...p2));
  const line2 = new THREE.LineCurve3(new THREE.Vector3(...p2), new THREE.Vector3(...p3));
  curve.add(line1);
  curve.add(line2);

  const tubeGeo = new THREE.TubeGeometry(curve, 16, 0.038, 8, false);
  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xd99b66, // warm copper-gold lead
    metalness: 0.92,
    roughness: 0.18,
  });
  return new THREE.Mesh(tubeGeo, tubeMat);
}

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
  options?: Build3DOptions & { wireStyle?: string }
): { tube: THREE.Group; pulseGroup: THREE.Group } {
  const perfTier: PerfTier = options?.perfTier ?? 'high';
  const current = sim.branchCurrents.get(wire.id) ?? wire.current ?? 0;
  const isOverheating = wire.isOverheating || (sim.hasShortCircuit && Math.abs(current) > 1.5);

  const wireGroup = new THREE.Group();
  wireGroup.name = `wire_${wire.id}`;

  const dist = Math.hypot(toPos.x - fromPos.x, toPos.y - fromPos.y);
  const curve = createJumperCurve(fromPos, toPos, wire.id);
  const tubularSegs = perfTier === 'low' ? 20 : perfTier === 'mid' ? 28 : 40;
  const radialSegs = perfTier === 'low' ? 6 : perfTier === 'mid' ? 8 : 12;
  const tubeGeo = new THREE.TubeGeometry(curve, tubularSegs, 0.085, radialSegs, false);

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
    color: 0xf0c45c,
    metalness: 0.94,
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
  const maxPulses = perfTier === 'low' ? 3 : 5;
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
 * Fast, zero-allocation in-place visual update for an existing 3D component mesh
 * when simulation results tick (LED glow, RGB mix, DC motor RPM, buzzer ring).
 */
export function updateComponent3DSimState(
  group: THREE.Object3D,
  comp: CircuitComponent,
  sim: SimulationResult
): void {
  const isBlown = comp.properties.isBlown || sim.blownComponents.has(comp.id);
  if (isBlown) return;

  if (comp.type === 'led' && group.userData.ledRefs) {
    const { mat, halo, haloMat, light, baseHex } = group.userData.ledRefs as {
      mat: THREE.MeshPhysicalMaterial;
      halo: THREE.Mesh;
      haloMat: THREE.MeshBasicMaterial;
      light: THREE.PointLight | null;
      baseHex: number;
    };
    const current = sim.branchCurrents.get(comp.id) ?? 0;
    const isLit = Math.abs(current) > 0.001;
    const intensity = Math.min(2.5, Math.abs(current) * 80);

    mat.emissive.setHex(isLit ? baseHex : 0x000000);
    mat.emissiveIntensity = isLit ? 1.2 * intensity : 0;
    mat.opacity = isLit ? 0.94 : 0.82;

    halo.visible = isLit;
    if (isLit) {
      haloMat.opacity = Math.min(0.65, 0.25 + intensity * 0.2);
    }
    if (light) {
      light.visible = isLit;
      light.intensity = isLit ? 1.8 * intensity : 0;
    }
  } else if (comp.type === 'rgb_led' && group.userData.rgbLedRefs) {
    const { domeMat, glow, glowMat } = group.userData.rgbLedRefs as {
      domeMat: THREE.MeshStandardMaterial;
      glow: THREE.Mesh;
      glowMat: THREE.MeshBasicMaterial;
    };
    const iR = Math.max(0, sim.branchCurrents.get(`${comp.id}:r`) ?? 0);
    const iG = Math.max(0, sim.branchCurrents.get(`${comp.id}:g`) ?? 0);
    const iB = Math.max(0, sim.branchCurrents.get(`${comp.id}:b`) ?? 0);
    const rNorm = Math.min(1, iR / 0.018);
    const gNorm = Math.min(1, iG / 0.018);
    const bNorm = Math.min(1, iB / 0.018);
    const isLit = rNorm > 0.05 || gNorm > 0.05 || bNorm > 0.05;

    if (isLit) {
      domeMat.color.setRGB(rNorm, gNorm, bNorm);
      domeMat.emissive.setRGB(rNorm, gNorm, bNorm);
      domeMat.emissiveIntensity = 1.8;
      domeMat.opacity = 0.95;
      glow.visible = true;
      glowMat.color.setRGB(rNorm, gNorm, bNorm);
    } else {
      domeMat.color.setHex(0xe2e8f0);
      domeMat.emissive.setHex(0x000000);
      domeMat.emissiveIntensity = 0;
      domeMat.opacity = 0.65;
      glow.visible = false;
    }
  } else if (comp.type === 'dc_motor' && group.userData.motorRefs) {
    const { rotor, bladeMat } = group.userData.motorRefs as {
      rotor: THREE.Group;
      bladeMat: THREE.MeshStandardMaterial;
    };
    const motorI = sim.branchCurrents.get(comp.id) ?? 0;
    rotor.userData.motorCurrent = motorI;
    bladeMat.color.setHex(Math.abs(motorI) > 0.02 ? 0x38bdf8 : 0x94a3b8);
  } else if (comp.type === 'buzzer' && group.userData.buzzerRing) {
    (group.userData.buzzerRing as THREE.Mesh).visible = Boolean(sim.buzzerActive);
  }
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
