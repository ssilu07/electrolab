import test from 'node:test';
import assert from 'node:assert/strict';
import { load, simulate } from './helpers.mjs';

const { PRESET_CIRCUITS } = await load('/src/data/presets.ts');
const { REAL_EXPERIMENTS } = await load('/src/data/realExperiments.ts');
const closeSwitches = (cs) =>
  cs.map((c) => (c.type === 'switch' || c.type === 'pushbutton' ? { ...c, properties: { ...c.properties, closed: true } } : c));

// Closing every switch in the fuse experiment is an overload, so its fuse must blow
const EXPECTED_BLOWN = { 'home-fuse-overload (switches closed)': ['fuse1'] };

for (const c of [...PRESET_CIRCUITS, ...REAL_EXPERIMENTS]) {
  for (const [state, components] of [['as loaded', c.components], ['switches closed', closeSwitches(c.components)]]) {
    test(`${c.id} (${state}): no unexpected failures and transistors hold steady`, () => {
      const bjts = components.filter((p) => p.type === 'transistor_npn');
      const last = new Map();
      let flips = 0;
      const r = simulate(components, c.wires, 1000, {
        willItBlow: true,
        onStep: (sim) => {
          for (const q of bjts) {
            const on = sim.pinVoltages.get(`${q.id}:b`) - sim.pinVoltages.get(`${q.id}:e`) > 0.65;
            if (last.has(q.id) && last.get(q.id) !== on) flips++;
            last.set(q.id, on);
          }
        },
      });
      assert.deepEqual([...r.sim.blownComponents], EXPECTED_BLOWN[`${c.id} (${state})`] ?? []);
      assert.ok(flips <= 2, `transistors switched ${flips} times`);
    });
  }
}

test('555 blinker preset oscillates', () => {
  const p = PRESET_CIRCUITS.find((c) => c.id === 'timer-555-oscillator');
  assert.ok(simulate(p.components, p.wires, 3000).sim.timerFrequencies.get('ic1') > 1);
});

const experiment = (id) => REAL_EXPERIMENTS.find((c) => c.id === id);
const withLight = (e, sliderValue) =>
  e.components.map((c) => (c.type === 'ldr' ? { ...c, properties: { ...c.properties, sliderValue } } : c));

test('water tank alarm sounds only when the probe is wet', () => {
  const e = experiment('water-tank-alarm');
  assert.equal(simulate(e.components, e.wires, 100).sim.buzzerActive, false);
  const wet = simulate(closeSwitches(e.components), e.wires, 100);
  assert.ok(wet.sim.buzzerActive);
  assert.ok(wet.i('led_alert') > 0.01);
});

test('relay street light is on in the dark and off in daylight', () => {
  const e = experiment('bonus-auto-street-light-relay');
  assert.ok(simulate(withLight(e, 0.05), e.wires, 200).i('led_lamp') > 0.01);
  assert.ok(simulate(withLight(e, 0.95), e.wires, 200).i('led_lamp') < 0.001);
});

test('dark buzzer alarm sounds only in the dark', () => {
  const e = experiment('bonus-dark-buzzer-alarm');
  assert.ok(simulate(withLight(e, 0.05), e.wires, 200).sim.buzzerActive);
  assert.equal(simulate(withLight(e, 0.95), e.wires, 200).sim.buzzerActive, false);
});

for (const c of [experiment('auto-street-light'), PRESET_CIRCUITS.find((p) => p.id === 'transistor-dark-detector')]) {
  test(`${c.id}: lamp is on as loaded and from dusk down, off in room light and daylight`, () => {
    const lampCurrent = (components) => simulate(components, c.wires, 200, { willItBlow: true }).i('led1');
    assert.ok(lampCurrent(c.components) > 0.005);
    for (const light of [0, 0.2, 0.35]) assert.ok(lampCurrent(withLight(c, light)) > 0.005, `off at ${light}`);
    for (const light of [0.55, 0.7, 0.95]) assert.ok(lampCurrent(withLight(c, light)) < 0.001, `on at ${light}`);
  });
}
