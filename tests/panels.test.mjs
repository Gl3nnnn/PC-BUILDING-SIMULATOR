import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PANEL_KEYS,
  SLIDE_RATE,
  LEAN,
  panelAway,
  panelLean,
  panelRestOffset,
  restLowestY,
  slideToward,
  panelVisible,
} from '../js/three/rig/panels.js';

/* --- the bench, in the scene's own numbers -------------------------------- */
// These are the real values the scene passes: the rig's centre, the worktop
// surface and a panel's bottom edge, all in the case's own space.
const PLATFORM_Y = -0.86;
const CASE_W = 0.6;
const CASE_H = 1.34;
const ROOT_Y = PLATFORM_Y + CASE_H / 2 + 0.035;
const BENCH_TOP_Y = PLATFORM_Y - 0.045 + 0.03;
const BENCH_LOCAL_Y = BENCH_TOP_Y - ROOT_Y;
const PANEL_BOTTOM_Y = -CASE_H / 2;

const options = {
  caseW: CASE_W,
  caseH: CASE_H,
  panelBottomY: PANEL_BOTTOM_Y,
  benchTopY: BENCH_LOCAL_Y,
};

test('a side panel set down rests above the bench, never through it', () => {
  for (const key of ['left', 'right']) {
    const lowest = restLowestY(key, options);
    assert.ok(
      lowest > BENCH_LOCAL_Y,
      `${key} panel rests at ${lowest.toFixed(4)}, below the bench at ${BENCH_LOCAL_Y.toFixed(4)}`,
    );
  }
});

test('the old drop of half the case height really did sink the panel', () => {
  // The bug this file replaced: a fixed drop of CASE_H * 0.5 pushed the panel's
  // bottom well under the worktop. Kept as a check so the number cannot come
  // back without a red test.
  const oldBottom = PANEL_BOTTOM_Y - CASE_H * 0.5;
  assert.ok(
    oldBottom < BENCH_LOCAL_Y,
    'the old drop must have sunk the panel, or this was never a bug',
  );
  assert.ok(
    BENCH_LOCAL_Y - oldBottom > 0.5,
    `the old drop should have buried it deeply, not by ${(BENCH_LOCAL_Y - oldBottom).toFixed(3)}`,
  );
});

test('the two side panels slide out opposite ways, the roof lifts', () => {
  const left = panelRestOffset('left', options);
  const right = panelRestOffset('right', options);
  const top = panelRestOffset('top', options);

  assert.ok(left.x < 0, 'the left panel travels left');
  assert.ok(right.x > 0, 'the right panel travels right');
  assert.equal(left.x, -right.x, 'the two sides travel the same distance');
  assert.equal(top.x, 0, 'the roof does not travel sideways');
  assert.ok(top.y > 0.5, 'the roof lifts clear of the rig');
});

test('a set-down panel clears the case it came off', () => {
  const right = panelRestOffset('right', options);
  assert.ok(
    right.x > CASE_W / 2,
    `the panel travels ${right.x.toFixed(3)}, inside the case half width ${(CASE_W / 2).toFixed(3)}`,
  );
});

test('a panel leans, and the lean is what lifts its lowest corner', () => {
  assert.equal(panelAway('left'), -1);
  assert.equal(panelAway('right'), 1);
  assert.equal(panelAway('top'), 0);
  assert.equal(panelLean('right'), LEAN);
  assert.equal(panelLean('left'), -LEAN);

  // A leaning panel's lowest point is above its unrotated bottom edge. The rest
  // height allows for it, which is the whole reason leanLift exists.
  for (const key of ['left', 'right']) {
    const offset = panelRestOffset(key, options);
    const flatBottom = PANEL_BOTTOM_Y + offset.y;
    assert.ok(
      restLowestY(key, options) > flatBottom,
      `${key} panel should sit higher once leaned than its flat bottom edge`,
    );
  }
});

test('a smaller case rests its panels at the same bench height', () => {
  // A small tower is a scaled copy, so the bench converts into its own space.
  const smallScale = 0.8;
  const smallRootY = PLATFORM_Y + (CASE_H * smallScale) / 2 + 0.035;
  const smallBenchLocal = (BENCH_TOP_Y - smallRootY) / smallScale;
  const smallOptions = { ...options, benchTopY: smallBenchLocal };

  for (const key of ['left', 'right']) {
    const lowest = restLowestY(key, smallOptions);
    assert.ok(
      lowest > smallBenchLocal,
      `${key} panel on a small case rests at ${lowest.toFixed(4)}, below the bench`,
    );
  }
});

test('an unknown panel key moves nothing sideways', () => {
  const offset = panelRestOffset('front', options);
  assert.equal(offset.x, 0);
  assert.equal(offset.rotationZ, 0);
  assert.equal(panelAway('front'), 0);
});

test('the slide eases toward its target and stops there', () => {
  let slide = 0;
  for (let frame = 0; frame < 200; frame += 1) slide = slideToward(slide, false);
  assert.equal(slide, 1, 'a panel that has been off long enough is fully set down');

  let back = 1;
  for (let frame = 0; frame < 200; frame += 1) back = slideToward(back, true);
  assert.equal(back, 0, 'a panel put back ends exactly attached');

  // One frame moves it, but not all the way: the slide is visible, not a snap.
  const oneFrame = slideToward(0, false, SLIDE_RATE);
  assert.ok(oneFrame > 0 && oneFrame < 1, `one frame moved it to ${oneFrame}`);
});

test('a stalled frame cannot overshoot the rest position', () => {
  assert.equal(slideToward(0.99, false, 1), 1);
  assert.equal(slideToward(0.01, true, 1), 0);
});

test('a panel with no slide value starts where it belongs', () => {
  assert.equal(slideToward(undefined, false), 1, 'an unset, detached panel is already down');
  assert.equal(slideToward(undefined, true), 0, 'an unset, attached panel is already home');
  assert.equal(slideToward(NaN, true), 0);
});

test('every panel is drawn, attached or set down', () => {
  // The old rule hid a panel whose slide was 0, which is the attached position:
  // the frame loop therefore switched both glass sides and the roof off on the
  // first frame, and the tint button and the sliding highlight acted on groups
  // nobody could see.
  assert.equal(panelVisible(0), true, 'an attached panel is drawn');
  assert.equal(panelVisible(0.01), true);
  assert.equal(panelVisible(0.05), true);
  assert.equal(panelVisible(1), true, 'a set-down panel is drawn beside the rig');
  assert.equal(panelVisible(0, true), true, 'an exploded rig keeps its panels visible');
});

test('the workshop still shows the three panels it always has', () => {
  assert.deepEqual(PANEL_KEYS, ['left', 'right', 'top']);
});
