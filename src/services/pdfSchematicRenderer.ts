// ============================================================================
// ElectroLab Offscreen Print-Friendly Schematic & Workbench PNG Renderer
// Generates crisp, high-DPI light-theme IEEE schematics and framed 3D/2D snapshots
// ============================================================================

import {
  CircuitComponent,
  CircuitPin,
  CircuitWire,
  MultimeterState,
  OscilloscopeState,
  SimulationResult,
} from '../types/circuit';
import { getComponentPins } from '../engine/ComponentRegistry';
import { CanvasRenderer } from '../rendering/CanvasRenderer';
import { ParticleSystem } from '../engine/Particles';
import { drawRoundedRect, drawSchematicLabel, drawSchematicSymbol, PRINT_INK, traceSchematicWire } from '../rendering/schematicSymbols';
import { getWireLayout } from '../rendering/wireRouter';
import { assignComponentDesignators } from '../engine/partLabels';

const GRID_PX = 34;

/**
 * Renders a high-resolution, print-friendly IEEE Schematic Diagram PNG (white background)
 */
export function renderSchematicPng(
  components: CircuitComponent[],
  wires: CircuitWire[],
  simulation: SimulationResult,
  title: string
): string | null {
  try {
    const outW = 1400;
    const outH = 760;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // White engineering drawing sheet
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);

    // Outer frame border
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, outW - 28, outH - 28);

    // Subtle schematic grid inside drawing area
    const padL = 22;
    const padT = 22;
    const padR = 22;
    const footerH = 62;
    const drawW = outW - padL - padR;
    const drawH = outH - padT - footerH - 14;

    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, drawW, drawH);
    ctx.clip();

    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 1;
    for (let x = padL; x <= padL + drawW; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + drawH);
      ctx.stroke();
    }
    for (let y = padT; y <= padT + drawH; y += 28) {
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + drawW, y);
      ctx.stroke();
    }

    if (components.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No components placed on workbench', outW / 2, padT + drawH / 2);
      ctx.restore();
      return canvas.toDataURL('image/png');
    }

    // Compute bounding box of all pins & component centers
    const pinMap = new Map<string, CircuitPin>();
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const comp of components) {
      minX = Math.min(minX, comp.x - 2.6);
      maxX = Math.max(maxX, comp.x + 2.6);
      minY = Math.min(minY, comp.y - 2.2);
      maxY = Math.max(maxY, comp.y + 2.2);
      const pins = getComponentPins(comp);
      for (const p of pins) {
        pinMap.set(p.id, p);
        minX = Math.min(minX, p.x - 0.8);
        maxX = Math.max(maxX, p.x + 0.8);
        minY = Math.min(minY, p.y - 0.8);
        maxY = Math.max(maxY, p.y + 0.8);
      }
    }

    const worldW = Math.max(10, (maxX - minX) * GRID_PX);
    const worldH = Math.max(8, (maxY - minY) * GRID_PX);
    const scale = Math.min((drawW - 90) / worldW, (drawH - 90) / worldH, 1.55);
    const centerX = ((minX + maxX) / 2) * GRID_PX;
    const centerY = ((minY + maxY) / 2) * GRID_PX;

    ctx.translate(padL + drawW / 2, padT + drawH / 2);
    ctx.scale(scale, scale);
    ctx.translate(-centerX, -centerY);

    // 1. Wires laid around the parts; connected ones merge
    const { routes, junctions } = getWireLayout(components, wires, 'schematic');
    const inkFor = (wire: CircuitWire) =>
      wire.isOverheating
        ? '#dc2626'
        : wire.color && wire.color.toLowerCase() !== '#e2e8f0' && wire.color.toLowerCase() !== '#f8fafc'
        ? wire.color
        : '#334155';
    ctx.save();
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const wire of wires) {
      const route = routes.get(wire.id);
      if (!route) continue;
      ctx.strokeStyle = inkFor(wire);
      traceSchematicWire(ctx, route, GRID_PX);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Junction solder dots
    ctx.fillStyle = '#0f172a';
    for (const p of [...pinMap.values(), ...junctions]) {
      ctx.beginPath();
      ctx.arc(p.x * GRID_PX, p.y * GRID_PX, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Current pills on energized wires, where the wire runs on its own
    for (const wire of wires) {
      const label = routes.get(wire.id)?.label;
      const absI = Math.abs(wire.current || 0);
      if (!label || absI < 0.0005) continue;
      const txt = absI >= 1 ? `${absI.toFixed(2)}A` : `${(absI * 1000).toFixed(1)}mA`;
      const mx = label.x * GRID_PX;
      const my = label.y * GRID_PX;
      ctx.save();
      ctx.font = 'bold 10px monospace';
      const tw = ctx.measureText(txt).width + 8;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.strokeStyle = inkFor(wire);
      ctx.lineWidth = 1;
      drawRoundedRect(ctx, mx - tw / 2, my - 7.5, tw, 15, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, mx, my + 0.5);
      ctx.restore();
    }

    // 3. Components with designator + value labels
    const designators = assignComponentDesignators(components);
    for (const comp of components) {
      const cx = comp.x * GRID_PX;
      const cy = comp.y * GRID_PX;
      const isBlown = simulation.blownComponents.has(comp.id) || Boolean(comp.properties.isBlown);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(((comp.rotation || 0) * Math.PI) / 180);
      drawSchematicSymbol(ctx, comp, GRID_PX, isBlown, PRINT_INK);
      ctx.restore();

      drawSchematicLabel(ctx, comp, designators.get(comp.id) || comp.id, GRID_PX, isBlown ? '#dc2626' : '#0c4a6e', '#ffffff');
    }

    ctx.restore();

    // Engineering Title Block Footer
    const fy = outH - footerH - 14;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(15, fy, outW - 30, footerH - 1);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(14, fy);
    ctx.lineTo(outW - 14, fy);
    ctx.stroke();

    // Divider lines in title block
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(outW * 0.56, fy);
    ctx.lineTo(outW * 0.56, outH - 14);
    ctx.moveTo(outW * 0.8, fy);
    ctx.lineTo(outW * 0.8, outH - 14);
    ctx.stroke();

    ctx.fillStyle = '#0369a1';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ELECTROLAB IEEE SCHEMATIC DIAGRAM', 32, fy + 24);
    ctx.fillStyle = '#334155';
    ctx.font = '12px sans-serif';
    const shortTitle = title.length > 52 ? title.slice(0, 50) + '...' : title;
    ctx.fillText(shortTitle, 32, fy + 44);

    // Legend middle cell
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 10.5px sans-serif';
    ctx.fillText('LEGEND:', outW * 0.58, fy + 23);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(outW * 0.58, fy + 33, 14, 4);
    ctx.fillStyle = '#334155';
    ctx.font = '11px sans-serif';
    ctx.fillText('+V / Power', outW * 0.58 + 20, fy + 39);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(outW * 0.68, fy + 33, 14, 4);
    ctx.fillStyle = '#334155';
    ctx.fillText('Signal', outW * 0.68 + 20, fy + 39);

    // Counts right cell
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${components.length} Parts | ${wires.length} Nets`, outW * 0.9, fy + 26);
    ctx.fillStyle = '#64748b';
    ctx.font = '11px sans-serif';
    ctx.fillText('Scale: Auto-Fit  •  Sheet 1', outW * 0.9, fy + 45);

    return canvas.toDataURL('image/png');
  } catch (err) {
    console.warn('[pdfSchematicRenderer] renderSchematicPng failed:', err);
    return null;
  }
}

/**
 * Composites a live 3D WebGL snapshot (if available) OR renders an offscreen 2D workbench
 * view into a crisp print-friendly white frame with legend strip.
 */
export async function renderWorkbenchSnapshotPng(
  components: CircuitComponent[],
  wires: CircuitWire[],
  simulation: SimulationResult,
  live3dSnapshotDataUrl?: string | null
): Promise<string | null> {
  try {
    const outW = 1400;
    const outH = 720;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // White print frame
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 8, 8, outW - 16, outH - 16, 12);
    ctx.stroke();

    const innerX = 20;
    const innerY = 20;
    const innerW = outW - 40;
    const innerH = outH - 86;

    let drewLive3d = false;
    if (live3dSnapshotDataUrl && live3dSnapshotDataUrl.startsWith('data:image/')) {
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = live3dSnapshotDataUrl;
        });

        ctx.save();
        drawRoundedRect(ctx, innerX, innerY, innerW, innerH, 8);
        ctx.clip();
        ctx.fillStyle = '#071120';
        ctx.fillRect(innerX, innerY, innerW, innerH);
        const aspect = img.width / Math.max(1, img.height);
        const boxAspect = innerW / innerH;
        let dw = innerW;
        let dh = innerH;
        if (aspect > boxAspect) {
          dh = innerW / aspect;
        } else {
          dw = innerH * aspect;
        }
        ctx.drawImage(img, innerX + (innerW - dw) / 2, innerY + (innerH - dh) / 2, dw, dh);
        ctx.restore();
        drewLive3d = true;
      } catch {
        drewLive3d = false;
      }
    }

    if (!drewLive3d) {
      // Fallback: clean offscreen 2D workbench render via CanvasRenderer
      const wbCanvas = document.createElement('canvas');
      wbCanvas.width = innerW;
      wbCanvas.height = innerH;
      const wbCtx = wbCanvas.getContext('2d');
      if (wbCtx) {
        const gridSize = 26;
        let minX = -8;
        let maxX = 8;
        let minY = -5;
        let maxY = 5;
        if (components.length > 0) {
          minX = Infinity;
          maxX = -Infinity;
          minY = Infinity;
          maxY = -Infinity;
          for (const c of components) {
            minX = Math.min(minX, c.x - 3);
            maxX = Math.max(maxX, c.x + 3);
            minY = Math.min(minY, c.y - 3);
            maxY = Math.max(maxY, c.y + 3);
          }
        }
        const ww = Math.max(10, (maxX - minX) * gridSize);
        const wh = Math.max(8, (maxY - minY) * gridSize);
        const zoom = Math.min((innerW - 80) / ww, (innerH - 80) / wh, 1.8);
        const pan = {
          x: innerW / 2 - ((minX + maxX) / 2) * gridSize * zoom,
          y: innerH / 2 - ((minY + maxY) / 2) * gridSize * zoom,
        };

        const emptyDmm: MultimeterState = {
          enabled: false,
          x: 0,
          y: 0,
          mode: 'voltage_dc',
          redProbe: { x: 0, y: 0, attachedPinId: null },
          blackProbe: { x: 0, y: 0, attachedPinId: null },
          value: 0,
          readingText: '0.000',
          unit: 'V',
          isBeeping: false,
        };
        const emptyScope: OscilloscopeState = {
          enabled: false,
          x: 0,
          y: 0,
          timeDivMs: 10,
          voltsDiv: 2,
          probe: { x: 0, y: 0, attachedPinId: null },
          probe2: { x: 0, y: 0, attachedPinId: null },
          groundProbe: { x: 0, y: 0, attachedPinId: null },
          triggerMode: 'auto',
          triggerEdge: 'rise',
          triggerLevel: null,
          running: false,
          samples: [],
          displayMode: 'waveform',
          fftData: [],
          detectedFreq: 0,
        };
        const renderer = new CanvasRenderer();
        renderer.render({
          ctx: wbCtx,
          components,
          wires,
          simulation,
          viewMode: 'workbench',
          gridSize,
          pan,
          zoom,
          selectedComponentId: null,
          hoveredPinId: null,
          wiringFromPinId: null,
          mouseWorldPos: { x: 0, y: 0 },
          multimeter: emptyDmm,
          oscilloscope: emptyScope,
          particleSystem: new ParticleSystem(),
          still: true,
        });

        ctx.save();
        drawRoundedRect(ctx, innerX, innerY, innerW, innerH, 8);
        ctx.clip();
        ctx.drawImage(wbCanvas, innerX, innerY);
        ctx.restore();
      }
    }

    // Print-friendly white caption & legend bar below image
    const barY = innerY + innerH + 10;
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      drewLive3d
        ? 'Figure 2.0 — 3D Interactive Workbench Snapshot (WebGL PBR Render)'
        : 'Figure 2.0 — 2D Workbench PCB Layout Snapshot',
      26,
      barY + 20
    );

    ctx.fillStyle = '#475569';
    ctx.font = '12px sans-serif';
    ctx.fillText(
      `Components: ${components.length}   •   Wires: ${wires.length}   •   Active Current: ${(Math.abs(simulation.totalCurrent) * 1000).toFixed(2)} mA`,
      26,
      barY + 40
    );

    // Mini status badge on right
    const badgeText = simulation.hasShortCircuit
      ? 'SHORT CIRCUIT'
      : simulation.blownComponents.size > 0
      ? 'OVERLOAD DETECTED'
      : 'SIMULATION SAFE';
    const badgeColor =
      simulation.hasShortCircuit || simulation.blownComponents.size > 0 ? '#dc2626' : '#059669';
    ctx.fillStyle = badgeColor;
    drawRoundedRect(ctx, outW - 210, barY + 12, 184, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, outW - 118, barY + 31);

    return canvas.toDataURL('image/png');
  } catch (err) {
    console.warn('[pdfSchematicRenderer] renderWorkbenchSnapshotPng failed:', err);
    return null;
  }
}
