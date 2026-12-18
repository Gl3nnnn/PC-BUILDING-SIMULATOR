import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  beginJob, buyHint, getProfile, hintsUsed, nextHintPrice, resetCareer,
} from '../js/core/career.js';
import { gradeResult, scoreFreeBuild } from '../js/core/gameplay.js';
import { PRESETS } from '../js/data/presets.js';

/* ------------------------------------------------------------------ */
/* Hints cost money                                                     */
/* ------------------------------------------------------------------ */

test('a hint cannot be bought before a job is open', () => {
  resetCareer();
  const result = buyHint();
  assert.equal(result.ok, false);
  assert.match(result.reason, /open a job/i);
  resetCareer();
});

test('each hint is paid for, and the price climbs', () => {
  resetCareer();
  beginJob('job-school-pc');

  const walletStart = getProfile().wallet;
  const first = nextHintPrice();
  const one = buyHint();
  const second = nextHintPrice();
  const two = buyHint();

  assert.equal(one.ok, true);
  assert.equal(two.ok, true);
  assert.equal(first, 250, 'the first hint is the base price');
  assert.equal(second, first + 200, 'the second costs one step more');
  assert.equal(
    walletStart - getProfile().wallet,
    one.price + two.price,
    'the wallet is debited by exactly what was charged',
  );
  assert.equal(hintsUsed(), 2);

  resetCareer();
});

test('the wallet is never overdrawn, and a refusal says why', () => {
  resetCareer();
  beginJob('job-school-pc');

  let bought = 0;
  let refusal = null;

  // Buy until the wallet can no longer cover the next price.
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const price = nextHintPrice();
    const before = getProfile().wallet;
    const result = buyHint();

    if (!result.ok) {
      refusal = { price, before, reason: result.reason };
      break;
    }

    bought += 1;
    assert.ok(result.wallet >= 0, 'the wallet must never go negative');
  }

  assert.ok(bought > 0, 'at least one hint is affordable to begin with');
  assert.ok(refusal, 'the loop must end in a refusal, not run out of attempts');
  assert.ok(refusal.price > refusal.before, 'it only refuses when the price is above the wallet');
  assert.match(refusal.reason, new RegExp(String(refusal.price)));

  const wallet = getProfile().wallet;
  assert.ok(wallet >= 0, 'the wallet stays non-negative');
  assert.ok(wallet < nextHintPrice(), 'what is left is less than the next price');

  resetCareer();
});

test('the hint count belongs to the open job, not the profile', () => {
  resetCareer();
  beginJob('job-school-pc');
  buyHint();
  buyHint();
  assert.equal(hintsUsed(), 2);

  beginJob('job-barangay-office');
  assert.equal(hintsUsed(), 0, 'a new job starts with no hints');
  assert.equal(nextHintPrice(), 250, 'and asks the base price again');

  resetCareer();
});

/* ------------------------------------------------------------------ */
/* A late job pays less                                                 */
/* ------------------------------------------------------------------ */

const paidJob = { fee: 4000, xp: 80, timeLimit: 300, need: { gpu: true, ramGb: 16 } };

function gradeAt(seconds) {
  return gradeResult({ job: paidJob, build: { items: PRESETS[0].items }, mistakes: 0, seconds });
}

test('finishing well inside the time is not penalised', () => {
  const quick = gradeAt(60);
  const nearLimit = gradeAt(300);
  assert.equal(quick.stars, nearLimit.stars, 'anything inside the limit grades the same');
  assert.ok(quick.payout > 0, 'a finished job always pays something');
});

test('overrunning the limit costs a star and money, but never the whole fee', () => {
  const onTime = gradeAt(300);
  const late = gradeAt(600);

  assert.ok(late.stars < onTime.stars, 'a late job loses a star');
  assert.ok(late.payout < onTime.payout, 'and pays less');
  assert.ok(late.payout > 0, 'but still pays - the player did do the work');
});

/* ------------------------------------------------------------------ */
/* Free builds get a score that means something                         */
/* ------------------------------------------------------------------ */

test('a free build is graded from what the parts actually do', () => {
  const gaming = PRESETS.find((preset) => /High-End/.test(preset.name)) || PRESETS[0];
  const full = scoreFreeBuild({ items: gaming.items });
  const stripped = scoreFreeBuild({ items: { ...gaming.items, gpu: [], memory: [] } });
  const empty = scoreFreeBuild({ items: {} });

  assert.ok(full.score > stripped.score, 'a complete rig beats the same rig missing its GPU and RAM');
  assert.ok(stripped.score > empty.score, 'and a partial rig beats nothing at all');
  assert.match(full.grade, /^[SABCD]$/, 'the grade is always a letter');
  assert.ok(full.score >= 0 && full.score <= 100, 'the score stays on the 100 scale');
});

test('the free-build score survives junk input', () => {
  for (const input of [null, undefined, {}, { items: {} }]) {
    const result = scoreFreeBuild(input);
    assert.match(result.grade, /^[SABCD]$/);
    assert.ok(Number.isFinite(result.score), 'the score is always a real number');
  }
});
