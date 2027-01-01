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
  MultimeterState,
} from '../../types/circuit';
import { getComponentPins } from '../../engine/ComponentRegistry';
import { buildComponent3D, updateComponent3DSimState } from './parts3d';
import { getWireLayout } from '../../rendering/wireRouter';
import { buildWire3D, createJumperCurve, updateWire3DSimState, WIRE_PLUG_TOP_Y } from './wires3d';
import { createProbe, ProbeColor, TestProbe } from './probes3d';
import { BenchSurface, buildBench, createStudioEnvironment, getEyeletTexture } from './benchScene';
import { BlastFx, type SmokeSource } from './blastFx';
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
  /** Leaves only the bench on screen */
  hideControls?: boolean;
  resetCameraTrigger?: number;
  onRegisterSnapshot?: (fn: (() => string | null) | null) => void;
  onRegisterPinProjector?: (fn: ((pinId: string) => { x: number; y: number } | null) | null) => void;
  isSimulating?: boolean;
  isPaused?: boolean;
  /** Shows the multimeter's test leads on the bench while it is switched on */
  multimeter?: MultimeterState;
  onAttachProbe?: (probe: ProbeColor, pinId: string | null) => void;
}

/** Resolution this phone was found to keep up with; null until one had to be lowered */
let sharpness: number | null = null;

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
  hideControls = false,
  resetCameraTrigger = 0,
  onRegisterSnapshot,
  onRegisterPinProjector,
  isSimulating = true,
  isPaused = false,
  multimeter,
  onAttachProbe,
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
  const blastFxRef = useRef<BlastFx | null>(null);
  const hintGroupRef = useRef<THREE.Group | null>(null);
  const wirePreviewGroupRef = useRef<THREE.Group | null>(null);
  const benchRef = useRef<BenchSurface | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const probesRef = useRef<Record<ProbeColor, TestProbe> | null>(null);
  const draggedProbeRef = useRef<{ color: ProbeColor; pinId: string | null } | null>(null);
  const isDraggingWireRef = useRef<boolean>(false);
  const dragStartScreenRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const wiringFromPinRef = useRef<string | null>(null);
  const traumaRef = useRef<number>(0);
  const prevBlownRef = useRef<ReadonlySet<string>>(new Set());
  const prevShortRef = useRef<boolean>(false);
  const simulationRef = useRef<SimulationResult>(simulation);
  simulationRef.current = simulation;
  const compMeshMapRef = useRef<Map<string, THREE.Group>>(new Map());
  const wireMeshMapRef = useRef<Map<string, { wireGroup: THREE.Group; pulseGroup: THREE.Group }>>(new Map());
  const motorRotorsRef = useRef<THREE.Group[]>([]);
  const pinMapRef = useRef<Map<string, CircuitPin>>(new Map());
  const previewRafRef = useRef<number>(0);
  const pendingPreviewRef = useRef<{ fromPinId: string; x: number; y: number } | null>(null);
  // Component ids of the circuit the camera was last framed on
  const framedIdsRef = useRef<Set<string> | null>(null);
  const userMovedCameraRef = useRef<boolean>(false);
  const refitRef = useRef<(() => void) | null>(null);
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
      antialias: !lowEnd,
      powerPreference: lowEnd ? 'low-power' : 'default',
      alpha: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, sharpness ?? { low: 1.25, mid: 2, high: 2 }[perfTier]));
    renderer.shadowMap.enabled = !lowEnd;
    if (!lowEnd) {
      renderer.shadowMap.type = THREE.PCFShadowMap;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    rendererRef.current = renderer;

    const environment = createStudioEnvironment(renderer, perfTier);
    scene.environment = environment;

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
      const shadowRes = isMid ? 1024 : 2048;
      keyLight.shadow.mapSize.width = shadowRes;
      keyLight.shadow.mapSize.height = shadowRes;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 80;
      keyLight.shadow.radius = 3;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight, keyLight.target);
    keyLightRef.current = keyLight;

    // Cool rim light for crisp silhouette separation
    const rimLight = new THREE.DirectionalLight(initialBoardTheme.rimLightHex, 0.7);
    rimLight.name = 'cool_rim_light';
    rimLight.position.set(-20, 12, -18);
    rimLightRef.current = rimLight;
    scene.add(rimLight);

    // Expose renderer & scene for diagnostics
    Object.assign(window, { renderer, scene });

    const bench = buildBench(perfTier, renderer.capabilities.getMaxAnisotropy());
    bench.applyTheme(initialBoardTheme);
    benchRef.current = bench;
    scene.add(bench.group);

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

    const blastFx = new BlastFx(perfTier);
    scene.add(blastFx.group);
    blastFxRef.current = blastFx;
    renderer.compile(scene, camera); // The first explosion must not wait for its shaders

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
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (!userMovedCameraRef.current) refitRef.current?.();
      needsRenderRef.current = true;
      wakeRenderRef.current?.();
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // ------------------------------------------------------------------------
    // ANIMATION RENDER LOOP (on-demand when idle / paused when modal covers canvas)
    // ------------------------------------------------------------------------
    let reqId = 0;
    let isDisposed = false;
    let lastAnimTime = performance.now();
    let slowFrames = 0;
    let checkedFrames = 0;
    let lastTick = 0;
    const settledAt = performance.now() + 1500; // Building the scene is slow on every phone

    /** Lowers the resolution one step when this phone cannot keep up with it */
    const watchFrameRate = (now: number) => {
      const gap = now - lastTick;
      lastTick = now;
      if (now < settledAt || gap > 250) return;
      checkedFrames++;
      if (gap > 40) slowFrames++;
      if (checkedFrames < 60) return;
      const ratio = renderer.getPixelRatio();
      if (slowFrames > 24 && ratio > 1) {
        sharpness = Math.max(1, ratio - 0.25);
        renderer.setPixelRatio(sharpness);
        needsRenderRef.current = true;
      }
      slowFrames = checkedFrames = 0;
    };
    let lastCameraPos = camera.position.clone();
    let lastControlsTarget = controls.target.clone();

    const handleControlStart = () => {
      isOrbitingRef.current = true;
      userMovedCameraRef.current = true;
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
      if (blastFxRef.current?.active) return true;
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
      watchFrameRate(now);
      // Full speed under the finger; the small moving pulses alone do not need it
      const minFrameIntervalMs = isOrbitingRef.current || isDraggingWireRef.current || blastFxRef.current?.blasting ? (lowEnd ? 30 : 0) : perfTier === 'high' ? 0 : 30;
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

      blastFxRef.current?.update(delta);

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
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('end', handleControlEnd);
      controls.removeEventListener('change', handleControlChange);
      controls.dispose();
      disposeObject3D(scene);
      environment?.dispose();
      scene.environment = null;
      benchRef.current = null;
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
    const sharedPinGeo = new THREE.CircleGeometry(0.46, 24);
    sharedPinGeo.rotateX(-Math.PI / 2);
    const wiredPins = new Set(wires.flatMap((w) => [w.fromPinId, w.toPinId]));
    for (const comp of components) {
      for (const p of getComponentPins(comp)) {
        pinMap.set(p.id, p);

        // Brass eyelet; tinted while wiring. A plugged pin stays touchable but shows no eyelet.
        const isWiringSource = wiringFromPin === p.id;
        const isTarget = Boolean(wiringFromPin) && !isWiringSource;
        const pinMarkerMat = new THREE.MeshBasicMaterial({
          map: getEyeletTexture(),
          color: isWiringSource ? 0xf59e0b : isTarget ? 0x22d3ee : 0xd9b45b,
          transparent: true,
          opacity: isWiringSource || isTarget ? 1 : wiredPins.has(p.id) ? 0 : 0.95,
          depthWrite: false,
        });
        const marker = new THREE.Mesh(sharedPinGeo, pinMarkerMat);
        marker.position.set(p.x, 0.1, p.y);
        marker.userData = { pinId: p.id, isPin: true };
        pinMarkersGroup.add(marker);
      }
    }
    if (pinMarkersGroup.children.length === 0) {
      sharedPinGeo.dispose();
    }
    // Aim the shadow map at the circuit only, so shadows stay sharp
    const keyLight = keyLightRef.current;
    if (keyLight?.castShadow && pinMap.size > 0) {
      const pinBox = new THREE.Box3();
      pinMap.forEach((p) => pinBox.expandByPoint(new THREE.Vector3(p.x, 0, p.y)));
      const center = pinBox.getCenter(new THREE.Vector3());
      const half = Math.min(32, pinBox.getSize(new THREE.Vector3()).length() / 2 + 5);
      keyLight.target.position.copy(center);
      keyLight.position.set(center.x - 9, 26, center.z + 10);
      const cam = keyLight.shadow.camera;
      cam.left = cam.bottom = -half;
      cam.right = cam.top = half;
      cam.updateProjectionMatrix();
    }
    pinMapRef.current = pinMap;

    // 4. Build 3D Wires & Pre-Allocated Pulses
    const { routes } = getWireLayout(components, wires, 'cables');
    for (const [index, wire] of wires.entries()) {
      const fromPin = pinMap.get(wire.fromPinId);
      const toPin = pinMap.get(wire.toPinId);
      if (fromPin && toPin) {
        const { tube, pulseGroup } = buildWire3D(wire, fromPin, toPin, sim, {
          ...buildOptsBase,
          wireStyle: equippedWireStyle,
          route: routes.get(wire.id),
          layer: index,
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
    benchRef.current?.applyTheme(getBoardThemeConfig(equippedBoardStyle));
  }, [equippedBoardStyle, perfTier]);

  // Room light: a circuit with a light sensor dims the whole lab along with its sensor
  const ldrs = components.filter((c) => c.type === 'ldr');
  const roomLight =
    ldrs.length > 0 ? Math.min(1, Math.max(...ldrs.map((c) => c.properties.sliderValue ?? 0.5)) / 0.6) : 1;
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const bt = getBoardThemeConfig(equippedBoardStyle);
    // Dark boards need some light left at night, or black parts disappear on them
    const floor = bt.realistic ? (perfTier === 'low' ? 0.18 : 0.1) : 0.45;
    const level = floor + (1 - floor) * roomLight;
    const night = new THREE.Color(0x0a1020);
    scene.background = new THREE.Color(bt.sceneBgHex).lerp(night, 1 - level);
    scene.fog = new THREE.FogExp2(new THREE.Color(bt.fogHex).lerp(night, 1 - level).getHex(), bt.fogDensity);
    scene.environmentIntensity = (bt.realistic ? 0.55 : 0.4) * level;
    if (hemiLightRef.current) {
      hemiLightRef.current.color.setHex(bt.hemiSkyHex);
      hemiLightRef.current.groundColor.setHex(bt.hemiGroundHex);
      hemiLightRef.current.intensity = bt.hemiIntensity * level * (perfTier === 'low' ? 1.8 : 1);
    }
    if (keyLightRef.current) {
      keyLightRef.current.color.setHex(bt.realistic ? 0xfff1dc : 0xffffff);
      keyLightRef.current.intensity = bt.keyLightIntensity * level;
    }
    if (rimLightRef.current) {
      rimLightRef.current.color.setHex(bt.rimLightHex);
      rimLightRef.current.intensity = (bt.realistic ? 0.5 : 1.6) * level;
    }
    wakeRenderRef.current?.();
  }, [equippedBoardStyle, roomLight, perfTier]);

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

    // Explosions, and smoke from shorted, hot and burnt parts
    const fx = blastFxRef.current;
    const blown = simulation.blownComponents;
    const isNewShort = simulation.hasShortCircuit && !prevShortRef.current;
    const exploding = components.filter((c) => blown.has(c.id) && !prevBlownRef.current.has(c.id));
    prevBlownRef.current = blown;
    prevShortRef.current = simulation.hasShortCircuit;
    if (fx) {
      if (!isPausedRef.current) {
        for (const comp of exploding) fx.explode(comp.x, comp.y, comp.type === 'battery' ? 1.5 : 0.9);
        if (exploding.length > 0 || isNewShort) {
          traumaRef.current = Math.min(1, traumaRef.current + (exploding.length > 0 ? 0.85 : 0.45));
        }
      }
      const smoke: SmokeSource[] = [];
      if (isSimulatingRef.current) {
        for (const comp of components) {
          const heat = simulation.batteryHeat?.get(comp.id) ?? 0;
          if (blown.has(comp.id)) smoke.push({ x: comp.x, z: comp.y, rate: 8, heat: 0.5 });
          else if (heat > 0.02) smoke.push({ x: comp.x, z: comp.y, rate: 5 + heat * 13, heat });
        }
        const hotWire = simulation.hasShortCircuit && smoke.length === 0 && wires.find((w) => w.isOverheating);
        const pin = hotWire && pinMap.get(hotWire.fromPinId);
        if (pin) smoke.push({ x: pin.x, z: pin.y, rate: 7, heat: 0.3 });
      }
      fx.setSmoke(smoke);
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
      if (list.length > 0 && wiresGroupRef.current?.children.length) box.expandByObject(wiresGroupRef.current);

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

      // Overlay panels and bars cover part of the screen: fit the circuit into what is left
      const isPortrait = aspect < 0.85;
      const [usableW, usableH] = isPortrait ? [0.78, 0.5] : [0.78, 0.62];
      const distForHeight = halfH / (Math.tan(vFov / 2) * usableH);
      const distForWidth = halfW / (Math.tan(hFov / 2) * usableW);

      const rawDist = Math.max(distForHeight, distForWidth) + halfD;
      const distance = THREE.MathUtils.clamp(rawDist, controls.minDistance + 2, controls.maxDistance - 10);

      // Aim slightly below the circuit so it sits above the bottom cards and navigation
      const target = center.clone();
      if (preset !== 'top') target.y = 0;
      if (isPortrait) {
        target.addScaledVector(up, -Math.tan(vFov / 2) * distance * 0.16);
        // ...and to the left of the tool rail
        target.addScaledVector(right, Math.tan(hFov / 2) * distance * 0.15);
      }

      controls.target.copy(target);
      camera.position.copy(target).addScaledVector(viewDir, distance);
      controls.update();
    },
    [components]
  );

  refitRef.current = () => fitCameraToCircuit(cameraPreset);

  // Frame the first circuit, and again whenever a completely different one is loaded
  useEffect(() => {
    if (components.length === 0) return;
    if (!cameraRef.current || !controlsRef.current) return;
    const previous = framedIdsRef.current;
    framedIdsRef.current = new Set(components.map((c) => c.id));
    const isNewCircuit = !previous || !components.some((c) => previous.has(c.id));
    if (!isNewCircuit) return;
    userMovedCameraRef.current = false;
    fitCameraToCircuit('perspective', components);
  }, [components, fitCameraToCircuit]);

  const setCameraView = useCallback((preset: 'perspective' | 'isometric' | 'top') => {
    if (!cameraRef.current || !controlsRef.current) return;
    setCameraPreset(preset);
    soundFX.playClick(1.2);
    NativeBridge.haptic('light');
    userMovedCameraRef.current = false;
    fitCameraToCircuit(preset);
  }, [fitCameraToCircuit]);

  useEffect(() => {
    if (resetCameraTrigger > 0) {
      setCameraView('perspective');
    }
  }, [resetCameraTrigger, setCameraView]);

  // --------------------------------------------------------------------------
  // MULTIMETER TEST LEADS
  // --------------------------------------------------------------------------
  const meterOn = Boolean(multimeter?.enabled);
  const redPin = multimeter?.redProbe.attachedPinId ?? null;
  const blackPin = multimeter?.blackProbe.attachedPinId ?? null;

  useEffect(() => {
    const scene = sceneRef.current;
    if (!meterOn || !scene) return;
    const probes = { red: createProbe('red', perfTier), black: createProbe('black', perfTier) };
    scene.add(probes.red.group, probes.black.group);
    probesRef.current = probes;
    return () => {
      for (const probe of [probes.red, probes.black]) {
        scene.remove(probe.group);
        disposeObject3D(probe.group);
      }
      probesRef.current = null;
      draggedProbeRef.current = null;
      wakeRenderRef.current?.();
    };
  }, [meterOn, perfTier]);

  // A clipped probe stands on its pin; a loose one lies on the mat in front of the circuit
  const settleProbes = useCallback(() => {
    const probes = probesRef.current;
    if (!probes) return;
    const pins = new Map(components.flatMap((c) => getComponentPins(c).map((p) => [p.id, p] as const)));
    const box = new THREE.Box3();
    pins.forEach((p) => box.expandByPoint(new THREE.Vector3(p.x, 0, p.y)));
    if (box.isEmpty()) box.set(new THREE.Vector3(-4, 0, -3), new THREE.Vector3(4, 0, 3));
    const middle = (box.min.x + box.max.x) / 2;
    for (const [probe, pinId, side] of [[probes.red, redPin, 1], [probes.black, blackPin, -1]] as const) {
      if (draggedProbeRef.current?.color === probe.color) continue;
      const pin = pinId ? pins.get(pinId) : undefined;
      if (pin) probe.setPose(new THREE.Vector3(pin.x, 0.3, pin.y + 0.2), true);
      else probe.setPose(new THREE.Vector3(middle + side * 1.6, 0.26, box.max.z + 1.8), false);
    }
    wakeRenderRef.current?.();
  }, [components, redPin, blackPin]);
  useEffect(settleProbes, [settleProbes, meterOn, perfTier]);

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

  /** Carries the picked-up probe; its tip stays above the fingertip and snaps to nearby pins */
  const moveProbe = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const held = draggedProbeRef.current;
    const probe = held && probesRef.current?.[held.color];
    const canvas = canvasRef.current;
    const camera = cameraRef.current;
    if (!held || !probe || !canvas || !camera) return;
    const tipY = e.clientY - (e.pointerType === 'touch' ? 46 : 0);
    const snapped = findNearestPin(e.clientX, tipY, 'probe');
    if (snapped && snapped.pinId !== held.pinId) {
      soundFX.playDialTick();
      NativeBridge.haptic('light');
    }
    held.pinId = snapped?.pinId ?? null;
    if (snapped) {
      probe.setPose(new THREE.Vector3(snapped.pos.x, 0.3, snapped.pos.z + 0.2), true);
    } else {
      const rect = canvas.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(
        new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((tipY - rect.top) / rect.height) * 2 + 1),
        camera
      );
      const at = new THREE.Vector3();
      if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9), at)) probe.setPose(at, true);
    }
    wakeRenderRef.current?.();
  };

  const releaseProbe = () => {
    const held = draggedProbeRef.current;
    if (!held) return;
    draggedProbeRef.current = null;
    if (held.pinId) {
      soundFX.playConnect();
      NativeBridge.haptic('medium');
    }
    onAttachProbe?.(held.color, held.pinId);
    if (!held.pinId) settleProbes(); // Also covers a probe that was loose before, where no prop changes
  };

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

    // 0. Pick up a multimeter probe
    const probes = probesRef.current;
    if (probes) {
      const hit = raycaster.intersectObjects([probes.red.group, probes.black.group], true)[0];
      const color = hit?.object.userData.probe as ProbeColor | undefined;
      if (color) {
        draggedProbeRef.current = { color, pinId: null };
        if (controlsRef.current) controlsRef.current.enabled = false;
        canvas.setPointerCapture(e.pointerId);
        soundFX.playClick(1.4);
        NativeBridge.haptic('light');
        moveProbe(e);
        return;
      }
    }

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
    if (draggedProbeRef.current) {
      moveProbe(e);
      return;
    }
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
    if (draggedProbeRef.current) {
      releaseProbe();
      return;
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
        className={`absolute right-3 sm:right-4 ${hideControls ? 'hidden' : 'flex'} flex-col items-end gap-1.5 font-sans ${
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
        className={`absolute left-4 z-20 hidden ${hideControls ? '' : 'md:flex'} items-center gap-2 px-3 py-1.5 rounded-2xl glass-panel text-[11px] font-mono text-slate-300 transition-[bottom] duration-200`}
      >
        <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
        <span>3D WebGL Engine</span>
        <span className="text-white/30">•</span>
        <span className="text-cyan-400">PBR Materials & Lights</span>
      </div>
    </div>
  );
};
