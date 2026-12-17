/**
 * One place that touches localStorage.
 *
 * Before this module, five parts of the app read and wrote their own keys with
 * their own try/catch, so a blocked-storage browser failed in five different
 * ways and nobody could say which keys existed. Every key now has a schema
 * version: a reader either gets a value it understands, or the default, and the
 * bad entry is replaced on the next write.
 *
 * IndexedDB is still the home of saved builds (see db.js); this module is for
 * the small things: settings, career save, lesson marks, achievements, mode.
 */

const VERSION_SUFFIX = 'v';
const compatibility = new WeakMap();

// A failure hook, so a blocked or full browser reports once instead of failing
// silently. The listener is installed by the app (reportError), which keeps this
// module free of UI imports and safe to use in tests.
let onFailure = null;

/** Install the one function that hears about storage failures. */
export function setStorageFailureHandler(handler) {
  onFailure = typeof handler === 'function' ? handler : null;
}

function noteFailure(key, error) {
  if (!onFailure) return;
  try {
    onFailure({ key, error });
  } catch {
    /* a failing reporter must never break a save */
  }
}

function memory() {
  return globalThis.__pcbsMemoryStore || (globalThis.__pcbsMemoryStore = new Map());
}

function storage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

export function storageAvailable() {
  return Boolean(storage());
}

/**
 * Read a key.
 * `version` is the schema number this code understands. A stored entry with a
 * different version is treated as absent, so a shape change never half-loads.
 */
export function readKey(key, version, fallback) {
  const store = storage();
  if (!store) {
    const cache = memory();
    return cache.has(key) ? cache.get(key) : fallback;
  }
  try {
    const raw = store.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (version != null) {
      const storedVersion = parsed?.[VERSION_SUFFIX];
      if (storedVersion !== version) {
        compatibility.set(store, (compatibility.get(store) || 0) + 1);
        return fallback;
      }
      return parsed.value ?? fallback;
    }
    return parsed;
  } catch (error) {
    noteFailure(key, error);
    return fallback;
  }
}

export function writeKey(key, version, value) {
  const store = storage();
  if (!store) {
    memory().set(key, value);
    return false;
  }
  try {
    const payload = version == null ? value : { [VERSION_SUFFIX]: version, value };
    store.setItem(key, JSON.stringify(payload));
    return true;
  } catch (error) {
    memory().set(key, value);
    noteFailure(key, error);
    return false;
  }
}

export function removeKey(key) {
  const store = storage();
  memory().delete(key);
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    /* nothing to do */
  }
}

/** Keys this app owns, so a reset can clear exactly them. */
export const OWNED_KEYS = [
  'pcbs.settings.v1',
  'pcbs.current.v1',
  'pcbs.career.v1',
  'pcbs.learn.v1',
  'pcbs.mode.v1',
  'pcbs.achv.v1',
  'pcbs.saved.v1',
  'pcbs.ratings.v1',
];

export function clearOwned() {
  OWNED_KEYS.forEach(removeKey);
  try {
    const store = storage();
    OWNED_KEYS.forEach((key) => store?.removeItem(key));
  } catch {
    /* nothing to do */
  }
}

export function ownedKeyCount() {
  return OWNED_KEYS.length;
}
