import { CircuitComponent, CircuitWire, MultimeterState, SimulationResult } from '../types/circuit';

/** Simulated seconds between two solver steps, i.e. the sample period of every instrument */
export const SIM_DT = 0.001;

/** Fixed-size history of one measured signal, one sample per solver step */
export class SampleBuffer {
  private readonly data: Float64Array;
  private head = 0;
  private count = 0;
  /** What the samples were measured from; a different source must not be mixed in */
  source = '';

  constructor(capacity: number) {
    this.data = new Float64Array(capacity);
  }

  push(source: string, value: number): void {
    if (source !== this.source) {
      this.source = source;
      this.head = 0;
      this.count = 0;
    }
    this.data[this.head] = value;
    this.head = (this.head + 1) % this.data.length;
    this.count = Math.min(this.count + 1, this.data.length);
  }

  /** The newest `n` samples (or fewer), oldest first */
  last(n: number): number[] {
    const size = Math.min(n, this.count);
    const out = new Array<number>(size);
    const cap = this.data.length;
    for (let i = 0; i < size; i++) out[i] = this.data[(this.head - size + i + cap) % cap];
    return out;
  }
}

// ----------------------------------------------------------------------------
// Signal analysis
// ----------------------------------------------------------------------------

/** Fractional sample positions where the signal crosses `level`; `hysteresis` rejects ripple */
export function findCrossings(
  samples: number[],
  level: number,
  edge: 'rise' | 'fall' = 'rise',
  hysteresis = 0
): number[] {
  const sign = edge === 'rise' ? 1 : -1;
  const found: number[] = [];
  let armed = false;
  for (let i = 0; i < samples.length; i++) {
    const now = (samples[i] - level) * sign;
    if (i > 0 && armed && now >= 0) {
      const before = (samples[i - 1] - level) * sign;
      found.push(i - 1 + (before < 0 ? -before / (now - before) : 0));
      armed = false;
    }
    if (now < 0 && now <= -hysteresis) armed = true;
  }
  return found;
}

export interface SignalStats {
  mean: number;
  rms: number;
  acRms: number;
  vpp: number;
  freq: number | null;
}

/** Averages run over whole cycles when the signal repeats, so readings don't wobble */
export function analyzeSignal(samples: number[], dt = SIM_DT): SignalStats {
  if (samples.length === 0) return { mean: 0, rms: 0, acRms: 0, vpp: 0, freq: null };
  let min = Infinity;
  let max = -Infinity;
  for (const v of samples) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const vpp = max - min;

  let freq: number | null = null;
  let from = 0;
  let to = samples.length;
  if (vpp > 0.02) {
    const crossings = findCrossings(samples, (max + min) / 2, 'rise', vpp * 0.1);
    if (crossings.length >= 2) {
      const first = crossings[0];
      const last = crossings[crossings.length - 1];
      freq = (crossings.length - 1) / ((last - first) * dt);
      from = Math.ceil(first);
      to = Math.ceil(last);
    }
  }

  let sum = 0;
  let sumSq = 0;
  for (let i = from; i < to; i++) {
    sum += samples[i];
    sumSq += samples[i] * samples[i];
  }
  const n = to - from;
  const mean = sum / n;
  return { mean, rms: Math.sqrt(sumSq / n), acRms: Math.sqrt(Math.max(0, sumSq / n - mean * mean)), vpp, freq };
}

/** Amplitude (V) per frequency band from 0 Hz to half the sample rate, DC removed */
export function spectrum(samples: number[], bands: number): number[] {
  const n = samples.length;
  const out = new Array<number>(bands).fill(0);
  if (n < bands * 2) return out;
  const mean = samples.reduce((a, b) => a + b, 0) / n;
  const bins = Math.floor(n / 2);
  for (let k = 1; k <= bins; k++) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const angle = (2 * Math.PI * k * i) / n;
      re += (samples[i] - mean) * Math.cos(angle);
      im -= (samples[i] - mean) * Math.sin(angle);
    }
    const band = Math.min(bands - 1, Math.floor((k * bands) / bins));
    out[band] = Math.max(out[band], (2 * Math.hypot(re, im)) / n);
  }
  return out;
}

export interface TriggerSettings {
  mode: 'auto' | 'normal';
  edge: 'rise' | 'fall';
  level: number | null; // null = midpoint of the signal
}

export interface ScopeFrame {
  start: number; // fractional sample index of the left screen edge (may be negative)
  triggered: boolean;
  level: number;
}

/**
 * Chooses which part of the history to show: the newest trigger edge sits at mid-screen.
 * Without an edge, auto mode free-runs and normal mode returns null (keep the old picture).
 */
export function findScopeFrame(samples: number[], width: number, trigger: TriggerSettings): ScopeFrame | null {
  let min = Infinity;
  let max = -Infinity;
  for (const v of samples) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const vpp = samples.length ? max - min : 0;
  const level = trigger.level ?? (samples.length ? (max + min) / 2 : 0);
  if (vpp > 0.02) {
    const crossings = findCrossings(samples, level, trigger.edge, Math.min(vpp * 0.05, 0.2));
    for (let i = crossings.length - 1; i >= 0; i--) {
      if (crossings[i] + width / 2 <= samples.length - 1) {
        return { start: crossings[i] - width / 2, triggered: true, level };
      }
    }
  }
  return trigger.mode === 'auto' ? { start: samples.length - 1 - width, triggered: false, level } : null;
}

/** Interpolated samples for the screen; null where there is no history yet */
export function sliceFrame(samples: number[], start: number, width: number): (number | null)[] {
  const out: (number | null)[] = [];
  for (let i = 0; i <= width; i++) {
    const pos = start + i;
    const base = Math.floor(pos);
    const a = samples[base];
    if (a === undefined) out.push(null);
    else out.push(a + ((samples[base + 1] ?? a) - a) * (pos - base));
  }
  return out;
}

// ----------------------------------------------------------------------------
// Multimeter
// ----------------------------------------------------------------------------

const CONTACT_R = 0.001;
const MAX_OHMS = 40e6;
export const CONTINUITY_OHMS = 30;

/** Ohmic paths inside a part, with the same values the solver uses */
function resistivePaths(comp: CircuitComponent): [string, string, number][] {
  const p = comp.properties;
  switch (comp.type) {
    case 'resistor':
      return [['p1', 'p2', Math.max(0.1, p.resistance ?? 330)]];
    case 'potentiometer': {
      const total = Math.max(10, p.resistance ?? 10000);
      const slider = Math.min(0.999, Math.max(0.001, p.sliderValue ?? 0.5));
      return [
        ['a', 'w', Math.max(0.1, total * slider)],
        ['w', 'b', Math.max(0.1, total * (1 - slider))],
      ];
    }
    case 'ldr':
      return [['p1', 'p2', 100 * Math.pow(10000, 1 - Math.min(1, Math.max(0, p.sliderValue ?? 0.5)))]];
    case 'switch':
    case 'pushbutton':
      return p.closed ? [['p1', 'p2', CONTACT_R]] : [];
    case 'relay':
      return [
        ['coil1', 'coil2', 100],
        ['com', p.relayEnergized ? 'no' : 'nc', CONTACT_R],
      ];
    case 'buzzer':
      return [['pos', 'neg', 150]];
    case 'dc_motor':
      return [['pos', 'neg', Math.max(1, p.resistance ?? 12)]];
    case 'fuse':
      return [['p1', 'p2', Math.max(0.01, p.resistance ?? 0.05)]];
    default:
      return [];
  }
}

/**
 * Resistance between two pins with every supply disconnected, like testing an unpowered board.
 * Diodes, transistors, ICs and capacitors read as open; an inductor is a plain wire at DC.
 * Returns Infinity when no path exists.
 */
export function measureResistance(
  components: CircuitComponent[],
  wires: CircuitWire[],
  blown: ReadonlySet<string>,
  pinA: string,
  pinB: string
): number {
  if (pinA === pinB) return 0;
  const edges: { a: string; b: string; g: number }[] = wires.map((w) => ({ a: w.fromPinId, b: w.toPinId, g: Infinity }));
  for (const comp of components) {
    if (blown.has(comp.id)) continue;
    for (const [a, b, r] of resistivePaths(comp)) edges.push({ a: `${comp.id}:${a}`, b: `${comp.id}:${b}`, g: 1 / r });
    if (comp.type === 'inductor') edges.push({ a: `${comp.id}:p1`, b: `${comp.id}:p2`, g: Infinity });
  }

  // Merge pins joined by plain wire
  const parent = new Map<string, string>();
  const root = (pin: string): string => {
    let r = pin;
    while (parent.has(r)) r = parent.get(r)!;
    return r;
  };
  for (const e of edges) {
    if (e.g !== Infinity) continue;
    const a = root(e.a);
    const b = root(e.b);
    if (a !== b) parent.set(a, b);
  }
  const start = root(pinA);
  const end = root(pinB);
  if (start === end) return 0;

  const links = edges
    .filter((e) => e.g !== Infinity)
    .map((e) => ({ a: root(e.a), b: root(e.b), g: e.g }))
    .filter((e) => e.a !== e.b);

  // Only nodes reachable from the red probe carry test current
  const index = new Map<string, number>([[start, 0]]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const l of links) {
      if (index.has(l.a) === index.has(l.b)) continue;
      index.set(index.has(l.a) ? l.b : l.a, index.size);
      grew = true;
    }
  }
  if (!index.has(end)) return Infinity;

  // Conductance matrix, then eliminate every node except the two probes
  const n = index.size;
  const g = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (const l of links) {
    const a = index.get(l.a);
    const b = index.get(l.b);
    if (a === undefined || b === undefined) continue;
    g[a][b] += l.g;
    g[b][a] += l.g;
  }
  const endIdx = index.get(end)!;
  const alive = new Set(index.values());
  for (const k of index.values()) {
    if (k === 0 || k === endIdx) continue;
    alive.delete(k);
    let total = 0;
    for (const i of alive) total += g[k][i];
    if (total === 0) continue;
    for (const i of alive) {
      for (const j of alive) if (i !== j) g[i][j] += (g[i][k] * g[k][j]) / total;
    }
  }
  return 1 / g[0][endIdx];
}

/**
 * Current through the part whose two ends the probes touch, positive from red to black.
 * Null when no single measurable part sits between the probes.
 */
export function measureCurrent(
  components: CircuitComponent[],
  sim: SimulationResult,
  red: string,
  black: string
): number | null {
  const nodeRed = sim.pinToNode.get(red);
  const nodeBlack = sim.pinToNode.get(black);
  if (nodeRed === undefined || nodeBlack === undefined || nodeRed === nodeBlack) return null;

  let best: number | null = null;
  let bestScore = -1;
  const consider = (comp: CircuitComponent, a: string, b: string, currentAtoB: number) => {
    const pinA = `${comp.id}:${a}`;
    const pinB = `${comp.id}:${b}`;
    const nodeA = sim.pinToNode.get(pinA);
    const nodeB = sim.pinToNode.get(pinB);
    const forward = nodeA === nodeRed && nodeB === nodeBlack;
    if (!forward && !(nodeA === nodeBlack && nodeB === nodeRed)) return;
    // Among parallel parts, prefer the one the probes are physically on
    const score = [pinA, pinB].filter((p) => p === red || p === black).length;
    if (score <= bestScore) return;
    bestScore = score;
    best = sim.blownComponents.has(comp.id) ? 0 : forward ? currentAtoB : -currentAtoB;
  };

  for (const comp of components) {
    const branch = sim.branchCurrents.get(comp.id) ?? 0;
    const drop = (a: string, b: string) =>
      (sim.pinVoltages.get(`${comp.id}:${a}`) ?? 0) - (sim.pinVoltages.get(`${comp.id}:${b}`) ?? 0);

    for (const [a, b, r] of resistivePaths(comp)) consider(comp, a, b, drop(a, b) / r);
    if ((comp.type === 'switch' || comp.type === 'pushbutton') && !comp.properties.closed) consider(comp, 'p1', 'p2', 0);
    if (comp.type === 'led' || comp.type === 'diode') consider(comp, 'anode', 'cathode', branch);
    if (comp.type === 'capacitor') consider(comp, 'pos', 'neg', branch);
    if (comp.type === 'inductor') consider(comp, 'p1', 'p2', branch);
    if (comp.type === 'rgb_led') {
      for (const ch of ['r', 'g', 'b']) consider(comp, ch, 'cathode', sim.branchCurrents.get(`${comp.id}:${ch}`) ?? 0);
    }
    if (comp.type === 'battery' || comp.type === 'ac_source') {
      consider(comp, 'pos', 'neg', Math.sign(drop('pos', 'neg')) * branch);
    }
  }
  return best;
}

type MeterMode = MultimeterState['mode'];

/** Identifies what the meter is measuring, so its history restarts when that changes */
export const meterSource = (mode: MeterMode, red: string, black: string) =>
  `${mode === 'current_ma' ? 'I' : 'V'}|${red}|${black}`;

/** One live sample for the meter; NaN when there is nothing to measure */
export function meterSample(
  mode: MeterMode,
  components: CircuitComponent[],
  sim: SimulationResult,
  red: string,
  black: string
): number {
  if (mode === 'current_ma') return measureCurrent(components, sim, red, black) ?? NaN;
  return (sim.pinVoltages.get(red) ?? NaN) - (sim.pinVoltages.get(black) ?? NaN);
}

export interface MeterReading {
  text: string;
  unit: string;
  hint?: string;
  beep: boolean;
}

const fixed = (value: number, digits: number) => {
  const text = value.toFixed(digits);
  return Number(text) === 0 ? (0).toFixed(digits) : text; // no "-0.000"
};

function formatOhms(ohms: number): { text: string; unit: string } {
  if (ohms > MAX_OHMS) return { text: 'O.L', unit: 'Ω' };
  if (ohms >= 999500) return { text: fixed(ohms / 1e6, 2), unit: 'MΩ' };
  if (ohms >= 999.5) return { text: fixed(ohms / 1e3, 2), unit: 'kΩ' };
  return { text: fixed(ohms, 1), unit: 'Ω' };
}

export function readMeter(
  mode: MeterMode,
  red: string | null,
  black: string | null,
  components: CircuitComponent[],
  wires: CircuitWire[],
  sim: SimulationResult,
  history: SampleBuffer
): MeterReading {
  const known = (pin: string | null): pin is string => pin !== null && sim.pinToNode.has(pin);

  if (mode === 'resistance' || mode === 'continuity') {
    if (!known(red) || !known(black)) return { text: 'O.L', unit: 'Ω', beep: false };
    const ohms = measureResistance(components, wires, sim.blownComponents, red, black);
    return { ...formatOhms(ohms), hint: 'SUPPLY OFF', beep: mode === 'continuity' && ohms < CONTINUITY_OHMS };
  }

  const unit = mode === 'current_ma' ? 'mA' : 'V';
  if (!known(red) || !known(black)) return { text: mode === 'current_ma' ? '0.00' : '0.000', unit, beep: false };

  let samples = history.source === meterSource(mode, red, black) ? history.last(200) : [];
  if (samples.length === 0) samples = [meterSample(mode, components, sim, red, black)];
  if (Number.isNaN(samples[samples.length - 1])) {
    return { text: '----', unit, hint: 'PROBE BOTH ENDS OF 1 PART', beep: false };
  }
  const stats = analyzeSignal(samples.filter((v) => !Number.isNaN(v)));

  if (mode === 'current_ma') {
    const ma = stats.mean * 1000;
    return Math.abs(ma) < 1 && Math.abs(ma) >= 0.00005
      ? { text: fixed(ma * 1000, 1), unit: 'µA', beep: false }
      : { text: fixed(ma, 2), unit, beep: false };
  }
  return { text: fixed(mode === 'voltage_ac' ? stats.acRms : stats.mean, 3), unit, beep: false };
}
