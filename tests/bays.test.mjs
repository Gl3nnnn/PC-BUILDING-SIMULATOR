import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { ASSEMBLY_STEPS } from '../js/core/assembly.js';
import { BAY_COLORS, bayLayout, haloPulse, markerVisual } from '../js/three/rig/bays.js';

// The layout bag the scene hands over, built from the same numbers scene.js
// declares at the top of the file.
const CASE_W = 0.6;
const CASE_H = 1.34;
const CASE_D = 0.88;
const BOARD_X = -CASE_W / 2 + 0.08;
const BOARD_Y = 0.09;
const BOARD_D = 0.58;
const BOARD_REAR_Z = -CASE_D / 2 + 0.075;
const BOARD_FRONT_Z = BOARD_REAR_Z + BOARD_D;
const CPU_Y = 0.26;
const CPU_Z = BOARD_REAR_Z + 0.27;

const layout = {
  caseH: CASE_H,
  caseD: CASE_D,
  boardX: BOARD_X,
  boardY: BOARD_Y,
  boardRearZ: BOARD_REAR_Z,
  boardFrontZ: BOARD_FRONT_Z,
  cpuY: CPU_Y,
  cpuZ: CPU_Z,
  dimmZ0: CPU_Z + 0.11,
  dimmPitch: 0.044,
  gpuY: -0.005,
  gpuRearZ: BOARD_REAR_Z - 0.035,
};

test('every bay belongs to a real assembly step, and none repeats', () => {
  const bays = bayLayout(layout);
  const stepIds = ASSEMBLY_STEPS.map((step) => step.id);
  const bayIds = bays.map((bay) => bay.id);

  assert.equal(new Set(bayIds).size, bayIds.length, 'a bay id is used twice');

  for (const id of bayIds) {
    assert.ok(stepIds.includes(id), `bay "${id}" marks a step that does not exist`);
  }
});

test('the only step without a bay is the closing check', () => {
  const bayIds = bayLayout(layout).map((bay) => bay.id);
  const missing = ASSEMBLY_STEPS.map((step) => step.id).filter((id) => !bayIds.includes(id));

  // `inspect` is the final look-over, not a part to fit, so it has nowhere to sit.
  assert.deepEqual(missing, ['inspect']);
});

test('every bay sits inside the case shell', () => {
  for (const bay of bayLayout(layout)) {
    assert.ok(Math.abs(bay.x) <= CASE_W / 2, `${bay.id} x is outside the case`);
    assert.ok(Math.abs(bay.y) <= CASE_H / 2, `${bay.id} y is outside the case`);
    assert.ok(Math.abs(bay.z) <= CASE_D / 2, `${bay.id} z is outside the case`);
    assert.ok(bay.radius > 0.02 && bay.radius < 0.2, `${bay.id} radius is unusable`);
  }
});

test('every bay has a finite position', () => {
  for (const bay of bayLayout(layout)) {
    for (const key of ['x', 'y', 'z', 'radius']) {
      assert.ok(Number.isFinite(bay[key]), `${bay.id}.${key} is not a number`);
    }
  }
});

test('the step you are on glows, one already done is dim, one ahead is faint', () => {
  const current = markerVisual('cpu', { stepId: 'cpu', done: ['case'] });
  const done = markerVisual('case', { stepId: 'cpu', done: ['case'] });
  const waiting = markerVisual('gpu', { stepId: 'cpu', done: ['case'] });

  assert.equal(current.color, BAY_COLORS.current);
  assert.equal(current.ringOpacity, 0.85);
  assert.equal(current.haloVisible, true, 'only the current bay carries a halo');

  assert.equal(done.color, BAY_COLORS.done);
  assert.ok(done.ringOpacity < current.ringOpacity, 'a finished bay must be dimmer');
  assert.equal(done.haloVisible, false);

  assert.equal(waiting.color, BAY_COLORS.waiting);
  assert.ok(waiting.ringOpacity < current.ringOpacity);
  assert.equal(waiting.haloVisible, false);
});

test('the step you are on stays visible even after it is marked done', () => {
  const look = markerVisual('gpu', { stepId: 'gpu', done: ['gpu', 'cpu'] });

  assert.equal(look.ringVisible, true, 'the current bay must never vanish');
  assert.equal(look.haloVisible, true);
});

test('a finished bay that is no longer current disappears', () => {
  const look = markerVisual('case', { stepId: 'gpu', done: ['case'] });

  assert.equal(look.ringVisible, false);
  assert.equal(look.haloVisible, false);
});

test('a missing step or done list does not throw', () => {
  for (const step of [undefined, {}, { stepId: '' }, { done: null }, { stepId: null, done: 'cpu' }]) {
    const look = markerVisual('cpu', step);

    assert.ok(Number.isFinite(look.color));
    assert.equal(typeof look.ringVisible, 'boolean');
  }
});

test('the halo breath stays small and never goes invisible', () => {
  for (let time = 0; time < 6; time += 0.05) {
    const pulse = haloPulse(time);

    assert.ok(pulse.scale >= 0.91 && pulse.scale <= 1.09, `scale ${pulse.scale} at ${time}`);
    assert.ok(pulse.opacity >= 0.1 && pulse.opacity <= 0.22, `opacity ${pulse.opacity} at ${time}`);
  }
});

test('the halo breath actually moves', () => {
  const samples = new Set();
  for (let time = 0; time < 3; time += 0.1) samples.add(haloPulse(time).scale.toFixed(4));

  assert.ok(samples.size > 10, 'the halo is not breathing');
});

test('the scene draws its bays from the module, not a second copy of the table', () => {
  const source = readFileSync('js/three/scene.js', 'utf8');

  assert.match(source, /from '\.\/rig\/bays\.js'/, 'the scene must import the bay module');
  assert.doesNotMatch(source, /SLOT_BAYS/, 'a second hardcoded bay table is back in the scene');
  assert.match(source, /bayLayout\(/, 'the scene must ask the module for the layout');
  assert.match(source, /markerVisual\(/, 'the scene must ask the module for the colour rule');
});
