// ============================================================================
// ElectroCraft High-Performance Canvas 2D Renderer
// Supports Dual Mode: Realistic Workbench & IEEE Schematic / Blueprint
// Includes Draggable Silicone Cables, Probes, Inductors, Relays, & AC Sources
// ============================================================================

import {
  CircuitComponent,
  CircuitWire,
  CircuitPin,
  SimulationResult,
  ViewMode,
  MultimeterState,
  OscilloscopeState,
} from '../types/circuit';
import { getComponentPins } from '../engine/ComponentRegistry';
import { ledBrightness } from '../components/3d/parts3d';
import { drawMatTile, MAT_TILE_PX, MAT_TILE_UNITS } from './matTexture';
import { partSprites } from './partSprites';
import { BLUEPRINT_INK, drawRoundedRect, drawSchematicLabel, drawSchematicSymbol, schematicLabelCenter, traceSchematicWire } from './schematicSymbols';
import { getComponentFootprint, getWireLayout, measure, Point, pointAlong, roundedRoute, WireRoute } from './wireRouter';
import { assignComponentDesignators } from '../engine/partLabels';
import { ParticleSystem } from '../engine/Particles';
import { gameProgressService, getBoardThemeConfig } from '../services/gameProgressService';

// IEC 60062 resistor color codes
const RESISTOR_COLORS = [
  '#0f172a', // 0 Black
  '#78350f', // 1 Brown
  '#dc2626', // 2 Red
  '#ea580c', // 3 Orange
  '#eab308', // 4 Yellow
  '#16a34a', // 5 Green
  '#2563eb', // 6 Blue
  '#9333ea', // 7 Violet
  '#64748b', // 8 Gray
  '#f8fafc', // 9 White
];

function getResistorBands(resistance: number): string[] {
  if (resistance <= 0) return ['#0f172a', '#0f172a', '#0f172a', '#d97706'];
  const rStr = Math.round(resistance).toString();
  let d1 = 1;
  let d2 = 0;
  let mult = 0;

  if (rStr.length >= 2) {
    d1 = parseInt(rStr[0], 10);
    d2 = parseInt(rStr[1], 10);
    mult = rStr.length - 2;
  } else {
    d1 = parseInt(rStr[0], 10);
    d2 = 0;
    mult = 0;
  }

  const c1 = RESISTOR_COLORS[Math.min(9, Math.max(0, d1))];
  const c2 = RESISTOR_COLORS[Math.min(9, Math.max(0, d2))];
  const c3 = RESISTOR_COLORS[Math.min(9, Math.max(0, mult))];
  const c4 = '#d97706'; // Gold 5%

  return [c1, c2, c3, c4];
}

export interface RenderContext {
  ctx: CanvasRenderingContext2D;
  components: CircuitComponent[];
  wires: CircuitWire[];
  simulation: SimulationResult;
  viewMode: ViewMode;
  gridSize: number;
  pan: { x: number; y: number };
  zoom: number;
  selectedComponentId: string | null;
  hoveredPinId: string | null;
  wiringFromPinId: string | null;
  mouseWorldPos: { x: number; y: number };
  multimeter?: MultimeterState;
  oscilloscope?: OscilloscopeState;
  particleSystem?: ParticleSystem;
  draggedProbe?: 'red' | 'black' | 'scope_ch1' | 'scope_ch2' | null;
  /** Canvas pixels per CSS pixel */
  pixelRatio?: number;
  /** Single still picture: have every part ready now instead of one more per frame */
  still?: boolean;
  /** Canvas behind this one that carries the mat or grid; without it the surface is painted here */
  boardCanvas?: HTMLCanvasElement | null;
}

/** Spare board around the screen, in CSS pixels, so panning moves the finished picture instead of repainting it */
const BOARD_MARGIN = 140;

const LED_GLOW: Record<string, string> = {
  red: '255, 60, 50',
  green: '50, 230, 110',
  blue: '80, 140, 255',
  yellow: '255, 215, 60',
  amber: '255, 150, 40',
};

interface Cable {
  gridSize: number;
  points: Point[];
  lengths: number[];
  path: Path2D;
}

export class CanvasRenderer {
  private cables = new WeakMap<WireRoute, Cable>();
  private boardTile: { id: string; pattern: CanvasPattern | null } | null = null;
  /** Part that gets a new picture this frame; ones with no picture yet go first */
  private nextPhoto: string | null = null;
  /** What the board canvas shows now */
  private board: { canvas: HTMLCanvasElement; key: string; pan: Point } | null = null;

  public render(rc: RenderContext): void {
    const { ctx, pan, zoom, viewMode, gridSize } = rc;
    const pixelRatio = rc.pixelRatio ?? 1;
    const width = ctx.canvas.width / pixelRatio;
    const height = ctx.canvas.height / pixelRatio;
    const waiting = rc.components.find((c) => !partSprites.has(c.id));
    this.nextPhoto = waiting?.id ?? null;

    // Screen shake from explosive reactions or short-circuits
    const shake = rc.particleSystem?.getScreenShake() ?? { x: 0, y: 0, angle: 0 };

    ctx.save();
    ctx.scale(pixelRatio, pixelRatio);
    ctx.clearRect(0, 0, width, height);

    ctx.translate(pan.x + shake.x, pan.y + shake.y);
    if (shake.angle !== 0) {
      ctx.rotate(shake.angle);
    }
    ctx.scale(zoom, zoom);

    // 1. Draw Grid / Background
    if (rc.boardCanvas) {
      this.updateBoard(rc, rc.boardCanvas, width, height, shake);
    } else {
      this.drawBackground(ctx, width, height, pan, zoom, gridSize, viewMode);
    }

    // Pin position cache
    const pinMap = new Map<string, CircuitPin>();
    for (const comp of rc.components) {
      const pins = getComponentPins(comp);
      for (const p of pins) {
        pinMap.set(p.id, p);
      }
    }

    // 2. Draw Wires
    this.drawWires(rc);

    // 3. Draw In-Progress Wiring Line
    if (rc.wiringFromPinId) {
      this.drawWiringPreview(rc, pinMap);
    }

    // 4. Draw Components
    for (const comp of rc.components) {
      this.drawComponent(rc, comp);
    }
    if (viewMode === 'workbench') this.drawTerminalCables(rc);
    if (viewMode === 'schematic') {
      const names = assignComponentDesignators(rc.components);
      for (const comp of rc.components) {
        drawSchematicLabel(ctx, comp, names.get(comp.id) ?? '', gridSize, '#a5d8f5', '#04101d');
      }
    }

    if (viewMode === 'workbench') {
      // The room is as dark as what the light sensor on the board sees; only lamps stay bright
      const ldr = rc.components.find((c) => c.type === 'ldr');
      const dark = ldr ? Math.max(0, 1 - (ldr.properties.sliderValue ?? 0.5) * 2) : 0;
      if (dark > 0) {
        ctx.fillStyle = `rgba(3, 7, 20, ${dark * (getBoardThemeConfig(gameProgressService.getState().equippedBoardStyle).realistic ? 0.62 : 0.3)})`;
        ctx.fillRect(-pan.x / zoom - 50, -pan.y / zoom - 50, width / zoom + 100, height / zoom + 100);
      }
      for (const comp of rc.components) this.drawLedGlow(ctx, comp, rc.simulation, gridSize);
    }

    // 5. Draw Pins & Hover Indicators
    this.drawPins(rc, pinMap);

    // 6. Draw Electron particles & explosions
    rc.particleSystem?.render(ctx);

    // 7. Draw Lab Instrument Probes with Silicone Flying Cables
    this.drawInstrumentProbes(rc, pinMap);

    ctx.restore();
  }

  /**
   * Keeps the surface under the circuit on its own canvas. Filling a whole phone screen with
   * the mat every frame halves the frame rate, and the mat only changes with the view.
   */
  private updateBoard(
    rc: RenderContext,
    canvas: HTMLCanvasElement,
    width: number,
    height: number,
    shake: { x: number; y: number; angle: number }
  ): void {
    const { pan, zoom, gridSize, viewMode } = rc;
    const pixelRatio = rc.pixelRatio ?? 1;
    const style = gameProgressService.getState().equippedBoardStyle;
    const key = [width, height, pixelRatio, zoom, gridSize, viewMode, style].join('|');
    const drawn = this.board;
    if (
      drawn?.canvas !== canvas ||
      drawn.key !== key ||
      Math.abs(pan.x - drawn.pan.x) > BOARD_MARGIN - 20 ||
      Math.abs(pan.y - drawn.pan.y) > BOARD_MARGIN - 20
    ) {
      const w = width + BOARD_MARGIN * 2;
      const h = height + BOARD_MARGIN * 2;
      const pixelWidth = Math.round(w * pixelRatio);
      const pixelHeight = Math.round(h * pixelRatio);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        canvas.style.left = canvas.style.top = `${-BOARD_MARGIN}px`;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const boardPan = { x: pan.x + BOARD_MARGIN, y: pan.y + BOARD_MARGIN };
      ctx.save();
      ctx.scale(pixelRatio, pixelRatio);
      ctx.translate(boardPan.x, boardPan.y);
      ctx.scale(zoom, zoom);
      this.drawBackground(ctx, w, h, boardPan, zoom, gridSize, viewMode, false);
      ctx.restore();
      canvas.parentElement?.classList.toggle('bench-lamp', viewMode === 'workbench' && !!getBoardThemeConfig(style).realistic);
      this.board = { canvas, key, pan: { ...pan } };
    }
    const from = this.board!.pan;
    const move = `translate3d(${pan.x - from.x + shake.x}px, ${pan.y - from.y + shake.y}px, 0) rotate(${shake.angle}rad)`;
    if (canvas.style.transform !== move) canvas.style.transform = move;
  }

  private drawBackground(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    pan: { x: number; y: number },
    zoom: number,
    gridSize: number,
    mode: ViewMode,
    lamp = true
  ): void {
    const startX = Math.floor((-pan.x / zoom) / gridSize) * gridSize - gridSize * 2;
    const endX = Math.ceil(((width - pan.x) / zoom) / gridSize) * gridSize + gridSize * 2;
    const startY = Math.floor((-pan.y / zoom) / gridSize) * gridSize - gridSize * 2;
    const endY = Math.ceil(((height - pan.y) / zoom) / gridSize) * gridSize + gridSize * 2;

    if (mode === 'schematic') {
      ctx.fillStyle = '#04101d';
      ctx.fillRect(startX, startY, endX - startX, endY - startY);

      ctx.lineWidth = 1 / zoom;
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.08)';
      ctx.beginPath();
      for (let x = startX; x <= endX; x += gridSize) {
        ctx.moveTo(x, startY);
        ctx.lineTo(x, endY);
      }
      for (let y = startY; y <= endY; y += gridSize) {
        ctx.moveTo(startX, y);
        ctx.lineTo(endX, y);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(6, 182, 212, 0.18)';
      ctx.beginPath();
      for (let x = startX; x <= endX; x += gridSize * 5) {
        ctx.moveTo(x, startY);
        ctx.lineTo(x, endY);
      }
      for (let y = startY; y <= endY; y += gridSize * 5) {
        ctx.moveTo(startX, y);
        ctx.lineTo(endX, y);
      }
      ctx.stroke();
    } else {
      // Deep matte obsidian PCB / perfboard surface (themed by Sparks Store)
      const boardStyle = gameProgressService.getState().equippedBoardStyle;
      const boardTheme = getBoardThemeConfig(boardStyle);
      const isLightBoard = boardStyle === 'board_diamond_white';

      if (boardTheme.realistic) {
        ctx.fillStyle = this.getBoardPattern(ctx, boardStyle, (gridSize * MAT_TILE_UNITS) / MAT_TILE_PX, MAT_TILE_PX, drawMatTile) ?? boardTheme.canvasBg;
        ctx.fillRect(startX, startY, endX - startX, endY - startY);

        // Lamp light: brighter in the middle of the view, falling off to the corners.
        // On screen it is the .bench-lamp layer (index.css), which must look the same.
        if (!lamp) return;
        const midX = (width / 2 - pan.x) / zoom;
        const midY = (height * 0.42 - pan.y) / zoom;
        const light = ctx.createRadialGradient(midX, midY, 0, midX, midY, (Math.max(width, height) * 0.72) / zoom);
        light.addColorStop(0, 'rgba(255, 240, 205, 0.16)');
        light.addColorStop(0.45, 'rgba(20, 30, 24, 0.04)');
        light.addColorStop(1, 'rgba(0, 8, 6, 0.5)');
        ctx.fillStyle = light;
        ctx.fillRect(startX, startY, endX - startX, endY - startY);
        return;
      }

      ctx.fillStyle = boardTheme.canvasBg;
      ctx.fillRect(startX, startY, endX - startX, endY - startY);

      // Subtle ambient studio glow centered on the board
      const centerGlow = ctx.createRadialGradient(0, 0, 20, 0, 0, Math.max(width, height) * 0.55);
      centerGlow.addColorStop(0, boardTheme.glowInner);
      centerGlow.addColorStop(0.5, boardTheme.glowMid);
      centerGlow.addColorStop(1, 'rgba(6, 10, 20, 0)');
      ctx.fillStyle = centerGlow;
      ctx.fillRect(startX, startY, endX - startX, endY - startY);

      // Optional subtle grid lines for clean studio white, carbon stealth & blueprint mats
      if (isLightBoard || boardStyle === 'board_carbon_pro' || boardStyle === 'board_blueprint') {
        ctx.strokeStyle = isLightBoard
          ? 'rgba(148, 163, 184, 0.35)'
          : boardStyle === 'board_carbon_pro'
          ? 'rgba(34, 211, 238, 0.08)'
          : 'rgba(56, 189, 248, 0.12)';
        ctx.lineWidth = 1 / zoom;
        ctx.beginPath();
        for (let x = startX; x <= endX; x += gridSize) {
          ctx.moveTo(x, startY);
          ctx.lineTo(x, endY);
        }
        for (let y = startY; y <= endY; y += gridSize) {
          ctx.moveTo(startX, y);
          ctx.lineTo(endX, y);
        }
        ctx.stroke();
      }

      // Perfboard holes, painted from a tile: one fill instead of hundreds of circles
      const holePx = gridSize * 4;
      const holes = this.getBoardPattern(ctx, boardStyle, 0.25, holePx, (tile) => {
        for (const x of [0, holePx]) {
          for (const y of [0, holePx]) {
            tile.fillStyle = boardTheme.padRing;
            tile.beginPath();
            tile.arc(x, y, 12, 0, Math.PI * 2);
            tile.fill();
            tile.fillStyle = boardTheme.socketHole;
            tile.beginPath();
            tile.arc(x, y, 8.8, 0, Math.PI * 2);
            tile.fill();
          }
        }
      });
      if (holes) {
        ctx.fillStyle = holes;
        ctx.fillRect(startX, startY, endX - startX, endY - startY);
      }

      // Subtle PCB power rail guide lines
      ctx.strokeStyle = boardTheme.railPos;
      ctx.lineWidth = 1.5 / zoom;
      ctx.beginPath();
      ctx.moveTo(startX, -gridSize * 6);
      ctx.lineTo(endX, -gridSize * 6);
      ctx.stroke();

      ctx.strokeStyle = boardTheme.railNeg;
      ctx.beginPath();
      ctx.moveTo(startX, gridSize * 6);
      ctx.lineTo(endX, gridSize * 6);
      ctx.stroke();
    }
  }

  /** Repeating board surface anchored to the grid; the last one is kept until the theme changes */
  private getBoardPattern(
    ctx: CanvasRenderingContext2D,
    id: string,
    scale: number,
    size: number,
    draw: (tile: CanvasRenderingContext2D) => void
  ): CanvasPattern | null {
    if (this.boardTile?.id !== id) {
      const tile = document.createElement('canvas');
      tile.width = size;
      tile.height = size;
      const tileCtx = tile.getContext('2d');
      if (tileCtx) draw(tileCtx);
      this.boardTile = { id, pattern: ctx.createPattern(tile, 'repeat') };
    }
    this.boardTile.pattern?.setTransform(new DOMMatrix().scale(scale));
    return this.boardTile.pattern;
  }

  private drawSchematicWires(rc: RenderContext): void {
    const { ctx, components, wires, gridSize, simulation } = rc;
    const { routes, junctions } = getWireLayout(components, wires, 'schematic');
    ctx.save();
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const wire of wires) {
      const route = routes.get(wire.id);
      if (!route) continue;
      const isHot = wire.isOverheating || simulation.hasShortCircuit;
      ctx.strokeStyle = isHot ? '#ef4444' : '#22b8d6';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = isHot ? 10 : 0;
      traceSchematicWire(ctx, route, gridSize);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#22b8d6';
    for (const p of junctions) {
      ctx.beginPath();
      ctx.arc(p.x * gridSize, p.y * gridSize, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = '600 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Currents give way to the names of the parts, and to each other
    const placed = components.map((c) => schematicLabelCenter(c, gridSize));
    for (const wire of wires) {
      const label = routes.get(wire.id)?.label;
      const amps = Math.abs(wire.current);
      if (!label || amps < 0.0005) continue;
      const text = amps >= 1 ? `${amps.toFixed(2)}A` : `${(amps * 1000).toFixed(1)}mA`;
      const x = label.x * gridSize;
      const y = label.y * gridSize;
      if (placed.some((p) => Math.abs(p.x - x) < 48 && Math.abs(p.y - y) < 14)) continue;
      placed.push({ x, y });
      const w = ctx.measureText(text).width + 6;
      ctx.fillStyle = '#04101d';
      drawRoundedRect(ctx, x - w / 2, y - 6, w, 12, 3);
      ctx.fill();
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText(text, x, y + 0.5);
    }
    ctx.restore();
  }

  /** The route as one smooth cable in board pixels */
  private getCable(route: WireRoute, gridSize: number): Cable {
    let cable = this.cables.get(route);
    if (!cable || cable.gridSize !== gridSize) {
      const points = roundedRoute(route.points, 0.7).map((p) => ({ x: p.x * gridSize, y: p.y * gridSize }));
      const path = new Path2D();
      points.forEach((p, i) => (i === 0 ? path.moveTo(p.x, p.y) : path.lineTo(p.x, p.y)));
      cable = { gridSize, points, lengths: measure(points), path };
      this.cables.set(route, cable);
    }
    return cable;
  }

  /** A relay module's screw terminals are on top of it, so its cables end above the part */
  private drawTerminalCables(rc: RenderContext): void {
    const { ctx, gridSize: g } = rc;
    for (const comp of rc.components) {
      if (comp.type !== 'relay') continue;
      const own = rc.wires.filter((w) => [w.fromPinId, w.toPinId].some((pin) => pin.startsWith(`${comp.id}:`)));
      if (own.length === 0) continue;
      const [x0, y0, x1, y1] = getComponentFootprint(comp);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0 * g, y0 * g, (x1 - x0) * g, (y1 - y0) * g);
      ctx.clip();
      this.drawWires(rc, own);
      ctx.restore();
    }
  }

  private drawWires(rc: RenderContext, wires = rc.wires): void {
    if (rc.viewMode === 'schematic') {
      this.drawSchematicWires(rc);
      return;
    }
    const { ctx, components, gridSize, simulation } = rc;
    const { routes } = getWireLayout(components, rc.wires, 'cables');

    for (const wire of wires) {
      const route = routes.get(wire.id);
      if (!route) continue;
      const cable = this.getCable(route, gridSize);
      const length = cable.lengths[cable.lengths.length - 1];
      const isHot = wire.isOverheating || simulation.hasShortCircuit;
      const absCurrent = Math.abs(wire.current);
      const isLiveCurrent = absCurrent > 0.0005;
      const currentIntensity = Math.min(1, Math.max(0.25, Math.log10(absCurrent * 1000 + 1) / 2.2));

      // Neon glow color: themed by Sparks Store or wire color
      const wireStyle = gameProgressService.getState().equippedWireStyle;
      const baseWireColor = wire.color || '#38bdf8';
      const rgbHue = ((simulation.simTime || 0) * 140) % 360;
      const neonColor = isHot
        ? '#ef4444'
        : wireStyle === 'wire_neon_cyan'
        ? '#22d3ee'
        : wireStyle === 'wire_cyber_magenta'
        ? '#e879f9'
        : wireStyle === 'wire_gold_trace'
        ? '#fbbf24'
        : wireStyle === 'wire_plasma_pulse'
        ? '#a855f7'
        : wireStyle === 'wire_braided_copper'
        ? '#fb923c'
        : wireStyle === 'wire_rgb_flow'
        ? `hsl(${rgbHue.toFixed(0)}, 95%, 62%)`
        : baseWireColor; // plain insulation keeps its own color, live or not

      // Build animated gradient strokes for premium Sparks Store wire skins
      let wireStrokeStyle: string | CanvasGradient = isHot ? '#ef4444' : isLiveCurrent ? neonColor : baseWireColor;
      if (!isHot && (wireStyle === 'wire_plasma_pulse' || wireStyle === 'wire_braided_copper' || wireStyle === 'wire_rgb_flow')) {
        const grad = ctx.createLinearGradient(cable.points[0].x, cable.points[0].y, cable.points[cable.points.length - 1].x, cable.points[cable.points.length - 1].y);
        const animShift = ((simulation.simTime || 0) * 0.9) % 1;
        if (wireStyle === 'wire_plasma_pulse') {
          const cA = '#06b6d4';
          const cB = '#a855f7';
          const cC = '#f472b6';
          grad.addColorStop(0, animShift < 0.5 ? cA : cB);
          grad.addColorStop(0.5, animShift < 0.5 ? cB : cC);
          grad.addColorStop(1, animShift < 0.5 ? cC : cA);
        } else if (wireStyle === 'wire_braided_copper') {
          grad.addColorStop(0, '#9a3412');
          grad.addColorStop(0.35, '#fb923c');
          grad.addColorStop(0.65, '#fda4af');
          grad.addColorStop(1, '#b45309');
        } else {
          // Rainbow RGB Flow
          grad.addColorStop(0, `hsl(${(rgbHue + 0) % 360}, 95%, 60%)`);
          grad.addColorStop(0.33, `hsl(${(rgbHue + 120) % 360}, 95%, 60%)`);
          grad.addColorStop(0.66, `hsl(${(rgbHue + 240) % 360}, 95%, 60%)`);
          grad.addColorStop(1, `hsl(${(rgbHue + 360) % 360}, 95%, 60%)`);
        }
        wireStrokeStyle = grad;
      }

      const strokeCable = (style: string | CanvasGradient, width: number, dx = 0, dy = 0) => {
        ctx.translate(dx, dy);
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.stroke(cable.path);
        ctx.translate(-dx, -dy);
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 1. Soft two-layer shadow on the mat, and on any cable this one passes over
      strokeCable('rgba(0, 0, 0, 0.14)', 8, 1.4, 3.6);
      strokeCable('rgba(0, 0, 0, 0.32)', 5.6, 0.8, 2.2);

      // 2. Glow: strong when overheating, only a faint halo for normal current
      if (isLiveCurrent || isHot) {
        ctx.save();
        ctx.globalAlpha = isHot ? 0.5 : 0.08 + currentIntensity * 0.08;
        strokeCable(wireStrokeStyle, isHot ? 13 : 9);
        ctx.restore();
      }

      // 3. Round insulated cable: shaded rim, then the lit body and its highlight
      strokeCable(wireStrokeStyle, 5.4);
      strokeCable('rgba(0, 0, 0, 0.45)', 5.4);
      strokeCable(wireStrokeStyle, 3.7, -0.25, -0.45);
      if (!isHot && wireStyle === 'wire_braided_copper') {
        ctx.save();
        ctx.setLineDash([4, 5]);
        strokeCable('rgba(255, 237, 213, 0.65)', 1.9);
        ctx.restore();
      }
      strokeCable(isHot ? 'rgba(254, 240, 138, 0.9)' : 'rgba(255, 255, 255, 0.4)', 0.9, -0.5, -1.1);

      // 4. Evenly spaced pulses show which way the current flows
      if (isLiveCurrent && !isHot) {
        const spacing = 58;
        const pulseCount = Math.max(1, Math.round(length / spacing));
        const speed = 0.5 + currentIntensity * 1.3;
        const phase = (((simulation.simTime * speed * (wire.current >= 0 ? 1 : -1)) % 1) + 1) % 1;
        for (let i = 0; i < pulseCount; i++) {
          const p = pointAlong(cable.points, cable.lengths, ((i + phase) / pulseCount) * length);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Plugs go on last, so no cable runs over them
    for (const wire of wires) {
      const route = routes.get(wire.id);
      if (!route || route.points.length < 2) continue;
      const { points } = route;
      this.drawPlug(ctx, points[0], points[1], gridSize);
      this.drawPlug(ctx, points[points.length - 1], points[points.length - 2], gridSize);
    }
  }

  /** Molded black jumper plug with a gold pin, pointing along its cable */
  private drawPlug(ctx: CanvasRenderingContext2D, at: Point, towards: Point, gridSize: number): void {
    const plugLen = Math.min(13, Math.hypot(towards.x - at.x, towards.y - at.y) * gridSize * 0.6);
    ctx.save();
    ctx.translate(at.x * gridSize, at.y * gridSize);
    ctx.rotate(Math.atan2(towards.y - at.y, towards.x - at.x));

    // Housing, strain relief and its ribs
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(-3.5, -3, plugLen + 4, 9);
    ctx.fillStyle = '#353b46';
    ctx.fillRect(-4.5, -4.5, plugLen * 0.7 + 4.5, 9);
    ctx.fillRect(plugLen * 0.7, -3.6, plugLen * 0.3, 7.2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(-4.5, -4.5, plugLen * 0.7 + 4.5, 1.1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(plugLen * 0.7, -4, 1, 8);
    ctx.fillRect(plugLen * 0.85, -3.6, 0.9, 7.2);

    // Gold contact
    ctx.fillStyle = '#8a6a1f';
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0c45c';
    ctx.beginPath();
    ctx.arc(-0.3, -0.3, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawWiringPreview(rc: RenderContext, pinMap: Map<string, CircuitPin>): void {
    const { ctx, wiringFromPinId, mouseWorldPos, gridSize } = rc;
    if (!wiringFromPinId) return;

    const fromPin = pinMap.get(wiringFromPinId);
    if (!fromPin) return;

    const p1x = fromPin.x * gridSize;
    const p1y = fromPin.y * gridSize;
    const p2x = mouseWorldPos.x;
    const p2y = mouseWorldPos.y;

    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#38bdf8';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 8;

    ctx.beginPath();
    ctx.moveTo(p1x, p1y);
    ctx.lineTo(p2x, p2y);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(p2x, p2y, 6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /** A shorted battery bulges, and trembles just before it bursts */
  private swell(ctx: CanvasRenderingContext2D, body: { x: number; y: number; width: number; height: number }, gridSize: number, heat: number): void {
    const x = (body.x + body.width / 2) * gridSize;
    const y = (body.y + body.height / 2) * gridSize;
    const shake = Math.max(0, heat - 0.55) * 5;
    ctx.translate(x + (Math.random() - 0.5) * shake, y + (Math.random() - 0.5) * shake);
    ctx.scale(1 + heat * 0.24, 1 + heat * 0.1);
    ctx.translate(-x, -y);
  }

  private drawHeat(ctx: CanvasRenderingContext2D, body: { x: number; y: number; width: number; height: number }, gridSize: number, heat: number): void {
    const x = (body.x + body.width / 2) * gridSize;
    const y = (body.y + body.height / 2) * gridSize;
    const r = Math.max(body.width, body.height) * gridSize * 0.75;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, `rgba(255, 90, 20, ${heat * 0.75})`);
    glow.addColorStop(0.5, `rgba(230, 40, 10, ${heat * 0.35})`);
    glow.addColorStop(1, 'rgba(200, 20, 0, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = glow;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }

  private drawComponent(rc: RenderContext, comp: CircuitComponent): void {
    const { ctx, gridSize, viewMode, selectedComponentId, simulation } = rc;
    const cx = comp.x * gridSize;
    const cy = comp.y * gridSize;
    const isSelected = comp.id === selectedComponentId;
    const isBlown = comp.properties.isBlown || simulation.blownComponents.has(comp.id);

    ctx.save();
    ctx.translate(cx, cy);

    // Workbench parts are pictures of the 3D models; drawn parts stand in where WebGL is missing
    if (viewMode === 'workbench' && !partSprites.failed) {
      const { sprite, built } = partSprites.get(comp, simulation, rc.still === true || this.nextPhoto === null || this.nextPhoto === comp.id);
      if (built) this.nextPhoto = '';
      if (sprite) {
        const { body } = sprite;
        if (isSelected) {
          ctx.save();
          ctx.strokeStyle = '#67e8f9';
          ctx.lineWidth = 2;
          ctx.shadowColor = '#06b6d4';
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.roundRect((body.x - 0.35) * gridSize, (body.y - 0.35) * gridSize, (body.width + 0.7) * gridSize, (body.height + 0.7) * gridSize, 8);
          ctx.stroke();
          ctx.restore();
        }
        const heat = isBlown ? 0 : simulation.batteryHeat?.get(comp.id) ?? 0;
        if (heat > 0) this.swell(ctx, sprite.body, gridSize, heat);
        ctx.drawImage(sprite.canvas, sprite.x * gridSize, sprite.y * gridSize, sprite.width * gridSize, sprite.height * gridSize);
        if (heat > 0) this.drawHeat(ctx, sprite.body, gridSize, heat);
        if (isBlown) this.drawBlownBadge(ctx, 0, body.y * gridSize - 4);
      }
      ctx.restore();
      return;
    }

    ctx.rotate((comp.rotation * Math.PI) / 180);

    if (isSelected) {
      ctx.save();
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#06b6d4';
      ctx.shadowBlur = 10;
      ctx.strokeRect(-gridSize * 2.2, -gridSize * 1.5, gridSize * 4.4, gridSize * 3.0);
      ctx.restore();
    }

    if (viewMode === 'schematic') {
      drawSchematicSymbol(ctx, comp, gridSize, isBlown, BLUEPRINT_INK);
    } else {
      this.drawWorkbenchBody(ctx, comp, gridSize, isBlown, simulation);
    }

    if (isBlown) this.drawBlownBadge(ctx, 0, -gridSize * 1.3);
    ctx.restore();
  }

  private drawBlownBadge(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', x, y);
    ctx.restore();
  }

  /** Light an LED throws on the mat around it */
  private drawLedGlow(ctx: CanvasRenderingContext2D, comp: CircuitComponent, sim: SimulationResult, g: number): void {
    let level = 0;
    let rgb = '';
    if (comp.type === 'led') {
      level = ledBrightness(sim.branchCurrents.get(comp.id) ?? 0);
      rgb = LED_GLOW[comp.properties.color ?? 'red'] ?? LED_GLOW.red;
    } else if (comp.type === 'rgb_led') {
      const mix = ['r', 'g', 'b'].map((c) => ledBrightness(Math.max(0, sim.branchCurrents.get(`${comp.id}:${c}`) ?? 0)));
      level = Math.max(...mix);
      rgb = mix.map((v) => Math.round(v * 255)).join(', ');
    }
    if (level < 0.02 || comp.properties.isBlown || sim.blownComponents.has(comp.id)) return;
    const x0 = comp.x * g;
    const y0 = comp.y * g - g * 0.5;
    const radius = g * (1.6 + level * 1.9);
    const glow = ctx.createRadialGradient(x0, y0, 0, x0, y0, radius);
    glow.addColorStop(0, `rgba(${rgb}, ${0.25 + level * 0.5})`);
    glow.addColorStop(0.35, `rgba(${rgb}, ${0.1 + level * 0.25})`);
    glow.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = glow;
    ctx.fillRect(x0 - radius, y0 - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  private drawWorkbenchBody(
    ctx: CanvasRenderingContext2D,
    comp: CircuitComponent,
    gridSize: number,
    isBlown: boolean,
    sim: SimulationResult
  ): void {
    const g = gridSize;

    switch (comp.type) {
      // ----------------------------------------------------------------------
      // 1. 3D 9V HEAVY DUTY DC BATTERY
      // ----------------------------------------------------------------------
      case 'battery': {
        const v = comp.properties.voltage ?? 9;

        // Terminal lead straps extending to breadboard snap pins (-2, 0) and (+2, 0)
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-g * 2, 0);
        ctx.lineTo(-g * 1.6, 0);
        ctx.moveTo(g * 1.6, 0);
        ctx.lineTo(g * 2, 0);
        ctx.stroke();

        // Lead specular line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-g * 2, -0.6);
        ctx.lineTo(-g * 1.6, -0.6);
        ctx.moveTo(g * 1.6, -0.6);
        ctx.lineTo(g * 2, -0.6);
        ctx.stroke();

        // 3D Charcoal casing with beveled corners
        const bodyGrad = ctx.createLinearGradient(0, -g * 1.25, 0, g * 1.25);
        bodyGrad.addColorStop(0, '#334155');
        bodyGrad.addColorStop(0.2, '#1e293b');
        bodyGrad.addColorStop(0.8, '#0f172a');
        bodyGrad.addColorStop(1, '#020617');
        ctx.fillStyle = bodyGrad;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-g * 1.8, -g * 1.25, g * 3.6, g * 2.5, 6);
        ctx.fill();
        ctx.stroke();

        // Top chamfer specular reflection
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-g * 1.6, -g * 1.15);
        ctx.lineTo(g * 1.6, -g * 1.15);
        ctx.stroke();

        // Embossed Metallic Gold Foil Label
        const goldGrad = ctx.createLinearGradient(0, -g * 0.45, 0, g * 0.45);
        goldGrad.addColorStop(0, '#fef08a');
        goldGrad.addColorStop(0.25, '#f59e0b');
        goldGrad.addColorStop(0.7, '#ca8a04');
        goldGrad.addColorStop(1, '#78350f');
        ctx.fillStyle = goldGrad;
        ctx.fillRect(-g * 1.8, -g * 0.45, g * 3.6, g * 0.9);

        // Gold foil highlight streak
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fillRect(-g * 1.8, -g * 0.4, g * 3.6, 1.5);

        // Crisp Label Typography
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${v}V DC HEAVY DUTY`, 0, 0);

        // 3D Hexagonal Negative (-) Snap Terminal on Left
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.arc(-g * 1.1, -g * 0.7, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(-g * 1.1, -g * 0.7, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-g * 1.1, -g * 0.7, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 9px sans-serif';
        ctx.fillText('-', -g * 1.1, g * 0.85);

        // 3D Circular Crown Positive (+) Snap Terminal on Right
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(g * 1.1, -g * 0.7, 6.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(g * 1.1, -g * 0.7, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(g * 1.1, -g * 0.7, 2.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 9px sans-serif';
        ctx.fillText('+', g * 1.1, g * 0.85);
        break;
      }

      // ----------------------------------------------------------------------
      // 2. 3D BENCHTOP AC SIGNAL GENERATOR
      // ----------------------------------------------------------------------
      case 'ac_source': {
        // Leads
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-g * 2, 0);
        ctx.lineTo(-g * 1.9, 0);
        ctx.moveTo(g * 1.9, 0);
        ctx.lineTo(g * 2, 0);
        ctx.stroke();

        // Industrial bench chassis with brushed dark slate/cyan texture
        const acGrad = ctx.createLinearGradient(0, -g * 1.4, 0, g * 1.4);
        acGrad.addColorStop(0, '#1e293b');
        acGrad.addColorStop(0.5, '#0f172a');
        acGrad.addColorStop(1, '#020617');
        ctx.fillStyle = acGrad;
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-g * 2.1, -g * 1.4, g * 4.2, g * 2.8, 6);
        ctx.fill();
        ctx.stroke();

        // Cooling vents on top
        ctx.fillStyle = '#020617';
        for (let i = -3; i <= 3; i++) {
          ctx.fillRect(i * 8 - 2, -g * 1.3, 4, 2);
        }

        // Phosphor LCD Matrix Screen
        ctx.fillStyle = '#022c22';
        ctx.fillRect(-g * 1.8, -g * 1.1, g * 3.6, g * 1.3);
        ctx.strokeStyle = '#059669';
        ctx.lineWidth = 1;
        ctx.strokeRect(-g * 1.8, -g * 1.1, g * 3.6, g * 1.3);

        // Animated Oscillating Phosphor Waveform
        const wave = comp.properties.waveType || 'sine';
        const freq = comp.properties.frequency ?? 60;
        const vpp = comp.properties.voltage ?? 5;
        const timePhase = sim.simTime * 6;

        ctx.save();
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.6;
        ctx.shadowColor = '#10b981';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        const startWaveX = -g * 1.6;
        const waveWidth = g * 3.2;
        const waveMidY = -g * 0.55;

        for (let x = 0; x <= waveWidth; x += 2) {
          const t = (x / waveWidth) * Math.PI * 4 + timePhase;
          let wy = 0;
          if (wave === 'square') {
            wy = Math.sin(t) >= 0 ? -g * 0.35 : g * 0.35;
          } else if (wave === 'triangle') {
            wy = (Math.asin(Math.sin(t)) / (Math.PI / 2)) * g * 0.35;
          } else {
            wy = Math.sin(t) * g * 0.35;
          }
          if (x === 0) ctx.moveTo(startWaveX + x, waveMidY + wy);
          else ctx.lineTo(startWaveX + x, waveMidY + wy);
        }
        ctx.stroke();
        ctx.restore();

        // Screen readout
        ctx.fillStyle = '#6ee7b7';
        ctx.font = 'bold 8px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${freq}Hz  ${vpp}Vpp`, 0, -g * 0.15);

        // BNC Terminals and Knurled Knobs on Bottom Face
        // Left GND BNC Terminal
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(-g * 1.2, g * 0.65, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-g * 1.2, g * 0.65, 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Right RF Out BNC Terminal
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(g * 1.2, g * 0.65, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(g * 1.2, g * 0.65, 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Center Rotary Knob
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, g * 0.65, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#06b6d4';
        ctx.beginPath();
        ctx.arc(0, g * 0.65, 2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      // ----------------------------------------------------------------------
      // 3. 3D CERAMIC DUMBBELL RESISTOR
      // ----------------------------------------------------------------------
      case 'resistor': {
        const rVal = comp.properties.resistance ?? 330;
        const power = sim.componentPower.get(comp.id) ?? 0;
        const isHot = power > 0.25;

        // Axial tinned leads
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-g * 2, 0);
        ctx.lineTo(-g * 1.15, 0);
        ctx.moveTo(g * 1.15, 0);
        ctx.lineTo(g * 2, 0);
        ctx.stroke();

        // Lead specular line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-g * 2, -0.6);
        ctx.lineTo(-g * 1.15, -0.6);
        ctx.moveTo(g * 1.15, -0.6);
        ctx.lineTo(g * 2, -0.6);
        ctx.stroke();

        // Dumbbell Ceramic Body
        if (isBlown) {
          ctx.fillStyle = '#1c1917';
          ctx.strokeStyle = '#44403c';
        } else if (isHot) {
          ctx.fillStyle = '#ea580c';
          ctx.strokeStyle = '#ef4444';
          ctx.shadowColor = '#ef4444';
          ctx.shadowBlur = 12;
        } else {
          const resGrad = ctx.createLinearGradient(0, -g * 0.45, 0, g * 0.45);
          resGrad.addColorStop(0, '#fef08a');
          resGrad.addColorStop(0.3, '#fde047');
          resGrad.addColorStop(0.7, '#eab308');
          resGrad.addColorStop(1, '#ca8a04');
          ctx.fillStyle = resGrad;
          ctx.strokeStyle = '#b45309';
        }

        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(-g * 1.15, -g * 0.45, g * 2.3, g * 0.9, 5);
        ctx.fill();
        ctx.stroke();

        if (!isBlown) {
          // Specular reflection line
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-g * 0.95, -g * 0.25);
          ctx.lineTo(g * 0.95, -g * 0.25);
          ctx.stroke();

          // 3D Toroidal Color Code Bands
          const bands = getResistorBands(rVal);
          const bandOffsets = [-g * 0.75, -g * 0.35, g * 0.05, g * 0.55];
          bands.forEach((color, i) => {
            // Band shadow
            ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
            ctx.fillRect(bandOffsets[i] - 1, -g * 0.45, 1, g * 0.9);

            // Band body
            ctx.fillStyle = color;
            ctx.fillRect(bandOffsets[i], -g * 0.45, g * 0.2, g * 0.9);

            // Specular sheen on band
            ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
            ctx.fillRect(bandOffsets[i], -g * 0.28, g * 0.2, 1.4);
          });
        } else {
          // Burnt scorch core
          ctx.fillStyle = '#000000';
          ctx.beginPath();
          ctx.arc(0, 0, g * 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      // ----------------------------------------------------------------------
      // 4. 3D 5mm DIFFUSED / WATER-CLEAR LED
      // ----------------------------------------------------------------------
      case 'led': {
        const current = sim.branchCurrents.get(comp.id) ?? 0;
        const isEmitting = current > 0.001 && !isBlown;
        const colorName = comp.properties.color || 'red';

        const colorMap: Record<string, { fill: string; glow: string; core: string }> = {
          red: { fill: '#ef4444', glow: 'rgba(239, 68, 68, 0.92)', core: '#fecaca' },
          amber: { fill: '#f59e0b', glow: 'rgba(245, 158, 11, 0.92)', core: '#fde68a' },
          green: { fill: '#22c55e', glow: 'rgba(34, 197, 94, 0.92)', core: '#bbf7d0' },
          blue: { fill: '#3b82f6', glow: 'rgba(56, 189, 248, 0.92)', core: '#bae6fd' },
          yellow: { fill: '#eab308', glow: 'rgba(250, 204, 21, 0.92)', core: '#fef08a' },
          white: { fill: '#e2e8f0', glow: 'rgba(248, 250, 252, 0.92)', core: '#ffffff' },
        };
        const active = colorMap[colorName] || colorMap.red;

        // Silver Leads
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-g, 0);
        ctx.lineTo(-g * 0.45, 0);
        ctx.moveTo(g * 0.45, 0);
        ctx.lineTo(g, 0);
        ctx.stroke();

        // 1. Rich Volumetric Breadboard Surface Light Spill Corona when Emitting (Image 1 look)
        if (isEmitting) {
          const intensity = Math.max(0.35, Math.min(1.0, Math.abs(current) / 0.015));
          const outerR = Math.max(18, g * 3.8 * intensity);
          const innerR = Math.max(2, g * 0.25);
          const glowGrad = ctx.createRadialGradient(0, 0, innerR, 0, 0, outerR);
          glowGrad.addColorStop(0, active.glow);
          glowGrad.addColorStop(0.32, active.glow.replace('0.92', '0.52'));
          glowGrad.addColorStop(0.68, active.glow.replace('0.92', '0.16'));
          glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = glowGrad;
          ctx.beginPath();
          ctx.arc(0, 0, outerR, 0, Math.PI * 2);
          ctx.fill();
        }

        // 2. Flanged Epoxy Dome Base
        ctx.fillStyle = isBlown ? '#1c1917' : '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, g * 0.72, 0, Math.PI * 2);
        ctx.fill();

        // Flat cathode notch rim on right
        ctx.fillStyle = isBlown ? '#0a0a0a' : '#334155';
        ctx.fillRect(g * 0.52, -g * 0.5, 3, g * 1.0);

        // 3. Convex Epoxy Dome with Internal Scattering
        if (isBlown) {
          ctx.fillStyle = '#292524';
          ctx.strokeStyle = '#44403c';
        } else if (isEmitting) {
          const domeGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, g * 0.65);
          domeGrad.addColorStop(0, '#ffffff');
          domeGrad.addColorStop(0.35, active.core);
          domeGrad.addColorStop(0.85, active.fill);
          domeGrad.addColorStop(1, active.fill);
          ctx.fillStyle = domeGrad;
          ctx.strokeStyle = active.fill;
        } else {
          const offGrad = ctx.createRadialGradient(-g * 0.2, -g * 0.2, 0, 0, 0, g * 0.65);
          offGrad.addColorStop(0, active.core);
          offGrad.addColorStop(0.6, active.fill);
          offGrad.addColorStop(1, '#7f1d1d');
          ctx.fillStyle = offGrad;
          ctx.strokeStyle = '#991b1b';
        }

        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, g * 0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 4. Visible Internal Leadframe (Reflector Anvil & Bond Wire)
        if (!isBlown && !isEmitting) {
          ctx.fillStyle = '#cbd5e1';
          // Anvil cup (cathode side)
          ctx.beginPath();
          ctx.moveTo(g * 0.1, -g * 0.2);
          ctx.lineTo(g * 0.25, -g * 0.2);
          ctx.lineTo(g * 0.3, g * 0.2);
          ctx.lineTo(g * 0.1, g * 0.2);
          ctx.fill();

          // Post (anode side)
          ctx.fillRect(-g * 0.25, -g * 0.1, g * 0.15, g * 0.3);

          // Micro bond wire
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(-g * 0.1, -g * 0.05);
          ctx.lineTo(g * 0.15, -g * 0.05);
          ctx.stroke();
        }

        // 5. Dual Curved Glass Specular Highlight
        if (!isBlown) {
          // Broad primary gloss arc
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 1.8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, g * 0.44, -Math.PI * 0.8, -Math.PI * 0.25);
          ctx.stroke();

          // Sharp micro point highlight
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(-g * 0.25, -g * 0.25, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      // ----------------------------------------------------------------------
      // 5. 3D RECTIFIER DIODE (DO-41)
      // ----------------------------------------------------------------------
      case 'diode': {
        // Silver axial leads
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-g, 0);
        ctx.lineTo(-g * 0.55, 0);
        ctx.moveTo(g * 0.55, 0);
        ctx.lineTo(g, 0);
        ctx.stroke();

        // DO-41 Black Glass/Epoxy Cylinder
        const dGrad = ctx.createLinearGradient(0, -g * 0.38, 0, g * 0.38);
        dGrad.addColorStop(0, '#334155');
        dGrad.addColorStop(0.3, '#1e293b');
        dGrad.addColorStop(0.8, '#0f172a');
        dGrad.addColorStop(1, '#020617');
        ctx.fillStyle = dGrad;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-g * 0.6, -g * 0.38, g * 1.2, g * 0.76, 3);
        ctx.fill();
        ctx.stroke();

        // Silver Cathode Band on Right
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(g * 0.2, -g * 0.38, g * 0.22, g * 0.76);

        // Specular line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-g * 0.5, -g * 0.2);
        ctx.lineTo(g * 0.5, -g * 0.2);
        ctx.stroke();
        break;
      }

      // ----------------------------------------------------------------------
      // 6. 3D ALUMINUM ELECTROLYTIC CAN CAPACITOR
      // ----------------------------------------------------------------------
      case 'capacitor': {
        // Silver leads
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-g, 0);
        ctx.lineTo(-g * 0.45, 0);
        ctx.moveTo(g * 0.45, 0);
        ctx.lineTo(g, 0);
        ctx.stroke();

        // Cylindrical aluminum sleeve (deep navy blue)
        const capGrad = ctx.createLinearGradient(0, -g * 0.65, 0, g * 0.65);
        capGrad.addColorStop(0, '#1e3a8a');
        capGrad.addColorStop(0.3, '#1e40af');
        capGrad.addColorStop(0.7, '#172554');
        capGrad.addColorStop(1, '#0f172a');
        ctx.fillStyle = isBlown ? '#1c1917' : capGrad;
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(-g * 0.65, -g * 0.6, g * 1.3, g * 1.2, 4);
        ctx.fill();
        ctx.stroke();

        // Aluminum stamped safety top disc
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.ellipse(0, -g * 0.6, g * 0.6, g * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // Stamped Pressure Relief Vent "K" cross score
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-g * 0.25, -g * 0.6);
        ctx.lineTo(g * 0.25, -g * 0.6);
        ctx.moveTo(0, -g * 0.72);
        ctx.lineTo(0, -g * 0.48);
        ctx.stroke();

        // Polarized Negative White Stripe on Right
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(g * 0.25, -g * 0.6, g * 0.25, g * 1.2);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('-', g * 0.37, 0);
        break;
      }

      // ----------------------------------------------------------------------
      // 7. 3D POWER INDUCTOR (FERRITE CORE & COPPER COIL)
      // ----------------------------------------------------------------------
      case 'inductor': {
        const iInd = Math.abs(sim.branchCurrents.get(comp.id) ?? 0);

        // Leads
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-g * 2, 0);
        ctx.lineTo(-g * 1.25, 0);
        ctx.moveTo(g * 1.25, 0);
        ctx.lineTo(g * 2, 0);
        ctx.stroke();

        // Ferrite Spool Core
        const coreGrad = ctx.createLinearGradient(0, -g * 0.35, 0, g * 0.35);
        coreGrad.addColorStop(0, '#475569');
        coreGrad.addColorStop(0.5, '#1e293b');
        coreGrad.addColorStop(1, '#0f172a');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.roundRect(-g * 1.25, -g * 0.35, g * 2.5, g * 0.7, 3);
        ctx.fill();

        // Overlapping 3D Copper Wire Windings
        for (let i = -3; i <= 3; i++) {
          const cx = i * (g * 0.35);
          // Copper wire coil shadow
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(cx, 0, g * 0.52, Math.PI, 0);
          ctx.stroke();

          // Metallic copper body
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 3.2;
          ctx.stroke();

          // Specular copper reflection
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(cx, 0, g * 0.52, Math.PI * 0.7, Math.PI * 0.3, true);
          ctx.stroke();
        }

        // Dynamic Electromagnetic Flux Field (Cyan/Violet Aurora)
        if (iInd > 0.005) {
          const fluxOpacity = Math.min(0.8, Math.max(0.2, iInd * 1.5));
          ctx.save();
          ctx.strokeStyle = `rgba(6, 182, 212, ${fluxOpacity})`;
          ctx.shadowColor = '#06b6d4';
          ctx.shadowBlur = 10;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.ellipse(0, 0, g * 1.5, g * 0.85, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(0, 0, g * 1.8, g * 1.1, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        break;
      }

      // ----------------------------------------------------------------------
      // 8. 3D SUB-MINIATURE TOGGLE SWITCH
      // ----------------------------------------------------------------------
      case 'switch': {
        const isClosed = comp.properties.closed ?? false;

        // Terminal leads to (-1, 0) and (+1, 0)
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-g, 0);
        ctx.lineTo(-g * 0.6, 0);
        ctx.moveTo(g * 0.6, 0);
        ctx.lineTo(g, 0);
        ctx.stroke();

        // Switch base body
        const swGrad = ctx.createLinearGradient(0, -g * 0.6, 0, g * 0.6);
        swGrad.addColorStop(0, '#334155');
        swGrad.addColorStop(0.5, '#1e293b');
        swGrad.addColorStop(1, '#0f172a');
        ctx.fillStyle = swGrad;
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(-g * 0.9, -g * 0.6, g * 1.8, g * 1.2, 4);
        ctx.fill();
        ctx.stroke();

        // Center threaded chrome bushing
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(0, 0, g * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(0, 0, g * 0.28, 0, Math.PI * 2);
        ctx.fill();

        // 3D Chrome Bat Toggle Lever
        const leverX = isClosed ? g * 0.5 : -g * 0.5;
        const leverY = isClosed ? -g * 0.4 : g * 0.4;

        // Lever shadow
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.lineTo(leverX, leverY + 4);
        ctx.stroke();

        // Chrome lever shaft
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(leverX, leverY);
        ctx.stroke();

        // Chrome bat ball tip
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(leverX, leverY, 4, 0, Math.PI * 2);
        ctx.fill();

        // State indicator LED dot
        ctx.fillStyle = isClosed ? '#22c55e' : '#ef4444';
        ctx.shadowColor = isClosed ? '#22c55e' : '#ef4444';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(0, -g * 0.42, 2.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      // ----------------------------------------------------------------------
      // 9. 3D TACTILE PUSHBUTTON SWITCH
      // ----------------------------------------------------------------------
      case 'pushbutton': {
        const isPressed = comp.properties.closed ?? false;

        // Silver corner leads to pins
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-g, 0);
        ctx.lineTo(-g * 0.65, 0);
        ctx.moveTo(g * 0.65, 0);
        ctx.lineTo(g, 0);
        ctx.stroke();

        // Thermoplastic base
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(-g * 0.85, -g * 0.85, g * 1.7, g * 1.7, 4);
        ctx.fill();
        ctx.stroke();

        // Stainless steel retaining top plate with corner rivets
        ctx.fillStyle = '#475569';
        ctx.fillRect(-g * 0.7, -g * 0.7, g * 1.4, g * 1.4);
        ctx.fillStyle = '#94a3b8';
        // 4 corner rivet dimples
        ctx.fillRect(-g * 0.65, -g * 0.65, 2, 2);
        ctx.fillRect(g * 0.65 - 2, -g * 0.65, 2, 2);
        ctx.fillRect(-g * 0.65, g * 0.65 - 2, 2, 2);
        ctx.fillRect(g * 0.65 - 2, g * 0.65 - 2, 2, 2);

        // Center circular actuator plunger
        const btnRadius = isPressed ? g * 0.42 : g * 0.52;
        const btnGrad = ctx.createRadialGradient(-2, -2, 0, 0, 0, btnRadius);
        btnGrad.addColorStop(0, '#fca5a5');
        btnGrad.addColorStop(0.3, '#ef4444');
        btnGrad.addColorStop(1, '#991b1b');
        ctx.fillStyle = isPressed ? '#991b1b' : btnGrad;
        ctx.beginPath();
        ctx.arc(0, 0, btnRadius, 0, Math.PI * 2);
        ctx.fill();

        // Specular highlight on button
        if (!isPressed) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
          ctx.beginPath();
          ctx.arc(-btnRadius * 0.35, -btnRadius * 0.35, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      // ----------------------------------------------------------------------
      // 10. 3D ROTARY POTENTIOMETER / TRIMPOT
      // ----------------------------------------------------------------------
      case 'potentiometer': {
        const val = comp.properties.sliderValue ?? 0.5;

        // Terminal leads to pins: A(-2, -1), W(0, 1), B(2, -1)
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-g * 2, -g);
        ctx.lineTo(-g * 1.2, -g * 0.6);
        ctx.moveTo(g * 2, -g);
        ctx.lineTo(g * 1.2, -g * 0.6);
        ctx.moveTo(0, g);
        ctx.lineTo(0, g * 0.8);
        ctx.stroke();

        // Blue square trimpot housing
        const potGrad = ctx.createLinearGradient(0, -g * 1.2, 0, g * 1.2);
        potGrad.addColorStop(0, '#0284c7');
        potGrad.addColorStop(0.6, '#0369a1');
        potGrad.addColorStop(1, '#075985');
        ctx.fillStyle = potGrad;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-g * 1.4, -g * 1.1, g * 2.8, g * 2.2, 5);
        ctx.fill();
        ctx.stroke();

        // 3D Knurled Rotary Dial Knob
        // Outer knurling ring
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(0, -g * 0.1, g * 0.82, 0, Math.PI * 2);
        ctx.fill();

        // Knurling ridges
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.2;
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * g * 0.68, -g * 0.1 + Math.sin(a) * g * 0.68);
          ctx.lineTo(Math.cos(a) * g * 0.82, -g * 0.1 + Math.sin(a) * g * 0.82);
          ctx.stroke();
        }

        // Brushed metallic center top disc
        const knobCenterGrad = ctx.createRadialGradient(0, -g * 0.1, 0, 0, -g * 0.1, g * 0.65);
        knobCenterGrad.addColorStop(0, '#f8fafc');
        knobCenterGrad.addColorStop(0.5, '#cbd5e1');
        knobCenterGrad.addColorStop(1, '#64748b');
        ctx.fillStyle = knobCenterGrad;
        ctx.beginPath();
        ctx.arc(0, -g * 0.1, g * 0.65, 0, Math.PI * 2);
        ctx.fill();

        // Indicator Arrow Pointer Notch
        const angle = -Math.PI * 0.75 + val * Math.PI * 1.5;
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -g * 0.1);
        ctx.lineTo(Math.cos(angle) * g * 0.58, -g * 0.1 + Math.sin(angle) * g * 0.58);
        ctx.stroke();

        // Value text
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(val * 100)}%`, 0, g * 0.85);
        break;
      }

      // ----------------------------------------------------------------------
      // 11. 3D PHOTORESISTOR (LDR)
      // ----------------------------------------------------------------------
      case 'ldr': {
        const lux = comp.properties.sliderValue ?? 0.5;

        // Leads to (-1, 0) and (+1, 0)
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-g, 0);
        ctx.lineTo(-g * 0.55, 0);
        ctx.moveTo(g * 0.55, 0);
        ctx.lineTo(g, 0);
        ctx.stroke();

        // Ambient Light Aura (Sun Glow)
        const glowR = g * (0.8 + lux * 0.6);
        const ldrGlow = ctx.createRadialGradient(0, 0, g * 0.5, 0, 0, glowR);
        ldrGlow.addColorStop(0, `rgba(245, 158, 11, ${lux * 0.6})`);
        ldrGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = ldrGlow;
        ctx.beginPath();
        ctx.arc(0, 0, glowR, 0, Math.PI * 2);
        ctx.fill();

        // White Ceramic Disc Substrate
        ctx.fillStyle = '#fef3c7';
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, g * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Serpentine Cadmium Sulfide (CdS) Zigzag Track
        ctx.strokeStyle = '#ea580c';
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-g * 0.45, -g * 0.35);
        ctx.lineTo(g * 0.45, -g * 0.35);
        ctx.lineTo(g * 0.45, -g * 0.15);
        ctx.lineTo(-g * 0.45, -g * 0.15);
        ctx.lineTo(-g * 0.45, g * 0.05);
        ctx.lineTo(g * 0.45, g * 0.05);
        ctx.lineTo(g * 0.45, g * 0.25);
        ctx.lineTo(-g * 0.45, g * 0.25);
        ctx.stroke();

        // Protective clear epoxy gloss highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, g * 0.5, -Math.PI * 0.75, -Math.PI * 0.25);
        ctx.stroke();
        break;
      }

      // ----------------------------------------------------------------------
      // 12. 3D PIEZOELECTRIC BUZZER
      // ----------------------------------------------------------------------
      case 'buzzer': {
        const isActive = sim.buzzerActive;

        // Silver leads to (-1, 0) and (+1, 0)
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-g, 0);
        ctx.lineTo(-g * 0.75, 0);
        ctx.moveTo(g * 0.75, 0);
        ctx.lineTo(g, 0);
        ctx.stroke();

        // Cylindrical PBT Cavity
        const bzGrad = ctx.createRadialGradient(-g * 0.2, -g * 0.2, 0, 0, 0, g * 0.95);
        bzGrad.addColorStop(0, '#334155');
        bzGrad.addColorStop(0.6, '#0f172a');
        bzGrad.addColorStop(1, '#020617');
        ctx.fillStyle = bzGrad;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, g * 0.95, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Acoustic sound emission aperture
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.arc(0, 0, g * 0.38, 0, Math.PI * 2);
        ctx.fill();

        // Internal silver piezo diaphragm disc
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(0, 0, g * 0.22, 0, Math.PI * 2);
        ctx.fill();

        // Polarity markers
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', -g * 0.65, 0);

        // Animated Acoustic Sound Waves pulsing outward
        if (isActive) {
          const tPulse = (sim.simTime * 8) % 1;
          ctx.save();
          ctx.strokeStyle = 'rgba(6, 182, 212, 0.7)';
          ctx.lineWidth = 2;
          ctx.shadowColor = '#06b6d4';
          ctx.shadowBlur = 8;
          for (let w = 1; w <= 3; w++) {
            const wr = g * 0.95 + ((tPulse + w * 0.33) % 1) * g * 1.4;
            const wAlpha = 1 - ((tPulse + w * 0.33) % 1);
            ctx.globalAlpha = Math.max(0, wAlpha * 0.8);
            ctx.beginPath();
            ctx.arc(0, 0, wr, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }
        break;
      }

      // ----------------------------------------------------------------------
      // 13. 3D TRANSPARENT MINIATURE RELAY
      // ----------------------------------------------------------------------
      case 'relay': {
        const isEng = comp.properties.relayEnergized ?? false;

        // Terminal pins: coil1(-2,-1), coil2(-2,1), com(0,0), nc(2,-1), no(2,1)
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-g * 2, -g);
        ctx.lineTo(-g * 1.5, -g * 0.6);
        ctx.moveTo(-g * 2, g);
        ctx.lineTo(-g * 1.5, g * 0.6);
        ctx.moveTo(g * 2, -g);
        ctx.lineTo(g * 1.5, -g * 0.6);
        ctx.moveTo(g * 2, g);
        ctx.lineTo(g * 1.5, g * 0.6);
        ctx.stroke();

        // Clear Polycarbonate Cube Enclosure with Refraction
        ctx.fillStyle = isEng ? 'rgba(6, 78, 59, 0.85)' : 'rgba(15, 23, 42, 0.88)';
        ctx.strokeStyle = isEng ? '#22c55e' : '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-g * 1.8, -g * 1.4, g * 3.6, g * 2.8, 5);
        ctx.fill();
        ctx.stroke();

        // Visible internal copper wire coil bobbin
        const coilGrad = ctx.createLinearGradient(-g * 1.4, 0, -g * 0.4, 0);
        coilGrad.addColorStop(0, '#b45309');
        coilGrad.addColorStop(0.5, '#f59e0b');
        coilGrad.addColorStop(1, '#78350f');
        ctx.fillStyle = coilGrad;
        ctx.beginPath();
        ctx.roundRect(-g * 1.5, -g * 0.9, g * 0.9, g * 1.8, 3);
        ctx.fill();

        // Movable silver alloy contact armature
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, 0); // COM
        ctx.lineTo(g * 1.2, isEng ? g * 0.75 : -g * 0.75); // NO or NC
        ctx.stroke();

        // Fixed contact contacts
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(g * 1.1, -g * 0.9, 4, 4); // NC
        ctx.fillRect(g * 1.1, g * 0.7, 4, 4); // NO

        // Status LED indicator
        ctx.fillStyle = isEng ? '#22c55e' : '#64748b';
        ctx.shadowColor = isEng ? '#22c55e' : 'transparent';
        ctx.shadowBlur = isEng ? 8 : 0;
        ctx.beginPath();
        ctx.arc(0, -g * 1.0, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      // ----------------------------------------------------------------------
      // 14. 3D TO-92 NPN TRANSISTOR
      // ----------------------------------------------------------------------
      case 'transistor_npn': {
        // Silver leads to B(-1, 0), C(1, -1), E(1, 1)
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-g, 0);
        ctx.lineTo(-g * 0.5, 0);
        ctx.moveTo(g, -g);
        ctx.lineTo(g * 0.5, -g * 0.3);
        ctx.moveTo(g, g);
        ctx.lineTo(g * 0.5, g * 0.3);
        ctx.stroke();

        // TO-92 D-profile black epoxy package
        const toGrad = ctx.createLinearGradient(-g * 0.6, 0, g * 0.6, 0);
        toGrad.addColorStop(0, '#334155');
        toGrad.addColorStop(0.5, '#1e293b');
        toGrad.addColorStop(1, '#0f172a');
        ctx.fillStyle = toGrad;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, g * 0.7, Math.PI * 0.25, Math.PI * 1.75);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Flat face beveled highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(g * 0.48, -g * 0.45);
        ctx.lineTo(g * 0.48, g * 0.45);
        ctx.stroke();

        // Laser-etched text
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 7.5px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('2N3904', 0, 0);
        break;
      }

      // ----------------------------------------------------------------------
      // 15. 3D DUAL IN-LINE (DIP) IC CHIPS (NE555 & 74xx LOGIC GATES)
      // ----------------------------------------------------------------------
      case 'timer_555':
      case 'gate_and':
      case 'gate_or':
      case 'gate_not':
      case 'gate_xor': {
        const isTimer = comp.type === 'timer_555';
        const h = isTimer ? g * 3.4 : g * 2.2;
        const w = g * 2.2;

        // Silver stamped gull-wing lead legs extending to breadboard holes
        ctx.fillStyle = '#cbd5e1';
        const pinRows = isTimer ? 4 : 3;
        for (let row = 0; row < pinRows; row++) {
          const py = -h / 2 + (row + 0.5) * (h / pinRows);
          // Left pin
          ctx.fillRect(-w / 2 - 5, py - 1.5, 6, 3);
          // Right pin
          ctx.fillRect(w / 2 - 1, py - 1.5, 6, 3);
        }

        // Molded matte-black epoxy body with beveled top chamfer
        const icGrad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
        icGrad.addColorStop(0, '#1e293b');
        icGrad.addColorStop(0.3, '#0f172a');
        icGrad.addColorStop(0.7, '#0f172a');
        icGrad.addColorStop(1, '#020617');
        ctx.fillStyle = icGrad;
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(-w / 2, -h / 2, w, h, 3);
        ctx.fill();
        ctx.stroke();

        // Pin 1 Index Semicircular Notch on Top Edge
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.arc(0, -h / 2, 5, 0, Math.PI);
        ctx.fill();

        // Pin 1 Index Dot Indentation
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(-w / 2 + 5, -h / 2 + 6, 2, 0, Math.PI * 2);
        ctx.fill();

        // Laser-etched Part Number Imprint
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const label = isTimer
          ? 'NE555P'
          : comp.type === 'gate_and'
          ? 'SN74HC08'
          : comp.type === 'gate_or'
          ? 'SN74HC32'
          : comp.type === 'gate_not'
          ? 'SN74HC04'
          : 'SN74HC86';
        ctx.fillText(label, 0, -2);

        // Tech specs sub-text
        ctx.fillStyle = '#64748b';
        ctx.font = '6px monospace';
        ctx.fillText('TI CMOS', 0, 8);
        break;
      }

      // ----------------------------------------------------------------------
      // 15b. DC MOTOR / FAN
      // ----------------------------------------------------------------------
      case 'dc_motor': {
        const motorI = sim.branchCurrents.get(comp.id) ?? 0;
        const speedRad = (sim.simTime || 0) * motorI * 22;

        // Leads (-2, 0) to (+2, 0)
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-g * 2, 0);
        ctx.lineTo(-g * 1.15, 0);
        ctx.moveTo(g * 1.15, 0);
        ctx.lineTo(g * 2, 0);
        ctx.stroke();

        // Brushed DC Motor Cylindrical Housing
        const mGrad = ctx.createRadialGradient(-g * 0.25, -g * 0.25, 0, 0, 0, g * 1.15);
        mGrad.addColorStop(0, '#475569');
        mGrad.addColorStop(0.65, '#1e293b');
        mGrad.addColorStop(1, '#0f172a');
        ctx.fillStyle = mGrad;
        ctx.strokeStyle = Math.abs(motorI) > 0.02 ? '#22d3ee' : '#64748b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, g * 1.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Spinning Fan Rotor
        ctx.save();
        ctx.rotate(speedRad);
        ctx.fillStyle = Math.abs(motorI) > 0.02 ? '#38bdf8' : '#94a3b8';
        for (let b = 0; b < 4; b++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.ellipse(g * 0.45, 0, g * 0.42, g * 0.16, 0.25, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Center Brass Shaft Cap
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(0, 0, g * 0.2, 0, Math.PI * 2);
        ctx.fill();

        // Polarity markers
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('+', -g * 1.45, -g * 0.4);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('-', g * 1.45, -g * 0.4);
        break;
      }

      // ----------------------------------------------------------------------
      // 15c. RGB LED (COMMON CATHODE)
      // ----------------------------------------------------------------------
      case 'rgb_led': {
        const iR = Math.max(0, sim.branchCurrents.get(`${comp.id}:r`) ?? 0);
        const iG = Math.max(0, sim.branchCurrents.get(`${comp.id}:g`) ?? 0);
        const iB = Math.max(0, sim.branchCurrents.get(`${comp.id}:b`) ?? 0);
        const rVal = Math.min(255, Math.round((iR / 0.018) * 255));
        const gVal = Math.min(255, Math.round((iG / 0.018) * 255));
        const bVal = Math.min(255, Math.round((iB / 0.018) * 255));
        const isLit = !isBlown && (rVal > 12 || gVal > 12 || bVal > 12);
        const mixedCss = `rgb(${rVal}, ${gVal}, ${bVal})`;

        // 4 Leads: R(-2,-1), G(-2,0), B(-2,1), K(+2,0)
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(-g * 2, -g);
        ctx.lineTo(-g * 0.6, -g * 0.5);
        ctx.stroke();

        ctx.strokeStyle = '#22c55e';
        ctx.beginPath();
        ctx.moveTo(-g * 2, 0);
        ctx.lineTo(-g * 0.7, 0);
        ctx.stroke();

        ctx.strokeStyle = '#3b82f6';
        ctx.beginPath();
        ctx.moveTo(-g * 2, g);
        ctx.lineTo(-g * 0.6, g * 0.5);
        ctx.stroke();

        ctx.strokeStyle = '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(g * 0.7, 0);
        ctx.lineTo(g * 2, 0);
        ctx.stroke();

        // Outer Glow
        if (isLit) {
          ctx.save();
          ctx.shadowColor = mixedCss;
          ctx.shadowBlur = 24;
          ctx.fillStyle = `rgba(${rVal}, ${gVal}, ${bVal}, 0.55)`;
          ctx.beginPath();
          ctx.arc(0, 0, g * 1.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Translucent Dome
        ctx.fillStyle = isBlown ? '#1e293b' : isLit ? mixedCss : 'rgba(226, 232, 240, 0.25)';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, g * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Specular highlight
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(-g * 0.28, -g * 0.28, g * 0.22, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      // ----------------------------------------------------------------------
      // 15d. GLASS CARTRIDGE FUSE
      // ----------------------------------------------------------------------
      case 'fuse': {
        // Leads (-2, 0) to (+2, 0)
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-g * 2, 0);
        ctx.lineTo(-g * 1.2, 0);
        ctx.moveTo(g * 1.2, 0);
        ctx.lineTo(g * 2, 0);
        ctx.stroke();

        // Glass Tube
        ctx.fillStyle = isBlown ? 'rgba(30, 41, 59, 0.85)' : 'rgba(224, 242, 254, 0.16)';
        ctx.strokeStyle = isBlown ? '#ef4444' : '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-g * 0.9, -g * 0.42, g * 1.8, g * 0.84, 4);
        ctx.fill();
        ctx.stroke();

        // Metal End Caps
        const capGrad = ctx.createLinearGradient(0, -g * 0.48, 0, g * 0.48);
        capGrad.addColorStop(0, '#e2e8f0');
        capGrad.addColorStop(0.5, '#94a3b8');
        capGrad.addColorStop(1, '#475569');
        ctx.fillStyle = capGrad;
        ctx.fillRect(-g * 1.25, -g * 0.48, g * 0.4, g * 0.96);
        ctx.fillRect(g * 0.85, -g * 0.48, g * 0.4, g * 0.96);

        // Internal Filament
        ctx.strokeStyle = isBlown ? '#ef4444' : '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (isBlown) {
          ctx.moveTo(-g * 0.85, 0);
          ctx.lineTo(-g * 0.25, -g * 0.15);
          ctx.moveTo(g * 0.25, g * 0.15);
          ctx.lineTo(g * 0.85, 0);
        } else {
          ctx.moveTo(-g * 0.85, 0);
          ctx.bezierCurveTo(-g * 0.3, -g * 0.2, g * 0.3, g * 0.2, g * 0.85, 0);
        }
        ctx.stroke();

        ctx.fillStyle = isBlown ? '#fca5a5' : '#bae6fd';
        ctx.font = 'bold 7.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(isBlown ? 'BLOWN' : `${(comp.properties.maxCurrent ?? 0.5).toFixed(1)}A`, 0, -g * 0.65);
        break;
      }

      // ----------------------------------------------------------------------
      // 16. 3D CHASSIS GROUND (0V EARTH)
      // ----------------------------------------------------------------------
      case 'ground': {
        // Brass grounding post
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(0, -g * 0.2, 4, 0, Math.PI * 2);
        ctx.fill();

        // Stepped Earth Grounding Fork
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -g * 0.4);
        ctx.lineTo(0, 0);
        ctx.moveTo(-g * 0.55, 0);
        ctx.lineTo(g * 0.55, 0);
        ctx.moveTo(-g * 0.35, g * 0.22);
        ctx.lineTo(g * 0.35, g * 0.22);
        ctx.moveTo(-g * 0.18, g * 0.44);
        ctx.lineTo(g * 0.18, g * 0.44);
        ctx.stroke();
        break;
      }

      default:
        break;
    }
  }

  private drawPins(rc: RenderContext, pinMap: Map<string, CircuitPin>): void {
    const { ctx, gridSize, hoveredPinId, wiringFromPinId } = rc;

    for (const [, pin] of pinMap) {
      const px = pin.x * gridSize;
      const py = pin.y * gridSize;
      const isHovered = pin.id === hoveredPinId;
      const isWiringSource = pin.id === wiringFromPinId;

      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, isHovered || isWiringSource ? 5.5 : 3.0, 0, Math.PI * 2);

      if (isWiringSource) {
        ctx.fillStyle = '#f59e0b';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 8;
      } else if (isHovered) {
        ctx.fillStyle = '#22c55e';
        ctx.shadowColor = '#22c55e';
        ctx.shadowBlur = 8;
      } else {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
      }

      ctx.fill();
      ctx.restore();
    }
  }

  private drawInstrumentProbes(rc: RenderContext, pinMap: Map<string, CircuitPin>): void {
    const { ctx, multimeter, oscilloscope, gridSize, pan, zoom } = rc;

    // Helper: convert screen coordinate to world coordinate
    const toWorld = (sx: number, sy: number) => ({
      x: (sx - pan.x) / zoom,
      y: (sy - pan.y) / zoom,
    });

    const place = (probe: { x: number; y: number; attachedPinId: string | null }) => {
      const pin = probe.attachedPinId ? pinMap.get(probe.attachedPinId) : undefined;
      return pin ? { x: pin.x * gridSize, y: pin.y * gridSize } : { x: probe.x, y: probe.y };
    };

    if (multimeter?.enabled) {
      const jack = (dx: number) => toWorld(multimeter.x + dx, multimeter.y + 80);
      this.drawTestLead(ctx, place(multimeter.blackProbe), jack(230), '#24262a', '#4b4f56');
      this.drawTestLead(ctx, place(multimeter.redProbe), jack(290), '#b91c1c', '#ef5350');
    }
    if (oscilloscope?.enabled) {
      const jack = (dx: number) => toWorld(oscilloscope.x + dx, oscilloscope.y + 220);
      this.drawTestLead(ctx, place(oscilloscope.probe), jack(200), '#a16207', '#facc15', 'CH1');
      this.drawTestLead(ctx, place(oscilloscope.probe2), jack(260), '#0e7490', '#22d3ee', 'CH2');
    }
  }

  /** Test lead lying on the bench: steel needle on the contact, moulded handle, silicone cable to the jack */
  private drawTestLead(
    ctx: CanvasRenderingContext2D,
    tip: { x: number; y: number },
    jack: { x: number; y: number },
    color: string,
    shine: string,
    tag?: string
  ): void {
    const angle = probeAngle(tip, jack);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const tail = { x: tip.x + c * PROBE_LENGTH, y: tip.y + s * PROBE_LENGTH };
    const slack = Math.min(90, Math.hypot(jack.x - tail.x, jack.y - tail.y) * 0.45);

    const cable = (style: string, width: number, dx = 0, dy = 0) => {
      ctx.beginPath();
      ctx.moveTo(tail.x + dx, tail.y + dy);
      ctx.bezierCurveTo(tail.x + c * slack + dx, tail.y + s * slack + dy, jack.x + dx, jack.y - slack * 0.4 + dy, jack.x + dx, jack.y + dy);
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = 'round';
    cable('rgba(0, 0, 0, 0.3)', 6, 2, 5);
    cable(color, 5);
    cable(shine, 1.2, -0.8, -1);

    ctx.translate(tip.x, tip.y);
    ctx.rotate(angle);
    // Shadow, needle, then the handle's outline: collar, finger guard, grip, strain relief
    const handle = new Path2D(
      'M12 -2.6 L20 -3.2 L20 -8 Q23 -8.6 24 -5 Q34 -6.6 48 -5.6 Q55 -5 58 -3 L66 -2.4 L66 2.4 L58 3 Q55 5 48 5.6 Q34 6.6 24 5 Q23 8.6 20 8 L20 3.2 L12 2.6 Z'
    );
    ctx.save();
    ctx.rotate(-angle);
    ctx.translate(2.5, 5);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.fill(handle);
    ctx.restore();

    const steel = ctx.createLinearGradient(0, -1.6, 0, 1.6);
    steel.addColorStop(0, '#f8fafc');
    steel.addColorStop(1, '#7b838d');
    ctx.fillStyle = steel;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(4, -1.5);
    ctx.lineTo(13, -1.5);
    ctx.lineTo(13, 1.5);
    ctx.lineTo(4, 1.5);
    ctx.fill();

    const plastic = ctx.createLinearGradient(0, -8, 0, 8);
    plastic.addColorStop(0, color);
    plastic.addColorStop(0.32, shine);
    plastic.addColorStop(0.5, color);
    plastic.addColorStop(1, '#0b0c0e');
    ctx.fillStyle = plastic;
    ctx.fill(handle);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 0.8;
    for (let x = 30; x <= 46; x += 4) {
      ctx.beginPath();
      ctx.moveTo(x, -5);
      ctx.lineTo(x, 5);
      ctx.stroke();
    }
    ctx.restore();

    if (tag) {
      ctx.save();
      ctx.font = 'bold 9px sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = shine;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.lineWidth = 3;
      const at = { x: tip.x + c * 38 + 11, y: tip.y + s * 38 };
      ctx.strokeText(tag, at.x, at.y);
      ctx.fillText(tag, at.x, at.y);
      ctx.restore();
    }
  }
}

const PROBE_LENGTH = 66;

/** Probes point up at their contact, leaning a little towards their jack */
function probeAngle(tip: { x: number; y: number }, jack: { x: number; y: number }): number {
  return Math.PI / 2 - Math.max(-0.6, Math.min(0.6, (jack.x - tip.x) / 260));
}
