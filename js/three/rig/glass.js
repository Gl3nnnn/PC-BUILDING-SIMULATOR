// The side glass used to carry one fixed additive band: a phone-torch highlight
// painted at one depth and left there forever. Real tempered glass slides its
// highlight across the pane as you walk around it - that movement is most of
// what tells the eye the surface is glass and not a faint blue rectangle.
//
// The rule is a glide, not a bob. A cosine was the obvious first choice and it
// was wrong: it swung the band out and back to the same edge, which reads as a
// wobble rather than a reflection sweeping past. So the band travels one way
// across the pane as the camera orbits, then reappears at the far edge half a
// turn later. The fade covers that hand-over, because the band is at its
// dimmest exactly when it jumps - nothing visible pops.
//
// This module has no three.js and no DOM: it takes angles and a pane width and
// returns numbers, which is what makes the behaviour testable in plain Node.

/** A half turn. The highlight repeats every half turn, because a band with two
 *  long edges looks the same after the pane has flipped once. */
const HALF_TURN = Math.PI;

/** Camera angle that puts the highlight dead centre on the pane. That is the
 *  side view, which is where the rig is normally judged from. */
export const STRIPE_CENTER_THETA = HALF_TURN / 2;

/** Weakest the highlight can get, so it never disappears entirely. */
const MIN_FADE = 0.4;

const wrapHalfTurn = (value) => {
  const wrapped = value % HALF_TURN;
  return wrapped < 0 ? wrapped + HALF_TURN : wrapped;
};

/**
 * How far the highlight sits from the pane's centre, as a fraction of half the
 * pane width. Returns -1 to 1: -1 at the rear edge, 0 dead centre, 1 at the
 * front edge. The band sweeps one way as the camera orbits.
 */
export function stripeOffset(theta) {
  // Shifted by a quarter turn so the side view lands on zero: without it the
  // band sat against an edge while the camera was square-on to the glass.
  const phase = wrapHalfTurn(theta - STRIPE_CENTER_THETA + HALF_TURN / 2);
  return (2 * phase) / HALF_TURN - 1;
}

/**
 * Strength multiplier for the highlight: brightest in the middle of the pane,
 * dimmest at the edges. That falloff is what stops it reading as a painted-on
 * stripe, and it hides the moment the band wraps around.
 */
export function stripeFade(theta) {
  const centred = 1 - Math.abs(stripeOffset(theta));
  return MIN_FADE + (1 - MIN_FADE) * centred;
}

/**
 * Where the band's centre sits on the pane, in metres, measured from the pane's
 * centre along its depth. `span` is the furthest it may travel either way.
 */
export function stripePosition(theta, span) {
  const limit = Number.isFinite(span) && span > 0 ? span : 0;
  return stripeOffset(theta) * limit;
}

/**
 * Opacity to hand the material: the band's base strength scaled by how centred
 * it is, and by a 0-1 glare level so photo presets can soften or sharpen it.
 */
export function stripeOpacity(theta, base = 0.16, glare = 1) {
  const strength = Number.isFinite(base) ? Math.max(0, base) : 0.16;
  const level = Number.isFinite(glare) ? Math.max(0, glare) : 1;
  return strength * stripeFade(theta) * level;
}
