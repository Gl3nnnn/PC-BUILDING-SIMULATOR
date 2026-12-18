import test from 'node:test';
import assert from 'node:assert/strict';

import {
  EXPLODE_GROUPS,
  EXPLODE_KEYS,
  categoryTravel,
  explodeLabel,
  explodeTargets,
  groupForCategory,
  isExploded,
  nextExplodeMode,
  restTargets,
} from '../js/three/rig/explode.js';

test('everything starts assembled', () => {
  const targets = explodeTargets('off');
  for (const key of EXPLODE_KEYS) assert.equal(targets[key], 0, `${key} must start home`);
  assert.deepEqual(restTargets(), targets);
  assert.equal(isExploded('off'), false);
  assert.equal(explodeLabel('off'), null);
});

test('each group separates on its own, not with the rest', () => {
  for (const key of EXPLODE_KEYS) {
    const targets = explodeTargets(key);
    assert.equal(targets[key], 1, `${key} should travel`);
    const others = EXPLODE_KEYS.filter((other) => other !== key);
    for (const other of others) {
      assert.equal(targets[other], 0, `${key} must not drag ${other} along`);
    }
  }
});

test('separating everything moves every group', () => {
  const targets = explodeTargets('all');
  for (const key of EXPLODE_KEYS) assert.equal(targets[key], 1, `${key} should travel`);
});

test('a bare true still means everything apart', () => {
  // The scene's setExploded() accepts this shape, so it must not break.
  const targets = explodeTargets(true);
  for (const key of EXPLODE_KEYS) assert.equal(targets[key], 1);
});

test('the button cycles off, everything, then one group at a time', () => {
  const order = ['off', ...EXPLODE_GROUPS.map((group) => group.id)];
  let mode = 'off';
  const seen = [];
  for (let step = 0; step < order.length - 1; step += 1) {
    mode = nextExplodeMode(mode);
    seen.push(mode);
  }
  assert.deepEqual(seen, order.slice(1), 'the first press should separate everything');
  assert.equal(nextExplodeMode(mode), 'off', 'and it must come back to off');
});

test('an unknown mode still cycles rather than sticking', () => {
  assert.equal(nextExplodeMode('nonsense'), 'off');
  assert.equal(nextExplodeMode(undefined), 'off');
});

test('every mode the button can reach has a label', () => {
  for (const group of EXPLODE_GROUPS) {
    assert.ok(explodeLabel(group.id), `${group.id} needs a name on the badge`);
    assert.equal(isExploded(group.id), true);
  }
});

test('parts are grouped the way a builder would think about them', () => {
  assert.equal(groupForCategory('gpu'), 'cards');
  assert.equal(groupForCategory('ram'), 'cards');
  assert.equal(groupForCategory('cooler'), 'cooling');
  assert.equal(groupForCategory('fans'), 'cooling');
  assert.equal(groupForCategory('psu'), 'power');
  assert.equal(groupForCategory('storage'), 'power');
  // The board and the CPU are what the rest is measured against, so they stay.
  assert.equal(groupForCategory('motherboard'), null);
  assert.equal(groupForCategory('cpu'), null);
  assert.equal(groupForCategory('case'), null);
});

test('every category that travels belongs to a real group', () => {
  const categories = ['gpu', 'ram', 'cooler', 'fans', 'psu', 'storage'];
  for (const category of categories) {
    assert.ok(EXPLODE_KEYS.includes(groupForCategory(category)), `${category} has no group`);
    const travel = categoryTravel(category);
    assert.ok(
      travel.x !== 0 || travel.y !== 0 || travel.z !== 0,
      `${category} is grouped but has no direction to travel`,
    );
  }
});

test('parts move in sensible directions', () => {
  // Cooling lifts, cards come out toward the glass, power slides out the back.
  assert.ok(categoryTravel('cooler').y > 0, 'a cooler should rise clear of the board');
  assert.ok(categoryTravel('fans').y > 0, 'case fans should rise');
  assert.ok(categoryTravel('gpu').x < 0, 'a card should come away from the board');
  assert.ok(categoryTravel('psu').z > 0, 'a power supply should slide out the back');
  assert.ok(categoryTravel('ram').y > 0, 'memory should rise out of its slots');
  assert.ok(categoryTravel('storage').z > 0, 'drives should slide out the back');
});

test('the motherboard and CPU never travel', () => {
  for (const category of ['motherboard', 'cpu', 'case', 'unknown']) {
    const travel = categoryTravel(category);
    assert.deepEqual(travel, { x: 0, y: 0, z: 0 }, `${category} must stay put`);
  }
});
