import test from 'node:test';
import assert from 'node:assert/strict';
import { load, near, simulate } from './helpers.mjs';

const { REAL_EXPERIMENTS } = await load('/src/data/realExperiments.ts');
const { COMPONENT_REGISTRY } = await load('/src/engine/ComponentRegistry.ts');
const byId = (id) => REAL_EXPERIMENTS.find((e) => e.id === id);
const NEW_IDS = ['emergency-light', 'home-fuse-overload', 'inside-mobile-charger', 'soil-moisture-pump'];

/** Copy of the experiment's parts with some properties changed, e.g. { sw_fan: { closed: true } }. */
const withProps = (e, changes) =>
  e.components.map((c) => ({ ...c, properties: { ...c.properties, ...changes[c.id] } }));
const step = (r, ms) => r.solver.step(r.components, r.wires, { dt: 0.001, subSteps: ms, willItBlow: true });

for (const id of NEW_IDS) {
  test(`${id}: wiring, controls and bilingual text are complete`, () => {
    const e = byId(id);
    const ids = new Set(e.components.map((c) => c.id));
    assert.equal(ids.size, e.components.length);
    const pins = new Set(e.components.flatMap((c) => COMPONENT_REGISTRY[c.type].pins.map((p) => `${c.id}:${p.id}`)));
    for (const w of e.wires) {
      assert.ok(pins.has(w.fromPinId), `${w.id}: ${w.fromPinId}`);
      assert.ok(pins.has(w.toPinId), `${w.id}: ${w.toPinId}`);
    }
    for (const c of e.controls) assert.ok(ids.has(c.targetId) && c.label && c.labelHi);
    assert.equal(e.componentsList.length, e.componentsListHi.length);
    assert.equal(e.assemblySteps.length, e.assemblyStepsHi.length);
    for (const hi of [e.nameHi, e.viralHookHi, e.descriptionHi, e.howItWorksHi, e.safetyWarningHi, ...e.assemblyStepsHi]) {
      assert.match(hi, /[\u0900-\u097F]/);
    }
  });
}

test('emergency light turns on when power fails and off when it returns', () => {
  const e = byId('emergency-light');
  const r = simulate(e.components, e.wires, 100, { willItBlow: true });
  const check = (sim, mains) => {
    const [lit, dark] = mains ? ['led_mains', 'led_em'] : ['led_em', 'led_mains'];
    assert.ok(sim.branchCurrents.get(lit) > 0.01, `${lit} should be lit`);
    assert.ok(sim.branchCurrents.get(dark) < 0.001, `${dark} should be off`);
  };
  check(r.sim, true);
  const sw = r.components.find((c) => c.id === 'sw_mains');
  for (const mains of [false, true, false]) {
    sw.properties.closed = mains;
    check(step(r, 100), mains);
  }
});

test('fuse survives each appliance alone at the current shown on its button', () => {
  const e = byId('home-fuse-overload');
  for (const [sw, load, amps] of [['sw_fan', 'motor_fan', 0.22], ['sw_heater', 'r_heater', 0.41]]) {
    const r = simulate(withProps(e, { [sw]: { closed: true } }), e.wires, 500, { willItBlow: true });
    assert.equal(r.sim.blownComponents.size, 0);
    near(r.i(load), amps, 0.01);
  }
});

test('fuse alone blows on overload or short, cuts all power, and works again once replaced', () => {
  const e = byId('home-fuse-overload');
  for (const closed of [['sw_fan', 'sw_heater'], ['sw_short']]) {
    const r = simulate(withProps(e, Object.fromEntries(closed.map((id) => [id, { closed: true }]))), e.wires, 100, { willItBlow: true });
    assert.deepEqual([...r.sim.blownComponents], ['fuse1']);
    assert.ok(r.i('led_lamp') < 0.001);
    assert.equal(r.sim.hasShortCircuit, false);
    for (const id of closed) r.components.find((c) => c.id === id).properties.closed = false;
    r.solver.repairComponent('fuse1');
    const after = step(r, 100);
    assert.equal(after.blownComponents.size, 0);
    assert.ok(after.branchCurrents.get('led_lamp') > 0.01);
  }
});

test('charger gives steady DC near 5V with the capacitor and pulses without it', () => {
  const e = byId('inside-mobile-charger');
  const range = (closed) => {
    let lo = Infinity, hi = -Infinity, ledLo = Infinity;
    const r = simulate(withProps(e, { sw_cap: { closed } }), e.wires, 4000, {
      willItBlow: true,
      onStep: (sim, t) => {
        if (t <= 3000) return;
        const v = sim.pinVoltages.get('d2:cathode') - sim.pinVoltages.get('d4:anode');
        lo = Math.min(lo, v); hi = Math.max(hi, v);
        ledLo = Math.min(ledLo, sim.branchCurrents.get('led_phone'));
      },
    });
    assert.equal(r.sim.blownComponents.size, 0);
    return { lo, hi, ledLo };
  };
  const smooth = range(true);
  assert.ok(smooth.lo > 4.5 && smooth.hi < 5.5, `with capacitor ${smooth.lo}..${smooth.hi}`);
  assert.ok(smooth.ledLo > 0.005);
  const raw = range(false);
  assert.ok(raw.lo < 0.5 && raw.hi > smooth.hi, `without capacitor ${raw.lo}..${raw.hi}`);
  assert.ok(raw.ledLo < 0.001);
});

test('pump runs in dry soil and stops in wet soil, matching the widget threshold', () => {
  const e = byId('soil-moisture-pump');
  const { threshold } = e.controls[0];
  const pump = (sliderValue) => simulate(withProps(e, { soil1: { sliderValue } }), e.wires, 200, { willItBlow: true });
  for (const m of [0, 0.2, threshold - 0.03]) {
    const r = pump(m);
    near(r.i('motor_pump'), 0.225, 0.01);
    assert.ok(r.i('led_pump') > 0.01);
  }
  for (const m of [threshold + 0.03, 0.8, 1]) assert.ok(pump(m).i('motor_pump') < 0.001, `pump on at ${m}`);
});
