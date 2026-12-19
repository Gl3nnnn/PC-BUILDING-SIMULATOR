/**
 * The three game modes.
 *
 * Free build, Career and Learning are three ways into the same workshop. The
 * chosen mode is only a preference: it decides which page the game opens on and
 * which surface the header highlights. No mode is ever locked away, because a
 * player who wants to build a PC should not have to finish a quiz first.
 */

import { readKey, writeKey } from './local-store.js';
import { LESSONS } from '../data/lessons.js';

const KEY = 'pcbs.mode.v1';
const MODE_VERSION = 2;

export const MODES = [
  {
    id: 'free',
    title: 'Free build',
    icon: 'wrench',
    tagline: 'Any part, any budget',
    blurb: 'The whole catalogue with no limits. Pick anything, watch the price, the compatibility checks and the 3D preview, then save or share the build.',
    route: '#/builder',
    cta: 'Open builder',
  },
  {
    id: 'career',
    title: 'Career',
    icon: 'money',
    tagline: 'Customers, budgets, ratings',
    blurb: 'Real briefs with a peso budget and a performance target. Order the parts, assemble them, pass the boot test, then collect the fee and your star rating.',
    route: '#/career',
    cta: 'See the job board',
  },
  {
    id: 'learn',
    title: 'Learn',
    icon: 'bookmark',
    tagline: 'Lessons and assessments',
    blurb: `${numberWord(LESSONS.length)} guided lessons from part identification to airflow, BIOS and undervolting, each ending in a short assessment that has to be answered correctly to count as passed.`,
    route: '#/learn',
    cta: 'Start learning',
  },
];

/**
 * Count in words, up to ten, so the blurb reads like copy rather than a
 * database row. Derived from the lesson list instead of typed in, because the
 * old copy still said "six" after the seventh lesson shipped.
 */
function numberWord(n) {
  return ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][n] || String(n);
}

export const MODES_BY_ID = Object.fromEntries(MODES.map((mode) => [mode.id, mode]));

const listeners = new Set();
let active = load();

function load() {
  const id = readKey(KEY, MODE_VERSION, null);
  if (MODES_BY_ID[id]) return id;
  // A brand-new player is in the open workshop, not in career mode. Defaulting
  // to career used to light up the Career chip on a first visit to Home.
  return 'free';
}

function emit() {
  listeners.forEach((handler) => {
    try {
      handler(active);
    } catch (error) {
      console.error(error);
    }
  });
}

export function getActiveModeId() {
  return active;
}

export function getActiveMode() {
  return MODES_BY_ID[active] || MODES[0];
}

export function setActiveMode(id) {
  if (!MODES_BY_ID[id]) return getActiveModeId();
  active = id;
  writeKey(KEY, MODE_VERSION, active);
  emit();
  return active;
}

export function onMode(handler) {
  listeners.add(handler);
  return () => listeners.delete(handler);
}

/**
 * Old or alternate addresses that render a page already reachable another way.
 * They all render the same content as their target, so the shell should treat
 * them as that page: one menu link lit, one title — never a page with no
 * current link.
 */
export const ROUTE_ALIASES = {
  saved: 'builds',
  data: 'settings',
};

/** The page a route really shows, following any alias to its target. */
export function canonicalRoute(route) {
  return ROUTE_ALIASES[route] || route;
}

/** The mode a route belongs to, used to keep the header pill honest. */
export function modeForRoute(route) {
  const page = canonicalRoute(route);
  if (page === 'learn') return 'learn';
  if (['career', 'repair'].includes(page)) return 'career';
  // The open workshop and the saved-builds list are free build, so picking
  // Career and then opening the Builder no longer leaves Career lit up.
  if (['builder', 'workshop', 'builds', 'visualizer'].includes(page)) return 'free';
  return null;
}
