/**
 * The case shell must always be drawn.
 *
 * `panelVisible` guards the three panel groups in the frame loop. It used to
 * return false for a slide of 0 - the attached, home position - so the loop
 * switched both glass sides and the roof off on the first frame. The glass
 * tint, the sliding reflection highlight and the roof window all act on those
 * groups, so each of them was acting on something that was not being drawn.
 *
 * These tests check the rule and the real scene wiring, so a rule that hides a
 * resting panel fails here instead of quietly emptying the case.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { panelVisible } from '../js/three/rig/panels.js';

const sceneSource = readFileSync(new URL('../js/three/scene.js', import.meta.url), 'utf8');

/** The slide values a panel group actually holds between frames. */
const SLIDE_VALUES = [0, 0.001, 0.01, 0.02, 0.05, 0.25, 0.5, 0.75, 0.999, 1];

test('an attached panel is drawn, at every slide value', () => {
  for (const slide of SLIDE_VALUES) {
    for (const exploded of [false, true]) {
      assert.equal(
        panelVisible(slide, exploded),
        true,
        `a panel at slide ${slide} (exploded: ${exploded}) must be drawn`,
      );
    }
  }
});

test('the resting position is the one that used to be hidden', () => {
  // Slide 0 is home, not "removed". This is the exact case the old rule got
  // wrong: `slide > 0.02` is false at 0, so the whole shell vanished.
  assert.equal(panelVisible(0), true, 'slide 0 is the attached position');
  assert.equal(panelVisible(0, true), true);
});

test('a missing slide value still draws the panel', () => {
  // A panel node whose userData was lost must not be blanked for a frame.
  assert.equal(panelVisible(), true);
  assert.equal(panelVisible(undefined), true);
});

test('the frame loop still asks the rule instead of setting visibility itself', () => {
  assert.match(
    sceneSource,
    /node\.visible\s*=\s*panelVisible\(/,
    'the frame loop must go through panelVisible rather than assigning true/false by hand',
  );
});

test('nothing in the frame loop hides a resting panel again', () => {
  // A guard against the specific shape of the old bug: a comparison against a
  // slide threshold deciding visibility.
  const hideByThreshold = /visible\s*=\s*[^;\n]*slide[^;\n]*[<>]/;
  assert.equal(
    hideByThreshold.test(sceneSource),
    false,
    'panel visibility must not come from comparing a slide against a threshold',
  );
});
