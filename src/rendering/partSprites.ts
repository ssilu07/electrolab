import * as THREE from 'three';
import { createStudioEnvironment } from '../components/3d/benchScene';
import { buildComponent3D, ledBrightness, updateComponent3DSimState } from '../components/3d/parts3d';
import { CircuitComponent, SimulationResult } from '../types/circuit';
import { getPerfTier } from '../utils/devicePerf';

/** Picture of a part for the 2D board; all measures are in grid units from the part's centre */
export interface PartSprite {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
  /** The part itself, without its shadow */
  body: { x: number; y: number; width: number; height: number };
}

/** How far one unit of height leans towards the top of the screen, so fronts stay visible */
const LEAN = 0.4;
const MARGIN = 0.55;
const MAX_SPRITES = 180;
const LED_STEPS = 6;
const ROTOR_STEPS = 6;
const IDLE_MS = 8000;

interface VisualState {
  key: string;
  sim: SimulationResult;
  rotorAngle: number;
}

const quantize = (level: number) => Math.round(level * LED_STEPS) / LED_STEPS;
/** Current that makes ledBrightness() return exactly this level */
const currentFor = (level: number) => level * level * 0.02;

/**
 * Photographs the 3D models from above for the 2D board. The camera looks straight down and the
 * models are sheared, so everything at mat level (pins, leads) lands exactly on the 2D grid.
 */
class PartSpriteRenderer {
  private sprites = new Map<string, PartSprite>();
  private latest = new Map<string, PartSprite>();
  private looks = new WeakMap<CircuitComponent, string>();
  private gl: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera; env: THREE.Texture | null } | null = null;
  private usedTextures = new Set<THREE.Texture>();
  private idleTimer = 0;
  /** WebGL is unavailable: the board falls back to its drawn parts */
  failed = false;

  /** Whether there is a picture to show for this part, even if an older one */
  has(id: string): boolean {
    return this.latest.has(id);
  }

  /** Returns the picture of the part as it looks now, or its previous one when `build` is false */
  get(comp: CircuitComponent, sim: SimulationResult, build: boolean): { sprite: PartSprite | null; built: boolean } {
    const state = this.visualState(comp, sim);
    let sprite = this.sprites.get(state.key) ?? null;
    let built = false;
    if (sprite) {
      // Keep recently used pictures at the end of the map
      this.sprites.delete(state.key);
      this.sprites.set(state.key, sprite);
    } else if (build && !this.failed) {
      sprite = this.photograph(comp, state);
      built = true;
      if (sprite) {
        this.sprites.set(state.key, sprite);
        if (this.sprites.size > MAX_SPRITES) this.sprites.delete(this.sprites.keys().next().value as string);
      }
    }
    if (!sprite) return { sprite: this.latest.get(comp.id) ?? null, built };
    if (this.latest.size > 400) this.latest.clear();
    this.latest.set(comp.id, sprite);
    return { sprite, built };
  }

  /** Everything that changes the picture, rounded to a few steps */
  private visualState(comp: CircuitComponent, sim: SimulationResult): VisualState {
    let look = this.looks.get(comp);
    if (look === undefined) {
      const props = { ...comp.properties };
      delete props.isBlown;
      if (typeof props.sliderValue === 'number') props.sliderValue = Math.round(props.sliderValue * 24) / 24;
      look = `${comp.type}|${comp.rotation}|${JSON.stringify(props)}`;
      this.looks.set(comp, look);
    }

    const blown = Boolean(comp.properties.isBlown) || sim.blownComponents.has(comp.id);
    if (blown) return { key: `${look}|blown`, sim: { ...sim, blownComponents: new Set([comp.id]) }, rotorAngle: 0 };

    const level = (id: string) => quantize(ledBrightness(sim.branchCurrents.get(id) ?? 0));
    let live = '';
    let rotorAngle = 0;
    const branchCurrents = new Map(sim.branchCurrents);
    if (comp.type === 'led') {
      const l = level(comp.id);
      branchCurrents.set(comp.id, currentFor(l));
      live = l.toFixed(2);
    } else if (comp.type === 'rgb_led') {
      for (const channel of ['r', 'g', 'b']) {
        const id = `${comp.id}:${channel}`;
        const l = (sim.branchCurrents.get(id) ?? 0) > 0 ? level(id) : 0;
        branchCurrents.set(id, currentFor(l));
        live += `${l.toFixed(2)},`;
      }
    } else if (comp.type === 'buzzer') {
      live = sim.buzzerActive ? 'on' : 'off';
    } else if (comp.type === 'dc_motor') {
      // Three equal blades: a third of a turn covers every position
      const amps = sim.branchCurrents.get(comp.id) ?? 0;
      const turns = Math.abs(amps) > 0.001 ? sim.simTime * Math.sign(amps) * Math.min(3, 0.6 + Math.abs(amps) * 12) : 0;
      const step = Math.floor((((turns * 3) % 1) + 1) * ROTOR_STEPS) % ROTOR_STEPS;
      rotorAngle = (step / ROTOR_STEPS) * ((Math.PI * 2) / 3);
      live = String(step);
    }
    return { key: `${look}|${live}`, sim: { ...sim, branchCurrents }, rotorAngle };
  }

  private open() {
    if (this.gl) return this.gl;
    const tier = getPerfTier();
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    const scene = new THREE.Scene();
    const env = createStudioEnvironment(renderer, tier === 'low' ? 'low' : 'mid');
    scene.environment = env;
    scene.environmentIntensity = 0.36;
    scene.add(new THREE.HemisphereLight(0xfff6e8, 0x3c4a44, env ? 0.35 : 1.2));
    const key = new THREE.DirectionalLight(0xfff3e0, 1.7);
    key.position.set(-4, 9, 4);
    scene.add(key);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
    camera.position.set(0, 30, 0);
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);
    this.gl = { renderer, scene, camera, env };
    return this.gl;
  }

  /** Android WebViews cope badly with several live WebGL contexts, so this one is released when idle */
  private close = () => {
    const gl = this.gl;
    if (!gl) return;
    this.gl = null;
    // Shared label textures outlive this renderer; this makes them let go of it
    this.usedTextures.forEach((t) => t.dispose());
    this.usedTextures.clear();
    gl.env?.dispose();
    gl.renderer.dispose();
    gl.renderer.forceContextLoss();
  };

  private photograph(comp: CircuitComponent, state: VisualState): PartSprite | null {
    if (typeof document === 'undefined') return null;
    try {
      const { renderer, scene, camera } = this.open();
      window.clearTimeout(this.idleTimer);
      this.idleTimer = window.setTimeout(this.close, IDLE_MS);

      const tier = getPerfTier();
      const model = buildComponent3D({ ...comp, x: 0, y: 0 }, state.sim, false, { perfTier: tier, forIcon: true });
      updateComponent3DSimState(model, comp, state.sim);
      const rotor = model.userData.motorRefs?.rotor as THREE.Object3D | undefined;
      if (rotor) rotor.rotation.y = state.rotorAngle;

      const sheared = new THREE.Group();
      sheared.matrixAutoUpdate = false;
      sheared.matrix.set(1, 0, 0, 0, 0, 1, 0, 0, 0, -LEAN, 1, 0, 0, 0, 0, 1);
      sheared.add(model);
      scene.add(sheared);
      sheared.updateMatrixWorld(true);

      const box = new THREE.Box3();
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh && mesh.visible) box.expandByObject(mesh, true);
      });
      const body = { x: box.min.x, y: box.min.z, width: box.max.x - box.min.x, height: box.max.z - box.min.z };
      const width = body.width + MARGIN * 2;
      const height = body.height + MARGIN * 2;
      const pxPerUnit = tier === 'low' ? 40 : tier === 'mid' ? 56 : 72;
      const w = Math.ceil(width * pxPerUnit);
      const h = Math.ceil(height * pxPerUnit);

      renderer.setSize(w, h, false);
      camera.left = body.x - MARGIN;
      camera.right = camera.left + width;
      camera.top = -(body.y - MARGIN);
      camera.bottom = camera.top - height;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.shadowColor = 'rgba(0, 12, 8, 0.55)';
        ctx.shadowBlur = pxPerUnit * 0.22;
        ctx.shadowOffsetX = pxPerUnit * 0.12;
        ctx.shadowOffsetY = pxPerUnit * 0.2;
        ctx.drawImage(renderer.domElement, 0, 0);
      }

      scene.remove(sheared);
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        for (const mat of [mesh.material ?? []].flat()) {
          const map = (mat as THREE.MeshStandardMaterial).map;
          if (map?.userData.shared) this.usedTextures.add(map);
          else map?.dispose();
          mat.dispose();
        }
      });
      return { canvas, x: body.x - MARGIN, y: body.y - MARGIN, width, height, body };
    } catch (err) {
      console.warn('Part pictures unavailable, drawing parts instead', err);
      this.failed = true;
      this.close();
      return null;
    }
  }
}

export const partSprites = new PartSpriteRenderer();
