import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { scrollBehavior, prefersReducedMotion, scrollBehaviorNow } from '../js/ui/motion.js';

// Motion preferences that CSS cannot enforce.
//
// css/comfort.css already stops every animation and transition for a player who
// asks for reduced motion. A JavaScript scrollIntoView({ behavior: 'smooth' })
// slips past that floor, because the behaviour is named at the call site and the
// stylesheet's `scroll-behavior: auto !important` never gets a say. These tests
// pin the helper that closes that hole, and the call sites that must use it.

test('reduced motion asks for an instant scroll', () => {
  assert.equal(scrollBehavior(true), 'auto');
});

test('without the preference the scroll is smooth as designed', () => {
  assert.equal(scrollBehavior(false), 'smooth');
});

test('the preference is read from the media query at call time', () => {
  const original = globalThis.window;
  let asked = '';

  globalThis.window = {
    matchMedia(query) {
      asked = query;
      return { matches: true };
    },
  };

  try {
    assert.equal(prefersReducedMotion(), true, 'a matching media query means reduced motion');
    assert.match(asked, /prefers-reduced-motion/, 'it must ask the motion query');
    assert.equal(scrollBehaviorNow(), 'auto', 'and the scroll must be instant');
  } finally {
    globalThis.window = original;
  }
});

test('a player who has not asked for reduced motion keeps smooth scrolling', () => {
  const original = globalThis.window;

  globalThis.window = { matchMedia: () => ({ matches: false }) };

  try {
    assert.equal(scrollBehaviorNow(), 'smooth');
  } finally {
    globalThis.window = original;
  }
});

test('a missing or broken matchMedia never throws or forces motion on', () => {
  const original = globalThis.window;

  try {
    globalThis.window = undefined;
    assert.equal(prefersReducedMotion(), false, 'no browser means no preference');

    globalThis.window = {
      matchMedia() {
        throw new Error('blocked by policy');
      },
    };
    assert.equal(prefersReducedMotion(), false, 'a throwing matchMedia is treated as no preference');
    assert.equal(scrollBehaviorNow(), 'smooth', 'and the app keeps working');
  } finally {
    globalThis.window = original;
  }
});

// The rule that would have caught the original bug: a page file that scrolls
// smoothly on its own ignores the preference entirely, however good the helper is.
const SCROLLING_FILES = ['js/pages/builder.js', 'js/ui/common.js'];

test('no page scrolls smoothly behind the preference helper', () => {
  const offenders = [];

  for (const file of SCROLLING_FILES) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const lines = source.split('\n');

    lines.forEach((line, index) => {
      if (!line.includes('scrollIntoView') && !line.includes('scrollTo(') && !line.includes('scrollBy(')) return;
      // The call may name the behaviour anywhere in the statement, so read a small window.
      const statement = lines.slice(index, index + 3).join(' ');

      if (statement.includes("behavior: 'smooth'") || statement.includes("behavior:'smooth'")) {
        offenders.push(`${file}:${index + 1}`);
      }
    });
  }

  assert.deepEqual(offenders, [], 'these calls must use scrollBehaviorNow() instead of a fixed smooth scroll');
});

test('every page file that scrolls imports the helper', () => {
  const missing = [];

  for (const file of SCROLLING_FILES) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

    if (!source.includes('scrollIntoView') && !source.includes('scrollTo(')) continue;
    if (!/from '..\/ui\/motion.js'|from '.\/motion.js'/.test(source) && !file.endsWith('motion.js')) {
      missing.push(file);
    }
  }

  assert.deepEqual(missing, [], 'a scrolling file must import scrollBehaviorNow from ui/motion.js');
});
