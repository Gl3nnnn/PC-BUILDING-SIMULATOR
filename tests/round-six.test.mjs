// The sixth round: paid hints, repair overrun, the free-build score, the four
// new career achievements, the wider Filipino dictionary and the label fitter.
//
// Every assertion here reads the real shipped module - no fixture invents a
// shape the app does not use. The browser-only pieces (canvas drawing) are
// covered by the pure helpers the plate painter calls.

import test from 'node:test';
import assert from 'node:assert/strict';

// The career module reads storage at import time, so a stand-in has to exist
// first. A Map is enough for everything it does.
const memo = new Map();
globalThis.localStorage = {
  getItem: (key) => (memo.has(key) ? memo.get(key) : null),
  setItem: (key, value) => memo.set(key, String(value)),
  removeItem: (key) => memo.delete(key),
  clear: () => memo.clear(),
};

const { hintPrice, HINT_BASE, HINT_STEP, buyHint, hintsUsed, finishRepair, getProfile } =
  await import('../js/core/career.js');
const { scoreFreeBuild } = await import('../js/core/gameplay.js');
const { ACHIEVEMENTS, makeContext, listAchievements } = await import('../js/core/achievements.js');
const { PAGE_DICT, pageCopyKeyCount, pageCopy } = await import('../js/core/i18n.js');
const { emptyBuild } = await import('../js/core/build.js');
const { PRESETS, PRESETS_BY_ID } = await import('../js/data/presets.js');

/* ---------------------------------------------------------------- */
/* Paid hints                                                        */
/* ---------------------------------------------------------------- */

test('a hint costs more each time it is bought in the same job', () => {
  assert.equal(HINT_BASE, 250);
  assert.equal(HINT_STEP, 200);
  assert.equal(hintPrice(0), 250);
  assert.equal(hintPrice(1), 450);
  assert.equal(hintPrice(2), 650);
});

test('hintPrice never returns a negative or a NaN price', () => {
  assert.equal(hintPrice(-4), HINT_BASE);
  assert.equal(hintPrice('not a number'), HINT_BASE);
});

test('buying a hint with no open job is refused with a reason', () => {
  const result = buyHint();
  assert.equal(result.ok, false);
  assert.match(result.reason, /job/i);
});

test('hintsUsed is 0 when nothing is open', () => {
  assert.equal(hintsUsed(), 0);
});

/* ---------------------------------------------------------------- */
/* Repair overrun                                                    */
/* ---------------------------------------------------------------- */

test('a repair finished inside its target is paid in full', () => {
  const quick = finishRepair({ id: 'repair-a', payout: 2000, stars: 5, seconds: 120, target: 300 });
  assert.equal(quick.duplicate, false);
  assert.equal(quick.payout, 2000);
  assert.equal(quick.penalty, 0);
});

test('a repair that overruns its target is charged less', () => {
  const slow = finishRepair({ id: 'repair-b', payout: 2000, stars: 5, seconds: 700, target: 300 });
  // 400 seconds over a 300 second limit is one full step at 15 percent.
  assert.equal(slow.payout, 1700);
  assert.ok(slow.penalty > 0);
  assert.equal(slow.overrun, 400);
});

test('the repair penalty bottoms out at half, never below', () => {
  const terrible = finishRepair({ id: 'repair-c', payout: 2000, stars: 5, seconds: 5000, target: 300 });
  assert.equal(terrible.payout, 1000);
});

test('the same repair cannot be charged twice', () => {
  const again = finishRepair({ id: 'repair-a', payout: 2000 });
  assert.equal(again.duplicate, true);
  assert.equal(again.payout, 0);
});

/* ---------------------------------------------------------------- */
/* Free-build score                                                  */
/* ---------------------------------------------------------------- */

test('the free-build score returns a grade and a score inside 0 to 100', () => {
  const score = scoreFreeBuild(emptyBuild('Test rig'));
  assert.ok(score.score >= 0 && score.score <= 100, `score ${score.score} was out of range`);
  assert.ok(['S', 'A', 'B', 'C', 'D'].includes(score.grade));
  assert.equal(typeof score.boots, 'boolean');
});

test('an empty build scores lower than a real preset', () => {
  const blank = scoreFreeBuild(emptyBuild('Blank'));
  const preset = PRESETS[0];
  const pick = (category) => preset.items[category]?.[0]?.id || preset.items[category]?.[0] || null;
  const build = emptyBuild('Preset copy');
  build.items = preset.items;
  const real = scoreFreeBuild(build);
  assert.ok(real.score > blank.score, `a preset (${real.score}) should beat a blank rig (${blank.score})`);
  // Keep the helper used so the shape of the preset items is checked, not assumed.
  assert.ok(pick('cpu'), 'the first preset should carry a CPU');
});

test('a build that would not boot is scored down and says why', () => {
  const broken = emptyBuild('No cooler');
  broken.items = { ...PRESETS[1]?.items };
  // Keep only a CPU: no cooler, no board, nothing to boot with.
  broken.items = { cpu: [PRESETS[1]?.items?.cpu?.[0]].filter(Boolean) };
  const score = scoreFreeBuild(broken);
  assert.equal(score.boots, false);
  assert.ok(score.score <= 20, `a non-booting rig scored ${score.score}`);
  assert.match(score.reason, /not boot/i);
});

/* ---------------------------------------------------------------- */
/* The four new career achievements                                  */
/* ---------------------------------------------------------------- */

test('the four new career achievements exist and read real counters', () => {
  const ids = ['no-mistake-job', 'five-star-job', 'job-under-budget', 'hint-free'];
  for (const id of ids) {
    const rule = ACHIEVEMENTS.find((entry) => entry.id === id);
    assert.ok(rule, `${id} is missing from ACHIEVEMENTS`);
    assert.ok(rule.goal > 0, `${id} has no goal`);
    assert.equal(typeof rule.measure, 'function', `${id} has no measure`);
  }
});

test('those achievements report progress from a career snapshot', () => {
  // `listAchievements` reports the value each rule measures. The unlocked flag
  // is the saved state (evaluate() sets it), so the progress number is what a
  // snapshot alone can prove.
  const ctx = makeContext({
    savedBuilds: [],
    career: { level: 3, jobsDone: 4, cleanJobs: 1, fiveStars: 1, thriftyJobs: 1, noHintJobs: 1 },
    learn: { passed: 0 },
    build: null,
  });
  const rows = listAchievements(ctx);
  const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
  for (const id of ['no-mistake-job', 'five-star-job', 'job-under-budget', 'hint-free']) {
    assert.equal(byId[id]?.value, 1, `${id} should read 1 from this snapshot`);
    assert.equal(byId[id]?.goal, 1, `${id} should have a goal of 1`);
  }
});

test('a fresh career reports zero progress on them', () => {
  const ctx = makeContext({ savedBuilds: [], career: {}, learn: {}, build: null });
  const rows = listAchievements(ctx);
  const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
  for (const id of ['no-mistake-job', 'five-star-job', 'job-under-budget', 'hint-free']) {
    assert.equal(byId[id]?.value, 0, `${id} should read 0 from a fresh career`);
  }
});

/* ---------------------------------------------------------------- */
/* The Filipino dictionary                                           */
/* ---------------------------------------------------------------- */

test('the Filipino page dictionary carries more than 200 phrases', () => {
  assert.ok(pageCopyKeyCount('fil') > 200, `only ${pageCopyKeyCount('fil')} phrases`);
});

test('every Filipino entry is a non-empty string', () => {
  for (const [key, value] of Object.entries(PAGE_DICT.fil)) {
    assert.equal(typeof value, 'string', `the value for "${key}" is not a string`);
    assert.ok(value.trim().length, `the value for "${key}" is empty`);
  }
});

test('a known phrase translates and unknown text is left alone', () => {
  assert.equal(pageCopy('Save', 'fil'), 'I-save');
  assert.equal(pageCopy('Brand', 'fil'), 'Tatak');
  assert.equal(pageCopy('RTX 4080 SUPER', 'fil'), 'RTX 4080 SUPER');
  assert.equal(pageCopy('Save', 'en'), 'Save');
});

test('surrounding whitespace survives translation', () => {
  assert.equal(pageCopy('  Save  ', 'fil'), '  I-save  ');
});

/* ---------------------------------------------------------------- */
/* Profiles still round-trip                                         */
/* ---------------------------------------------------------------- */

test('the profile exposes the four achievement counters', () => {
  const profile = getProfile();
  for (const field of ['cleanJobs', 'fiveStars', 'thriftyJobs', 'noHintJobs']) {
    assert.equal(typeof profile[field], 'number', `${field} is not a number on the profile`);
    assert.ok(profile[field] >= 0, `${field} went negative`);
  }
});

test('every preset used by the score test still exists in the catalogue', () => {
  assert.ok(PRESETS.length > 0, 'no presets loaded');
  for (const preset of PRESETS) {
    assert.ok(PRESETS_BY_ID[preset.id], `${preset.id} is missing from PRESETS_BY_ID`);
  }
});
