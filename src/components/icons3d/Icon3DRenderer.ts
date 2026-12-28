import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ComponentType, SimulationResult } from '../../types/circuit';
import { COMPONENT_REGISTRY } from '../../engine/ComponentRegistry';
import { buildComponent3D } from '../3d/parts3d';

export type Icon3DKind = ComponentType;

const EMPTY_SIM: SimulationResult = {
  nodeVoltages: new Map(),
  pinToNode: new Map(),
  pinVoltages: new Map(),
  branchCurrents: new Map(),
  componentPower: new Map(),
  blownComponents: new Set(),
  oscilloscopeVoltage: 0,
  buzzerActive: false,
  buzzerFreq: 0,
  buzzerVolume: 0,
  hasShortCircuit: false,
  totalCurrent: 0,
  totalPower: 0,
  activeNodeCount: 0,
  timerFrequencies: new Map(),
  simTime: 0,
};

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m && typeof m.dispose === 'function' && m.dispose());
      } else if (typeof mesh.material.dispose === 'function') {
        mesh.material.dispose();
      }
    }
  });
}

class SharedIcon3DRenderer {
  private cache = new Map<Icon3DKind, string>();
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private envTex: THREE.Texture | null = null;
  private idleDisposeTimer: number | null = null;
  private failed = false;

  private scheduleIdleDispose(): void {
    if (typeof window === 'undefined') return;
    if (this.idleDisposeTimer !== null) {
      window.clearTimeout(this.idleDisposeTimer);
    }
    // Release the temporary offscreen WebGL context after icon burst finishes so Android
    // WebView never has to maintain two concurrent WebGL contexts alongside Lab3DView.
    this.idleDisposeTimer = window.setTimeout(() => {
      this.idleDisposeTimer = null;
      this.disposeContext();
    }, 1500);
  }

  private disposeContext(): void {
    if (this.envTex) {
      this.envTex.dispose();
      this.envTex = null;
    }
    if (this.scene) {
      this.scene.environment = null;
      this.scene.clear();
      this.scene = null;
    }
    if (this.renderer) {
      this.renderer.renderLists?.dispose();
      this.renderer.dispose();
      this.renderer = null;
    }
    this.camera = null;
  }

  private ensureInit(): boolean {
    if (this.failed) return false;
    if (this.renderer && this.scene && this.camera) return true;
    if (typeof document === 'undefined') return false;

    try {
      const isCompact = typeof window !== 'undefined' && window.innerWidth < 768;
      const size = isCompact ? 112 : 144;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;

      const renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: !isCompact,
        preserveDrawingBuffer: true,
        powerPreference: 'low-power',
      });
      renderer.setSize(size, size, false);
      renderer.setPixelRatio(1);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      const scene = new THREE.Scene();

      // Skip heavy PMREM RoomEnvironment shader compilation on mobile to avoid main-thread stalls
      if (!isCompact) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        this.envTex = envTex;
        scene.environment = envTex;
        scene.environmentIntensity = 0.85;
        pmrem.dispose();
      }

      // Crisp 3-point studio lighting
      const hemi = new THREE.HemisphereLight(0xcbeafe, 0x0f172a, isCompact ? 1.35 : 0.9);
      scene.add(hemi);

      const key = new THREE.DirectionalLight(0xffffff, isCompact ? 2.8 : 2.4);
      key.position.set(4, 7, 5);
      scene.add(key);

      const rim = new THREE.DirectionalLight(0xdbeafe, 1.5);
      rim.position.set(-5, 4, -4);
      scene.add(rim);

      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);

      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      return true;
    } catch {
      this.failed = true;
      return false;
    }
  }

  public getIconDataUrl(kind: Icon3DKind): string | null {
    const existing = this.cache.get(kind);
    if (existing) return existing;

    if (!this.ensureInit() || !this.renderer || !this.scene || !this.camera) {
      return null;
    }

    const meta = COMPONENT_REGISTRY[kind];
    const dummyComp = {
      id: `icon_${kind}`,
      type: kind,
      x: 0,
      y: 0,
      rotation: 0,
      properties: { ...(meta?.defaultProps ?? {}), closed: true },
    };
    // Light up LEDs in preview icons for visual pop
    const sim: SimulationResult =
      kind === 'led'
        ? { ...EMPTY_SIM, branchCurrents: new Map([[dummyComp.id, 0.02]]) }
        : EMPTY_SIM;
    const root = buildComponent3D(dummyComp, sim, false, {
      // Compact screens render icons without reflections, like the low tier
      perfTier: this.envTex ? 'high' : 'low',
      forIcon: true,
    });

    // Center & auto-frame bounding box at crisp 3/4 hero angle
    this.scene.add(root);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.8);
    const dist = (maxDim / 2) / Math.tan((34 * Math.PI) / 360) * 1.05;

    this.camera.position.set(center.x + dist * 0.62, center.y + dist * 0.68, center.z + dist * 0.78);
    this.camera.lookAt(center);
    this.camera.updateProjectionMatrix();

    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/png');

    this.scene.remove(root);
    disposeObject3D(root);

    this.cache.set(kind, dataUrl);
    this.scheduleIdleDispose();
    return dataUrl;
  }
}

export const icon3DRenderer = new SharedIcon3DRenderer();
