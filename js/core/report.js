// One place that turns a caught error into something the player can act on.
//
// The codebase had 28 bare `catch {}` blocks: a storage write that failed, a
// part that could not be modelled, a save that never happened - all silent.
// This module keeps the console line for developers and shows one plain toast
// per problem per session, so a failure is visible without spamming the screen.

import { toast } from '../ui/toast.js';

const seen = new Set();

function keyOf(scope, message) {
  return `${scope}:${message}`.toLowerCase().slice(0, 140);
}

/**
 * @param {string} scope    short name of the area, used to de-duplicate
 * @param {Error|unknown} error
 * @param {string} friendly one plain sentence the player can understand
 * @param {{silent?: boolean, duration?: number}} options
 */
export function reportError(scope, error, friendly, options = {}) {
  const detail = error && error.message ? error.message : String(error || '');
  console.warn(`[${scope}] ${friendly}${detail ? ` (${detail})` : ''}`, error);

  if (options.silent) return;

  const key = keyOf(scope, friendly);
  if (seen.has(key)) return;
  seen.add(key);

  // Showing the toast is the nice-to-have half: a reporter that throws while
  // reporting an error would hide the original problem, so it stays quiet when
  // there is no DOM to draw into (tests, a worker, a very early failure).
  try {
    toast(friendly, 'warn', { title: 'Something did not finish', duration: options.duration || 5200 });
  } catch {
    /* no DOM: the console line above is the report */
  }
}

/** Clears the de-duplication list. Only used by tests. */
export function resetReportedErrors() {
  seen.clear();
}
