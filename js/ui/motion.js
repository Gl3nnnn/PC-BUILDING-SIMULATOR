// Motion preferences that CSS cannot enforce.
//
// The stylesheet floor in css/comfort.css neutralises every animation and
// transition when the player asks for reduced motion, but a JavaScript call to
// scrollIntoView({ behavior: 'smooth' }) bypasses that floor completely: the
// behaviour is passed explicitly, so the CSS `scroll-behavior: auto !important`
// never applies. Every smooth scroll in the app therefore goes through here.

const QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Which scroll behaviour to request.
 * Pure so it can be tested without a browser; `reduced` is the only input.
 */
export function scrollBehavior(reduced) {
  return reduced ? 'auto' : 'smooth';
}

/**
 * The player's motion preference right now.
 * Read at call time, not at load time, so toggling the OS setting takes effect
 * without a reload. Falls back to "no preference" where matchMedia is missing.
 */
export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return Boolean(window.matchMedia(QUERY).matches);
  } catch {
    return false;
  }
}

/** Convenience: the correct behaviour for the current preference. */
export function scrollBehaviorNow() {
  return scrollBehavior(prefersReducedMotion());
}
