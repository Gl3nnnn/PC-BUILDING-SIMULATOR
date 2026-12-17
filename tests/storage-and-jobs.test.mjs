// Storage, personalities, the delivery gate and build diffs.
//
// These four are the parts of this round that are pure logic, so they can be
// proved without a browser: one storage entry point with a schema version, six
// customer personalities that grade the same build differently, a gate that
// refuses a weak build, and a diff that survives a rename or an empty change.

import test from 'node:test';
import assert from 'node:assert/strict';

// localStorage stand-in: the modules read it at import time, so it has to exist
// before they load. A Map is enough for everything they do.
const memo = new Map();
globalThis.localStorage = {
  getItem: (key) => (memo.has(key) ? memo.get(key) : null),
  setItem: (key, value) => memo.set(key, String(value)),
  removeItem: (key) => memo.delete(key),
  clear: () => memo.clear(),
};

const { readKey, writeKey, removeKey, OWNED_KEYS, clearOwned, storageAvailable } = await import('../js/core/local-store.js');
const { PERSONALITIES, personalityFor, deliveryGate, evaluateJob } = await import('../js/core/gameplay.js');
const { diffBuilds, describeChange } = await import('../js/core/diff.js');
const { emptyBuild, decodeBuild, encodeBuild, sanitizeBuild } = await import('../js/core/build.js');
const { JOBS, getJob } = await import('../js/data/jobs.js');
const { HARDWARE } = await import('../js/data/hardware.js');

/* --- one storage entry point -------------------------------------------- */

test('storage reports availability from the real localStorage', () => {
  assert.equal(storageAvailable(), true);
});

test('a written value reads back', () => {
  writeKey('test.key', 1, { hello: 'world' });
  assert.deepEqual(readKey('test.key', 1, null), { hello: 'world' });
});

test('a value from an older schema reads as absent instead of half-loading', () => {
  writeKey('test.version', 2, { shape: 'new' });
  assert.deepEqual(readKey('test.version', 1, 'FALLBACK'), 'FALLBACK');
});

test('the stored entry is wrapped with its own version number', () => {
  writeKey('test.wrapped', 3, { a: 1 });
  const raw = JSON.parse(globalThis.localStorage.getItem('test.wrapped'));
  assert.equal(raw.v, 3);
  assert.deepEqual(raw.value, { a: 1 });
});

test('a missing key returns the fallback and never throws', () => {
  assert.equal(readKey('test.absent', 1, 'DEFAULT'), 'DEFAULT');
});

test('removeKey really removes, so a reset clears the value', () => {
  writeKey('test.remove', 1, 'x');
  removeKey('test.remove');
  assert.equal(readKey('test.remove', 1, null), null);
});

test('every key the app owns is listed for a clean reset', () => {
  assert.ok(OWNED_KEYS.length >= 8);
  assert.ok(OWNED_KEYS.includes('pcbs.career.v1'));
  assert.ok(OWNED_KEYS.includes('pcbs.learn.v1'));
  assert.ok(OWNED_KEYS.every((key) => key.startsWith('pcbs.')));
  clearOwned();
  OWNED_KEYS.forEach((key) => assert.equal(globalThis.localStorage.getItem(key), null));
});

/* --- customer personalities --------------------------------------------- */

test('six personalities exist and each weights at least one check', () => {
  const keys = Object.keys(PERSONALITIES);
  assert.equal(keys.length, 6);
  keys.forEach((key) => {
    const person = PERSONALITIES[key];
    assert.equal(person.id, key);
    assert.ok(person.label && person.note, `${key} needs a label and a note`);
    assert.ok(Object.keys(person.weights).length > 0, `${key} weights nothing`);
  });
});

test('a quiet client weighs noise above lighting', () => {
  assert.ok(PERSONALITIES.quiet.weights.quiet > PERSONALITIES.quiet.weights.rgb);
});

test('an RGB client is the other way round', () => {
  assert.ok(PERSONALITIES.rgb.weights.rgb > PERSONALITIES.rgb.weights.quiet);
});

test('every job in the catalogue carries a personality the engine knows', () => {
  JOBS.forEach((job) => {
    assert.ok(job.personality, `${job.id} has no personality`);
    assert.ok(PERSONALITIES[job.personality], `${job.id} names an unknown personality ${job.personality}`);
  });
});

test('personalityFor returns null for a job with none, instead of throwing', () => {
  assert.equal(personalityFor({ id: 'none' }), null);
});

test('a personality changes the score even with every part missing', () => {
  const empty = emptyBuild();
  const speed = evaluateJob({ ...JOBS[0], personality: 'speed' }, empty);
  const quiet = evaluateJob({ ...JOBS[0], personality: 'quiet' }, empty);
  // The weights differ, so the same empty build cannot score the same.
  assert.notEqual(speed.score, quiet.score);
});

/* --- delivery gate ------------------------------------------------------- */

test('three stars is delivered and two is refused', () => {
  assert.equal(deliveryGate({ stars: 3 }).passed, true);
  assert.equal(deliveryGate({ stars: 2 }).passed, false);
});

test('the refusal names the stars and the threshold, so the player knows why', () => {
  const gate = deliveryGate({ stars: 2 });
  assert.match(gate.reason, /refused/i);
  assert.match(gate.reason, /2/);
  assert.match(gate.reason, /3/);
});

test('a five star build is accepted with a plain reason', () => {
  const gate = deliveryGate({ stars: 5 });
  assert.equal(gate.passed, true);
  assert.match(gate.reason, /accepted/i);
});

/* --- build diffs --------------------------------------------------------- */

function buildWith(category, ids, extra = {}) {
  const build = emptyBuild();
  build.items[category] = ids;
  return Object.assign(build, extra);
}

test('a swap is reported with both part names and the price difference', () => {
  const cases = HARDWARE.filter((item) => item.category === 'case').slice(0, 2);
  const before = buildWith('case', [cases[0].id]);
  const after = buildWith('case', [cases[1].id]);
  const diff = diffBuilds(before, after);
  assert.equal(diff.changes.length, 1);
  assert.equal(diff.changes[0].type, 'swapped');
  assert.equal(diff.changes[0].from, cases[0].name);
  assert.equal(diff.changes[0].to, cases[1].name);
  assert.equal(diff.totalDelta, Number(cases[1].price) - Number(cases[0].price));
});

test('adding a part reports it as added, not as a swap', () => {
  const gpu = HARDWARE.find((item) => item.category === 'gpu');
  const diff = diffBuilds(emptyBuild(), buildWith('gpu', [gpu.id]));
  assert.equal(diff.changes[0].type, 'added');
  assert.equal(diff.changes[0].to, gpu.name);
});

test('removing a part reports it as removed', () => {
  const gpu = HARDWARE.find((item) => item.category === 'gpu');
  const diff = diffBuilds(buildWith('gpu', [gpu.id]), emptyBuild());
  assert.equal(diff.changes[0].type, 'removed');
  assert.equal(diff.changes[0].from, gpu.name);
});

test('an unchanged build says so in words instead of listing nothing', () => {
  const build = buildWith('cpu', [HARDWARE.find((item) => item.category === 'cpu').id]);
  const diff = diffBuilds(build, build);
  assert.equal(diff.changes.length, 0);
  assert.match(diff.summary, /no part changes/i);
});

test('a rename alone is reported even with identical parts', () => {
  const build = buildWith('cpu', [HARDWARE.find((item) => item.category === 'cpu').id]);
  const diff = diffBuilds(build, { ...build, name: 'Renamed rig' });
  assert.equal(diff.changes.length, 0);
  assert.equal(diff.renamed.to, 'Renamed rig');
  assert.match(diff.summary, /renamed/i);
});

test('describeChange prints a readable line with a sign', () => {
  const gpu = HARDWARE.find((item) => item.category === 'gpu');
  const diff = diffBuilds(emptyBuild(), buildWith('gpu', [gpu.id]));
  const line = describeChange(diff.changes[0]);
  assert.match(line, /\+/);
  assert.match(line, /added/i);
  assert.ok(line.includes(gpu.name));
});

/* --- share links are bounded -------------------------------------------- */

test('a hand-made giant share link is refused in one comparison', () => {
  const huge = 'a'.repeat(4001);
  assert.throws(() => decodeBuild(huge), /too long/i);
});

test('a real build still round-trips through a share link', () => {
  const build = buildWith('cpu', [HARDWARE.find((item) => item.category === 'cpu').id]);
  const back = decodeBuild(encodeBuild(build));
  assert.deepEqual(back.items.cpu, build.items.cpu);
});

test('sanitizeBuild drops a part id that no longer exists in the catalogue', () => {
  const build = sanitizeBuild({ name: 'Old save', items: { cpu: ['cpu-does-not-exist'] } });
  assert.deepEqual(build.items.cpu, []);
});
