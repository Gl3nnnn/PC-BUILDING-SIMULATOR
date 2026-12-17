import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { JOBS, jobsForLevel, JOBS_BY_ID } from '../js/data/jobs.js';
import { PAGE_DICT, pageCopy, pageCopyKeyCount } from '../js/core/i18n.js';
import { SHELL_DICT, tp } from '../js/core/i18n.js';

/* ------------------------------------------------------------------ jobs */

test('every level from 1 to 10 has at least one job', () => {
  const levels = new Set(JOBS.map((job) => job.level));
  for (let level = 1; level <= 10; level += 1) {
    assert.ok(levels.has(level), `no job exists at level ${level}`);
  }
});

test('job ids are unique and every job has the fields gameplay reads', () => {
  const ids = new Set();
  for (const job of JOBS) {
    assert.ok(!ids.has(job.id), `duplicate job id: ${job.id}`);
    ids.add(job.id);
    for (const field of ['title', 'customer', 'level', 'budget', 'fee', 'xp', 'brief']) {
      assert.ok(job[field] !== undefined && job[field] !== '', `${job.id} is missing ${field}`);
    }
    assert.ok(job.budget > 0 && job.fee > 0 && job.xp > 0, `${job.id} has a zero value`);
    assert.ok(JOBS_BY_ID[job.id], `${job.id} is not in JOBS_BY_ID`);
  }
});

test('a fee stays a sane fraction of the budget', () => {
  for (const job of JOBS) {
    const share = job.fee / job.budget;
    assert.ok(share > 0.04 && share < 0.3, `${job.id} pays ${(share * 100).toFixed(1)}% of the budget`);
  }
});

test('higher level jobs pay more xp than level 1 jobs', () => {
  const level1 = JOBS.filter((job) => job.level === 1);
  const top = JOBS.filter((job) => job.level >= 7);
  assert.ok(top.length >= 2);
  const lowestTop = Math.min(...top.map((job) => job.xp));
  const highestBase = Math.max(...level1.map((job) => job.xp));
  assert.ok(lowestTop > highestBase, 'late jobs do not reward more xp');
});

test('every job carries a personality the grader knows', () => {
  // Kept in step with PERSONALITIES in js/core/gameplay.js: a typo here would
  // silently drop the weighting, so the list is asserted rather than trusted.
  const known = new Set(['quiet', 'rgb', 'budget', 'speed', 'reliability', 'neat']);
  for (const job of JOBS) {
    if (job.personality) assert.ok(known.has(job.personality), `unknown personality ${job.personality}`);
  }
});

test('jobsForLevel only returns jobs the player can actually take', () => {
  for (const level of [1, 5, 7, 10]) {
    const list = jobsForLevel(level);
    assert.ok(list.length > 0, `nothing available at level ${level}`);
    for (const job of list) assert.ok(job.level <= level, `${job.id} is above level ${level}`);
  }
  assert.ok(jobsForLevel(7).length > jobsForLevel(6).length, 'level 7 added no work');
  assert.ok(jobsForLevel(9).length > jobsForLevel(8).length, 'level 9 added no work');
});

/* ------------------------------------------------------------------ copy */

test('the page dictionary has no empty translations', () => {
  const count = pageCopyKeyCount('fil');
  assert.ok(count >= 60, `only ${count} page phrases translated`);
  for (const [english, filipino] of Object.entries(PAGE_DICT.fil)) {
    assert.ok(english.trim().length > 0, 'an empty English key was added');
    assert.ok(filipino.trim().length > 0, `"${english}" has an empty translation`);
    assert.ok(filipino.length <= english.length * 2.4, `"${english}" looks mistranslated, not translated`);
  }
});

test('pageCopy replaces a whole phrase and never a fragment', () => {
  assert.equal(pageCopy('Settings', 'fil'), 'Mga setting');
  // A part name that merely contains a dictionary word must stay untouched.
  assert.equal(pageCopy('Corsair 750W Power supply', 'fil'), 'Corsair 750W Power supply');
  // Unknown copy is returned exactly as it was, never blanked.
  assert.equal(pageCopy('Arbitrary sentence nobody listed', 'fil'), 'Arbitrary sentence nobody listed');
  // English is a no-op, so the app is unchanged for English players.
  assert.equal(pageCopy('Settings', 'en'), 'Settings');
});

test('pageCopy keeps the surrounding whitespace of a text node', () => {
  assert.equal(pageCopy('  Settings\n', 'fil'), '  Mga setting\n');
});

test('prices and numbers are never translated', () => {
  for (const value of ['₱24,500', '12 GB', '16', '60 fps', '3.5 GHz']) {
    assert.equal(pageCopy(value, 'fil'), value, `${value} was changed`);
  }
});

test('the shell dictionary is complete in both languages', () => {
  const en = Object.keys(SHELL_DICT.en).sort();
  const fil = Object.keys(SHELL_DICT.fil).sort();
  assert.deepEqual(fil, en, 'the shell grew a key in only one language');
});

test('tp always returns a word, never a key name', () => {
  assert.equal(tp('navWorkshop'), SHELL_DICT.en.navWorkshop);
  assert.equal(tp('does-not-exist', 'fallback'), 'fallback');
  assert.equal(tp('does-not-exist', ''), '');
});

/* --------------------------------------------------------------- wiring */

test('the app actually calls the page translator on every route', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /import\s*\{[^}]*applyPageCopy[^}]*\}/, 'applyPageCopy is not imported');
  assert.match(app, /applyPageCopy\(document\)/, 'applyPageCopy is never called');
  assert.ok(app.includes('applyShell(document)'), 'the shell translator stopped running');
});

test('the route error screen offers a retry of that same page', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('data-action="retry-route"'), 'no retry button on the error screen');
  assert.ok(app.includes("'retry-route'"), 'the retry action has no handler');
});

test('a share link is refused before it gets too long to send', () => {
  const src = readFileSync(new URL('../js/core/export.js', import.meta.url), 'utf8');
  assert.ok(src.includes('MAX_SHARE_LENGTH'), 'share links have no length guard');
  const limit = Number(src.match(/MAX_SHARE_LENGTH\s*=\s*(\d+)/)?.[1]);
  assert.ok(limit > 800 && limit <= 2000, `share limit of ${limit} is not a safe number`);
});
