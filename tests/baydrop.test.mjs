import test from 'node:test';
import assert from 'node:assert/strict';

import { bayAtPoint, bayReach, haloSize, MIN_REACH_PX } from '../js/ui/baydrop.js';

/** Two bays 60px apart: a big one on the left, a small one on the right. */
function pair(overrides = {}) {
  return [
    { id: 'cooler', x: 400, y: 300, radius: 0.062, behind: false, visible: true, ...overrides.cooler },
    { id: 'cpu', x: 460, y: 300, radius: 0.032, behind: false, visible: true, ...overrides.cpu },
  ];
}

test('a bay answers to at least the minimum reach', () => {
  assert.equal(bayReach(0), MIN_REACH_PX);
  assert.equal(bayReach(0.001), MIN_REACH_PX);
  assert.equal(bayReach(0.1), 90);
});

test('a bay with no usable radius still has a reach', () => {
  assert.equal(bayReach(undefined), MIN_REACH_PX);
  assert.equal(bayReach('big'), MIN_REACH_PX);
});

test('the halo is drawn larger than the hit area', () => {
  assert.ok(haloSize(0.03) > bayReach(0.03));
  assert.equal(haloSize(0), 96);
});

test('a pointer in the middle of a bay picks it', () => {
  const bay = bayAtPoint(pair(), 400, 300);
  assert.equal(bay?.id, 'cooler');
});

test('a pointer on the edge of the reach still picks it', () => {
  const reach = bayReach(0.062);
  const only = [{ id: 'cooler', x: 400, y: 300, radius: 0.062, behind: false, visible: true }];
  assert.equal(bayAtPoint(only, 400 + reach - 1, 300)?.id, 'cooler');
  assert.equal(bayAtPoint(only, 400 + reach + 1, 300), null);
});

test('a pointer out of range picks nothing', () => {
  assert.equal(bayAtPoint([{ id: 'cpu', x: 400, y: 300, radius: 0.03, behind: false, visible: true }], 900, 900), null);
});

test('the nearest bay wins when two overlap', () => {
  // 450 is inside the cooler's 90px reach and inside the cpu's 48px reach, but
  // closer to the cpu's centre, so the smaller, nearer bay must win.
  assert.equal(bayAtPoint(pair(), 455, 300)?.id, 'cpu');
});

test('a bay behind the camera is never a drop target', () => {
  const bays = [{ id: 'gpu', x: 400, y: 300, radius: 0.09, behind: true, visible: true }];
  assert.equal(bayAtPoint(bays, 400, 300), null);
});

test('a bay whose ring is switched off cannot take a drop', () => {
  // This is the bug the rule was written for: a finished bay keeps its position
  // and still sits inside the pointer's reach, but nothing is drawn there.
  const bays = [{ id: 'cpu', x: 400, y: 300, radius: 0.05, behind: false, visible: false }];
  assert.equal(bayAtPoint(bays, 400, 300), null);
});

test('an invisible overlapping bay does not steal the drop', () => {
  // The wide bay reaches 55.8px around x=400 and the small one 48px around
  // x=460, so x=380 is inside only the wide bay. While it is drawn that point
  // is its drop; once its ring is switched off nothing reaches that point.
  const reach = bayReach(0.062);
  assert.ok(20 < reach, 'the point must be inside the wide bay');
  assert.equal(bayAtPoint(pair(), 380, 300)?.id, 'cooler');
  assert.equal(bayAtPoint(pair({ cooler: { visible: false } }), 380, 300), null);
  // A point on the small bay's own centre is unaffected either way.
  assert.equal(bayAtPoint(pair({ cooler: { visible: false } }), 460, 300)?.id, 'cpu');
});

test('an off-screen bay is still reachable by its reported point', () => {
  // The scene reports canvas pixels and the caller already removed the box
  // offset, so a bay outside the canvas simply cannot be hit by a real pointer.
  const bays = [{ id: 'case', x: -40, y: 300, radius: 0.115, behind: false, visible: true }];
  assert.equal(bayAtPoint(bays, -40, 300)?.id, 'case');
  assert.equal(bayAtPoint(bays, 200, 300), null);
});

test('junk input never throws', () => {
  assert.equal(bayAtPoint(null, 1, 1), null);
  assert.equal(bayAtPoint(undefined, 1, 1), null);
  assert.equal(bayAtPoint([], 1, 1), null);
  assert.equal(bayAtPoint(pair(), NaN, 1), null);
  assert.equal(bayAtPoint([null, { id: 'x' }], 1, 1), null);
});

test('one bay with a missing position is skipped, not fatal', () => {
  const bays = [
    { id: 'broken', radius: 0.05, behind: false, visible: true },
    { id: 'cpu', x: 400, y: 300, radius: 0.03, behind: false, visible: true },
  ];
  assert.equal(bayAtPoint(bays, 400, 300)?.id, 'cpu');
});
