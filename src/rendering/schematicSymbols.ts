import { getComponentShortValue } from '../engine/partLabels';
import { CircuitComponent } from '../types/circuit';
import { Point, WireRoute } from './wireRouter';

/** Colors a schematic is drawn in: paper for reports, blueprint for the app */
export interface SchematicInk {
  line: string;
  accent: string;
  fill: string;
  muted: string;
  plus: string;
}

export const PRINT_INK: SchematicInk = { line: '#0f172a', accent: '#0284c7', fill: '#f8fafc', muted: '#475569', plus: '#dc2626' };
export const BLUEPRINT_INK: SchematicInk = { line: '#e0f2fe', accent: '#38bdf8', fill: '#0a2036', muted: '#94a3b8', plus: '#f87171' };

/** How far a symbol reaches above its centre line, in grid units (default 0.8) */
const SYMBOL_REACH: Partial<Record<CircuitComponent['type'], number>> = {
  resistor: 0.45,
  led: 0.95,
  ldr: 1.05,
  potentiometer: 1.4,
  transistor_npn: 0.95,
  relay: 1.45,
  rgb_led: 1.4,
  gate_and: 1.3,
  gate_or: 1.3,
  gate_xor: 1.3,
  gate_not: 0.85,
  timer_555: 3.5,
};

/** Traces a wire; where it crosses one it is not connected to, it hops over it */
export function traceSchematicWire(ctx: CanvasRenderingContext2D, route: WireRoute, g: number): void {
  const { points, crossings } = route;
  const hop = g * 0.2;
  ctx.beginPath();
  ctx.moveTo(points[0].x * g, points[0].y * g);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = Math.sign(b.x - a.x);
    const dy = Math.sign(b.y - a.y);
    const from = (p: Point) => (p.x - a.x) * dx + (p.y - a.y) * dy;
    const length = from(b);
    crossings
      .filter((c) => c.horizontal === (dx !== 0) && (dx !== 0 ? c.y === a.y : c.x === a.x) && from(c) > 0 && from(c) < length)
      .sort((p, q) => from(p) - from(q))
      .forEach((c) => {
        const angle = Math.atan2(-dy, -dx);
        // Hops always bulge up or to the right
        ctx.lineTo(c.x * g - dx * hop, c.y * g - dy * hop);
        ctx.arc(c.x * g, c.y * g, hop, angle, angle + Math.PI, dx < 0 || dy > 0 ? true : false);
      });
    ctx.lineTo(b.x * g, b.y * g);
  }
}

export function drawRoundedRect(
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

/** Symbol of a part around its centre; pins land on the board grid */
export function drawSchematicSymbol(
  ctx: CanvasRenderingContext2D,
  comp: CircuitComponent,
  gridSize: number,
  isBlown: boolean,
  ink: SchematicInk
) {
  // Drawn at one size, so line widths and lettering keep their proportions
  const g = 34;
  ctx.save();
  ctx.scale(gridSize / g, gridSize / g);
  const stroke = isBlown ? ink.plus : ink.line;
  const accent = isBlown ? ink.plus : ink.accent;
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
      ctx.fillStyle = ink.muted;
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

      ctx.fillStyle = ink.fill;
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

      ctx.fillStyle = ink.fill;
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
      ctx.fillStyle = ink.fill;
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
      ctx.fillStyle = ink.line;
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

      ctx.fillStyle = ink.fill;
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

      ctx.fillStyle = ink.fill;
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
      ctx.fillStyle = ink.fill;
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
      ctx.strokeStyle = ink.muted;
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
      ctx.fillStyle = ink.line;
      ctx.fillText('NC', g * 1.25, -g * 0.95);
      ctx.fillText('NO', g * 1.25, g * 1.15);
      ctx.fillText('COM', 0, g * 0.52);
      break;
    }

    case 'transistor_npn': {
      // b(-1,0), c(1,-1), e(1,1)
      ctx.fillStyle = ink.fill;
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
      ctx.fillStyle = ink.fill;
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
      ctx.fillStyle = ink.fill;
      ctx.beginPath();
      ctx.moveTo(-g * 2, -g * 1);
      ctx.lineTo(-g * 1.15, -g * 1);
      ctx.moveTo(-g * 2, g * 1);
      ctx.lineTo(-g * 1.15, g * 1);
      ctx.moveTo(g * 1.15, 0);
      ctx.lineTo(g * 2, 0);
      ctx.stroke();

      ctx.strokeStyle = stroke;
      ctx.fillStyle = ink.fill;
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
      ctx.fillStyle = ink.fill;
      ctx.beginPath();
      ctx.moveTo(-g * 0.85, -g * 0.82);
      ctx.lineTo(g * 0.55, 0);
      ctx.lineTo(-g * 0.85, g * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink.fill;
      ctx.beginPath();
      ctx.arc(g * 0.72, 0, g * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'timer_555': {
      ctx.fillStyle = ink.fill;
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
        ctx.fillStyle = ink.line;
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
      ctx.fillStyle = ink.fill;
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
      ctx.fillStyle = ink.fill;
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
  ctx.restore();
}

/** Upright name and value beside a symbol; a halo keeps it readable over lines */
export function drawSchematicLabel(
  ctx: CanvasRenderingContext2D,
  comp: CircuitComponent,
  designator: string,
  gridSize: number,
  color: string,
  paper: string
): void {
  if (comp.type === 'ground') return;
  const g = 34;
  const reach = SYMBOL_REACH[comp.type] ?? 0.8;
  const upright = Math.round(comp.rotation / 90) % 2 === 0;
  const value = getComponentShortValue(comp);
  ctx.save();
  ctx.translate(comp.x * gridSize, comp.y * gridSize);
  ctx.scale(gridSize / g, gridSize / g);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = paper;
  ctx.fillStyle = color;
  ctx.font = 'bold 11.5px "Segoe UI", system-ui, sans-serif';
  const print = (text: string, x: number, y: number) => {
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
  };
  if (upright) {
    ctx.textAlign = 'center';
    print(value ? `${designator}  ${value}` : designator, 0, -reach * g - 7);
  } else {
    // Turned a quarter: its height is now its width
    ctx.textAlign = 'left';
    const x = reach * g + 8;
    print(designator, x, value ? -3 : 4);
    if (value) print(value, x, 11);
  }
  ctx.restore();
}

/** Roughly the middle of the label above, in board pixels */
export function schematicLabelCenter(comp: CircuitComponent, gridSize: number): Point {
  const reach = SYMBOL_REACH[comp.type] ?? 0.8;
  const upright = Math.round(comp.rotation / 90) % 2 === 0;
  return upright
    ? { x: comp.x * gridSize, y: (comp.y - reach - 0.35) * gridSize }
    : { x: (comp.x + reach + 1) * gridSize, y: comp.y * gridSize };
}
