import { after } from 'node:test';
import { createServer } from 'vite';

// Loads the app's TypeScript through Vite so tests run the real source files.
const server = await createServer({
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
after(() => server.close());

export const load = (path) => server.ssrLoadModule(path);

const { MnaCircuitSolver } = await load('/src/engine/MnaSolver.ts');

export const part = (id, type, properties = {}) => ({ id, type, x: 0, y: 0, rotation: 0, properties });
export const wire = (...pairs) =>
  pairs.map(([fromPinId, toPinId], i) => ({ id: `t${i}`, fromPinId, toPinId, color: '#fff', current: 0 }));

/** Runs a circuit in 1ms steps on copies of the inputs; `onStep` sees every step. */
export function simulate(components, wires, ms, { willItBlow = false, onStep } = {}) {
  const solver = new MnaCircuitSolver();
  const cs = structuredClone(components);
  const ws = structuredClone(wires);
  let sim;
  for (let t = 1; t <= ms; t++) {
    sim = solver.step(cs, ws, { dt: 0.001, subSteps: 1, willItBlow });
    onStep?.(sim, t);
  }
  return { sim, solver, components: cs, wires: ws, v: (pin) => sim.pinVoltages.get(pin), i: (id) => sim.branchCurrents.get(id) };
}

export const near = (actual, expected, tolerance) => {
  if (!(Math.abs(actual - expected) <= tolerance)) {
    throw new Error(`expected ${expected} ± ${tolerance}, got ${actual}`);
  }
};
