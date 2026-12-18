/**
 * Which bay is the pointer over, while a part is being dragged in the workshop.
 *
 * The scene reports every bay as a point in canvas pixels plus a radius in
 * scene units, and this module turns that into the one bay the pointer is
 * actually aiming at. It is kept apart from the page because a wrong answer
 * here means a part lands in the wrong place: the CPU, the paste and the
 * cooler bays sit within a tenth of a unit of each other, so the choice has to
 * be made by rule, not by whichever bay happened to come first in the list.
 *
 * Nothing here touches the DOM or three.js, so the rule can be checked without
 * a renderer.
 */

/**
 * A glow a few pixels wide is impossible to hit, so every bay answers to at
 * least this many pixels around its centre.
 */
export const MIN_REACH_PX = 48;

/**
 * Scene units to canvas pixels for the ring. The rig turns and the panel moves
 * between one dragover event and the next, so this is a rough match on purpose.
 */
export const RADIUS_TO_PIXELS = 900;

/** How far a bay's glow can be hit from its centre, in canvas pixels. */
export function bayReach(radius) {
  const size = Number.isFinite(radius) ? radius : 0;
  return Math.max(MIN_REACH_PX, size * RADIUS_TO_PIXELS);
}

/**
 * The drop halo drawn under the pointer. It is drawn larger than the hit area
 * so the glow reads as a target rather than a dot, and never smaller than a
 * comfortable touch size.
 */
export function haloSize(radius) {
  const size = Number.isFinite(radius) ? radius : 0;
  return Math.max(96, size * 1500);
}

/**
 * The bay the pointer is aimed at, or null.
 *
 * `positions` is what the scene reports: `{ id, x, y, radius, behind, visible }`
 * in canvas pixels. A bay is skipped when it is behind the camera, because its
 * point is a mirrored lie, and when the scene has switched its ring off,
 * because an empty bay that is not drawn is not something the player can aim
 * at. Choosing the nearest bay and then checking the distance means a bay can
 * never win just by being first in the list.
 */
export function bayAtPoint(positions, x, y) {
  if (!Array.isArray(positions) || !Number.isFinite(x) || !Number.isFinite(y)) return null;

  let best = null;
  let bestGap = Infinity;

  for (const bay of positions) {
    if (!bay || bay.behind) continue;
    if (bay.visible === false) continue;
    if (!Number.isFinite(bay.x) || !Number.isFinite(bay.y)) continue;

    const gap = Math.hypot(bay.x - x, bay.y - y) - bayReach(bay.radius);
    if (gap < bestGap) {
      bestGap = gap;
      best = bay;
    }
  }

  return best && bestGap <= 0 ? best : null;
}
