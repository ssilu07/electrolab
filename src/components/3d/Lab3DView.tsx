import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CircuitComponent,
  CircuitWire,
  CircuitPin,
  SimulationResult,
  GlassTheme,
  ComponentType,
} from '../../types/circuit';
import { getComponentPins } from '../../engine/ComponentRegistry';
import {
  buildComponent3D,
  buildWire3D,
  createJumperCurve,
  updateComponent3DSimState,
  updateWire3DSimState,
  WIRE_PLUG_TOP_Y,
} from './models3d';
import { gameProgressService, getBoardThemeConfig } from '../../services/gameProgressService';
import { soundFX } from '../../audio/SoundFX';
import { NativeBridge } from '../../utils/nativeBridge';
import { getPerfTier } from '../../utils/devicePerf';

function disposeTexture(tex: THREE.Texture | null | undefined): void {
  if (tex && !tex.userData?.shared && typeof tex.dispose === 'function') {
    tex.dispose();
  }
}

function disposeMaterial(mat: THREE.Material | null | undefined): void {
  if (!mat) return;
  const stdMat = mat as THREE.MeshStandardMaterial;
  disposeTexture(stdMat.map);
  disposeTexture(stdMat.normalMap);
  disposeTexture(stdMat.roughnessMap);
  disposeTexture(stdMat.metalnessMap);
  disposeTexture(stdMat.emissiveMap);
  disposeTexture(stdMat.aoMap);
  disposeTexture(stdMat.bumpMap);
  disposeTexture(stdMat.alphaMap);
  if (typeof mat.dispose === 'function') {
    mat.dispose();
  }
}

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => disposeMaterial(m));
      } else {
        disposeMaterial(mesh.material);
      }
    }
  });
}
import {
  Rotate3d,
  Compass,
  Maximize2,
  Minimize2,
  Sparkles,
  Zap,
  Eye,
  Sliders,
  Play,
  RotateCw,
  ChevronDown,
  Lightbulb,
  X,
} from 'lucide-react';

interface Lab3DViewProps {
  components: CircuitComponent[];
  wires: CircuitWire[];
  simulation: SimulationResult;
  selectedComponentId: string | null;
  onSelectComponent: (id: string | null) => void;
  onUpdateComponent: (id: string, partial: Partial<CircuitComponent['properties']>) => void;
  onAddWire: (fromPinId: string, toPinId: string) => void;
  onSpawnComponent: (type: ComponentType, atPos?: { x: number; y: number }) => void;
  glassTheme: GlassTheme;
  resetCameraTrigger?: number;
  onRegisterSnapshot?: (fn: (() => string | null) | null) => void;
  onRegisterPinProjector?: (fn: ((pinId: string) => { x: number; y: number } | null) | null) => void;
  isSimulating?: boolean;
  isPaused?: boolean;
}

export const Lab3DView: React.FC<Lab3DViewProps> = ({
  components,
  wires,
  simulation,
  selectedComponentId,
  onSelectComponent,
  onUpdateComponent,
  onAddWire,
  onSpawnComponent,
  glassTheme: _glassTheme,
  resetCameraTrigger = 0,
  onRegisterSnapshot,
  onRegisterPinProjector,
  isSimulating = true,
  isPaused = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Three.js Core Refs
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  // Register on-demand WebGL snapshot capturer for multi-page PDF lab reports
  useEffect(() => {
    if (!onRegisterSnapshot) return;
    const capture = (): string | null => {
      const r = rendererRef.current;
      const s = sceneRef.current;
      const c = cameraRef.current;
      if (!r || !s || !c) return null;
      try {
        r.render(s, c);
        return r.domElement.toDataURL('image/png');
      } catch {
        return null;
      }
    };
    onRegisterSnapshot(capture);
    return () => {
      onRegisterSnapshot(null);
    };
  }, [onRegisterSnapshot]);

  // Register live 3D pin/component screen-coordinate projector (used by InteractiveTutorial)
  useEffect(() => {
    if (!onRegisterPinProjector) return;
    const projVec = new THREE.Vector3();
    const projectPin = (targetId: string): { x: number; y: number } | null => {
      const camera = cameraRef.current;
      const canvas = canvasRef.current;
      if (!camera || !canvas) return null;

      let found = false;

      // 1. Prefer live pin marker mesh world position
      const pinMarkersGroup = pinMarkersGroupRef.current;
      if (pinMarkersGroup) {
        const marker = pinMarkersGroup.children.find(
          (child) => child.userData?.pinId === targetId
        );
        if (marker) {
          marker.updateWorldMatrix(true, false);
          projVec.setFromMatrixPosition(marker.matrixWorld);
          found = true;
        }
      }

      // 2. Fallback to pin coordinate map
      if (!found) {
        const pin = pinMapRef.current.get(targetId);
        if (pin) {
          projVec.set(pin.x, 0.08, pin.y);
          found = true;
        }
      }

      // 3. Fallback to component mesh world position (when targetId is a component id)
      if (!found) {
        const compMesh = compMeshMapRef.current.get(targetId);
        if (compMesh) {
          compMesh.updateWorldMatrix(true, false);
          projVec.setFromMatrixPosition(compMesh.matrixWorld);
          found = true;
        }
      }

      if (!found) return null;

      camera.updateMatrixWorld();
      projVec.project(camera);

      // Behind camera / outside depth range
      if (projVec.z < -1 || projVec.z > 1) return null;

      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;

      return {
        x: rect.left + (projVec.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-projVec.y * 0.5 + 0.5) * rect.height,
      };
    };

    onRegisterPinProjector(projectPin);
    return () => {
      onRegisterPinProjector(null);
    };
  }, [onRegisterPinProjector]);
  const controlsRef = useRef<OrbitControls | null>(null);
  const componentsGroupRef = useRef<THREE.Group | null>(null);
  const wiresGroupRef = useRef<THREE.Group | null>(null);
  const pulsesGroupRef = useRef<THREE.Group | null>(null);
  const pinMarkersGroupRef = useRef<THREE.Group | null>(null);
  const fxGroupRef = useRef<THREE.Group | null>(null);
  const hintGroupRef = useRef<THREE.Group | null>(null);
  const wirePreviewGroupRef = useRef<THREE.Group | null>(null);
  const tableGroupRef = useRef<THREE.Group | null>(null);
  const esdMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const frameMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const gridHelperRef = useRef<THREE.GridHelper | null>(null);
  const dotsMatRef = useRef<THREE.PointsMaterial | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const isDraggingWireRef = useRef<boolean>(false);
  const dragStartScreenRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const wiringFromPinRef = useRef<string | null>(null);
  const traumaRef = useRef<number>(0);
  const prevBlownCountRef = useRef<number>(0);
  const prevShortRef = useRef<boolean>(false);
  const simulationRef = useRef<SimulationResult>(simulation);
  simulationRef.current = simulation;
  const compMeshMapRef = useRef<Map<string, THREE.Group>>(new Map());
  const wireMeshMapRef = useRef<Map<string, { wireGroup: THREE.Group; pulseGroup: THREE.Group }>>(new Map());
  const motorRotorsRef = useRef<THREE.Group[]>([]);
  const pinMapRef = useRef<Map<string, CircuitPin>>(new Map());
  const previewRafRef = useRef<number>(0);
  const pendingPreviewRef = useRef<{ fromPinId: string; x: number; y: number } | null>(null);
  const hasInitialCameraFitRef = useRef<boolean>(false);
  const isSimulatingRef = useRef<boolean>(isSimulating);
  isSimulatingRef.current = isSimulating;
  const isPausedRef = useRef<boolean>(isPaused);
  isPausedRef.current = isPaused;
  const isOrbitingRef = useRef<boolean>(false);
  const needsRenderRef = useRef<boolean>(true);
  const wakeRenderRef = useRef<(() => void) | null>(null);
  const perfTier = React.useMemo(() => getPerfTier(), []);
  const blownKey = React.useMemo(
    () => Array.from(simulation.blownComponents).sort().join(','),
    [simulation.blownComponents]
  );

  // Interaction State
  const [wiringFromPin, setWiringFromPin] = useState<string | null>(null);
  wiringFromPinRef.current = wiringFromPin;
  const [hoveredName, setHoveredName] = useState<string | null>(null);
  const [isCinematicSpin, setIsCinematicSpin] = useState<boolean>(false);
  const isCinematicSpinRef = useRef<boolean>(false);
  isCinematicSpinRef.current = isCinematicSpin;
  const [cameraPreset, setCameraPreset] = useState<'perspective' | 'isometric' | 'top'>('perspective');
  const [cameraMenuOpen, setCameraMenuOpen] = useState<boolean>(false);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [equippedBoardStyle, setEquippedBoardStyle] = useState<string>(
    () => gameProgressService.getState().equippedBoardStyle
  );
  const [equippedWireStyle, setEquippedWireStyle] = useState<string>(
    () => gameProgressService.getState().equippedWireStyle
  );

  useEffect(() => {
    return gameProgressService.subscribe((next) => {
      setEquippedBoardStyle(next.equippedBoardStyle);
      setEquippedWireStyle(next.equippedWireStyle);
    });
  }, []);

  // Smart Hint Computation: tells new users exactly which wire/pin to connect next
  const currentHint = React.useMemo(() => {
    if (components.length === 0) {
      return {
        title: 'Place Your First Part',
        text: 'Tap Battery (9V) or Red LED in the Parts drawer below to add it to the 3D workbench.',
        sub: 'Drag or tap any part card to spawn it.',
        fromPinId: null as string | null,
        toPinId: null as string | null,
      };
    }
    if (components.length === 1) {
      return {
        title: 'Add a Second Component',
        text: 'Add a Resistor or LED from the Parts drawer so you can wire a complete loop!',
        sub: 'Every circuit needs a power source and a load.',
        fromPinId: null,
        toPinId: null,
      };
    }
    if (simulation.blownComponents.size > 0 || simulation.hasShortCircuit) {
      return {
        title: 'Overload / Short Circuit!',
        text: 'Tap the glowing red component and click Repair, or place a 330Ω Resistor in series with the LED.',
        sub: 'Never connect a 9V Battery directly across an LED without a resistor.',
        fromPinId: null,
        toPinId: null,
      };
    }

    const openSwitch = components.find((c) => c.type === 'switch' && !c.properties.closed);
    if (openSwitch && wires.length >= 2) {
      return {
        title: 'Flip the Switch ON',
        text: 'Tap the 3D Toggle Switch on the workbench to close the circuit and start current flow!',
        sub: 'You can click any 3D switch directly.',
        fromPinId: null,
        toPinId: null,
      };
    }

    // Build pin connection counts
    const pinDegree = new Map<string, number>();
    for (const w of wires) {
      pinDegree.set(w.fromPinId, (pinDegree.get(w.fromPinId) ?? 0) + 1);
      pinDegree.set(w.toPinId, (pinDegree.get(w.toPinId) ?? 0) + 1);
    }

    // Find unconnected pins across different components
    const allPins: { comp: CircuitComponent; pin: CircuitPin }[] = [];
    for (const c of components) {
      for (const p of getComponentPins(c)) {
        allPins.push({ comp: c, pin: p });
      }
    }

    const unconnected = allPins.filter((entry) => (pinDegree.get(entry.pin.id) ?? 0) === 0);
    if (unconnected.length >= 2) {
      const sourceEntry =
        unconnected.find((e) => e.comp.type === 'battery' || e.comp.type === 'ac_source') ||
        unconnected[0];
      const targetEntry =
        unconnected.find((e) => e.comp.id !== sourceEntry.comp.id) || unconnected[1];

      if (sourceEntry && targetEntry && sourceEntry.comp.id !== targetEntry.comp.id) {
        const fromPinLabel = sourceEntry.pin.id.split(':')[1] || 'pin';
        const toPinLabel = targetEntry.pin.id.split(':')[1] || 'pin';
        const fromName = `${sourceEntry.comp.type.replace('_', ' ').toUpperCase()} (${fromPinLabel})`;
        const toName = `${targetEntry.comp.type.replace('_', ' ').toUpperCase()} (${toPinLabel})`;
        return {
          title: 'Connect Next Wire',
          text: `Connect ${fromName} ➔ ${toName}`,
          sub: wiringFromPin
            ? 'Now tap the glowing amber target pin to snap the 3D wire!'
            : 'Tap the glowing gold pin first, then tap the target pin.',
          fromPinId: sourceEntry.pin.id,
          toPinId: targetEntry.pin.id,
        };
      }
    }

    if (simulation.totalCurrent > 0.0005) {
      return {
        title: 'Circuit Powered!',
        text: 'Current is flowing smoothly through your 3D wires. Try flipping switches or checking the Multimeter!',
        sub: 'Blue/amber pulses show real-time electron flow.',
        fromPinId: null,
        toPinId: null,
      };
    }

    return {
      title: 'Complete the Loop',
      text: 'Make sure both (+) and (-) terminals of your power source form a closed loop through the components.',
      sub: 'Tap any two cyan pins on the mat to connect a 3D jumper wire.',
      fromPinId: null,
      toPinId: null,
    };
  }, [components, wires, simulation.blownComponents.size, simulation.hasShortCircuit, simulation.totalCurrent, wiringFromPin]);

  // --------------------------------------------------------------------------
  // INITIALIZE THREE.JS SCENE
  // --------------------------------------------------------------------------
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const width = container.clientWidth;
    const height = container.clientHeight;

    // Scene (themed by Sparks Store board theme)
    const initialBoardTheme = getBoardThemeConfig(gameProgressService.getState().equippedBoardStyle);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initialBoardTheme.sceneBgHex);
    scene.fog = new THREE.FogExp2(initialBoardTheme.fogHex, initialBoardTheme.fogDensity);
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.5, 300);
    camera.position.set(0, 15, 18);
    cameraRef.current = camera;

    // Renderer (adapt quality on budget & mid-range Android GPUs to prevent frame drops & ANRs)
    const lowEnd = perfTier === 'low';
    const isMid = perfTier === 'mid';
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: perfTier === 'high',
      powerPreference: lowEnd ? 'low-power' : 'default',
      alpha: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowEnd || isMid ? 1.0 : 1.5));
    renderer.shadowMap.enabled = !lowEnd;
    if (!lowEnd) {
      renderer.shadowMap.type = isMid ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    rendererRef.current = renderer;

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.04; // Don't flip below table
    controls.minDistance = 4;
    controls.maxDistance = 120;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // ------------------------------------------------------------------------
    // STUDIO LIGHTING SETUP (threejs-materials-lighting PBR rig)
    // ------------------------------------------------------------------------
    const hemiLight = new THREE.HemisphereLight(
      initialBoardTheme.hemiSkyHex,
      initialBoardTheme.hemiGroundHex,
      initialBoardTheme.hemiIntensity
    );
    hemiLight.name = 'hemi_fill_light';
    scene.add(hemiLight);
    hemiLightRef.current = hemiLight;

    const keyLight = new THREE.DirectionalLight(0xffffff, initialBoardTheme.keyLightIntensity);
    keyLight.name = 'studio_key_light';
    keyLight.position.set(10, 24, 14);
    keyLight.castShadow = !lowEnd;
    if (!lowEnd) {
      const shadowRes = isMid ? 512 : 2048;
      keyLight.shadow.mapSize.width = shadowRes;
      keyLight.shadow.mapSize.height = shadowRes;
      const cam = keyLight.shadow.camera;
      cam.near = 2;
      cam.far = 80;
      cam.left = -30;
      cam.right = 30;
      cam.top = 26;
      cam.bottom = -26;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);
    keyLightRef.current = keyLight;

    // Cool rim light for crisp silhouette separation
    const rimLight = new THREE.DirectionalLight(initialBoardTheme.rimLightHex, 1.8);
    rimLight.name = 'cool_rim_light';
    rimLight.position.set(-20, 12, -18);
    rimLightRef.current = rimLight;
    scene.add(rimLight);

    // Subtle warm accent for metallic copper/gold leads
    const warmAccent = new THREE.PointLight(0xf59e0b, 8, 50);
    warmAccent.name = 'warm_copper_accent';
    warmAccent.position.set(18, 10, -14);
    scene.add(warmAccent);

    // Expose renderer & scene for diagnostics
    Object.assign(window, { renderer, scene });

    // ------------------------------------------------------------------------
    // ANTI-STATIC ESD LAB MAT & WORKBENCH TABLE
    // ------------------------------------------------------------------------
    const tableGroup = new THREE.Group();
    tableGroup.name = 'workbench_table';
    tableGroupRef.current = tableGroup;

    // 1. Sleek Dark Anti-Static ESD Lab Mat
    const esdMatGeo = new THREE.BoxGeometry(60, 0.36, 48);
    const esdMatMaterial = new THREE.MeshStandardMaterial({
      color: initialBoardTheme.matHex,
      metalness: initialBoardTheme.matMetalness,
      roughness: initialBoardTheme.matRoughness,
    });
    esdMatRef.current = esdMatMaterial;
    const esdMatMesh = new THREE.Mesh(esdMatGeo, esdMatMaterial);
    esdMatMesh.position.set(0, -0.18, 0);
    esdMatMesh.receiveShadow = !lowEnd;
    tableGroup.add(esdMatMesh);

    // 2. Brushed Aluminum / Carbon Outer Frame
    const frameGeo = new THREE.BoxGeometry(61.8, 0.56, 49.8);
    const frameMat = new THREE.MeshStandardMaterial({
      color: initialBoardTheme.frameHex,
      metalness: 0.85,
      roughness: 0.28,
    });
    frameMatRef.current = frameMat;
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.set(0, -0.38, 0);
    tableGroup.add(frame);

    // 3. Gold/Chrome Corner Standoffs + ESD Grounding Snap Studs
    const standoffGeo = new THREE.CylinderGeometry(0.8, 0.8, 2.5, 24);
    const standoffMat = new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      metalness: 0.9,
      roughness: 0.18,
    });
    const studGeo = new THREE.CylinderGeometry(0.42, 0.45, 0.12, 16);
    const studMat = new THREE.MeshStandardMaterial({
      color: 0xe6b85c,
      metalness: 0.92,
      roughness: 0.16,
    });
    const corners = [
      [-28, -1.6, -22],
      [28, -1.6, -22],
      [-28, -1.6, 22],
      [28, -1.6, 22],
    ];
    corners.forEach(([cx, cy, cz]) => {
      const leg = new THREE.Mesh(standoffGeo, standoffMat);
      leg.position.set(cx, cy, cz);
      tableGroup.add(leg);

      const stud = new THREE.Mesh(studGeo, studMat);
      stud.position.set(cx, 0.05, cz);
      tableGroup.add(stud);
    });

    // 4. Subtle ESD Grid Lines on Mat Surface
    const gridHelper = new THREE.GridHelper(
      56,
      56,
      initialBoardTheme.gridPrimaryHex,
      initialBoardTheme.gridSecondaryHex
    );
    gridHelper.position.set(0, 0.012, 0);
    gridHelper.name = 'esd_mat_grid';
    const gridMats = Array.isArray(gridHelper.material) ? gridHelper.material : [gridHelper.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = initialBoardTheme.gridOpacity;
    });
    gridHelperRef.current = gridHelper;
    tableGroup.add(gridHelper);

    // 5. Breadboard hole dots
    const dotsGeo = new THREE.BufferGeometry();
    const dotCoords: number[] = [];
    for (let gx = -26; gx <= 26; gx += 1) {
      for (let gz = -20; gz <= 20; gz += 1) {
        dotCoords.push(gx, 0.02, gz);
      }
    }
    dotsGeo.setAttribute('position', new THREE.Float32BufferAttribute(dotCoords, 3));
    const dotsMat = new THREE.PointsMaterial({
      color: initialBoardTheme.dotsHex,
      size: 0.08,
      transparent: true,
      opacity: initialBoardTheme.dotsOpacity,
    });
    dotsMatRef.current = dotsMat;
    const dotsMesh = new THREE.Points(dotsGeo, dotsMat);
    tableGroup.add(dotsMesh);

    scene.add(tableGroup);

    // ------------------------------------------------------------------------
    // COMPONENT & WIRE CONTAINERS
    // ------------------------------------------------------------------------
    const compsGroup = new THREE.Group();
    compsGroup.name = 'components_group';
    scene.add(compsGroup);
    componentsGroupRef.current = compsGroup;

    const wiresGroup = new THREE.Group();
    wiresGroup.name = 'wires_group';
    scene.add(wiresGroup);
    wiresGroupRef.current = wiresGroup;

    const pulsesGroup = new THREE.Group();
    pulsesGroup.name = 'pulses_group';
    scene.add(pulsesGroup);
    pulsesGroupRef.current = pulsesGroup;

    const pinMarkersGroup = new THREE.Group();
    pinMarkersGroup.name = 'pin_markers_group';
    scene.add(pinMarkersGroup);
    pinMarkersGroupRef.current = pinMarkersGroup;

    const fxGroup = new THREE.Group();
    fxGroup.name = 'fx_particles_group';
    scene.add(fxGroup);
    fxGroupRef.current = fxGroup;

    const hintGroup = new THREE.Group();
    hintGroup.name = 'hint_guide_group';
    scene.add(hintGroup);
    hintGroupRef.current = hintGroup;

    const wirePreviewGroup = new THREE.Group();
    wirePreviewGroup.name = 'wire_preview_group';
    scene.add(wirePreviewGroup);
    wirePreviewGroupRef.current = wirePreviewGroup;

    // ------------------------------------------------------------------------
    // RESIZE OBSERVER
    // ------------------------------------------------------------------------
    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      needsRenderRef.current = true;
      wakeRenderRef.current?.();
    };

    window.addEventListener('resize', handleResize);

    // ------------------------------------------------------------------------
    // ANIMATION RENDER LOOP (on-demand when idle / paused when modal covers canvas)
    // ------------------------------------------------------------------------
    let reqId = 0;
    let isDisposed = false;
    let lastAnimTime = performance.now();
    const minFrameIntervalMs = lowEnd ? 33 : isMid ? 20 : 0; // ~30 FPS low / ~50 FPS mid / uncapped high
    let lastCameraPos = camera.position.clone();
    let lastControlsTarget = controls.target.clone();

    const handleControlStart = () => {
      isOrbitingRef.current = true;
      needsRenderRef.current = true;
      wakeRenderRef.current?.();
    };
    const handleControlEnd = () => {
      isOrbitingRef.current = false;
      needsRenderRef.current = true;
    };
    const handleControlChange = () => {
      needsRenderRef.current = true;
      wakeRenderRef.current?.();
    };
    controls.addEventListener('start', handleControlStart);
    controls.addEventListener('end', handleControlEnd);
    controls.addEventListener('change', handleControlChange);

    const hasActiveAnimation = (): boolean => {
      if (isCinematicSpinRef.current) return true;
      if (isOrbitingRef.current) return true;
      if (isDraggingWireRef.current) return true;
      if (traumaRef.current > 0.001) return true;
      if (hintGroupRef.current && hintGroupRef.current.children.length > 0) return true;
      if (fxGroupRef.current && fxGroupRef.current.children.length > 0) return true;
      if (isSimulatingRef.current) {
        const sim = simulationRef.current;
        if (sim.totalCurrent > 0.0001 || sim.hasShortCircuit) return true;
        if (motorRotorsRef.current.some((r) => typeof r.userData.motorCurrent === 'number' && Math.abs(r.userData.motorCurrent) > 0.001)) {
          return true;
        }
        if (wiresGroupRef.current) {
          for (let i = 0; i < wiresGroupRef.current.children.length; i++) {
            const mode = wiresGroupRef.current.children[i].userData?.animatedWireMode;
            if (mode && mode !== 'none') return true;
          }
        }
      }
      return false;
    };

    const scheduleNextFrame = () => {
      if (!isDisposed && !document.hidden && !isPausedRef.current && !reqId) {
        reqId = requestAnimationFrame(animate);
      }
    };

    wakeRenderRef.current = () => {
      if (isDisposed || document.hidden || isPausedRef.current) return;
      needsRenderRef.current = true;
      if (!reqId) {
        lastAnimTime = performance.now();
        reqId = requestAnimationFrame(animate);
      }
    };

    const animate = () => {
      reqId = 0;
      if (isDisposed || document.hidden || isPausedRef.current) {
        return;
      }
      const now = performance.now();
      if (minFrameIntervalMs > 0 && now - lastAnimTime < minFrameIntervalMs) {
        scheduleNextFrame();
        return;
      }
      const delta = Math.min(0.05, (now - lastAnimTime) / 1000);
      lastAnimTime = now;

      // Cinematic turntable spin
      if (isCinematicSpinRef.current && controls) {
        controls.autoRotate = true;
        controls.autoRotateSpeed = 1.2;
      } else if (controls) {
        controls.autoRotate = false;
      }

      controls.update();

      const camMoved =
        camera.position.distanceToSquared(lastCameraPos) > 1e-6 ||
        controls.target.distanceToSquared(lastControlsTarget) > 1e-6;
      if (camMoved) {
        lastCameraPos.copy(camera.position);
        lastControlsTarget.copy(controls.target);
        needsRenderRef.current = true;
      }

      const animating = hasActiveAnimation();
      if (!animating && !needsRenderRef.current) {
        // Idle: stop burning 60fps until something changes or user interacts
        return;
      }

      // Pulse 3D Hint guide rings & arched beam if active
      if (hintGroupRef.current && hintGroupRef.current.children.length > 0) {
        const pulse = 0.75 + 0.35 * Math.sin(now * 0.007);
        hintGroupRef.current.children.forEach((child) => {
          if (child.userData?.isHintRing) {
            child.scale.setScalar(pulse);
          } else if (child.userData?.isHintBeam) {
            const m = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
            m.opacity = 0.45 + 0.35 * Math.sin(now * 0.008);
          }
        });
      }

      // Trauma-based 3D camera shake (decays smoothly)
      if (traumaRef.current > 0.001) {
        traumaRef.current = Math.max(0, traumaRef.current - delta * 1.8);
        const s = traumaRef.current * traumaRef.current * 0.35;
        camera.position.x += Math.sin(now * 0.045) * s;
        camera.position.y += Math.cos(now * 0.053) * s * 0.6;
      }

      if (isSimulatingRef.current) {
        // Spin DC Motor fan rotors proportionally to current (cached array, no traverse!)
        const rotors = motorRotorsRef.current;
        for (let i = 0; i < rotors.length; i++) {
          const rotor = rotors[i];
          if (typeof rotor.userData.motorCurrent === 'number') {
            rotor.rotation.y += rotor.userData.motorCurrent * delta * 14;
          }
        }

        // Animate premium 3D wire skins (Plasma Pulse & Rainbow RGB Flow)
        if (wiresGroupRef.current) {
          const wChildren = wiresGroupRef.current.children;
          const tSec = now * 0.001;
          for (let i = 0; i < wChildren.length; i++) {
            const wGroup = wChildren[i];
            const mode = wGroup.userData?.animatedWireMode as 'none' | 'plasma' | 'rgb' | undefined;
            const wMat = wGroup.userData?.wireMat as THREE.MeshStandardMaterial | undefined;
            if (!wMat || !mode || mode === 'none') continue;
            if (mode === 'plasma') {
              const wave = 0.5 + 0.5 * Math.sin(tSec * 2.4 + i * 0.7);
              wMat.color.setHSL(0.54 + wave * 0.28, 0.92, 0.56);
              wMat.emissive.setHSL(0.76 - wave * 0.18, 0.95, 0.42);
              wMat.emissiveIntensity = 0.55 + wave * 0.45;
            } else if (mode === 'rgb') {
              const hue = ((tSec * 0.32) + i * 0.16) % 1;
              wMat.color.setHSL(hue, 0.95, 0.58);
              wMat.emissive.setHSL(hue, 0.95, 0.42);
              wMat.emissiveIntensity = 0.78;
            }
          }
        }

        // Flowing electron charge pulses along active 3D wires (skip hidden groups!)
        if (pulsesGroupRef.current) {
          const groups = pulsesGroupRef.current.children;
          for (let g = 0; g < groups.length; g++) {
            const pulseGroup = groups[g];
            if (!pulseGroup.visible) continue;
            const nodes = pulseGroup.children;
            for (let n = 0; n < nodes.length; n++) {
              const pMesh = nodes[n];
              const ud = pMesh.userData;
              if (ud && ud.curve) {
                const speed = ud.speed || 0.8;
                let prog = ud.progress + speed * delta * 0.45;
                if (prog > 1) prog -= 1;
                if (prog < 0) prog += 1;
                ud.progress = prog;

                ud.curve.getPoint(prog, pMesh.position);
                const pulseScale = 0.9 + 0.25 * Math.sin(now * 0.012 + prog * 6.28);
                pMesh.scale.setScalar(pulseScale);
              }
            }
          }
        }
      }

      // Animate 3D Spark & Smoke Particles
      if (fxGroupRef.current) {
        const children = fxGroupRef.current.children;
        for (let i = children.length - 1; i >= 0; i--) {
          const p = children[i] as THREE.Mesh;
          const ud = p.userData;
          ud.life -= delta / ud.maxLife;
          if (ud.life <= 0) {
            fxGroupRef.current.remove(p);
            p.geometry.dispose();
            (p.material as THREE.Material).dispose();
            continue;
          }
          p.position.x += ud.vx * delta;
          p.position.y += ud.vy * delta;
          p.position.z += ud.vz * delta;
          if (ud.kind === 'spark') {
            ud.vy -= 14 * delta;
            if (p.position.y < 0.05) {
              p.position.y = 0.05;
              ud.vy *= -0.45;
            }
          } else {
            ud.vx *= 0.97;
            ud.vz *= 0.97;
            p.scale.setScalar(1 + (1 - ud.life) * 2.2);
          }
          const mat = p.material as THREE.MeshBasicMaterial;
          mat.opacity = Math.max(0, ud.life * ud.baseOpacity);
        }
      }

      renderer.render(scene, camera);
      needsRenderRef.current = false;

      if (animating || camMoved) {
        scheduleNextFrame();
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (reqId) {
          cancelAnimationFrame(reqId);
          reqId = 0;
        }
      } else if (!isDisposed && !isPausedRef.current) {
        wakeRenderRef.current?.();
      }
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      if (reqId) {
        cancelAnimationFrame(reqId);
        reqId = 0;
      }
    };
    const handleContextRestored = () => {
      if (!isDisposed && !isPausedRef.current && !document.hidden) {
        wakeRenderRef.current?.();
      }
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (!document.hidden && !isPausedRef.current) {
      animate();
    }

    return () => {
      isDisposed = true;
      wakeRenderRef.current = null;
      if (reqId) cancelAnimationFrame(reqId);
      if (previewRafRef.current) cancelAnimationFrame(previewRafRef.current);
      canvas.removeEventListener('webglcontextlost', handleContextLost, false);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored, false);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('end', handleControlEnd);
      controls.removeEventListener('change', handleControlChange);
      controls.dispose();
      disposeObject3D(scene);
      scene.clear();
      scene.background = null;
      scene.fog = null;
      renderer.renderLists?.dispose();
      renderer.dispose();
      compMeshMapRef.current.clear();
      wireMeshMapRef.current.clear();
      motorRotorsRef.current = [];
      pinMapRef.current.clear();
      sceneRef.current = null;
      rendererRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      const win = window as unknown as { renderer?: THREE.WebGLRenderer; scene?: THREE.Scene };
      if (win.renderer === renderer) delete win.renderer;
      if (win.scene === scene) delete win.scene;
    };
  }, [perfTier]);

  // Wake render loop whenever pause/sim/orbit state changes
  useEffect(() => {
    if (!isPaused) {
      wakeRenderRef.current?.();
    }
  }, [isPaused, isSimulating, isCinematicSpin, showHint]);

  // --------------------------------------------------------------------------
  // REBUILD 3D COMPONENTS & WIRES ONLY WHEN CIRCUIT STRUCTURE CHANGES
  // (Live simulation ticks are handled in-place below with ZERO rebuilds!)
  // --------------------------------------------------------------------------
  useEffect(() => {
    const compsGroup = componentsGroupRef.current;
    const wiresGroup = wiresGroupRef.current;
    const pulsesGroup = pulsesGroupRef.current;
    const pinMarkersGroup = pinMarkersGroupRef.current;

    if (!compsGroup || !wiresGroup || !pulsesGroup || !pinMarkersGroup) return;

    const sim = simulationRef.current;

    // 1. Clear and dispose existing meshes to prevent GPU VRAM leaks
    while (compsGroup.children.length > 0) {
      const child = compsGroup.children[0];
      compsGroup.remove(child);
      disposeObject3D(child);
    }
    while (wiresGroup.children.length > 0) {
      const child = wiresGroup.children[0];
      wiresGroup.remove(child);
      disposeObject3D(child);
    }
    while (pulsesGroup.children.length > 0) {
      const child = pulsesGroup.children[0];
      pulsesGroup.remove(child);
      disposeObject3D(child);
    }
    while (pinMarkersGroup.children.length > 0) {
      const child = pinMarkersGroup.children[0];
      pinMarkersGroup.remove(child);
      disposeObject3D(child);
    }

    const nextCompMap = new Map<string, THREE.Group>();
    const nextWireMap = new Map<string, { wireGroup: THREE.Group; pulseGroup: THREE.Group }>();
    const nextRotors: THREE.Group[] = [];

    // 2. Build 3D Components (cap LED PointLights to max 2 on high tier; 0 on low/mid)
    let ledLightBudget = perfTier === 'high' ? 2 : 0;
    const buildOptsBase = { perfTier, allowPointLight: false };
    for (const comp of components) {
      const isSelected = comp.id === selectedComponentId;
      let allowPointLight = false;
      if (comp.type === 'led' && ledLightBudget > 0 && !sim.blownComponents.has(comp.id)) {
        allowPointLight = true;
        ledLightBudget--;
      }
      const mesh3D = buildComponent3D(
        comp,
        sim,
        isSelected,
        allowPointLight ? { perfTier, allowPointLight: true } : buildOptsBase
      );
      mesh3D.userData = { ...mesh3D.userData, componentId: comp.id, type: comp.type };
      compsGroup.add(mesh3D);
      nextCompMap.set(comp.id, mesh3D);
      if (mesh3D.userData.motorRefs?.rotor) {
        nextRotors.push(mesh3D.userData.motorRefs.rotor as THREE.Group);
      }
    }
    compMeshMapRef.current = nextCompMap;
    motorRotorsRef.current = nextRotors;

    // 3. Build Pin Positions Map (reuse one geometry for all pin discs!)
    const pinMap = new Map<string, CircuitPin>();
    const pinSegs = perfTier === 'low' ? 10 : 14;
    const sharedPinGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.12, pinSegs);
    for (const comp of components) {
      for (const p of getComponentPins(comp)) {
        pinMap.set(p.id, p);

        // Interactive 3D Pin Target Disc (generous touch/mouse grab radius)
        const isWiringSource = wiringFromPin === p.id;
        const pinMarkerMat = new THREE.MeshBasicMaterial({
          color: isWiringSource ? 0xf59e0b : 0x06b6d4,
          transparent: true,
          opacity: isWiringSource ? 0.92 : 0.45,
        });
        const marker = new THREE.Mesh(sharedPinGeo, pinMarkerMat);
        marker.position.set(p.x, 0.08, p.y);
        marker.userData = { pinId: p.id, isPin: true };
        pinMarkersGroup.add(marker);
      }
    }
    if (pinMarkersGroup.children.length === 0) {
      sharedPinGeo.dispose();
    }
    pinMapRef.current = pinMap;

    // 4. Build 3D Wires & Pre-Allocated Pulses
    for (const wire of wires) {
      const fromPin = pinMap.get(wire.fromPinId);
      const toPin = pinMap.get(wire.toPinId);
      if (fromPin && toPin) {
        const { tube, pulseGroup } = buildWire3D(wire, fromPin, toPin, sim, {
          ...buildOptsBase,
          wireStyle: equippedWireStyle,
        });
        tube.userData = { ...tube.userData, wireId: wire.id };
        wiresGroup.add(tube);
        pulsesGroup.add(pulseGroup);
        nextWireMap.set(wire.id, { wireGroup: tube, pulseGroup });
      }
    }
    wireMeshMapRef.current = nextWireMap;

    // 5. Build 3D Hint Guide Line & Glowing Pin Rings when Hint is active
    const hintGroup = hintGroupRef.current;
    if (hintGroup) {
      while (hintGroup.children.length > 0) {
        const ch = hintGroup.children[0];
        hintGroup.remove(ch);
        disposeObject3D(ch);
      }

      if (showHint && currentHint.fromPinId && currentHint.toPinId) {
        const fp = pinMap.get(currentHint.fromPinId);
        const tp = pinMap.get(currentHint.toPinId);
        if (fp && tp) {
          const p1 = new THREE.Vector3(fp.x, 0.2, fp.y);
          const p2 = new THREE.Vector3(tp.x, 0.2, tp.y);
          const dist = p1.distanceTo(p2);
          const mid = new THREE.Vector3((p1.x + p2.x) / 2, Math.min(4.2, 1.3 + dist * 0.28), (p1.z + p2.z) / 2);
          const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
          const beamGeo = new THREE.TubeGeometry(curve, 24, 0.06, 6, false);
          const beamMat = new THREE.MeshBasicMaterial({
            color: 0xfbbf24,
            transparent: true,
            opacity: 0.75,
          });
          const beam = new THREE.Mesh(beamGeo, beamMat);
          beam.userData = { isHintBeam: true };
          hintGroup.add(beam);

          [p1, p2].forEach((pt, idx) => {
            const ringGeo = new THREE.RingGeometry(0.32, 0.5, 20);
            ringGeo.rotateX(-Math.PI / 2);
            const ringMat = new THREE.MeshBasicMaterial({
              color: idx === 0 ? 0xfbbf24 : 0x34d399,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.9,
            });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.position.set(pt.x, 0.14, pt.z);
            ring.userData = { isHintRing: true };
            hintGroup.add(ring);
          });
        }
      }
    }
    wakeRenderRef.current?.();
  }, [components, wires, selectedComponentId, wiringFromPin, showHint, currentHint.fromPinId, currentHint.toPinId, blownKey, perfTier, equippedWireStyle]);

  // --------------------------------------------------------------------------
  // LIVE 3D WORKBENCH & PCB THEME SYNC (Sparks Store board themes)
  // --------------------------------------------------------------------------
  useEffect(() => {
    const bt = getBoardThemeConfig(equippedBoardStyle);
    const scene = sceneRef.current;
    if (scene) {
      scene.background = new THREE.Color(bt.sceneBgHex);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(bt.fogHex);
        scene.fog.density = bt.fogDensity;
      } else {
        scene.fog = new THREE.FogExp2(bt.fogHex, bt.fogDensity);
      }
    }
    if (esdMatRef.current) {
      esdMatRef.current.color.setHex(bt.matHex);
      esdMatRef.current.metalness = bt.matMetalness;
      esdMatRef.current.roughness = bt.matRoughness;
      esdMatRef.current.needsUpdate = true;
    }
    if (frameMatRef.current) {
      frameMatRef.current.color.setHex(bt.frameHex);
      frameMatRef.current.needsUpdate = true;
    }
    if (dotsMatRef.current) {
      dotsMatRef.current.color.setHex(bt.dotsHex);
      dotsMatRef.current.opacity = bt.dotsOpacity;
      dotsMatRef.current.needsUpdate = true;
    }
    if (hemiLightRef.current) {
      hemiLightRef.current.color.setHex(bt.hemiSkyHex);
      hemiLightRef.current.groundColor.setHex(bt.hemiGroundHex);
      hemiLightRef.current.intensity = bt.hemiIntensity;
    }
    if (keyLightRef.current) {
      keyLightRef.current.intensity = bt.keyLightIntensity;
    }
    if (rimLightRef.current) {
      rimLightRef.current.color.setHex(bt.rimLightHex);
    }
    if (tableGroupRef.current) {
      if (gridHelperRef.current) {
        tableGroupRef.current.remove(gridHelperRef.current);
        disposeObject3D(gridHelperRef.current);
      }
      const nextGrid = new THREE.GridHelper(56, 56, bt.gridPrimaryHex, bt.gridSecondaryHex);
      nextGrid.position.set(0, 0.012, 0);
      nextGrid.name = 'esd_mat_grid';
      const mats = Array.isArray(nextGrid.material) ? nextGrid.material : [nextGrid.material];
      mats.forEach((m) => {
        m.transparent = true;
        m.opacity = bt.gridOpacity;
      });
      gridHelperRef.current = nextGrid;
      tableGroupRef.current.add(nextGrid);
    }
    wakeRenderRef.current?.();
  }, [equippedBoardStyle]);

  // --------------------------------------------------------------------------
  // FAST IN-PLACE 3D SIMULATION SYNC (zero geometry rebuild, zero GC spikes!)
  // --------------------------------------------------------------------------
  useEffect(() => {
    const compMap = compMeshMapRef.current;
    const wireMap = wireMeshMapRef.current;
    const pinMap = pinMapRef.current;

    for (let i = 0; i < components.length; i++) {
      const comp = components[i];
      const mesh3D = compMap.get(comp.id);
      if (mesh3D) {
        updateComponent3DSimState(mesh3D, comp, simulation);
      }
    }

    for (let i = 0; i < wires.length; i++) {
      const wire = wires[i];
      const entry = wireMap.get(wire.id);
      if (entry) {
        updateWire3DSimState(entry.wireGroup, entry.pulseGroup, wire, simulation);
      }
    }

    // Trigger 3D Spark & Smoke Bursts on New Blown Components or Short Circuits
    const fxGroup = fxGroupRef.current;
    const blownNow = simulation.blownComponents.size;
    const isNewExplosion = blownNow > prevBlownCountRef.current;
    const isNewShort = simulation.hasShortCircuit && !prevShortRef.current;
    prevBlownCountRef.current = blownNow;
    prevShortRef.current = simulation.hasShortCircuit;

    if (fxGroup && (isNewExplosion || isNewShort || simulation.hasShortCircuit || blownNow > 0)) {
      if (isNewExplosion || isNewShort) {
        traumaRef.current = Math.min(1, traumaRef.current + (isNewExplosion ? 0.85 : 0.45));
      }

      // Cap total live FX particles so smoke never builds up endlessly on mobile GPUs
      const maxParticles = perfTier === 'low' ? 24 : perfTier === 'mid' ? 40 : 72;
      if (fxGroup.children.length >= maxParticles && !isNewExplosion && !isNewShort) {
        return;
      }

      const spawnBurst = (cx: number, cz: number, count: number, includeSmoke: boolean) => {
        for (let i = 0; i < count; i++) {
          if (fxGroup.children.length >= maxParticles) break;
          const isSpark = !includeSmoke || i % 3 !== 0;
          const geo = isSpark
            ? new THREE.SphereGeometry(0.09, 6, 6)
            : new THREE.SphereGeometry(0.24, 6, 6);
          const mat = new THREE.MeshBasicMaterial({
            color: isSpark ? (i % 2 === 0 ? 0xfef08a : 0xf97316) : 0x64748b,
            transparent: true,
            opacity: isSpark ? 0.95 : 0.55,
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set(cx + (Math.random() - 0.5) * 0.4, 0.5, cz + (Math.random() - 0.5) * 0.4);
          const angle = Math.random() * Math.PI * 2;
          const spd = isSpark ? 2.5 + Math.random() * 5.5 : 0.4 + Math.random() * 1.1;
          mesh.userData = {
            kind: isSpark ? 'spark' : 'smoke',
            vx: Math.cos(angle) * spd,
            vy: isSpark ? 3.5 + Math.random() * 5.0 : 1.5 + Math.random() * 2.0,
            vz: Math.sin(angle) * spd,
            life: 1,
            maxLife: isSpark ? 0.45 + Math.random() * 0.35 : 1.1 + Math.random() * 0.7,
            baseOpacity: isSpark ? 0.95 : 0.5,
          };
          fxGroup.add(mesh);
        }
      };

      for (const comp of components) {
        if (simulation.blownComponents.has(comp.id)) {
          spawnBurst(comp.x, comp.y, isNewExplosion ? 14 : 1, true);
        }
      }
      if (simulation.hasShortCircuit) {
        const hotWire = wires.find((w) => w.isOverheating || Math.abs(w.current) > 1.5);
        if (hotWire) {
          const fp = pinMap.get(hotWire.fromPinId);
          if (fp) spawnBurst(fp.x, fp.y, isNewShort ? 10 : 1, true);
        }
      }
    }
    wakeRenderRef.current?.();
  }, [simulation, components, wires, perfTier]);

  // --------------------------------------------------------------------------
  // DYNAMIC BOUNDING-BOX CAMERA FIT (Perspective, Isometric, Top-Down)
  // Accounts for BOTH vertical FOV and narrow portrait horizontal FOV!
  // --------------------------------------------------------------------------
  const fitCameraToCircuit = useCallback(
    (preset: 'perspective' | 'isometric' | 'top' = 'perspective', compsOverride?: CircuitComponent[]) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return;

      const list = compsOverride ?? components;
      const box = new THREE.Box3();
      const compsGroup = componentsGroupRef.current;

      if (compsGroup && compsGroup.children.length > 0 && !compsOverride) {
        box.setFromObject(compsGroup);
      }

      if (box.isEmpty()) {
        if (list.length > 0) {
          for (const c of list) {
            box.expandByPoint(new THREE.Vector3(c.x - 1.4, 0, c.y - 1.2));
            box.expandByPoint(new THREE.Vector3(c.x + 1.4, 2.2, c.y + 1.2));
            for (const p of getComponentPins(c)) {
              box.expandByPoint(new THREE.Vector3(p.x - 0.6, 0, p.y - 0.6));
              box.expandByPoint(new THREE.Vector3(p.x + 0.6, 1.2, p.y + 0.6));
            }
          }
        } else {
          box.set(new THREE.Vector3(-6, 0, -4), new THREE.Vector3(6, 2, 4));
        }
      } else {
        // Add generous margin for pins, jumper wires & arched curves
        box.expandByVector(new THREE.Vector3(1.1, 0.6, 1.1));
      }

      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      size.x = Math.max(size.x, 4.5);
      size.y = Math.max(size.y, 1.6);
      size.z = Math.max(size.z, 3.5);

      const viewDir =
        preset === 'isometric'
          ? new THREE.Vector3(0.7, 0.82, 0.7).normalize()
          : preset === 'top'
          ? new THREE.Vector3(0, 1, 0.01).normalize()
          : new THREE.Vector3(0, 0.72, 0.92).normalize();

      const worldUp = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(worldUp, viewDir);
      if (right.lengthSq() < 1e-4) {
        right.set(1, 0, 0);
      } else {
        right.normalize();
      }
      const up = new THREE.Vector3().crossVectors(viewDir, right).normalize();

      const halfW = 0.5 * (Math.abs(right.x) * size.x + Math.abs(right.y) * size.y + Math.abs(right.z) * size.z);
      const halfH = 0.5 * (Math.abs(up.x) * size.x + Math.abs(up.y) * size.y + Math.abs(up.z) * size.z);
      const halfD = 0.5 * (Math.abs(viewDir.x) * size.x + Math.abs(viewDir.y) * size.y + Math.abs(viewDir.z) * size.z);

      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const aspect = Math.max(0.3, camera.aspect || 1);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
      const isPortrait = aspect < 0.85;

      const distForHeight = halfH / Math.tan(vFov / 2);
      const distForWidth = halfW / Math.tan(hFov / 2);
      const padFactor = isPortrait ? 1.42 : 1.3;

      const rawDist = Math.max(distForHeight, distForWidth) * padFactor + halfD;
      const distance = THREE.MathUtils.clamp(rawDist, controls.minDistance + 2, controls.maxDistance - 10);

      // On portrait phones, bias target slightly right & down so the circuit sits clearly
      // in the unobstructed center-left area above bottom cards/nav and left of the right toolbar.
      const target = center.clone();
      if (isPortrait) {
        target.addScaledVector(right, halfW * 0.14);
        target.addScaledVector(up, -halfH * 0.12);
      }

      controls.target.copy(target);
      camera.position.copy(target).addScaledVector(viewDir, distance);
      controls.update();
    },
    [components]
  );

  // Fit 3D camera automatically once the initial circuit meshes are built
  useEffect(() => {
    if (hasInitialCameraFitRef.current) return;
    if (components.length === 0) return;
    if (!cameraRef.current || !controlsRef.current) return;
    hasInitialCameraFitRef.current = true;
    fitCameraToCircuit('perspective', components);
  }, [components, fitCameraToCircuit]);

  const setCameraView = useCallback((preset: 'perspective' | 'isometric' | 'top') => {
    if (!cameraRef.current || !controlsRef.current) return;
    setCameraPreset(preset);
    soundFX.playClick(1.2);
    NativeBridge.haptic('light');
    fitCameraToCircuit(preset);
  }, [fitCameraToCircuit]);

  useEffect(() => {
    if (resetCameraTrigger > 0) {
      setCameraView('perspective');
    }
  }, [resetCameraTrigger, setCameraView]);

  // --------------------------------------------------------------------------
  // LIVE 3D DRAG-TO-WIRE PREVIEW & RAYCASTING
  // --------------------------------------------------------------------------
  const clearWirePreview = useCallback(() => {
    const group = wirePreviewGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) {
      const ch = group.children[0];
      group.remove(ch);
      disposeObject3D(ch);
    }
    wakeRenderRef.current?.();
  }, []);

  const findNearestPin = useCallback(
    (clientX: number, clientY: number, excludePinId?: string | null): { pinId: string; pos: THREE.Vector3 } | null => {
      const canvas = canvasRef.current;
      const camera = cameraRef.current;
      if (!canvas || !camera) return null;

      const rect = canvas.getBoundingClientRect();
      const mouseX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const mouseY = -((clientY - rect.top) / rect.height) * 2 + 1;

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(mouseX, mouseY), camera);

      // 1. Direct pin marker hit
      if (pinMarkersGroupRef.current) {
        const hits = raycaster.intersectObjects(pinMarkersGroupRef.current.children, false);
        for (const h of hits) {
          const pid = h.object.userData?.pinId as string | undefined;
          if (pid && pid !== excludePinId) {
            return { pinId: pid, pos: h.object.position.clone() };
          }
        }
      }

      // 2. Magnetic snap on the ESD mat plane (tight radius for initial click so compact
      // components like switches/pushbuttons aren't swallowed by nearby pin hitboxes)
      const snapRadius = excludePinId ? 0.95 : 0.48;
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.15);
      const hitPt = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(plane, hitPt)) {
        let best: { pinId: string; pos: THREE.Vector3; dist: number } | null = null;
        for (const comp of components) {
          for (const p of getComponentPins(comp)) {
            if (p.id === excludePinId) continue;
            const d = Math.hypot(p.x - hitPt.x, p.y - hitPt.z);
            if (d <= snapRadius && (!best || d < best.dist)) {
              best = { pinId: p.id, pos: new THREE.Vector3(p.x, 0.15, p.y), dist: d };
            }
          }
        }
        if (best) return { pinId: best.pinId, pos: best.pos };
      }
      return null;
    },
    [components]
  );

  const updateWirePreview = useCallback(
    (fromPinId: string, clientX: number, clientY: number) => {
      const group = wirePreviewGroupRef.current;
      const canvas = canvasRef.current;
      const camera = cameraRef.current;
      if (!group || !canvas || !camera) return;

      clearWirePreview();

      // Find start pin coordinates
      let startPos: THREE.Vector3 | null = null;
      for (const comp of components) {
        const found = getComponentPins(comp).find((p) => p.id === fromPinId);
        if (found) {
          startPos = new THREE.Vector3(found.x, 0.35, found.y);
          break;
        }
      }
      if (!startPos) return;

      // Determine end point (snapped to target pin or projected onto ESD mat)
      const snapped = findNearestPin(clientX, clientY, fromPinId);
      let endPos: THREE.Vector3 | null = null;
      if (snapped) {
        endPos = new THREE.Vector3(snapped.pos.x, 0.35, snapped.pos.z);
      } else {
        const rect = canvas.getBoundingClientRect();
        const mouseX = ((clientX - rect.left) / rect.width) * 2 - 1;
        const mouseY = -((clientY - rect.top) / rect.height) * 2 + 1;
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(mouseX, mouseY), camera);
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2);
        const pt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(plane, pt)) {
          endPos = new THREE.Vector3(pt.x, 0.35, pt.z);
        }
      }
      if (!endPos) return;

      const curve = createJumperCurve(
        { x: startPos.x, y: startPos.z },
        { x: endPos.x, y: endPos.z }
      );
      const tubeGeo = new THREE.TubeGeometry(curve, 28, 0.08, 8, false);
      const isSnapped = Boolean(snapped);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: isSnapped ? 0x34d399 : 0x38bdf8,
        emissive: isSnapped ? 0x10b981 : 0x06b6d4,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.9,
      });
      group.add(new THREE.Mesh(tubeGeo, tubeMat));

      // Glowing tip plug at cursor/target
      const tipMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.17, WIRE_PLUG_TOP_Y - 0.1, 12),
        tubeMat
      );
      tipMesh.position.set(endPos.x, (WIRE_PLUG_TOP_Y + 0.1) / 2, endPos.z);
      group.add(tipMesh);

      if (isSnapped) {
        const ringGeo = new THREE.RingGeometry(0.38, 0.56, 24);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0x34d399,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.95,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(endPos.x, 0.12, endPos.z);
        group.add(ring);
      }
    },
    [clearWirePreview, components, findNearestPin]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const camera = cameraRef.current;
    const scene = sceneRef.current;
    if (!canvas || !camera || !scene) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const mouseY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(mouseX, mouseY), camera);

    // 1. Check Pin Press/Click for Drag-to-Wire OR Click-to-Wire!
    const hitPin = findNearestPin(e.clientX, e.clientY, null);
    if (hitPin) {
      const pinId = hitPin.pinId;
      if (!wiringFromPinRef.current) {
        wiringFromPinRef.current = pinId;
        setWiringFromPin(pinId);
        isDraggingWireRef.current = true;
        dragStartScreenRef.current = { x: e.clientX, y: e.clientY };
        if (controlsRef.current) controlsRef.current.enabled = false;
        soundFX.playClick(1.5);
        NativeBridge.haptic('light');
        updateWirePreview(pinId, e.clientX, e.clientY);
      } else if (wiringFromPinRef.current !== pinId) {
        onAddWire(wiringFromPinRef.current, pinId);
        wiringFromPinRef.current = null;
        setWiringFromPin(null);
        isDraggingWireRef.current = false;
        if (controlsRef.current) controlsRef.current.enabled = true;
        clearWirePreview();
        soundFX.playConnect();
        NativeBridge.haptic('heavy');
      } else {
        wiringFromPinRef.current = null;
        setWiringFromPin(null);
        isDraggingWireRef.current = false;
        if (controlsRef.current) controlsRef.current.enabled = true;
        clearWirePreview();
      }
      return;
    }

    // 2. Check Component Clicks (Toggle switches, select parts)
    if (componentsGroupRef.current) {
      const compHits = raycaster.intersectObjects(componentsGroupRef.current.children, true);
      if (compHits.length > 0) {
        let obj: THREE.Object3D | null = compHits[0].object;
        let compId: string | null = null;
        while (obj && obj !== componentsGroupRef.current) {
          if (obj.userData?.componentId) {
            compId = obj.userData.componentId;
            break;
          }
          obj = obj.parent;
        }

        if (compId) {
          const comp = components.find((c) => c.id === compId);
          if (comp) {
            // If it's a switch, toggle it instantly in 3D!
            if (comp.type === 'switch') {
              soundFX.playClick(comp.properties.closed ? 1.0 : 1.6);
              NativeBridge.haptic('medium');
              onUpdateComponent(comp.id, { closed: !comp.properties.closed });
              return;
            }
            // If pushbutton, pulse it
            if (comp.type === 'pushbutton') {
              soundFX.playClick(1.8);
              NativeBridge.haptic('medium');
              onUpdateComponent(comp.id, { closed: true });
              setTimeout(() => {
                onUpdateComponent(comp.id, { closed: false });
              }, 200);
              return;
            }

            // Otherwise, select the component
            soundFX.playClick(1.2);
            NativeBridge.haptic('light');
            onSelectComponent(comp.id);
            return;
          }
        }
      } else {
        // Clicked empty table
        onSelectComponent(null);
        wiringFromPinRef.current = null;
        setWiringFromPin(null);
        clearWirePreview();
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const fromId = wiringFromPinRef.current;
    if (!fromId) return;
    pendingPreviewRef.current = { fromPinId: fromId, x: e.clientX, y: e.clientY };
    if (!previewRafRef.current) {
      previewRafRef.current = requestAnimationFrame(() => {
        previewRafRef.current = 0;
        const p = pendingPreviewRef.current;
        if (p && wiringFromPinRef.current === p.fromPinId) {
          updateWirePreview(p.fromPinId, p.x, p.y);
        }
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (controlsRef.current) {
      controlsRef.current.enabled = true;
    }
    if (isDraggingWireRef.current && wiringFromPinRef.current) {
      isDraggingWireRef.current = false;
      const fromId = wiringFromPinRef.current;
      const movedDist = Math.hypot(
        e.clientX - dragStartScreenRef.current.x,
        e.clientY - dragStartScreenRef.current.y
      );
      const targetPin = findNearestPin(e.clientX, e.clientY, fromId);
      if (targetPin) {
        onAddWire(fromId, targetPin.pinId);
        wiringFromPinRef.current = null;
        setWiringFromPin(null);
        clearWirePreview();
        soundFX.playConnect();
        NativeBridge.haptic('heavy');
      } else if (movedDist > 10) {
        // Released in empty space after dragging -> cancel cleanly
        wiringFromPinRef.current = null;
        setWiringFromPin(null);
        clearWirePreview();
      }
    }
  };

  // Drag and drop from drawer into 3D world
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('application/electrolab-component') as ComponentType;
    if (!type) return;

    const canvas = canvasRef.current;
    const camera = cameraRef.current;
    if (!canvas || !camera) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const mouseY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(mouseX, mouseY), camera);

    // Intersect horizontal ground plane Y = 0
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const target = new THREE.Vector3();
    raycaster.ray.intersectPlane(plane, target);

    const gx = Math.round(target.x);
    const gy = Math.round(target.z);

    soundFX.playConnect();
    NativeBridge.haptic('medium');
    onSpawnComponent(type, { x: gx, y: gy });
  };

  return (
    <div
      ref={containerRef}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className="relative w-full h-full overflow-hidden select-none bg-slate-950"
    >
      {/* Three.js WebGL Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="w-full h-full block cursor-grab active:cursor-grabbing outline-none touch-none"
      />

      {/* Sleek Floating 3D Hint + Camera Controls (Top Right, above z-20 Quick-Action Pill) */}
      <div
        style={{ top: 'calc(max(6px, env(safe-area-inset-top, 0px)) + 52px)' }}
        className={`absolute right-3 sm:right-4 flex flex-col items-end gap-1.5 font-sans ${
          cameraMenuOpen || showHint ? 'z-40' : 'z-20'
        }`}
      >
        <div className="flex items-center gap-1.5">
          {/* Tactile 3D HINT Button */}
          <button
            onClick={() => {
              soundFX.playClick(1.3);
              NativeBridge.haptic('medium');
              setShowHint((prev) => !prev);
            }}
            className={`game-btn flex items-center gap-1.5 px-3 py-1.5 rounded-2xl border-b-[4px] text-xs font-display font-bold ${
              showHint ? 'game-btn-amber' : 'game-btn-slate text-amber-300'
            }`}
            title="Show Wiring Hint"
          >
            <Lightbulb className={`w-3.5 h-3.5 ${showHint ? 'fill-slate-950' : 'text-amber-400'}`} />
            <span>HINT</span>
          </button>

          <button
            onClick={() => {
              soundFX.playClick();
              NativeBridge.haptic('light');
              setCameraMenuOpen(!cameraMenuOpen);
            }}
            className="game-btn game-btn-slate flex items-center gap-1.5 px-3 py-1.5 rounded-2xl border-b-[4px] text-xs font-bold text-white"
            title="3D Camera View Angles"
          >
            <Compass className="w-3.5 h-3.5 text-cyan-400" />
            <span className="capitalize">{cameraPreset === 'perspective' ? '3D View' : cameraPreset}</span>
            <ChevronDown className={`w-3.5 h-3.5 text-cyan-400 transition-transform duration-200 ${cameraMenuOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {/* Instructional Hint Card on Interface */}
        {showHint && (
          <div className="w-72 sm:w-80 game-card game-card-amber rounded-2xl p-3 text-left animate-in fade-in slide-in-from-top-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                  <Lightbulb className="w-4 h-4 text-amber-400" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-xs font-bold text-amber-300 uppercase tracking-wider truncate">
                    {currentHint.title}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setShowHint(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition shrink-0"
                title="Close Hint"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="mt-1.5 text-xs font-bold text-white leading-snug">
              {currentHint.text}
            </p>
            <p className="mt-1 text-[10px] font-mono text-amber-200/80 leading-tight">
              {currentHint.sub}
            </p>
          </div>
        )}

        {cameraMenuOpen && (
          <div className="mt-1.5 p-1.5 rounded-2xl bg-slate-950/95 backdrop-blur-2xl border border-cyan-500/30 shadow-2xl flex flex-col gap-1 w-44 animate-in fade-in">
            <button
              onClick={() => {
                setCameraView('perspective');
                setCameraMenuOpen(false);
              }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                cameraPreset === 'perspective' ? 'bg-cyan-500/25 text-cyan-300 border border-cyan-400/50' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Rotate3d className="w-3.5 h-3.5 text-cyan-400" />
              <span>3D Perspective</span>
            </button>

            <button
              onClick={() => {
                setCameraView('isometric');
                setCameraMenuOpen(false);
              }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                cameraPreset === 'isometric' ? 'bg-purple-500/25 text-purple-300 border border-purple-400/50' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Compass className="w-3.5 h-3.5 text-purple-400" />
              <span>Isometric</span>
            </button>

            <button
              onClick={() => {
                setCameraView('top');
                setCameraMenuOpen(false);
              }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                cameraPreset === 'top' ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Eye className="w-3.5 h-3.5 text-emerald-400" />
              <span>Top Down (PCB)</span>
            </button>

            <div className="h-px bg-white/10 my-0.5" />

            <button
              onClick={() => {
                setIsCinematicSpin((prev) => !prev);
                soundFX.playClick();
                NativeBridge.haptic('light');
              }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                isCinematicSpin ? 'bg-cyan-500/25 text-cyan-300 border border-cyan-400/50 shadow-[0_0_12px_rgba(6,182,212,0.4)]' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>360° Cinematic Orbit</span>
            </button>
          </div>
        )}
      </div>

      {/* Wiring In-Progress 3D Notification Pill */}
      {wiringFromPin && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-4 py-2 rounded-full glass-panel-glow border-cyan-400 text-xs text-white font-mono shadow-2xl animate-pulse">
          <Zap className="w-4 h-4 text-cyan-400" />
          <span>Click target 3D pin to finish connection</span>
          <button
            onClick={() => setWiringFromPin(null)}
            className="ml-2 px-2 py-0.5 bg-white/10 hover:bg-white/20 rounded-full text-[10px]"
          >
            Cancel
          </button>
        </div>
      )}

      {/* 3D Glass Badge Indicator (Bottom Left) */}
      <div
        style={{ bottom: 'calc(var(--ad-banner-height, 0px) + 84px)' }}
        className="absolute left-4 z-20 hidden md:flex items-center gap-2 px-3 py-1.5 rounded-2xl glass-panel text-[11px] font-mono text-slate-300 transition-[bottom] duration-200"
      >
        <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
        <span>3D WebGL Engine</span>
        <span className="text-white/30">•</span>
        <span className="text-cyan-400">PBR Materials & Lights</span>
      </div>
    </div>
  );
};
