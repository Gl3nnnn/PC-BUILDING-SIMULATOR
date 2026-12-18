/**
 * Learning mode progress.
 *
 * Only results are stored: which lessons were passed, the score, and when.
 * The lesson text itself lives in js/data/lessons.js, so a lesson can be edited
 * without losing anyone's progress.
 */

import { readKey, writeKey } from './local-store.js';
import { getLesson } from '../data/lessons.js';
import { addXp } from './career.js';

const KEY = 'pcbs.learn.v1';
const LEARN_VERSION = 2;
const listeners = new Set();

let state = load();

function load() {
  try {
    const parsed = readKey(KEY, LEARN_VERSION, null);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.lessons !== 'object') {
      return { lessons: {} };
    }
    const lessons = {};
    Object.entries(parsed.lessons).forEach(([id, entry]) => {
      if (!entry || typeof entry !== 'object') return;
      lessons[id] = {
        passed: Boolean(entry.passed),
        score: Number.isFinite(entry.score) ? entry.score : 0,
        total: Number.isFinite(entry.total) ? entry.total : 0,
        attempts: Number.isFinite(entry.attempts) ? entry.attempts : 0,
        at: typeof entry.at === 'string' ? entry.at : '',
      };
    });
    return { lessons };
  } catch {
    return { lessons: {} };
  }
}

function persist() {
  writeKey(KEY, LEARN_VERSION, state);
}

function emit() {
  listeners.forEach((handler) => {
    try {
      handler(getLearningState());
    } catch (error) {
      console.error(error);
    }
  });
}

export function getLearningState() {
  return { lessons: { ...state.lessons } };
}

export function getLessonResult(id) {
  return state.lessons[id] || null;
}

export function isLessonPassed(id) {
  return Boolean(state.lessons[id]?.passed);
}

export function getLearningStats(total) {
  const entries = Object.values(state.lessons);
  const passed = entries.filter((entry) => entry.passed).length;
  const attempts = entries.reduce((sum, entry) => sum + (entry.attempts || 0), 0);
  // A lesson passed on its very first attempt: no retake, no lucky guess later.
  const firstTry = entries.filter((entry) => entry.passed && entry.attempts === 1).length;
  return { passed, total: total || 0, attempts, firstTry };
}

/**
 * Record an assessment attempt. A result only counts as passed when every
 * question is right; the attempt count keeps rising either way, so a page can
 * show "two attempts" without calling it progress.
 *
 * Passing a lesson pays experience the first time only, so a lesson can never
 * be farmed by retaking it. The reward lives on the lesson itself.
 */
export function recordLessonResult(id, score, total) {
  if (!id) return null;
  const previous = state.lessons[id] || { attempts: 0, score: 0, total: 0, passed: false };
  const passed = total > 0 && score === total;
  const firstPass = passed && !previous.passed;
  state.lessons[id] = {
    passed: previous.passed || passed,
    score: Math.max(previous.score, score),
    total: total || previous.total,
    attempts: previous.attempts + 1,
    at: new Date().toISOString(),
  };
  if (firstPass) {
    const reward = Number(getLesson(id)?.xp) || 0;
    if (reward > 0) addXp(reward);
  }
  persist();
  emit();
  return state.lessons[id];
}

export function resetLearning() {
  state = { lessons: {} };
  persist();
  emit();
}

export function onLearning(handler) {
  listeners.add(handler);
  return () => listeners.delete(handler);
}
