/**
 * Guards the learning content itself.
 *
 * The lessons are data, not code, so nothing fails loudly when a lesson points
 * at a part id that no longer exists or asks for an icon that was never drawn:
 * the parts strip simply disappears and the icon falls back to a dot. These
 * tests read the real catalogue and the real icon set so those silences are
 * caught instead.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { LESSONS, LESSONS_BY_ID, getLesson } from '../js/data/lessons.js';
import { HARDWARE } from '../js/data/hardware.js';
import { hasIcon } from '../js/ui/icons.js';

const partIds = new Set(HARDWARE.map((part) => part.id));

test('every lesson has a unique id and a unique order', () => {
  const ids = LESSONS.map((lesson) => lesson.id);
  const orders = LESSONS.map((lesson) => lesson.order);

  assert.equal(new Set(ids).size, ids.length, `duplicate lesson id: ${ids.join(', ')}`);
  assert.equal(new Set(orders).size, orders.length, `duplicate order: ${orders.join(', ')}`);
  assert.equal(LESSONS_BY_ID.size ?? Object.keys(LESSONS_BY_ID).length, LESSONS.length);
});

test('lesson order runs 1..n with no gaps', () => {
  const orders = [...LESSONS.map((lesson) => lesson.order)].sort((a, b) => a - b);
  assert.deepEqual(orders, Array.from({ length: LESSONS.length }, (_, i) => i + 1));
});

test('every lesson points only at real catalogue parts', () => {
  const dead = [];
  for (const lesson of LESSONS) {
    for (const id of lesson.partIds ?? []) {
      if (!partIds.has(id)) dead.push(`${lesson.id} -> ${id}`);
    }
  }
  assert.deepEqual(dead, [], `lessons point at missing parts: ${dead.join(', ')}`);
});

test('every lesson icon is a real icon, not the dot fallback', () => {
  const missing = LESSONS.filter((lesson) => !hasIcon(lesson.icon)).map((lesson) => `${lesson.id} -> ${lesson.icon}`);
  assert.deepEqual(missing, [], `lessons ask for icons that do not exist: ${missing.join(', ')}`);
});

test('every lesson has steps and a quiz whose answers are in range', () => {
  for (const lesson of LESSONS) {
    assert.ok(lesson.steps.length >= 3, `${lesson.id} has only ${lesson.steps.length} steps`);
    assert.ok(lesson.quiz.length >= 2, `${lesson.id} has only ${lesson.quiz.length} questions`);

    for (const step of lesson.steps) {
      assert.ok(step.title && step.text, `${lesson.id} has a step without title or text`);
    }

    lesson.quiz.forEach((question, index) => {
      assert.ok(question.options.length >= 2, `${lesson.id} q${index + 1} has too few options`);
      assert.ok(
        Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.options.length,
        `${lesson.id} q${index + 1} answer ${question.answer} is out of range`,
      );
      assert.ok(question.why, `${lesson.id} q${index + 1} has no explanation`);
      assert.equal(
        new Set(question.options).size,
        question.options.length,
        `${lesson.id} q${index + 1} repeats an option`,
      );
    });
  }
});

test('the quiz answers are not all the same option', () => {
  const spread = new Set(LESSONS.flatMap((lesson) => lesson.quiz.map((question) => question.answer)));
  assert.ok(spread.size >= 3, `answers only ever land on ${[...spread].join(', ')} — too guessable`);
});

test('getLesson finds every lesson and returns null for a stranger', () => {
  for (const lesson of LESSONS) {
    assert.equal(getLesson(lesson.id), lesson);
  }
  assert.equal(getLesson('no-such-lesson'), null);
});

test('the learning page states the real lesson count, not a hard-coded one', () => {
  const source = readFileSync(new URL('../js/pages/learn.js', import.meta.url), 'utf8');

  assert.ok(
    !/Six lessons|nine lessons|Nine lessons/.test(source),
    'learn.js still spells the lesson count out as a word — it goes stale when lessons are added',
  );
  assert.ok(
    source.includes('${LESSONS.length} lessons'),
    'learn.js should derive the lesson count from the data',
  );
});
