import test from 'node:test';
import assert from 'node:assert/strict';
import { load, near, part, simulate, wire } from './helpers.mjs';

const {
  analyzeSignal, findScopeFrame, measureCurrent, measureResistance, meterSample, meterSource, readMeter,
  SampleBuffer, sliceFrame, spectrum,
} = await load('/src/engine/instruments.ts');

const battery = part('b', 'battery', { voltage: 9 });
const R = (id, resistance) => part(id, 'resistor', { resistance });
const none = new Set();
const sine = (n, hz, amp = 1, offset = 0) =>
  Array.from({ length: n }, (_, i) => offset + amp * Math.sin(2 * Math.PI * hz * i * 0.001));

/** Runs a circuit with the meter connected, then reads it */
function meter(mode, components, wires, red, black, ms = 300) {
  const history = new SampleBuffer(200);
  const r = simulate(components, wires, ms, {
    onStep: (sim) => history.push(meterSource(mode, red, black), meterSample(mode, components, sim, red, black)),
  });
  return readMeter(mode, red, black, r.components, r.wires, r.sim, history);
}

test('ohmmeter: series, parallel and open', () => {
  const series = [R('r1', 1000), R('r2', 2200)];
  near(measureResistance(series, wire(['r1:p2', 'r2:p1']), none, 'r1:p1', 'r2:p2'), 3200, 1e-6);
  const both = wire(['r1:p1', 'r2:p1'], ['r1:p2', 'r2:p2']);
  near(measureResistance(series, both, none, 'r1:p1', 'r1:p2'), 687.5, 1e-6);
  assert.equal(measureResistance(series, [], none, 'r1:p1', 'r2:p1'), Infinity);
});

test('ohmmeter solves a bridge that is not series or parallel', () => {
  const cs = [R('a', 100), R('b1', 200), R('c', 300), R('d', 400), R('e', 500)];
  const ws = wire(['a:p1', 'c:p1'], ['a:p2', 'b1:p1'], ['c:p2', 'd:p1'], ['b1:p2', 'd:p2'], ['e:p1', 'a:p2'], ['e:p2', 'c:p2']);
  const measured = measureResistance(cs, ws, none, 'a:p1', 'd:p2');
  // The solver must agree: R = V / I with a battery across the same bridge
  const { sim } = simulate([battery, ...cs], [...ws, ...wire(['b:pos', 'a:p1'], ['b:neg', 'd:p2'])], 5);
  const v = sim.pinVoltages.get('b:pos') - sim.pinVoltages.get('b:neg');
  near(measured, v / sim.branchCurrents.get('b'), 0.01);
});

test('continuity beeps through a closed switch only, never through a resistor', () => {
  const read = (c, a, b) => meter('continuity', [c], [], a, b, 1);
  assert.equal(read(part('s', 'switch', { closed: true }), 's:p1', 's:p2').beep, true);
  const open = read(part('s', 'switch', { closed: false }), 's:p1', 's:p2');
  assert.deepEqual([open.text, open.beep], ['O.L', false]);
  assert.equal(read(R('r', 1000), 'r:p1', 'r:p2').beep, false);
});

test('a blown fuse reads open', () => {
  assert.equal(measureResistance([part('f', 'fuse')], [], new Set(['f']), 'f:p1', 'f:p2'), Infinity);
});

test('ohms are auto-ranged', () => {
  const read = (ohms) => { const m = meter('resistance', [R('r', ohms)], [], 'r:p1', 'r:p2', 1); return `${m.text} ${m.unit}`; };
  assert.deepEqual([330, 4700, 2.2e6].map(read), ['330.0 Ω', '4.70 kΩ', '2.20 MΩ']);
});

test('DC voltage and current follow Ohm\'s law and probe direction', () => {
  const cs = [battery, R('r', 1000)];
  const ws = wire(['b:pos', 'r:p1'], ['r:p2', 'b:neg']);
  near(+meter('voltage_dc', cs, ws, 'r:p1', 'r:p2').text, 9, 0.01);
  near(+meter('voltage_dc', cs, ws, 'r:p2', 'r:p1').text, -9, 0.01);
  near(+meter('current_ma', cs, ws, 'r:p1', 'r:p2').text, 9, 0.01);
  near(+meter('current_ma', cs, ws, 'r:p2', 'r:p1').text, -9, 0.01);
  const { sim } = simulate(cs, ws, 5);
  assert.equal(measureCurrent(cs, sim, 'b:pos', 'r:p1'), null); // both probes on one node
});

test('AC source: AC mode shows Vrms, DC mode shows zero', () => {
  const cs = [part('g', 'ac_source', { voltage: 10, frequency: 50, waveType: 'sine' }), R('r', 1000)];
  const ws = wire(['g:pos', 'r:p1'], ['r:p2', 'g:neg']);
  near(+meter('voltage_ac', cs, ws, 'r:p1', 'r:p2').text, 10 / Math.SQRT2, 0.05);
  near(+meter('voltage_dc', cs, ws, 'r:p1', 'r:p2').text, 0, 0.05);
});

test('sample buffer keeps the newest samples and restarts for a new source', () => {
  const buf = new SampleBuffer(3);
  for (const v of [1, 2, 3, 4]) buf.push('a', v);
  assert.deepEqual(buf.last(10), [2, 3, 4]);
  buf.push('b', 9);
  assert.deepEqual(buf.last(10), [9]);
});

test('frequency is measured, and absent for DC', () => {
  for (const hz of [2, 50, 120]) near(analyzeSignal(sine(2000, hz, 3, 1)).freq, hz, hz * 0.005);
  assert.equal(analyzeSignal(new Array(500).fill(5)).freq, null);
});

test('spectrum peaks in the band of the tone with its amplitude', () => {
  const bands = spectrum(sine(256, 125, 3, 5), 32);
  const peak = Math.max(...bands);
  near(peak, 3, 0.01);
  near((bands.indexOf(peak) * 500) / 32, 125, 16);
});

test('trigger puts the chosen edge at mid-screen whenever it is captured', () => {
  for (const edge of ['rise', 'fall']) {
    for (const length of [900, 907, 913]) {
      const s = sine(length, 20);
      const frame = findScopeFrame(s, 80, { mode: 'normal', edge, level: 0.5 });
      const shown = sliceFrame(s, frame.start, 80);
      near(shown[40], 0.5, 0.01);
      assert.equal(shown[42] > shown[38], edge === 'rise');
    }
  }
});

test('without an edge, auto free-runs and normal waits', () => {
  const s = sine(500, 20);
  const missed = { edge: 'rise', level: 3 };
  assert.equal(findScopeFrame(s, 80, { mode: 'normal', ...missed }), null);
  assert.deepEqual(findScopeFrame(s, 80, { mode: 'auto', ...missed }), { start: 419, triggered: false, level: 3 });
});
