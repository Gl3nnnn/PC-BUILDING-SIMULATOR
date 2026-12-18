// The camera must be aimed at where a part actually sits.
//
// The rule used to be three typed-in numbers, so every part was framed from the
// same angle: a drive at the back of the case was viewed from the front, where
// the board and the cards hide it. These tests pin the aim to the position.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { focusAngles, ORBIT, FOCUS_RADIUS_FACTOR } from '../js/three/rig/focus.js';

const sceneSource = readFileSync(new URL('../js/three/scene.js', import.meta.url), 'utf8');
const focusSource = readFileSync(new URL('../js/three/rig/focus.js', import.meta.url), 'utf8');

test('a part at the back of the case is viewed from behind it', () => {
  // World +z is the back of the rig. The camera's own orbit puts it at
  // (radius*sin(phi)*sin(theta), ..., radius*sin(phi)*cos(theta)), so theta 0
  // looks from +z - that is, at the back of the case.
  const aim = focusAngles({ position: { x: 0, y: 0.1, z: 0.3 }, theta: 1.42, radius: 2.9 });
  assert.ok(aim, 'a real position must produce angles');
  assert.ok(Math.abs(aim.theta) < 0.001, `expected theta near 0 for a rear part, got ${aim.theta}`);
});

test('a part at the front is viewed from the front', () => {
  const aim = focusAngles({ position: { x: 0, y: 0.1, z: -0.3 }, theta: 0, radius: 2.9 });
  assert.ok(Math.abs(Math.abs(aim.theta) - Math.PI) < 0.001, `expected theta near pi, got ${aim.theta}`);
});

test('a part on the glass side is viewed from the glass side', () => {
  // +x is the glass side, and the old fixed angle of 1.42 was chosen for it.
  const aim = focusAngles({ position: { x: 0.3, y: 0.1, z: 0 }, theta: 0, radius: 2.9 });
  assert.ok(Math.abs(aim.theta - Math.PI / 2) < 0.001, `expected theta near pi/2, got ${aim.theta}`);
});

test('the aim really follows the part instead of a fixed angle', () => {
  const rear = focusAngles({ position: { x: 0, y: 0.1, z: 0.3 }, theta: 1.42, radius: 2.9 });
  const front = focusAngles({ position: { x: 0, y: 0.1, z: -0.3 }, theta: 1.42, radius: 2.9 });
  assert.notEqual(rear.theta.toFixed(3), front.theta.toFixed(3), 'opposite sides must not share an angle');
});

test('a part high in the case is looked down on, one near the floor looked up at', () => {
  const high = focusAngles({ position: { x: 0.2, y: 0.35, z: 0 }, theta: 1.4, radius: 2.9 });
  const low = focusAngles({ position: { x: 0.2, y: -0.3, z: 0 }, theta: 1.4, radius: 2.9 });
  assert.ok(high.phi < low.phi, `high part phi ${high.phi} should be below low part phi ${low.phi}`);
  // phi is measured from straight up, so a level part sits near a quarter turn.
  const level = focusAngles({ position: { x: 0.2, y: 0.03, z: 0 }, theta: 1.4, radius: 2.9 });
  assert.ok(Math.abs(level.phi - Math.PI / 2) < 0.001, `a part at eye height should be level, got ${level.phi}`);
});

test('the tilt and the distance stay inside the orbit the camera allows', () => {
  // A part in the roof corner is the most extreme case: highest and furthest out.
  const extreme = focusAngles({ position: { x: 0.9, y: 4, z: 0.9 }, theta: 0, radius: 6.4 });
  assert.ok(extreme.phi >= ORBIT.minPhi && extreme.phi <= ORBIT.maxPhi, `phi ${extreme.phi} outside the orbit`);
  assert.ok(
    extreme.radius >= ORBIT.minRadius && extreme.radius <= ORBIT.maxRadius,
    `radius ${extreme.radius} outside the orbit`,
  );
  // And a part at the very floor, looked at from far away.
  const floor = focusAngles({ position: { x: 0.9, y: -6, z: 0 }, theta: 0, radius: 2.05 });
  assert.ok(floor.phi <= ORBIT.maxPhi, `floor phi ${floor.phi} past the lowest allowed tilt`);
  assert.ok(floor.radius >= ORBIT.minRadius, `floor radius ${floor.radius} too close`);
});

test('focusing moves the camera closer without going under the limit', () => {
  const aim = focusAngles({ position: { x: 0.2, y: 0.1, z: 0.2 }, theta: 1.4, radius: 2.9 });
  assert.ok(aim.radius < 2.9, 'focus must bring the camera in');
  assert.equal(Number(aim.radius.toFixed(6)), Number((2.9 * FOCUS_RADIUS_FACTOR).toFixed(6)));
  const alreadyClose = focusAngles({ position: { x: 0.2, y: 0.1, z: 0.2 }, theta: 1.4, radius: 2.05 });
  assert.equal(alreadyClose.radius, ORBIT.minRadius, 'the closest zoom must not be pushed closer');
});

test('a part on the centre line keeps the angle the player has', () => {
  // Nothing to swing round to, so a pointless spin would only confuse.
  const aim = focusAngles({ position: { x: 0, y: 0.1, z: 0 }, theta: 1.42, radius: 2.9 });
  assert.equal(aim.theta, 1.42);
});

test('a position that cannot be trusted is refused, not guessed', () => {
  assert.equal(focusAngles({ position: null }), null);
  assert.equal(focusAngles({}), null);
  assert.equal(focusAngles(), null);
  assert.equal(focusAngles({ position: { x: 'left', y: 0, z: 0 } }), null);
  assert.equal(focusAngles({ position: { x: 0, y: Number.NaN, z: 0 } }), null);
});

test('bad camera state falls back instead of producing a broken view', () => {
  const aim = focusAngles({ position: { x: 0.2, y: 0.1, z: 0 }, theta: Number.NaN, radius: 0 });
  assert.ok(Number.isFinite(aim.phi), 'phi must still be a number');
  assert.ok(Number.isFinite(aim.radius), 'radius must still be a number');
  // The part still has a real side to be seen from, so the aim comes from the
  // position; only the held angle and the distance fall back.
  assert.ok(Math.abs(aim.theta - Math.PI / 2) < 0.001, `expected theta near pi/2, got ${aim.theta}`);
  // With no usable distance the rule must land inside the orbit it is allowed,
  // never at an arbitrary number.
  assert.ok(
    aim.radius >= ORBIT.minRadius && aim.radius <= ORBIT.maxRadius,
    `fallback distance ${aim.radius} outside the orbit`,
  );

  // A part on the centre line has no direction, so it holds zero rather than NaN.
  const centred = focusAngles({ position: { x: 0, y: 0.1, z: 0 }, theta: Number.NaN, radius: 0 });
  assert.equal(centred.theta, 0, 'a flat spin should hold zero rather than NaN');
});

test('the scene aims from the real part position, not a typed-in angle', () => {
  assert.ok(sceneSource.includes('getWorldPosition(focusSpot)'), 'the scene must read the part position');
  assert.ok(sceneSource.includes('focusAngles({'), 'the scene must use the aim rule');
  assert.ok(sceneSource.includes("from './rig/focus.js'"), 'the scene must import the rule');
  // The three fixed numbers that framed every part from one place are gone.
  for (const gone of ['view.targetTheta = 1.42', 'view.targetPhi = 1.24']) {
    assert.ok(!sceneSource.includes(gone), `the fixed angle "${gone}" must not come back`);
  }
});

test('the rule itself carries no three.js, so it can be checked without a renderer', () => {
  assert.ok(!/from ['"]three['"]/.test(focusSource), 'focus.js must stay free of three.js');
  assert.ok(!/\bTHREE\./.test(focusSource), 'focus.js must not touch a THREE object');
});
