// Where the camera should look from to show one part.
//
// The rig is not free-flying: the camera always orbits the middle of the case.
// So "frame this part" can only mean "swing round to the side the part sits
// on, tilt to its height, and get close enough to read it". That rule lived
// inline in the scene with the angles typed in, so every part was framed from
// the same place no matter where it was mounted.
//
// Pure maths, no three.js: a part position in, orbit angles out.

/** The orbit limits the camera itself enforces. */
export const ORBIT = {
  minPhi: 0.34,
  maxPhi: 2.1,
  minRadius: 2.05,
  maxRadius: 6.4,
};

/** Close enough to read a part without clipping the case around it. */
export const FOCUS_RADIUS_FACTOR = 0.78;

/** Below this the part is at the middle, so its direction means nothing. */
const CENTRE_EPSILON = 0.02;

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

/**
 * Orbit angles that put one part in view.
 *
 * @param {object} args
 * @param {{x:number,y:number,z:number}} args.position  Part centre, world space.
 * @param {number} args.theta     The angle the camera holds now.
 * @param {number} args.radius    The distance the camera holds now.
 * @param {number} [args.eyeY]    The height the camera looks at.
 * @returns {{theta:number, phi:number, radius:number}|null} null when the
 *   position cannot be trusted, so the caller keeps the current view.
 */
export function focusAngles({ position, theta, radius, eyeY = 0.03 } = {}) {
  const x = Number(position?.x);
  const y = Number(position?.y);
  const z = Number(position?.z);
  if (![x, y, z].every(Number.isFinite)) return null;

  const spin = Math.hypot(x, z);
  // A part sitting on the centre line has no side to be seen from, so spinning
  // to face it would be a pointless swing: hold the angle the player has.
  const held = Number.isFinite(theta) ? theta : 0;
  const aim = spin < CENTRE_EPSILON ? held : Math.atan2(x, z);

  // Height sets the tilt: a part high in the case is looked down on, one near
  // the floor is looked up at. The camera sees the middle at eye height, so
  // the vertical offset is measured from there.
  const rise = y - eyeY;
  const reach = Math.max(spin, CENTRE_EPSILON);
  const tilt = Math.atan2(rise, reach);

  const phi = clamp(Math.PI / 2 - tilt, ORBIT.minPhi, ORBIT.maxPhi);
  const from = Number.isFinite(radius) && radius > 0 ? radius : ORBIT.maxRadius;
  const nextRadius = clamp(from * FOCUS_RADIUS_FACTOR, ORBIT.minRadius, ORBIT.maxRadius);

  return { theta: aim, phi, radius: nextRadius };
}
