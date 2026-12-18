// Keyboard movement for tab strips and list rows.
//
// The category strip is a set of real buttons, so Tab and Enter already work.
// What a tab strip also owes a keyboard user is arrow-key stepping that wraps
// at both ends, plus Home and End for the two extremes. Keeping the arithmetic
// here (instead of inside a page module that needs a DOM to import) means it can
// be tested on its own.

/** Keys this module answers to. */
export const NAV_KEYS = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'];

/**
 * Where the focus should land after a key press.
 *
 * @param {number} length  how many steps the strip has
 * @param {number} current index of the focused step, or -1 when focus is outside
 * @param {string} key     the key that was pressed
 * @returns {number|null}  the index to move to, or null when the key is not ours
 */
export function nextTabIndex(length, current, key) {
  if (!Number.isInteger(length) || length <= 0) return null;
  if (!NAV_KEYS.includes(key)) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  if (!Number.isInteger(current) || current < 0 || current >= length) return 0;

  const back = key === 'ArrowUp' || key === 'ArrowLeft';
  return (current + (back ? -1 : 1) + length) % length;
}
