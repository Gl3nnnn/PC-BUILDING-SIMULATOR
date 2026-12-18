/**
 * Explode-by-group rules.
 *
 * The 3D view used to have one switch: everything apart, or everything
 * together. That is unhelpful on a full rig, because the panels fly out and
 * hide the parts you were trying to look at. This module decides, for a given
 * mode, how far each group travels - and nothing else. The scene multiplies
 * those factors by real offsets, so this file stays testable in Node with no
 * renderer and no canvas.
 */

/** The groups that can be separated. `panels` is the case shell, the rest are
 *  parts inside it, grouped the way a builder would think about them. */
export const EXPLODE_GROUPS = [
  { id: 'all', label: 'Everything' },
  { id: 'panels', label: 'Case panels' },
  { id: 'cooling', label: 'Cooling' },
  { id: 'cards', label: 'Cards and memory' },
  { id: 'power', label: 'Power and drives' },
];

/** Groups that actually move. `all` is a mode, not a group. */
export const EXPLODE_KEYS = ['panels', 'cooling', 'cards', 'power'];

/** A fresh, fully assembled set of factors. */
export function restTargets() {
  const targets = {};
  for (const key of EXPLODE_KEYS) targets[key] = 0;
  return targets;
}

/**
 * How far each group should travel, as 0..1 factors.
 * Accepts `false`/`true` too, so an old saved setting still works.
 */
export function explodeTargets(mode) {
  const targets = restTargets();
  if (!mode || mode === 'off') return targets;
  if (mode === 'all' || mode === true) {
    for (const key of EXPLODE_KEYS) targets[key] = 1;
    return targets;
  }
  if (EXPLODE_KEYS.includes(mode)) targets[mode] = 1;
  return targets;
}

/** The next mode when the Explode button is pressed: off, everything, then one
 *  group at a time, then back to off. */
export function nextExplodeMode(mode) {
  const order = ['off', ...EXPLODE_GROUPS.map((group) => group.id)];
  const index = order.indexOf(mode === true ? 'all' : mode);
  return order[(index + 1) % order.length];
}

/** Whether anything is currently separated. */
export function isExploded(mode) {
  return Boolean(mode) && mode !== 'off';
}

/** The name to show on the badge, or null when everything is together. */
export function explodeLabel(mode) {
  if (!isExploded(mode)) return null;
  const found = EXPLODE_GROUPS.find((group) => group.id === mode);
  return found ? found.label : 'Everything';
}

/** Which group a catalogue category belongs to. Null means it stays put: the
 *  motherboard and the CPU are what everything else is measured against. */
export function groupForCategory(category) {
  if (category === 'gpu' || category === 'ram') return 'cards';
  if (category === 'cooler' || category === 'fans') return 'cooling';
  if (category === 'psu' || category === 'storage') return 'power';
  return null;
}

/**
 * Travel for one category, as fractions of the case's width and height so the
 * movement scales with the rig instead of being a fixed number of centimetres.
 * Directions follow where the part sits: cooling lifts, cards come out toward
 * the glass, power and drives slide out of the back.
 */
export function categoryTravel(category) {
  switch (category) {
    case 'cooler':
      return { x: 0, y: 0.26, z: 0 };
    case 'fans':
      return { x: 0, y: 0.17, z: 0 };
    case 'gpu':
      return { x: -0.22, y: 0, z: 0 };
    case 'ram':
      return { x: 0, y: 0.13, z: 0 };
    case 'psu':
      return { x: 0, y: 0, z: 0.2 };
    case 'storage':
      return { x: 0, y: 0, z: 0.15 };
    default:
      return { x: 0, y: 0, z: 0 };
  }
}
