import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers.mjs';

const { layoutWires, getComponentFootprint } = await load('/src/rendering/wireRouter.ts');
const { getComponentPins } = await load('/src/engine/ComponentRegistry.ts');
const { REAL_EXPERIMENTS } = await load('/src/data/realExperiments.ts');
const { PRESET_CIRCUITS } = await load('/src/data/presets.ts');
const { CHALLENGE_LEVELS } = await load('/src/data/challenges.ts');

const circuits = [
  ...REAL_EXPERIMENTS.map((e) => [e.id, e.components, e.wires]),
  ...PRESET_CIRCUITS.map((e) => [e.id, e.components, e.wires]),
  ...CHALLENGE_LEVELS.map((e) => [e.id, e.initialComponents, e.initialWires]),
];

const nets = (wires) => {
  const group = new Map();
  const root = (id) => (group.has(id) ? root(group.get(id)) : id);
  for (const w of wires) if (root(w.fromPinId) !== root(w.toPinId)) group.set(root(w.fromPinId), root(w.toPinId));
  return root;
};
/** Every half-unit step of a route */
const steps = (points) =>
  points.slice(1).flatMap((b, i) => {
    const a = points[i];
    const n = Math.round((Math.abs(b.x - a.x) + Math.abs(b.y - a.y)) * 2);
    return Array.from({ length: n }, (_, k) =>
      [k, k + 1].map((s) => `${a.x + ((b.x - a.x) * s) / n},${a.y + ((b.y - a.y) * s) / n}`).sort().join(' ')
    );
  });

for (const [id, components, wires] of circuits) {
  for (const style of ['cables', 'schematic']) {
    test(`${id} (${style}): wires join their pins and never run on top of another net`, () => {
      const pins = new Map(components.flatMap(getComponentPins).map((p) => [p.id, p]));
      const root = nets(wires);
      const { routes } = layoutWires(components, wires, style);
      const owner = new Map();
      for (const w of wires) {
        const { points } = routes.get(w.id);
        const [a, b] = [pins.get(w.fromPinId), pins.get(w.toPinId)];
        assert.deepEqual([points[0], points.at(-1)], [{ x: a.x, y: a.y }, { x: b.x, y: b.y }]);
        for (let i = 1; i < points.length; i++) {
          assert.ok(points[i].x === points[i - 1].x || points[i].y === points[i - 1].y, 'straight runs only');
        }
        for (const s of steps(points)) {
          const net = root(w.fromPinId);
          assert.ok(!owner.has(s) || owner.get(s) === net, `${w.id} runs on another net at ${s}`);
          owner.set(s, net);
        }
      }
    });
  }

  test(`${id}: parts do not sit on each other`, () => {
    const boxes = components.map((c) => [c.id, getComponentFootprint(c)]);
    for (const [i, [a, p]] of boxes.entries()) {
      for (const [b, q] of boxes.slice(i + 1)) {
        const w = Math.min(p[2], q[2]) - Math.max(p[0], q[0]);
        const h = Math.min(p[3], q[3]) - Math.max(p[1], q[1]);
        assert.ok(w <= 0.25 || h <= 0.25, `${a} and ${b} overlap by ${w.toFixed(2)} x ${h.toFixed(2)}`);
      }
    }
  });
}

test('a part in the way is walked around, and a dragged board stays quick', () => {
  const at = (id, type, x, y) => ({ id, type, x, y, rotation: 0, properties: {} });
  const parts = [at('a', 'resistor', 0, 0), at('ic', 'timer_555', 8, 0), at('b', 'resistor', 16, 0)];
  const wires = [{ id: 'w', fromPinId: 'a:p2', toPinId: 'b:p1', color: '#fff', current: 0 }];
  const { points } = layoutWires(parts, wires, 'cables').routes.get('w');
  assert.ok(points.some((p) => Math.abs(p.y) >= 3.5), JSON.stringify(points));

  const [, components, siren] = circuits.find(([id]) => id === 'police-siren');
  const start = performance.now();
  for (let i = 0; i < 10; i++) layoutWires(components, siren, 'cables');
  const ms = (performance.now() - start) / 10;
  console.log(`layout of the police siren: ${ms.toFixed(1)} ms`);
  assert.ok(ms < 120);
});
