/**
 * The glass highlight used to sit at one fixed spot on the side pane: a band
 * painted at the same depth no matter where the camera stood. That is the tell
 * that glass is a tinted rectangle rather than a surface, because a real pane
 * reflects a different part of the room from every angle.
 *
 * Half of this file is arithmetic on angles, which needs no browser. The other
 * half reads the real source, because a rule the frame loop ignores is worth
 * nothing: it checks the scene actually moves the band and the case actually
 * registers it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  STRIPE_CENTER_THETA, stripeFade, stripeOffset, stripeOpacity, stripePosition,
} from '../js/three/rig/glass.js';

const sceneSource = readFileSync(new URL('../js/three/scene.js', import.meta.url), 'utf8');
const caseSource = readFileSync(new URL('../js/three/rig/parts/case.js', import.meta.url), 'utf8');

/* --- the rule itself ------------------------------------------------------ */

test('the highlight sits dead centre when the camera faces the pane', () => {
  assert.ok(Math.abs(stripeOffset(STRIPE_CENTER_THETA)) < 1e-9);
  assert.ok(stripePosition(STRIPE_CENTER_THETA, 0.2) === 0);
});

test('the highlight sweeps one way instead of bobbing back', () => {
  // A cosine swung the band out and back to the same edge, which reads as a
  // wobble. The band must instead glide across the pane in one direction, so
  // over one half turn the offset has to keep rising and never turn back.
  let previous = stripeOffset(0);
  for (let theta = 0.05; theta < Math.PI; theta += 0.05) {
    const next = stripeOffset(theta);
    assert.ok(next > previous - 1e-9, `the band turned back at ${theta}`);
    previous = next;
  }
  assert.ok(stripeOffset(0) < -0.9, 'it starts at one edge');
  assert.ok(stripeOffset(Math.PI - 1e-6) > 0.9, 'and finishes at the other');
});

test('the offset never leaves the range the pane can show', () => {
  for (let theta = -20; theta <= 20; theta += 0.07) {
    const offset = stripeOffset(theta);
    assert.ok(offset >= -1 - 1e-9 && offset <= 1 + 1e-9, `offset ${offset} out of range at ${theta}`);
  }
});

test('one half turn brings the highlight back to where it started', () => {
  for (const theta of [0, 0.4, 1.9, 3.1, -2.2]) {
    assert.ok(Math.abs(stripeOffset(theta) - stripeOffset(theta + Math.PI)) < 1e-9);
  }
  // And the hand-over happens at the dim edge, so nothing visible pops.
  const dimmest = Math.min(stripeFade(0), stripeFade(Math.PI));
  assert.ok(dimmest < stripeFade(STRIPE_CENTER_THETA), 'the wrap hides behind the fade');
});

test('the band is dimmer near the pane edges than in the middle', () => {
  const centred = stripeFade(STRIPE_CENTER_THETA);
  const edgeward = stripeFade(STRIPE_CENTER_THETA + Math.PI / 2);
  assert.ok(centred > edgeward, 'a band at the edge must fade');
  assert.ok(edgeward > 0, 'the band must never vanish completely');
});

test('travel is capped by the span it is given, never by the angle', () => {
  const span = 0.18;
  for (let theta = -20; theta <= 20; theta += 0.11) {
    assert.ok(Math.abs(stripePosition(theta, span)) <= span + 1e-9);
  }
  // A nonsense span must not throw or slide the band off the glass.
  // (Compared with ===, because -1 * 0 is -0 and a strict equality test on
  // signed zero would fail for a correct answer.)
  assert.ok(stripePosition(1.2, 0) === 0);
  assert.ok(stripePosition(1.2, -3) === 0);
  assert.ok(stripePosition(1.2, NaN) === 0);
});

test('opacity follows the base strength and the glare level', () => {
  const full = stripeOpacity(STRIPE_CENTER_THETA, 0.2, 1);
  assert.ok(Math.abs(full - 0.2) < 1e-9);
  const softer = stripeOpacity(STRIPE_CENTER_THETA, 0.2, 0.5);
  assert.ok(softer < full, 'a lower glare level must dim the band');
  assert.equal(stripeOpacity(STRIPE_CENTER_THETA, 0.2, 0), 0);
  // Missing or silly inputs fall back instead of throwing.
  assert.ok(stripeOpacity(1, undefined) > 0);
  assert.ok(Number.isFinite(stripeOpacity(1, NaN, NaN)));
});

/* --- the scene and the model actually use it ------------------------------ */

test('the frame loop moves the band with the camera', () => {
  assert.match(sceneSource, /stripePosition\(view\.theta/, 'the band must follow the camera angle');
  assert.match(sceneSource, /stripeOpacity\(view\.theta/, 'the band strength must follow the camera angle');
});

test('a rebuild clears the old bands and the case registers a new one', () => {
  assert.match(sceneSource, /glassStreaks\.length = 0/, 'stale bands must not survive a rebuild');
  assert.match(sceneSource, /glassStreaks,\s*glassTint/, 'the case model must be handed the list');
  assert.match(caseSource, /glassStreaks\.push\(/, 'the case model must register its band');
});

test('the band is no longer pinned at a fixed depth', () => {
  assert.doesNotMatch(
    caseSource,
    /streak\.position\.set\(CASE_W \/ 2 \+ 0\.008, 0, 0\.12\)/,
    'the band was painted at one fixed depth; the loop now places it',
  );
  assert.match(caseSource, /streak\.position\.set\(CASE_W \/ 2 \+ 0\.008, 0, 0\)/);
});

test('the band cannot travel past the edge of its pane', () => {
  assert.match(
    caseSource,
    /span: Math\.max\(0, \(CASE_D - 0\.075\) \/ 2 - STREAK_WIDTH \/ 2\)/,
    'the travel span must be measured from the pane, not guessed',
  );
});
