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
import { assignComponentDesignators, getComponentShortValue } from './pdfReportData';

const GRID_PX = 34;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawPrintSchematicSymbol(
  ctx: CanvasRenderingContext2D,
  comp: CircuitComponent,
  g: number,
  isBlown: boolean
) {
  const stroke = isBlown ? '#dc2626' : '#0f172a';
  const accent = isBlown ? '#dc2626' : '#0284c7';
  ctx.strokeStyle = stroke;
  ctx.fillStyle = stroke;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (comp.type) {
    case 'battery': {
      ctx.beginPath();
      ctx.moveTo(-g * 2, 0);
      ctx.lineTo(-g * 0.38, 0);
      ctx.moveTo(g * 0.38, 0);
      ctx.lineTo(g * 2, 0);
      ctx.stroke();

      // Long positive plate (+ side at +x)
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(g * 0.38, -g * 0.72);
      ctx.lineTo(g * 0.38, g * 0.72);
      ctx.stroke();

      // Short thick negative plate (- side at -x)
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(-g * 0.38, -g * 0.36);
      ctx.lineTo(-g * 0.38, g * 0.36);
      ctx.stroke();

      ctx.font = 'bold 12px monospace';
      ctx.fillStyle = '#dc2626';
      ctx.textAlign = 'center';
      ctx.fillText('+', g * 0.8, -g * 0.52);
      ctx.fillStyle = '#475569';
      ctx.fillText('-', -g * 0.8, -g * 0.52);
      break;
    }

    case 'ac_source': {
      ctx.beginPath();
      ctx.moveTo(-g * 2, 0);
      ctx.lineTo(-g * 0.78, 0);
      ctx.moveTo(g * 0.78, 0);
      ctx.lineTo(g * 2, 0);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, 0, g * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-g * 0.42, 0);
      ctx.quadraticCurveTo(-g * 0.21, -g * 0.46, 0, 0);
      ctx.quadraticCurveTo(g * 0.21, g * 0.46, g * 0.42, 0);
      ctx.stroke();
      break;
    }

    case 'resistor': {
      ctx.beginPath();
      ctx.moveTo(-g * 2, 0);
      ctx.lineTo(-g * 1.05, 0);
      ctx.lineTo(-g * 0.82, -g * 0.42);
      ctx.lineTo(-g * 0.48, g * 0.42);
      ctx.lineTo(-g * 0.14, -g * 0.42);
      ctx.lineTo(g * 0.2, g * 0.42);
      ctx.lineTo(g * 0.54, -g * 0.42);
      ctx.lineTo(g * 0.88, g * 0.42);
      ctx.lineTo(g * 1.05, 0);
      ctx.lineTo(g * 2, 0);
      ctx.stroke();
      break;
    }

    case 'potentiometer': {
      // Pins: a (-2, -1), b (2, -1), w (0, 1)
      ctx.beginPath();
      ctx.moveTo(-g * 2, -g * 1);
      ctx.lineTo(-g * 1.0, -g * 1);
      ctx.lineTo(-g * 0.75, -g * 1.35);
      ctx.lineTo(-g * 0.45, -g * 0.65);
      ctx.lineTo(-g * 0.15, -g * 1.35);
      ctx.lineTo(g * 0.15, -g * 0.65);
      ctx.lineTo(g * 0.45, -g * 1.35);
      ctx.lineTo(g * 0.75, -g * 0.65);
      ctx.lineTo(g * 1.0, -g * 1);
      ctx.lineTo(g * 2, -g * 1);
      ctx.stroke();

      // Wiper arrow from (0, 1) to (0, -0.65)
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, g * 1);
      ctx.lineTo(0, -g * 0.55);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, -g * 0.62);
      ctx.lineTo(-6, -g * 0.32);
      ctx.lineTo(6, -g * 0.32);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'capacitor': {
      ctx.beginPath();
      ctx.moveTo(-g * 1, 0);
      ctx.lineTo(-g * 0.22, 0);
      ctx.moveTo(g * 0.22, 0);
      ctx.lineTo(g * 1, 0);
      ctx.stroke();

      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-g * 0.22, -g * 0.65);
      ctx.lineTo(-g * 0.22, g * 0.65);
      ctx.moveTo(g * 0.22, -g * 0.65);
      ctx.lineTo(g * 0.22, g * 0.65);
      ctx.stroke();

      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = '#dc2626';
      ctx.textAlign = 'center';
      ctx.fillText('+', -g * 0.56, -g * 0.45);
      break;
    }

    case 'inductor': {
      ctx.beginPath();
      ctx.moveTo(-g * 2, 0);
      ctx.lineTo(-g * 1.2, 0);
      ctx.moveTo(g * 1.2, 0);
      ctx.lineTo(g * 2, 0);
      ctx.stroke();
      ctx.beginPath();
      for (let i = -2; i <= 1; i++) {
        ctx.arc(i * (g * 0.6) + g * 0.3, 0, g * 0.3, Math.PI, 0, false);
      }
      ctx.stroke();
      break;
    }

    case 'led':
    case 'diode': {
      ctx.beginPath();
      ctx.moveTo(-g * 1, 0);
      ctx.lineTo(-g * 0.42, 0);
      ctx.moveTo(g * 0.42, 0);
      ctx.lineTo(g * 1, 0);
      ctx.stroke();

      ctx.fillStyle = comp.type === 'led' ? '#fef3c7' : '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(-g * 0.42, -g * 0.5);
      ctx.lineTo(g * 0.42, 0);
      ctx.lineTo(-g * 0.42, g * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(g * 0.42, -g * 0.5);
      ctx.lineTo(g * 0.42, g * 0.5);
      ctx.stroke();

      if (comp.type === 'led') {
        const ledColor =
          comp.properties.color === 'blue'
            ? '#2563eb'
            : comp.properties.color === 'green'
            ? '#16a34a'
            : comp.properties.color === 'amber' || comp.properties.color === 'yellow'
            ? '#d97706'
            : '#dc2626';
        ctx.strokeStyle = ledColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-g * 0.05, -g * 0.52);
        ctx.lineTo(g * 0.32, -g * 0.92);
        ctx.moveTo(g * 0.25, -g * 0.42);
        ctx.lineTo(g * 0.62, -g * 0.82);
        ctx.stroke();
      }
      break;
    }

    case 'rgb_led': {
      ctx.fillStyle = '#f8fafc';
      drawRoundedRect(ctx, -g * 1.15, -g * 1.35, g * 2.3, g * 2.7, 6);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-g * 2, -g * 1);
      ctx.lineTo(-g * 1.15, -g * 1);
      ctx.moveTo(-g * 2, 0);
      ctx.lineTo(-g * 1.15, 0);
      ctx.moveTo(-g * 2, g * 1);
      ctx.lineTo(-g * 1.15, g * 1);
      ctx.moveTo(g * 1.15, 0);
      ctx.lineTo(g * 2, 0);
      ctx.stroke();

      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#dc2626';
      ctx.fillText('R', -g * 0.9, -g * 0.92);
      ctx.fillStyle = '#16a34a';
      ctx.fillText('G', -g * 0.9, g * 0.08);
      ctx.fillStyle = '#2563eb';
      ctx.fillText('B', -g * 0.9, g * 1.08);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#0f172a';
      ctx.fillText('K', g * 0.92, g * 0.08);
      break;
    }

    case 'switch':
    case 'pushbutton': {
      const closed = Boolean(comp.properties.closed);
      ctx.beginPath();
      ctx.moveTo(-g * 1, 0);
      ctx.lineTo(-g * 0.48, 0);
      ctx.moveTo(g * 0.48, 0);
      ctx.lineTo(g * 1, 0);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-g * 0.48, 0, 4, 0, Math.PI * 2);
      ctx.arc(g * 0.48, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = closed ? '#16a34a' : accent;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-g * 0.45, 0);
      ctx.lineTo(g * 0.45, closed ? 0 : -g * 0.48);
      ctx.stroke();

      if (comp.type === 'pushbutton') {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(0, -g * 0.25);
        ctx.lineTo(0, -g * 0.72);
        ctx.moveTo(-g * 0.35, -g * 0.72);
        ctx.lineTo(g * 0.35, -g * 0.72);
        ctx.stroke();
      }
      break;
    }

    case 'ldr': {
      ctx.beginPath();
      ctx.moveTo(-g * 1, 0);
      ctx.lineTo(-g * 0.55, 0);
      ctx.moveTo(g * 0.55, 0);
      ctx.lineTo(g * 1, 0);
      ctx.stroke();

      ctx.fillStyle = '#fef9c3';
      ctx.strokeStyle = stroke;
      ctx.beginPath();
      ctx.arc(0, 0, g * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tiny zigzag
      ctx.beginPath();
      ctx.moveTo(-g * 0.45, 0);
      ctx.lineTo(-g * 0.25, -g * 0.22);
      ctx.lineTo(0, g * 0.22);
      ctx.lineTo(g * 0.25, -g * 0.22);
      ctx.lineTo(g * 0.45, 0);
      ctx.stroke();

      // Incoming light arrows
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-g * 0.65, -g * 0.95);
      ctx.lineTo(-g * 0.28, -g * 0.52);
      ctx.moveTo(-g * 0.22, -g * 1.05);
      ctx.lineTo(g * 0.14, -g * 0.6);
      ctx.stroke();
      break;
    }

    case 'relay': {
      // Body rectangle covering pins: coil1(-2,-1), coil2(-2,1), com(0,0), nc(2,-1), no(2,1)
      ctx.fillStyle = '#f8fafc';
      drawRoundedRect(ctx, -g * 1.55, -g * 1.4, g * 3.1, g * 2.8, 6);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-g * 2, -g * 1);
      ctx.lineTo(-g * 1.55, -g * 1);
      ctx.moveTo(-g * 2, g * 1);
      ctx.lineTo(-g * 1.55, g * 1);
      ctx.moveTo(g * 1.55, -g * 1);
      ctx.lineTo(g * 2, -g * 1);
      ctx.moveTo(g * 1.55, g * 1);
      ctx.lineTo(g * 2, g * 1);
      ctx.stroke();

      // Coil inside left side
      ctx.strokeStyle = accent;
      ctx.strokeRect(-g * 1.32, -g * 0.72, g * 0.75, g * 1.44);
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.fillText('COIL', -g * 0.95, 3);

      // Dashed magnetic link
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(-g * 0.55, 0);
      ctx.lineTo(g * 0.35, 0);
      ctx.stroke();
      ctx.restore();

      // Switch arm on right side
      ctx.strokeStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(g * 0.35, 0);
      ctx.lineTo(g * 1.35, comp.properties.relayEnergized ? g * 0.8 : -g * 0.8);
      ctx.stroke();
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#0f172a';
      ctx.fillText('NC', g * 1.25, -g * 0.95);
      ctx.fillText('NO', g * 1.25, g * 1.15);
      ctx.fillText('COM', 0, g * 0.52);
      break;
    }

    case 'transistor_npn': {
      // b(-1,0), c(1,-1), e(1,1)
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0.15 * g, 0, g * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Base lead & bar
      ctx.beginPath();
      ctx.moveTo(-g * 1, 0);
      ctx.lineTo(-g * 0.15, 0);
      ctx.moveTo(-g * 0.15, -g * 0.48);
      ctx.lineTo(-g * 0.15, g * 0.48);
      // Collector
      ctx.moveTo(-g * 0.15, -g * 0.22);
      ctx.lineTo(g * 0.65, -g * 0.72);
      ctx.lineTo(g * 1, -g * 1);
      // Emitter
      ctx.moveTo(-g * 0.15, g * 0.22);
      ctx.lineTo(g * 0.65, g * 0.72);
      ctx.lineTo(g * 1, g * 1);
      ctx.stroke();

      // Emitter outward arrow
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(g * 0.62, g * 0.7);
      ctx.lineTo(g * 0.26, g * 0.68);
      ctx.lineTo(g * 0.44, g * 0.4);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'buzzer': {
      ctx.beginPath();
      ctx.moveTo(-g * 1, 0);
      ctx.lineTo(-g * 0.52, 0);
      ctx.moveTo(g * 0.52, 0);
      ctx.lineTo(g * 1, 0);
      ctx.stroke();
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.arc(0, 0, g * 0.54, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = 'bold 10px monospace';
      ctx.fillStyle = stroke;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BZ', 0, 1);
      ctx.textBaseline = 'alphabetic';
      break;
    }

    case 'gate_and':
    case 'gate_or':
    case 'gate_xor': {
      ctx.fillStyle = '#eff6ff';
      ctx.beginPath();
      ctx.moveTo(-g * 2, -g * 1);
      ctx.lineTo(-g * 1.15, -g * 1);
      ctx.moveTo(-g * 2, g * 1);
      ctx.lineTo(-g * 1.15, g * 1);
      ctx.moveTo(g * 1.15, 0);
      ctx.lineTo(g * 2, 0);
      ctx.stroke();

      ctx.strokeStyle = stroke;
      ctx.fillStyle = '#eff6ff';
      ctx.beginPath();
      if (comp.type === 'gate_and') {
        ctx.moveTo(-g * 1.15, -g * 1.25);
        ctx.lineTo(0, -g * 1.25);
        ctx.arc(0, 0, g * 1.25, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(-g * 1.15, g * 1.25);
        ctx.closePath();
      } else {
        ctx.moveTo(-g * 1.15, -g * 1.25);
        ctx.quadraticCurveTo(g * 0.4, -g * 1.2, g * 1.15, 0);
        ctx.quadraticCurveTo(g * 0.4, g * 1.2, -g * 1.15, g * 1.25);
        ctx.quadraticCurveTo(-g * 0.65, 0, -g * 1.15, -g * 1.25);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();

      if (comp.type === 'gate_xor') {
        ctx.beginPath();
        ctx.moveTo(-g * 1.38, -g * 1.2);
        ctx.quadraticCurveTo(-g * 0.88, 0, -g * 1.38, g * 1.2);
        ctx.stroke();
      }

      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(comp.type === 'gate_and' ? 'AND' : comp.type === 'gate_or' ? 'OR' : 'XOR', -0.05 * g, 1);
      ctx.textBaseline = 'alphabetic';
      break;
    }

    case 'gate_not': {
      ctx.beginPath();
      ctx.moveTo(-g * 2, 0);
      ctx.lineTo(-g * 0.85, 0);
      ctx.moveTo(g * 0.9, 0);
      ctx.lineTo(g * 2, 0);
      ctx.stroke();
      ctx.fillStyle = '#eff6ff';
      ctx.beginPath();
      ctx.moveTo(-g * 0.85, -g * 0.82);
      ctx.lineTo(g * 0.55, 0);
      ctx.lineTo(-g * 0.85, g * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(g * 0.72, 0, g * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'timer_555': {
      ctx.fillStyle = '#f1f5f9';
      drawRoundedRect(ctx, -g * 1.55, -g * 3.45, g * 3.1, g * 6.9, 8);
      ctx.fill();
      ctx.stroke();

      // Stubs
      const leftY = [-3, -1, 1, 3];
      const leftLabels = ['GND', 'TRG', 'OUT', 'RST'];
      const rightLabels = ['VCC', 'DIS', 'THR', 'CV'];
      ctx.font = 'bold 9.5px monospace';
      ctx.textBaseline = 'middle';
      leftY.forEach((yo, i) => {
        ctx.beginPath();
        ctx.moveTo(-g * 2, yo * g);
        ctx.lineTo(-g * 1.55, yo * g);
        ctx.moveTo(g * 1.55, yo * g);
        ctx.lineTo(g * 2, yo * g);
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'left';
        ctx.fillText(leftLabels[i], -g * 1.38, yo * g);
        ctx.textAlign = 'right';
        ctx.fillText(rightLabels[i], g * 1.38, yo * g);
      });

      ctx.font = 'bold 14px monospace';
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.fillText('NE555', 0, 0);
      ctx.textBaseline = 'alphabetic';
      break;
    }

    case 'dc_motor': {
      ctx.beginPath();
      ctx.moveTo(-g * 2, 0);
      ctx.lineTo(-g * 0.78, 0);
      ctx.moveTo(g * 0.78, 0);
      ctx.lineTo(g * 2, 0);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, 0, g * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = 'bold 18px monospace';
      ctx.fillStyle = stroke;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('M', 0, 1);
      ctx.textBaseline = 'alphabetic';
      break;
    }

    case 'fuse': {
      ctx.beginPath();
      ctx.moveTo(-g * 2, 0);
      ctx.lineTo(-g * 0.85, 0);
      ctx.moveTo(g * 0.85, 0);
      ctx.lineTo(g * 2, 0);
      ctx.stroke();
      ctx.fillStyle = '#fefce8';
      ctx.fillRect(-g * 0.85, -g * 0.34, g * 1.7, g * 0.68);
      ctx.strokeRect(-g * 0.85, -g * 0.34, g * 1.7, g * 0.68);
      ctx.beginPath();
      ctx.moveTo(-g * 0.85, 0);
      ctx.quadraticCurveTo(-g * 0.35, -g * 0.25, 0, 0);
      ctx.quadraticCurveTo(g * 0.35, g * 0.25, g * 0.85, 0);
      ctx.stroke();
      break;
    }

    case 'ground': {
      ctx.beginPath();
      ctx.moveTo(0, -g * 0.35);
      ctx.lineTo(0, g * 0.05);
      ctx.moveTo(-g * 0.58, g * 0.05);
      ctx.lineTo(g * 0.58, g * 0.05);
      ctx.moveTo(-g * 0.38, g * 0.28);
      ctx.lineTo(g * 0.38, g * 0.28);
      ctx.moveTo(-g * 0.16, g * 0.51);
      ctx.lineTo(g * 0.16, g * 0.51);
      ctx.stroke();
      break;
    }
  }
}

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

    // 1. Orthogonal-ish crisp wires with current labels
    for (const wire of wires) {
      const from = pinMap.get(wire.fromPinId);
      const to = pinMap.get(wire.toPinId);
      if (!from || !to) continue;
      const x1 = from.x * GRID_PX;
      const y1 = from.y * GRID_PX;
      const x2 = to.x * GRID_PX;
      const y2 = to.y * GRID_PX;

      const wireColor =
        wire.isOverheating
          ? '#dc2626'
          : wire.color && wire.color.toLowerCase() !== '#e2e8f0' && wire.color.toLowerCase() !== '#f8fafc'
          ? wire.color
          : '#334155';

      ctx.save();
      ctx.strokeStyle = wireColor;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      if (Math.abs(x1 - x2) > 6 && Math.abs(y1 - y2) > 6) {
        const midX = (x1 + x2) / 2;
        ctx.lineTo(midX, y1);
        ctx.lineTo(midX, y2);
      }
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Current pill on energized wire
      const absI = Math.abs(wire.current || 0);
      if (absI >= 0.0005) {
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const txt = absI >= 1 ? `${absI.toFixed(2)}A` : `${(absI * 1000).toFixed(1)}mA`;
        ctx.font = 'bold 10px monospace';
        const tw = ctx.measureText(txt).width + 8;
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.strokeStyle = wireColor;
        ctx.lineWidth = 1;
        drawRoundedRect(ctx, mx - tw / 2, my - 9, tw, 15, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, mx, my - 1.5);
        ctx.textBaseline = 'alphabetic';
      }
      ctx.restore();
    }

    // 2. Junction solder dots
    for (const [, p] of pinMap) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(p.x * GRID_PX, p.y * GRID_PX, 3.6, 0, Math.PI * 2);
      ctx.fill();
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
      drawPrintSchematicSymbol(ctx, comp, GRID_PX, isBlown);
      ctx.restore();

      // Upright readable designator + value label
      const des = designators.get(comp.id) || comp.id;
      const val = getComponentShortValue(comp);
      const labelY = comp.type === 'timer_555' ? cy - GRID_PX * 3.8 : cy - GRID_PX * 1.15;
      const labelText = val && comp.type !== 'ground' ? `${des} (${val})` : des;

      ctx.save();
      ctx.font = 'bold 11.5px "Segoe UI", sans-serif';
      const tw = ctx.measureText(labelText).width + 10;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      drawRoundedRect(ctx, cx - tw / 2, labelY - 12, tw, 16, 4);
      ctx.fill();
      ctx.fillStyle = isBlown ? '#dc2626' : '#0c4a6e';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, cx, labelY - 4);
      ctx.textBaseline = 'alphabetic';
      ctx.restore();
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
