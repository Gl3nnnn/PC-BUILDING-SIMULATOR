import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CABLE_ENDS,
  cableLimit,
  cableRoute,
  clampCablePoint,
  portAnchors,
} from '../js/three/rig/routing.js';

// The layout the scene passes: the board sits a little in from the left wall,
// its rear edge just off the back of the case, and the socket partway along it.
const LAYOUT = { cpuZ: -0.13, boardX: -0.22, boardRearZ: -0.365 };

test('every socket the workshop can glow has a position', () => {
  const anchors = portAnchors(LAYOUT);

  // Eleven cables join two sockets each, so those names must all resolve.
  for (const [id, ends] of Object.entries(CABLE_ENDS)) {
    assert.ok(anchors[ends.from], `cable ${id} leaves an unknown socket: ${ends.from}`);
    assert.ok(anchors[ends.to], `cable ${id} reaches an unknown socket: ${ends.to}`);
  }

  for (const [id, point] of Object.entries(anchors)) {
    assert.equal(point.length, 3, `${id} must be three coordinates`);
    for (const value of point) {
      assert.ok(Number.isFinite(value), `${id} has a coordinate that is not a number`);
    }
  }
});

test('the socket depth follows the case, not a fixed number', () => {
  const shallow = portAnchors({ cpuZ: -0.2 });
  const deep = portAnchors({ cpuZ: 0.1 });

  assert.notEqual(shallow['cooler-pump'][2], deep['cooler-pump'][2]);
  // The fan sits in front of the pump, so it stays in front in any case.
  assert.ok(portAnchors(LAYOUT)['cooler-fan'][2] > portAnchors(LAYOUT)['cooler-pump'][2]);
});

test('a route starts on its first socket and ends on its last', () => {
  const anchors = portAnchors(LAYOUT);
  const ends = CABLE_ENDS.atx24;
  const route = cableRoute(ends.from, ends.to, LAYOUT);

  assert.equal(route.length, 4, 'a route is four control points');
  assert.deepEqual(route[0], anchors[ends.from]);
  assert.deepEqual(route[3], anchors[ends.to]);
});

test('a route runs behind the board instead of across the glass', () => {
  const route = cableRoute('psu-24pin', 'board-24pin', LAYOUT);
  const [, drop, turn] = route;

  assert.ok(drop[0] <= LAYOUT.boardX + 0.05, 'the first waypoint stays behind the board');
  assert.ok(drop[2] <= LAYOUT.boardRearZ + 0.16, 'the first waypoint hugs the rear wall');
  assert.ok(turn[0] <= LAYOUT.boardX + 0.06, 'the last turn stays behind the board');
  assert.ok(turn[2] <= LAYOUT.boardRearZ + 0.14, 'the last turn hugs the rear wall');
});

test('the first waypoint drops below both ends', () => {
  const route = cableRoute('case-front', 'board-front', LAYOUT);
  const [, drop] = route;

  assert.ok(drop[1] < route[0][1], 'it dips below where the cable starts');
  assert.ok(drop[1] < route[3][1], 'it dips below where the cable ends');
});

test('an unknown socket gives no route rather than a broken one', () => {
  assert.equal(cableRoute('not-a-port', 'board-24pin', LAYOUT), null);
  assert.equal(cableRoute('psu-24pin', 'not-a-port', LAYOUT), null);
});

test('every cable in the catalogue routes', () => {
  for (const [id, ends] of Object.entries(CABLE_ENDS)) {
    const route = cableRoute(ends.from, ends.to, LAYOUT);
    assert.ok(route, `cable ${id} did not route`);
  }
});

test('a point outside the shell is pulled back inside', () => {
  const limit = cableLimit({ width: 0.6, height: 1.34, depth: 0.88 });
  const clamped = clampCablePoint({ x: 5, y: -5, z: 5 }, limit);

  assert.equal(clamped.x, limit.x);
  assert.equal(clamped.y, -limit.y);
  assert.equal(clamped.z, limit.z);
});

test('a point already inside the shell is left exactly where it is', () => {
  const limit = cableLimit({ width: 0.6, height: 1.34, depth: 0.88 });
  const clamped = clampCablePoint({ x: 0.01, y: -0.02, z: 0.03 }, limit);

  assert.deepEqual(clamped, { x: 0.01, y: -0.02, z: 0.03 });
});

test('the limit is measured from the real case size', () => {
  const small = cableLimit({ width: 0.44, height: 1, depth: 0.6 });
  const large = cableLimit({ width: 0.72, height: 1.6, depth: 1.1 });

  assert.ok(large.x > small.x && large.y > small.y && large.z > small.z);
  assert.equal(small.x, 0.44 / 2 - 0.055);
});
