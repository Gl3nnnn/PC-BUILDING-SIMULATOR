import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ACHIEVEMENTS,
  ACHIEVEMENTS_BY_ID,
  GROUPS,
  makeContext,
  listAchievements,
} from '../js/core/achievements.js';
import { LESSONS } from '../js/data/lessons.js';
import { readFileSync } from 'node:fs';

/**
 * A context built the honest way: the same helper the app uses, with the same
 * shape of arguments the Data page passes.
 */
function realContext(overrides = {}) {
  const ctx = makeContext({
    savedBuilds: [],
    career: {
      level: 1,
      jobsDone: 0,
      repaired: 0,
      starsTotal: 0,
      cleanJobs: 0,
      fiveStars: 0,
      thriftyJobs: 0,
      noHintJobs: 0,
      perfectRepairs: 0,
      swiftRepairs: 0,
      earned: 0,
      ...overrides,
    },
    learn: { passed: 0, total: LESSONS.length, attempts: 0, firstTry: 0 },
    build: { cpu: ['cpu-1'], gpu: [] },
    evaluateBuild: null,
  });

  // Counters are an open bag: `record()` creates a key the first time an event
  // happens, so a brand new profile has none of them yet. Seeding the names the
  // rules ask for mirrors that and keeps the checks below strict.
  counterNames().forEach((name) => {
    if (!(name in ctx.counters)) ctx.counters[name] = 0;
  });

  return ctx;
}

/** Every counter name any rule reads, taken from the rules themselves. */
function counterNames() {
  const names = new Set();
  ACHIEVEMENTS.forEach((entry) => {
    [...String(entry.measure).matchAll(/ctx\.counters\.([a-zA-Z]+)/g)]
      .forEach(([, name]) => names.add(name));
  });
  return [...names];
}

test('every achievement id is unique', () => {
  const ids = ACHIEVEMENTS.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length, 'two achievements share an id');
});

test('every achievement belongs to a group that the page renders', () => {
  ACHIEVEMENTS.forEach((entry) => {
    assert.ok(GROUPS.includes(entry.group), `${entry.id} has unrendered group ${entry.group}`);
  });
});

/**
 * The bug this test exists for: a rule can read `ctx.career.cleanJobs` while
 * the page only ever passes four career fields. The rule then silently reads
 * undefined and the badge can never unlock. Reading the function source is the
 * only way to check that without a browser.
 */
test('every rule reads a field the snapshot actually provides', () => {
  const ctx = realContext();
  const missing = [];

  ACHIEVEMENTS.forEach((entry) => {
    const source = String(entry.measure);
    const paths = [...source.matchAll(/ctx\.([a-zA-Z]+)\.([a-zA-Z]+)/g)];
    paths.forEach(([, group, field]) => {
      const bag = ctx[group];
      if (!bag || typeof bag !== 'object') {
        missing.push(`${entry.id} reads ctx.${group} which the snapshot does not have`);
      } else if (!(field in bag)) {
        missing.push(`${entry.id} reads ctx.${group}.${field} which the snapshot does not provide`);
      }
    });
  });

  assert.deepEqual(missing, [], `rules read fields that never arrive:\n  ${missing.join('\n  ')}`);
});

test('every rule returns a finite number against a real snapshot', () => {
  const ctx = realContext();
  ACHIEVEMENTS.forEach((entry) => {
    const value = entry.measure(ctx);
    assert.ok(Number.isFinite(Number(value)), `${entry.id} returned ${value}`);
    assert.ok(Number(value) >= 0, `${entry.id} returned a negative value`);
  });
});

test('every achievement has a sane goal and points value', () => {
  ACHIEVEMENTS.forEach((entry) => {
    assert.ok(entry.goal >= 1, `${entry.id} has goal ${entry.goal}`);
    assert.ok(entry.points > 0, `${entry.id} awards no points`);
    assert.ok(['bronze', 'silver', 'gold'].includes(entry.tier), `${entry.id} tier ${entry.tier}`);
    assert.ok(String(entry.text).length > 10, `${entry.id} has no description`);
  });
});

test('the course achievement follows the number of lessons shipped', () => {
  const graduate = ACHIEVEMENTS_BY_ID.graduate;

  assert.equal(graduate.measure(realContext({})), 0, 'unlocked with nothing passed');

  const somePassed = makeContext({
    savedBuilds: [],
    career: {},
    learn: { passed: LESSONS.length - 1, total: LESSONS.length },
    build: null,
  });
  assert.equal(graduate.measure(somePassed), 0, 'unlocked while one lesson is still unpassed');

  const allPassed = makeContext({
    savedBuilds: [],
    career: {},
    learn: { passed: LESSONS.length, total: LESSONS.length },
    build: null,
  });
  assert.equal(graduate.measure(allPassed), 1, 'did not unlock after every lesson passed');
});

test('the career counters unlock their badges when they are earned', () => {
  const cases = [
    ['no-mistake-job', { cleanJobs: 1 }],
    ['five-star-job', { fiveStars: 1 }],
    ['job-under-budget', { thriftyJobs: 1 }],
    ['hint-free', { noHintJobs: 1 }],
    ['twelve-stars', { starsTotal: 12 }],
    ['bench-of-eight', { repaired: 8 }],
    ['repair-first-try', { perfectRepairs: 1 }],
    ['repair-quick', { swiftRepairs: 1 }],
    ['earned-25k', { earned: 25000 }],
    ['level-ten', { level: 10 }],
  ];

  cases.forEach(([id, career]) => {
    const entry = ACHIEVEMENTS_BY_ID[id];
    assert.ok(entry, `no achievement ${id}`);
    const ctx = realContext(career);
    assert.ok(
      Number(entry.measure(ctx)) >= entry.goal,
      `${id} did not unlock at ${JSON.stringify(career)}`,
    );
  });
});

test('a locked achievement reports progress instead of a mystery', () => {
  const ctx = realContext({ starsTotal: 5 });
  const items = listAchievements(ctx);
  const stars = items.find((entry) => entry.id === 'twelve-stars');

  assert.equal(stars.unlocked, false);
  assert.equal(stars.value, 5, 'progress should show the stars collected');
  assert.equal(stars.goal, 12);
});

test('progress is capped at the goal so a bar never overflows', () => {
  const ctx = realContext({ earned: 999999 });
  const items = listAchievements(ctx);
  const rich = items.find((entry) => entry.id === 'earned-25k');

  assert.equal(rich.value, rich.goal, 'progress should not exceed the goal');
});

test('the repair counters live on the career profile the app saves', () => {
  const source = readFileSync(new URL('../js/core/career.js', import.meta.url), 'utf8');

  assert.match(source, /perfectRepairs: 0/, 'fresh profile has no perfectRepairs field');
  assert.match(source, /swiftRepairs: 0/, 'fresh profile has no swiftRepairs field');
  assert.match(source, /perfectRepairs: Math\.max/, 'perfectRepairs is not sanitized on load');
  assert.match(source, /swiftRepairs: Math\.max/, 'swiftRepairs is not sanitized on load');
  assert.match(source, /state\.profile\.perfectRepairs \+= 1/, 'perfectRepairs is never incremented');
  assert.match(source, /state\.profile\.swiftRepairs \+= 1/, 'swiftRepairs is never incremented');
});

test('the page that evaluates achievements passes every career field through', () => {
  const source = readFileSync(new URL('../js/pages/data.js', import.meta.url), 'utf8');

  const required = [
    'cleanJobs', 'fiveStars', 'thriftyJobs', 'noHintJobs',
    'perfectRepairs', 'swiftRepairs', 'earned', 'starsTotal', 'repaired',
  ];

  required.forEach((field) => {
    assert.match(
      source,
      new RegExp(`\\b${field}:`),
      `data.js never passes ${field} to the snapshot, so its badge can never unlock`,
    );
  });
});

test('the learning snapshot counts lessons passed on the first attempt', () => {
  const source = readFileSync(new URL('../js/core/learn.js', import.meta.url), 'utf8');

  assert.match(source, /firstTry/, 'getLearningStats does not report firstTry');
  assert.match(source, /attempts === 1/, 'firstTry does not check the attempt count');
});
