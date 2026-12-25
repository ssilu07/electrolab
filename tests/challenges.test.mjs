import test from 'node:test';
import assert from 'node:assert/strict';
import { load, part, simulate, wire } from './helpers.mjs';

const { CHALLENGE_LEVELS } = await load('/src/data/challenges.ts');
const level = (id) => CHALLENGE_LEVELS.find((l) => l.id === id);

/** Plays a level with extra wires/parts and reports whether it ever completes. */
function play(l, extraWires = [], extraParts = [], ms = 2000) {
  const cs = [...l.initialComponents, ...extraParts];
  const ws = [...l.initialWires, ...wire(...extraWires)];
  let completed = false;
  const r = simulate(cs, ws, ms, {
    willItBlow: true,
    onStep: (sim) => (completed ||= l.validate(sim, cs, ws).completed),
  });
  return { ...r, completed, final: l.validate(r.sim, cs, ws) };
}

for (const l of CHALLENGE_LEVELS) {
  test(`${l.id} does not complete without player action`, () => {
    assert.equal(play(l).completed, false);
  });
}

const buzzer = [['ic555:out', 'buzzer1:pos'], ['buzzer1:neg', 'bat1:neg']];

test('level-4 rejects a steady HIGH output', () => {
  const r = play(level('level-4'), buzzer);
  assert.ok(r.sim.buzzerActive);
  assert.equal(r.completed, false);
});

test('level-4 completes with a working astable circuit and stays completed', () => {
  const r = play(
    level('level-4'),
    [
      ...buzzer,
      ['bat1:pos', 'r_timing1:p1'], ['r_timing1:p2', 'ic555:disch'],
      ['ic555:disch', 'r_b:p1'], ['r_b:p2', 'ic555:thres'],
      ['ic555:thres', 'ic555:trig'], ['ic555:thres', 'c_timing:pos'], ['c_timing:neg', 'bat1:neg'],
    ],
    [part('r_b', 'resistor', { resistance: 10000 })]
  );
  assert.ok(r.final.completed);
  // f = 1.44 / ((R1 + 2 R2) C)
  const f = r.sim.timerFrequencies.get('ic555');
  assert.ok(Math.abs(f - 4.8) < 0.4, `measured ${f}Hz`);
});

const rcTank = [['bat1:pos', 'r1:p1'], ['r1:p2', 'cap1:pos'], ['cap1:neg', 'bat1:neg']];

test('level-13 completes by following its hints with the parts on the board', () => {
  const r = play(level('level-13'), [...rcTank, ['cap1:pos', 'r2:p1'], ['r2:p2', 'led1:anode'], ['led1:cathode', 'bat1:neg']]);
  assert.ok(r.final.completed);
  assert.equal(r.sim.blownComponents.size, 0);
});

test('level-13 does not complete with the LED straight across the capacitor', () => {
  assert.equal(play(level('level-13'), [...rcTank, ['cap1:pos', 'led1:anode'], ['led1:cathode', 'bat1:neg']]).completed, false);
});
