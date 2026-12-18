/**
 * Guards the experience paid by the learning mode.
 *
 * Before this existed, passing all twelve lessons paid nothing at all: the
 * course was a dead end for progression. These tests keep the payout honest -
 * a first pass pays, a retake does not, and a failed attempt never does.
 */

import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { LESSONS } from '../js/data/lessons.js';
import { JOBS } from '../js/data/jobs.js';
import {
  getLessonResult, isLessonPassed, recordLessonResult, resetLearning,
} from '../js/core/learn.js';
import { getState, resetCareer } from '../js/core/career.js';

const xpNow = () => getState().profile.xp;

describe('lesson experience', () => {
  beforeEach(() => {
    resetLearning();
    resetCareer();
  });

  test('every lesson carries an experience reward', () => {
    for (const lesson of LESSONS) {
      assert.ok(
        Number.isFinite(lesson.xp) && lesson.xp > 0,
        `${lesson.id} pays no experience, so passing it is worth nothing`,
      );
    }
  });

  test('the reward follows the size of the assessment', () => {
    for (const lesson of LESSONS) {
      const expected = lesson.quiz.length >= 3 ? 120 : 90;
      assert.equal(
        lesson.xp, expected,
        `${lesson.id} has ${lesson.quiz.length} questions but pays ${lesson.xp}`,
      );
    }
  });

  test('a failed attempt pays nothing', () => {
    const before = xpNow();
    recordLessonResult('parts', 1, 3);
    assert.equal(xpNow(), before, 'a wrong answer paid experience');
    assert.equal(isLessonPassed('parts'), false, 'a failed attempt counted as passed');
  });

  test('a first pass pays the lesson reward once', () => {
    const before = xpNow();
    recordLessonResult('parts', 3, 3);
    assert.equal(xpNow(), before + 120, 'a first pass did not pay its reward');
    assert.equal(isLessonPassed('parts'), true);
  });

  test('retaking a passed lesson pays nothing more', () => {
    recordLessonResult('parts', 3, 3);
    const afterFirst = xpNow();
    recordLessonResult('parts', 3, 3);
    recordLessonResult('parts', 3, 3);
    assert.equal(xpNow(), afterFirst, 'a retake paid experience again');
    assert.equal(getLessonResult('parts').attempts, 3, 'attempts stopped counting');
  });

  test('failing first and passing later still pays, exactly once', () => {
    const before = xpNow();
    recordLessonResult('cpu', 0, 2);
    assert.equal(xpNow(), before, 'a fail paid');
    recordLessonResult('cpu', 2, 2);
    assert.equal(xpNow(), before + 90, 'the later pass did not pay');
    recordLessonResult('cpu', 2, 2);
    assert.equal(xpNow(), before + 90, 'the second pass paid twice');
  });

  test('an unknown lesson id pays nothing and does not throw', () => {
    const before = xpNow();
    assert.doesNotThrow(() => recordLessonResult('not-a-real-lesson', 5, 5));
    assert.equal(xpNow(), before, 'an unknown lesson paid experience');
  });

  test('the whole course pays a real but modest share of the job board', () => {
    const courseTotal = LESSONS.reduce((sum, lesson) => sum + lesson.xp, 0);
    const jobTotal = JOBS.reduce((sum, job) => sum + (job.xp || 0), 0);

    assert.ok(courseTotal > 0, 'the course pays nothing');
    assert.ok(
      courseTotal >= jobTotal * 0.15 && courseTotal <= jobTotal * 0.4,
      `course pays ${courseTotal} against ${jobTotal} of jobs, which is out of proportion`,
    );
  });

  test('experience is added in the recorder, not scattered through the page', () => {
    const source = readFileSync(new URL('../js/pages/learn.js', import.meta.url), 'utf8');
    assert.equal(
      /addXp\s*\(/.test(source), false,
      'the learning page pays experience directly - recordLessonResult owns that',
    );
  });
});
