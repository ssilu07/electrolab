import test from 'node:test';
import assert from 'node:assert/strict';
import { load, near, part, simulate, wire } from './helpers.mjs';

const { MnaCircuitSolver } = await load('/src/engine/MnaSolver.ts');

const battery = part('b', 'battery', { voltage: 9 });
const R = (id, resistance) => part(id, 'resistor', { resistance });

test('resistor divider halves the supply', () => {
  const r = simulate([battery, R('r1', 1000), R('r2', 1000)], wire(['b:pos', 'r1:p1'], ['r1:p2', 'r2:p1'], ['r2:p2', 'b:neg']), 5);
  near(r.v('r1:p2'), 4.5, 0.01);
});

test('capacitor charges along the RC curve', () => {
  const seen = {};
  simulate(
    [battery, R('r1', 1000), part('c1', 'capacitor', { capacitance: 100e-6 })],
    wire(['b:pos', 'r1:p1'], ['r1:p2', 'c1:pos'], ['c1:neg', 'b:neg']),
    500,
    { onStep: (sim, t) => (seen[t] = sim.pinVoltages.get('c1:pos')) }
  );
  for (const t of [50, 100, 200, 500]) near(seen[t], 9 * (1 - Math.exp(-t / 100)), 0.05);
});

test('charged capacitor discharges through a resistor', () => {
  const sw = part('s', 'switch', { closed: true });
  const cs = [battery, sw, R('r1', 1000), part('c1', 'capacitor', { capacitance: 100e-6 })];
  const ws = wire(['b:pos', 's:p1'], ['s:p2', 'c1:pos'], ['c1:pos', 'r1:p1'], ['r1:p2', 'b:neg'], ['c1:neg', 'b:neg']);
  const r = simulate(cs, ws, 50);
  near(r.v('c1:pos'), 9, 0.05);
  r.components[1].properties.closed = false;
  const later = r.solver.step(r.components, r.wires, { dt: 0.001, subSteps: 100, willItBlow: false });
  near(later.pinVoltages.get('c1:pos'), 9 * Math.exp(-1), 0.06);
});

test('a repaired reverse-polarity capacitor does not explode again once rewired', () => {
  const cs = [battery, R('r1', 1000), part('c1', 'capacitor', { capacitance: 100e-6 })];
  const r = simulate(cs, wire(['b:pos', 'r1:p1'], ['r1:p2', 'c1:neg'], ['c1:pos', 'b:neg']), 100, { willItBlow: true });
  assert.ok(r.sim.blownComponents.has('c1'));
  r.solver.repairComponent('c1');
  const ok = wire(['b:pos', 'r1:p1'], ['r1:p2', 'c1:pos'], ['c1:neg', 'b:neg']);
  assert.equal(r.solver.step(r.components, ok, { subSteps: 50 }).blownComponents.size, 0);
});

const commonEmitter = (rb, rc) => [
  [battery, R('rb', rb), R('rc', rc), part('q', 'transistor_npn')],
  wire(['b:pos', 'rb:p1'], ['rb:p2', 'q:b'], ['b:pos', 'rc:p1'], ['rc:p2', 'q:c'], ['q:e', 'b:neg']),
];

for (const rb of [400, 1000, 10000]) {
  test(`NPN switch saturates without chatter (Rb=${rb})`, () => {
    simulate(...commonEmitter(rb, 1000), 200, {
      onStep: (sim) => {
        assert.ok(sim.pinVoltages.get('q:c') < 0.2, `collector at ${sim.pinVoltages.get('q:c')}V`);
        near(sim.pinVoltages.get('q:b'), 0.75, 0.35);
      },
    });
  });
}

test('NPN amplifies base current by beta in the active region', () => {
  const r = simulate(...commonEmitter(1e6, 1000), 20);
  const ib = (9 - r.v('q:b')) / 1e6;
  const ic = (9 - r.v('q:c')) / 1000;
  near(ic / ib, 100, 2);
});

test('NPN stays off without base drive', () => {
  const [cs, ws] = commonEmitter(1000, 1000);
  assert.ok(simulate(cs, ws.slice(1), 20).v('q:c') > 8.9);
});

test('cascaded NPN inverters settle', () => {
  const cs = [battery, R('rb', 10000), R('r1', 1000), R('rb2', 10000), R('r2', 1000), part('q1', 'transistor_npn'), part('q2', 'transistor_npn')];
  const ws = wire(
    ['b:pos', 'rb:p1'], ['rb:p2', 'q1:b'], ['b:pos', 'r1:p1'], ['r1:p2', 'q1:c'], ['q1:e', 'b:neg'],
    ['q1:c', 'rb2:p1'], ['rb2:p2', 'q2:b'], ['b:pos', 'r2:p1'], ['r2:p2', 'q2:c'], ['q2:e', 'b:neg']
  );
  simulate(cs, ws, 50, {
    onStep: (sim) => {
      assert.ok(sim.pinVoltages.get('q1:c') < 0.2);
      assert.ok(sim.pinVoltages.get('q2:c') > 8.5);
    },
  });
});

test('Darlington pair is fully off below two junction drops and on above', () => {
  // Base divider gives about 1.0V (below 2 x 0.65V) or 1.9V
  for (const [lower, on] of [[6000, false], [12500, true]]) {
    const r = simulate(
      [battery, R('ru', 47000), R('rl', lower), R('rc', 100), part('q1', 'transistor_npn'), part('q2', 'transistor_npn')],
      wire(
        ['b:pos', 'ru:p1'], ['ru:p2', 'rl:p1'], ['rl:p2', 'b:neg'], ['ru:p2', 'q1:b'], ['q1:e', 'q2:b'],
        ['q1:c', 'q2:c'], ['q2:e', 'b:neg'], ['b:pos', 'rc:p1'], ['rc:p2', 'q2:c']
      ),
      50
    );
    if (on) assert.ok(r.v('q2:c') < 1.5, `collector at ${r.v('q2:c')}V`);
    else assert.ok(r.v('q2:c') > 8.9, `collector at ${r.v('q2:c')}V`);
  }
});

/** Runs a circuit for the given real seconds at 60 calls a second */
function runFor(solver, components, wires, seconds, willItBlow = true) {
  let sim;
  for (let i = 0; i < seconds * 60; i++) sim = solver.step(components, wires, { willItBlow, elapsed: 1 / 60 });
  return sim;
}

test('a battery left shorted swells, bursts and can be replaced', () => {
  const solver = new MnaCircuitSolver();
  const cs = [battery];
  const ws = wire(['b:pos', 'b:neg']);
  const warm = runFor(solver, cs, ws, 2);
  assert.ok(warm.hasShortCircuit && !warm.blownComponents.has('b'));
  near(warm.batteryHeat.get('b'), 2 / 3.5, 0.05);
  const burst = runFor(solver, cs, ws, 2);
  assert.ok(burst.blownComponents.has('b'));
  assert.match(solver.getBlownReason('b'), /short/i);
  solver.repairComponent('b');
  assert.ok(!runFor(solver, cs, ws, 1).blownComponents.has('b'), 'a new battery starts cold');
});

test('a battery cools when the short is removed in time, and never bursts with explosions off', () => {
  const solver = new MnaCircuitSolver();
  runFor(solver, [battery], wire(['b:pos', 'b:neg']), 3);
  const cooled = runFor(solver, [battery], [], 7);
  assert.equal(cooled.batteryHeat.size, 0);
  assert.ok(!cooled.blownComponents.has('b'));
  assert.ok(!runFor(new MnaCircuitSolver(), [battery], wire(['b:pos', 'b:neg']), 10, false).blownComponents.has('b'));
});

test('a battery feeding a normal load stays cold', () => {
  const sim = runFor(new MnaCircuitSolver(), [battery, R('r1', 100)], wire(['b:pos', 'r1:p1'], ['r1:p2', 'b:neg']), 5);
  assert.equal(sim.batteryHeat.size, 0);
});
