/* --- removable case panels -------------------------------------------------
 * Taking a side off is something you do with your hands, so it has to look like
 * it: the panel slides out sideways and is set down on the bench beside the rig
 * instead of vanishing into a hole.
 *
 * The motion used to be two numbers typed into the scene, and one of them was
 * wrong: side panels dropped by half the case height, which pushed their bottom
 * edge 0.63 below the bench - through the worktop, out of sight. Nothing could
 * catch it because the arithmetic lived inline in a 1,300-line file.
 *
 * Everything here is plain numbers, so the resting places can be checked
 * without a renderer.
 * ------------------------------------------------------------------------- */

// Which panel is which, in the order the workshop shows them.
export const PANEL_KEYS = ['left', 'right', 'top'];

// How fast a panel eases between attached and set down. 0.1 per frame is the
// feel the workshop has always had: quick enough to read as a slide, slow
// enough that it does not snap.
export const SLIDE_RATE = 0.1;

// A set-down side panel leans a little against the rig. A small lean, not a
// quarter turn: the panel rotates about the case centre, so a big angle swings
// it off the worktop.
export const LEAN = 0.16;

// How far a side panel slides out, as a fraction of the case width. 0.62 clears
// the case's own half width (0.5) with room to spare.
export const SIDE_TRAVEL = 0.62;

// The roof lifts straight up off the rig rather than being set down beside it.
export const ROOF_LIFT = 0.7;

// A set-down panel rests just above the bench, not on it: a hair of clearance
// reads as a panel laid down rather than one sunk into the wood.
export const CLEARANCE = 0.02;

// How far the panel's bottom edge rises when it leans. Rotating a panel of
// half-height h by angle a lifts its lowest point by (1 - cos a) * h, so a
// panel that is set down without allowing for this ends up cutting the bench.
export function leanLift(caseH, lean = LEAN) {
  return (1 - Math.cos(Math.abs(lean))) * (caseH / 2);
}

// -1 for the left panel, +1 for the right, 0 for the roof.
export function panelAway(key) {
  if (key === 'left') return -1;
  if (key === 'right') return 1;
  return 0;
}

export function panelLean(key) {
  return panelAway(key) * LEAN;
}

/**
 * Where a panel travels to when it comes off, as a delta from its attached
 * position. `panelBottomY` is the world height of the panel's bottom edge while
 * attached; `benchTopY` is the world height of the worktop surface.
 *
 * The returned y is worked out so the panel's lowest point - including the lift
 * the lean gives it - ends up at the bench plus a small clearance. A roof panel
 * lifts instead, so it can never cut the bench.
 */
export function panelRestOffset(key, { caseW, caseH, panelBottomY, benchTopY }) {
  const away = panelAway(key);

  if (key === 'top') {
    return { x: 0, y: caseH * ROOF_LIFT, rotationZ: 0 };
  }

  const lean = away * LEAN;
  const travelX = away * caseW * SIDE_TRAVEL;
  const lift = leanLift(caseH, lean);
  const y = benchTopY + CLEARANCE + lift - panelBottomY;

  return { x: travelX, y, rotationZ: lean };
}

// How close to rest counts as arrived. Easing is asymptotic, so without a snap
// a panel creeps for as long as the page is open and never quite settles: the
// offset keeps being recomputed for a panel that looks finished.
export const SNAP = 0.002;

// Ease one panel's slide a frame closer to its target, 0 attached and 1 set
// down. Snaps on arrival, and is capped so a long stall in frame timing cannot
// overshoot past the rest position and jump back.
export function slideToward(current, attached, rate = SLIDE_RATE) {
  const target = attached ? 0 : 1;
  const from = Number.isFinite(current) ? current : target;
  const next = from + (target - from) * rate;
  if (Math.abs(target - next) <= SNAP) return target;
  if (target === 0) return Math.max(0, next);
  return Math.min(1, next);
}

// Every panel is drawn, at rest as well as in motion.
//
// This used to hide a panel whose slide was 0 - which is the attached, home
// position - so the frame loop switched both glass sides and the roof off on
// the very first frame. The glass tint, the sliding highlight and the roof
// window all act on those groups, so every one of them was acting on something
// that was not being drawn.
export function panelVisible(slide = 0, exploded = false) {
  void slide;
  void exploded;
  return true;
}

/**
 * The lowest point a side panel reaches once it is set down. Used by the tests
 * and by the scene's own sanity check: it must never be below the bench top.
 */
export function restLowestY(key, options) {
  const offset = panelRestOffset(key, options);
  const lift = key === 'top' ? 0 : leanLift(options.caseH, offset.rotationZ);
  return options.panelBottomY + offset.y + lift;
}
