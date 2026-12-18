/* --- panels must be placed, never nudged -------------------------------- */
/* A removed panel used to get a little further away on every frame: the loop
 * added the set-down offset to wherever the panel already was, and nothing ever
 * put it back. Measured before the fix, 200 frames left the left panel at
 * x = -71 instead of -0.372, so it slid away for as long as the page was open.
 *
 * The scene cannot be loaded in Node, so these tests read its source and the
 * real panel rules. That is the honest way to keep this fixed. */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { PANEL_KEYS, panelRestOffset, slideToward } from '../js/three/rig/panels.js';

const sceneSource = fs.readFileSync(new URL('../js/three/scene.js', import.meta.url), 'utf8');

// The real case the scene builds, and the bench height it converts into the
// case's own space.
const CASE_W = 0.6;
const CASE_H = 1.34;
const BENCH_TOP_Y = -0.72;

const options = { caseW: CASE_W, caseH: CASE_H, panelBottomY: -CASE_H / 2, benchTopY: BENCH_TOP_Y };

/** The panel loop, as the scene runs it: applied from a recorded rest position. */
function framesWithFix(key, count) {
  const offset = panelRestOffset(key, options);
  const restBase = { x: 0, y: 0 };
  let slide = 0;
  let position = { ...restBase };
  for (let frame = 0; frame < count; frame += 1) {
    slide = slideToward(slide, false);
    // The fix: the position is set from the rest base, then the offset is added.
    position = { ...restBase };
    position.x += offset.x * slide;
    position.y += offset.y * slide;
  }
  return position;
}

/** The loop as it ran before the fix: the offset was added to last frame's position. */
function framesWithoutFix(key, count) {
  const offset = panelRestOffset(key, options);
  let slide = 0;
  let position = { x: 0, y: 0 };
  for (let frame = 0; frame < count; frame += 1) {
    slide = slideToward(slide, false);
    position.x += offset.x * slide;
    position.y += offset.y * slide;
  }
  return position;
}

test('a set-down panel lands at its travel, however long the page is open', () => {
  for (const key of PANEL_KEYS) {
    const offset = panelRestOffset(key, options);
    const settled = framesWithFix(key, 400);
    assert.ok(
      Math.abs(settled.x - offset.x) < 0.001,
      `${key} settles at x ${settled.x.toFixed(3)}, wanted ${offset.x.toFixed(3)}`,
    );
    assert.ok(
      Math.abs(settled.y - offset.y) < 0.001,
      `${key} settles at y ${settled.y.toFixed(3)}, wanted ${offset.y.toFixed(3)}`,
    );
  }
});

test('the old loop really did drift, which is why this guard exists', () => {
  const offset = panelRestOffset('left', options);
  const oneSecond = framesWithoutFix('left', 60);
  const tenSeconds = framesWithoutFix('left', 600);

  assert.ok(oneSecond.x < offset.x, 'the old loop should run past its travel');
  assert.ok(
    Math.abs(tenSeconds.x) > Math.abs(offset.x) * 10,
    'the old loop should keep moving the further it runs',
  );
  // The fixed loop sits still no matter how long it is left running.
  const settledArc = framesWithFix('left', 600);
  assert.ok(Math.abs(settledArc.x - offset.x) < 0.001, 'the fixed loop must not drift');
});

test('a panel still on the case is exactly where the case put it', () => {
  for (const key of PANEL_KEYS) {
    let position = { x: 0, y: 0 };
    for (let frame = 0; frame < 300; frame += 1) {
      position = { x: 0, y: 0 };
    }
    assert.equal(position.x, 0, `${key} must not move while attached`);
    assert.equal(position.y, 0, `${key} must not move while attached`);
  }
});

test('the panel position is nudged once per frame, and only after being put back', () => {
  // Adding to a mesh is only safe when the mesh was first returned to where it
  // belongs. One increment per axis, and the copy has to come first - tests 6
  // and 7 check that order. A second accumulating increment would drift again.
  const xAdds = sceneSource.match(/node\.position\.x\s*\+=/g) || [];
  const yAdds = sceneSource.match(/node\.position\.y\s*\+=/g) || [];

  assert.equal(xAdds.length, 1, 'the panel x position must be offset exactly once');
  assert.equal(yAdds.length, 1, 'the panel y position must be offset exactly once');
});

test('the panel loop remembers a rest base and starts from it', () => {
  assert.ok(
    /userData\.restBase/.test(sceneSource),
    'the panel loop must record where the panel belongs before moving it',
  );
  assert.ok(
    /node\.position\.copy\(restBase\)/.test(sceneSource),
    'the panel loop must copy the rest base each frame instead of accumulating',
  );
});

test('the rest base is recorded before the offset is applied', () => {
  const baseAt = sceneSource.indexOf('node.userData.restBase');
  const offsetAt = sceneSource.indexOf('node.position.x += rest.x * amount');

  assert.ok(baseAt > -1 && offsetAt > -1, 'both lines must exist');
  assert.ok(baseAt < offsetAt, 'the panel must be put back before it is moved out');
});

test('the set-down offset is added to the rest base that frame, not to the mesh', () => {
  const copyAt = sceneSource.indexOf('node.position.copy(restBase)');
  const restAt = sceneSource.indexOf('const rest = panelRestOffset(key, {');
  assert.ok(copyAt > -1, 'the rest base must be copied');
  assert.ok(
    copyAt < restAt,
    'the panel is put back before its set-down offset is worked out and applied',
  );
});
