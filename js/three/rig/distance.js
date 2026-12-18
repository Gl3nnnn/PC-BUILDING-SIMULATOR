// Distance-based detail for the 3D rig.
//
// The orbit camera is clamped between 2.05 and 6.4 units, so "far away" is a
// known range rather than a guess. At the far end a corner screw on a fan is
// well under one pixel across: it cannot be seen, but it is still a draw call
// and a piece of geometry sent to the GPU on every frame.
//
// Only detail that is genuinely invisible gets switched off. Frames, blades,
// hubs and light rings stay at every distance, because those are what make the
// fan read as a fan.
//
// One small pure module, so the rule can be tested without a browser.

/** Camera radius up to which the finest details are worth drawing. */
export const FINE_DETAIL_RADIUS = 4.8;

/**
 * Should the finest details - fan corner screws, sub-pixel trim - be drawn?
 *
 * @param {number} radius Distance from the camera to the case centre.
 * @returns {boolean} True when the camera is close enough for them to show.
 */
export function showsFineDetail(radius) {
  // A missing or nonsense distance must never hide detail: showing it costs a
  // little, hiding it by mistake looks like a broken model.
  if (!Number.isFinite(radius)) return true;
  return radius <= FINE_DETAIL_RADIUS;
}
