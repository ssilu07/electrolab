import { getComponentPins } from '../engine/ComponentRegistry';
import { CircuitComponent, CircuitWire, ComponentType } from '../types/circuit';

// ============================================================================
// Lays every wire around the parts in tidy lanes instead of straight across them.
// All coordinates are grid units; wires run on half-unit lanes, pins sit on whole units.
// ============================================================================

export interface Point {
  x: number;
  y: number;
}

/** Where a wire passes over an earlier one it is not connected to */
export interface WireCrossing extends Point {
  /** This wire runs left-right here (the other one up-down) */
  horizontal: boolean;
}

export interface WireRoute {
  /** Corners from the first pin to the second one */
  points: Point[];
  crossings: WireCrossing[];
  /** Middle of the longest straight run no other wire shares; null when there is no room for a label */
  label: (Point & { horizontal: boolean }) | null;
}

export interface WireLayout {
  routes: Map<string, WireRoute>;
  /** Spots where three or more branches of one net meet away from a pin */
  junctions: Point[];
}

/** 'cables' keeps separate cables side by side, 'schematic' lets connected lines merge */
export type RouteStyle = 'cables' | 'schematic';

type Box = readonly [minX: number, minY: number, maxX: number, maxY: number];

/** Space a part takes up on the board at rotation 0 and 90, as drawn (tall parts lean upwards) */
const FOOTPRINTS: Record<ComponentType, readonly [Box, Box]> = {
  battery: [[-2, -1.45, 2, 0.7], [-0.75, -2.7, 0.75, 2]],
  ac_source: [[-2, -1.6, 2, 1.2], [-1.3, -2.4, 1.3, 2]],
  resistor: [[-2, -0.6, 2, 0.4], [-0.4, -2.2, 0.4, 2]],
  capacitor: [[-1, -1.3, 1, 0.45], [-0.55, -1.3, 0.55, 1]],
  inductor: [[-2, -1.2, 2, 0.9], [-1, -2.1, 1, 2]],
  led: [[-1, -0.95, 1, 0.4], [-0.5, -1.1, 0.5, 1]],
  diode: [[-1, -0.4, 1, 0.4], [-0.4, -1.15, 0.4, 1]],
  switch: [[-1, -0.9, 1, 0.4], [-0.45, -1.2, 0.45, 1]],
  pushbutton: [[-1, -0.8, 1, 0.55], [-0.6, -1.1, 0.6, 1]],
  relay: [[-2.5, -1.95, 2.5, 1.75], [-1.75, -2.55, 1.75, 2.5]],
  potentiometer: [[-2, -1.45, 2, 1], [-1.2, -2.1, 1.2, 2]],
  ldr: [[-1, -0.95, 1, 0.6], [-0.75, -1.1, 0.75, 1]],
  transistor_npn: [[-1, -1.1, 1, 1], [-1, -1.1, 1, 1]],
  buzzer: [[-1, -1.25, 1, 0.9], [-0.9, -1.25, 0.9, 1]],
  gate_and: [[-2, -2.1, 2, 1.6], [-1.75, -2.3, 1.75, 2]],
  gate_or: [[-2, -2.1, 2, 1.6], [-1.75, -2.3, 1.75, 2]],
  gate_xor: [[-2, -2.1, 2, 1.6], [-1.75, -2.3, 1.75, 2]],
  gate_not: [[-2, -1.1, 2, 0.65], [-0.75, -2.3, 0.75, 2]],
  timer_555: [[-2, -4.1, 2, 3.6], [-3.75, -2.3, 3.75, 2]],
  dc_motor: [[-2, -1.75, 2, 0.95], [-1.15, -2.15, 1.15, 2]],
  rgb_led: [[-2, -1.1, 2, 1], [-1, -2.1, 1, 2]],
  fuse: [[-2, -0.5, 2, 0.4], [-0.4, -2.2, 0.4, 2]],
  ground: [[-0.5, -1.6, 0.5, 0], [-0.1, -0.6, 1.45, 0.5]],
};

export function getComponentFootprint(comp: CircuitComponent): Box {
  const quarter = ((Math.round(comp.rotation / 90) % 4) + 4) % 4;
  let box: Box = FOOTPRINTS[comp.type][quarter % 2];
  if (comp.type === 'ground' && quarter >= 2) {
    box = quarter === 2 ? [-0.5, -0.1, 0.5, 1.45] : [-1.45, -0.6, 0.1, 0.5];
  }
  return [comp.x + box[0], comp.y + box[1], comp.x + box[2], comp.y + box[3]];
}

const STEP = 0.5;
const MARGIN = 3;
const FREE = -1;
const SHARED = -2;
// Costs per half-unit step
const TURN = 2.5;
const CROSS = 7;
const OVERLAP = 45;
const IN_PART = 28;
const AT_PART = 1;
const FOREIGN_PIN = 70;

const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

/** Smallest-first queue of (priority, state) pairs */
class Heap {
  private keys: number[] = [];
  private values: number[] = [];

  get size() {
    return this.keys.length;
  }

  push(key: number, value: number) {
    const { keys, values } = this;
    let i = keys.length;
    keys.push(key);
    values.push(value);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (keys[up] <= key) break;
      keys[i] = keys[up];
      values[i] = values[up];
      i = up;
    }
    keys[i] = key;
    values[i] = value;
  }

  pop(): number {
    const { keys, values } = this;
    const top = values[0];
    const key = keys.pop() as number;
    const value = values.pop() as number;
    const n = keys.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let child = i * 2 + 1;
        if (child >= n) break;
        if (child + 1 < n && keys[child + 1] < keys[child]) child++;
        if (keys[child] >= key) break;
        keys[i] = keys[child];
        values[i] = values[child];
        i = child;
      }
      keys[i] = key;
      values[i] = value;
    }
    return top;
  }
}

interface Job {
  wire: CircuitWire;
  net: number;
  from: number;
  to: number;
  length: number;
  path: number[];
}

export function layoutWires(components: CircuitComponent[], wires: CircuitWire[], style: RouteStyle): WireLayout {
  const routes = new Map<string, WireRoute>();
  const pins = new Map(components.flatMap(getComponentPins).map((p) => [p.id, p]));
  const usable = wires.filter((w) => pins.has(w.fromPinId) && pins.has(w.toPinId));
  if (usable.length === 0) return { routes, junctions: [] };

  // Pins joined by wires form one net; its wires may touch each other
  const parent = new Map<string, string>();
  const root = (id: string): string => {
    let r = id;
    while (parent.has(r)) r = parent.get(r) as string;
    return r;
  };
  for (const w of usable) {
    const a = root(w.fromPinId);
    const b = root(w.toPinId);
    if (a !== b) parent.set(a, b);
  }
  const netIds = new Map<string, number>();
  const netOf = (pinId: string) => {
    const r = root(pinId);
    if (!netIds.has(r)) netIds.set(r, netIds.size);
    return netIds.get(r) as number;
  };

  const boxes = components.map(getComponentFootprint);
  const allPins = [...pins.values()];
  const x0 = Math.floor(Math.min(...boxes.map((b) => b[0]), ...allPins.map((p) => p.x))) - MARGIN;
  const y0 = Math.floor(Math.min(...boxes.map((b) => b[1]), ...allPins.map((p) => p.y))) - MARGIN;
  const x1 = Math.ceil(Math.max(...boxes.map((b) => b[2]), ...allPins.map((p) => p.x))) + MARGIN;
  const y1 = Math.ceil(Math.max(...boxes.map((b) => b[3]), ...allPins.map((p) => p.y))) + MARGIN;
  const cols = Math.round((x1 - x0) / STEP) + 1;
  const rows = Math.round((y1 - y0) / STEP) + 1;
  const count = cols * rows;
  const nodeAt = (p: Point) => Math.round((p.y - y0) / STEP) * cols + Math.round((p.x - x0) / STEP);
  const pointAt = (n: number): Point => ({ x: x0 + (n % cols) * STEP, y: y0 + Math.floor(n / cols) * STEP });

  const ground = new Float32Array(count);
  for (const [bx0, by0, bx1, by1] of boxes) {
    for (let r = Math.ceil((by0 - 0.3 - y0) / STEP); r <= Math.floor((by1 + 0.3 - y0) / STEP); r++) {
      for (let c = Math.ceil((bx0 - 0.3 - x0) / STEP); c <= Math.floor((bx1 + 0.3 - x0) / STEP); c++) {
        const x = x0 + c * STEP;
        const y = y0 + r * STEP;
        const inside = x > bx0 + 0.1 && x < bx1 - 0.1 && y > by0 + 0.1 && y < by1 - 0.1;
        const n = r * cols + c;
        ground[n] = Math.max(ground[n], inside ? IN_PART : AT_PART);
      }
    }
  }
  const pinNet = new Int32Array(count).fill(FREE);
  for (const p of allPins) {
    const n = nodeAt(p);
    const net = netOf(p.id);
    pinNet[n] = pinNet[n] === FREE || pinNet[n] === net ? net : SHARED;
  }

  // Short wires first: they have the fewest ways around
  const jobs: Job[] = usable.map((wire) => {
    const a = pins.get(wire.fromPinId) as Point;
    const b = pins.get(wire.toPinId) as Point;
    return {
      wire,
      net: netOf(wire.fromPinId),
      from: nodeAt(a),
      to: nodeAt(b),
      length: Math.abs(a.x - b.x) + Math.abs(a.y - b.y),
      path: [],
    };
  });
  const order = [...jobs].sort((a, b) => a.length - b.length);

  /** Net running left-right / up-down through each node */
  const lanes = [new Int32Array(count), new Int32Array(count)];
  const occupy = (job: Job) => {
    const { path, net } = job;
    for (let i = 0; i < path.length; i++) {
      for (const j of [i - 1, i + 1]) {
        if (j < 0 || j >= path.length) continue;
        const lane = lanes[Math.abs(path[j] - path[i]) === 1 ? 0 : 1];
        lane[path[i]] = lane[path[i]] === FREE || lane[path[i]] === net ? net : SHARED;
      }
    }
  };
  const merge = style === 'schematic';
  const taken = (owner: number, net: number) => owner !== FREE && owner !== net;

  const best = new Float32Array(count * 4);
  const came = new Int32Array(count * 4);
  const search = (job: Job): number[] => {
    const { from, to, net } = job;
    if (from === to) return [from];
    best.fill(Infinity);
    const toC = to % cols;
    const toR = Math.floor(to / cols);
    const minStep = merge ? 0.4 : 1;
    const heap = new Heap();
    const enter = (node: number, dir: number, prevDir: number, cost: number, prev: number) => {
      const c = node % cols;
      const r = Math.floor(node / cols);
      const along = lanes[dir % 2][node];
      const across = lanes[1 - (dir % 2)][node];
      let step = 1;
      if (along === net) step = merge ? 0.4 : 2;
      else if (taken(along, net)) step += OVERLAP;
      if (taken(across, net)) step += CROSS;
      if (node !== to) {
        step += ground[node];
        if (pinNet[node] !== FREE) step += pinNet[node] === net ? 3 : FOREIGN_PIN;
      }
      if (prevDir >= 0 && prevDir !== dir) {
        step += TURN;
        // A corner on top of another wire would read as a connection
        const corner = Math.floor(prev / 4);
        if (taken(lanes[0][corner], net) || taken(lanes[1][corner], net)) step += OVERLAP;
      }
      const total = cost + step;
      const state = node * 4 + dir;
      if (total < best[state]) {
        best[state] = total;
        came[state] = prev;
        heap.push(total + (Math.abs(c - toC) + Math.abs(r - toR)) * minStep, state);
      }
    };
    const expand = (node: number, dir: number, cost: number, prev: number) => {
      const c = node % cols;
      const r = Math.floor(node / cols);
      for (let d = 0; d < 4; d++) {
        if (dir >= 0 && d === (dir + 2) % 4) continue;
        const nc = c + DX[d];
        const nr = r + DY[d];
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        enter(nr * cols + nc, d, dir, cost, prev);
      }
    };
    const closed = new Uint8Array(count * 4);
    expand(from, -1, 0, -1);
    while (heap.size > 0) {
      const state = heap.pop();
      if (closed[state]) continue;
      closed[state] = 1;
      const node = state >> 2;
      if (node === to) {
        const path = [node];
        for (let s = came[state]; s >= 0; s = came[s]) path.push(s >> 2);
        path.push(from);
        return path.reverse();
      }
      expand(node, state & 3, best[state], state);
    }
    return [from, to];
  };

  const clearLanes = () => lanes.forEach((l) => l.fill(FREE));
  clearLanes();
  for (const job of order) {
    job.path = search(job);
    occupy(job);
  }
  // Second round: every wire picks again now that it knows where all the others run
  for (const job of order) {
    clearLanes();
    for (const other of jobs) if (other !== job) occupy(other);
    job.path = search(job);
  }

  // Count users of every step, for labels, crossings and junction dots
  const edgeUsers = new Map<number, number>();
  const edgeKey = (a: number, b: number) => Math.min(a, b) * 2 + (Math.abs(a - b) === 1 ? 0 : 1);
  const branches = new Map<string, Set<number>>();
  for (const { path, net } of jobs) {
    for (let i = 1; i < path.length; i++) {
      const key = edgeKey(path[i - 1], path[i]);
      edgeUsers.set(key, (edgeUsers.get(key) ?? 0) + 1);
      for (const [a, b] of [[path[i - 1], path[i]], [path[i], path[i - 1]]]) {
        const at = `${net}:${a}`;
        if (!branches.has(at)) branches.set(at, new Set());
        branches.get(at)?.add(b);
      }
    }
  }
  const junctions: Point[] = [];
  for (const [at, next] of branches) {
    const node = Number(at.split(':')[1]);
    if (next.size >= 3 && pinNet[node] === FREE) junctions.push(pointAt(node));
  }

  clearLanes();
  for (const job of jobs) {
    const { path, net, wire } = job;
    const crossings: WireCrossing[] = [];
    const points = [pointAt(path[0])];
    let label: WireRoute['label'] = null;
    let labelLength = 3; // room for a label takes more than this many half units
    let runStart = 0;
    for (let i = 1; i < path.length; i++) {
      const step = path[i] - path[i - 1];
      const nextStep = i + 1 < path.length ? path[i + 1] - path[i] : 0;
      const horizontal = Math.abs(step) === 1;
      if (nextStep === step && taken(lanes[horizontal ? 1 : 0][path[i]], net)) {
        crossings.push({ ...pointAt(path[i]), horizontal });
      }
      if (step !== nextStep) points.push(pointAt(path[i]));
      if ((edgeUsers.get(edgeKey(path[i - 1], path[i])) ?? 0) > 1) runStart = i;
      if (i - runStart > labelLength) {
        labelLength = i - runStart;
        const a = pointAt(path[runStart]);
        const b = pointAt(path[i]);
        label = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, horizontal };
      }
      if (step !== nextStep) runStart = i;
    }
    occupy(job);
    routes.set(wire.id, { points, crossings, label });
  }
  return { routes, junctions };
}

const cache = new Map<string, WireLayout>();
const recent = new WeakMap<CircuitWire[], { components: CircuitComponent[]; style: RouteStyle; layout: WireLayout }>();

/** Layout of a circuit; only worked out again when a part or a wire has actually moved */
export function getWireLayout(components: CircuitComponent[], wires: CircuitWire[], style: RouteStyle): WireLayout {
  const last = recent.get(wires);
  if (last && last.components === components && last.style === style) return last.layout;
  const key = `${style}|${components.map((c) => `${c.id},${c.type},${c.x},${c.y},${c.rotation}`).join(';')}|${wires
    .map((w) => `${w.id},${w.fromPinId},${w.toPinId}`)
    .join(';')}`;
  let layout = cache.get(key);
  if (!layout) {
    layout = layoutWires(components, wires, style);
    cache.set(key, layout);
    if (cache.size > 60) cache.delete(cache.keys().next().value as string);
  }
  recent.set(wires, { components, style, layout });
  return layout;
}

/** The route as a fine polyline with rounded corners */
export function roundedRoute(points: Point[], radius: number): Point[] {
  if (points.length < 3) return points.map((p) => ({ ...p }));
  const out: Point[] = [{ ...points[0] }];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const la = Math.hypot(b.x - a.x, b.y - a.y);
    const lc = Math.hypot(c.x - b.x, c.y - b.y);
    const r = Math.min(radius, (i === 1 ? la * 0.8 : la / 2), (i === points.length - 2 ? lc * 0.8 : lc / 2));
    const s = { x: b.x + ((a.x - b.x) / la) * r, y: b.y + ((a.y - b.y) / la) * r };
    const e = { x: b.x + ((c.x - b.x) / lc) * r, y: b.y + ((c.y - b.y) / lc) * r };
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const u = 1 - t;
      out.push({ x: u * u * s.x + 2 * u * t * b.x + t * t * e.x, y: u * u * s.y + 2 * u * t * b.y + t * t * e.y });
    }
  }
  out.push({ ...points[points.length - 1] });
  return out;
}

/** Point a given distance along a polyline, with its running lengths from `measure` */
export function pointAlong(points: Point[], lengths: number[], distance: number): Point {
  let i = 1;
  while (i < lengths.length - 1 && lengths[i] < distance) i++;
  const span = lengths[i] - lengths[i - 1] || 1;
  const t = Math.max(0, Math.min(1, (distance - lengths[i - 1]) / span));
  const a = points[i - 1];
  const b = points[i];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function measure(points: Point[]): number[] {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  return lengths;
}
