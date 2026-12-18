import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { nextTabIndex, NAV_KEYS } from '../js/ui/keyboard.js';
import { CATEGORIES } from '../js/data/hardware.js';

test('the arrow keys step forward and backward', () => {
  assert.equal(nextTabIndex(5, 0, 'ArrowDown'), 1);
  assert.equal(nextTabIndex(5, 0, 'ArrowRight'), 1);
  assert.equal(nextTabIndex(5, 3, 'ArrowUp'), 2);
  assert.equal(nextTabIndex(5, 3, 'ArrowLeft'), 2);
});

test('stepping wraps at both ends instead of stopping', () => {
  assert.equal(nextTabIndex(5, 4, 'ArrowDown'), 0, 'last steps round to the first');
  assert.equal(nextTabIndex(5, 0, 'ArrowUp'), 4, 'first steps back to the last');
});

test('Home and End jump to the two extremes', () => {
  assert.equal(nextTabIndex(10, 6, 'Home'), 0);
  assert.equal(nextTabIndex(10, 2, 'End'), 9);
});

test('focus outside the strip lands on the first step, not nowhere', () => {
  assert.equal(nextTabIndex(5, -1, 'ArrowDown'), 0);
  assert.equal(nextTabIndex(5, 99, 'ArrowRight'), 0);
});

test('keys the strip does not own are left alone', () => {
  assert.equal(nextTabIndex(5, 2, 'Tab'), null, 'Tab must keep moving through the page');
  assert.equal(nextTabIndex(5, 2, 'Enter'), null, 'Enter is the browser button press');
  assert.equal(nextTabIndex(5, 2, 'a'), null);
});

test('an empty or broken strip never produces an index', () => {
  assert.equal(nextTabIndex(0, 0, 'ArrowDown'), null);
  assert.equal(nextTabIndex(-3, 0, 'ArrowDown'), null);
  assert.equal(nextTabIndex(NaN, 0, 'ArrowDown'), null);
});

test('every key the builder answers to is one the helper knows', () => {
  const source = readFileSync(new URL('../js/pages/builder.js', import.meta.url), 'utf8');
  assert.match(source, /categoryNav\.addEventListener\('keydown'/, 'the strip listens for keys');
  assert.match(source, /nextTabIndex\(/, 'and it uses the shared rule');
  for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
    assert.ok(NAV_KEYS.includes(key), `${key} is handled`);
  }
});

test('the strip has real categories to step through', () => {
  assert.ok(CATEGORIES.length >= 8, 'ten hardware categories are on the strip');
  for (const category of CATEGORIES) {
    assert.ok(category.id && category.label, 'each step has an id and a label');
  }
});
