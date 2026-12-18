/**
 * Plays the game the way a player would, without a browser.
 *
 * Every check so far tests one piece at a time: a rule here, a model there.
 * Nothing ran the actual loop - take a job, fit the parts, collect the money -
 * so a break between two sound pieces would have shipped unnoticed. These
 * tests drive the real functions with the real catalogue, and they treat a
 * wrong answer as a failure: a rig with a known fault must be flagged, and a
 * job must pay exactly its own fee.
 */

import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { HARDWARE } from '../js/data/hardware.js';
import { JOBS } from '../js/data/jobs.js';
import { emptyBuild } from '../js/core/build.js';
import { evaluateBuild } from '../js/core/compat.js';
import {
  beginJob,
  finishJob,
  getActive,
  getLevelInfo,
  getProfile,
  levelTitle,
  markPlaced,
  resetCareer,
  startBuildPhase,
} from '../js/core/career.js';

const byCat = (category) => HARDWARE.filter((item) => item.category === category);

function rigWith(items) {
  const build = emptyBuild();
  for (const [category, ids] of Object.entries(items)) {
    build.items[category] = [].concat(ids);
  }
  return build;
}

/**
 * What the checker made of a rig: the overall verdict plus the reasons.
 *
 * These tests judge the verdict, not the wording of a message. A rule that is
 * quietly renamed or softened still has to make the build incompatible, so the
 * test cannot be satisfied by editing a title.
 */
function verdictFor(build) {
  const result = evaluateBuild(build);
  return {
    status: result.status,
    titles: (result.errors || []).map((check) => check.title),
  };
}

const STEPS = ['cpu', 'motherboard', 'gpu', 'ram', 'storage', 'psu', 'case', 'cooler'];

/** Runs one job to the point where the tech collects the fee. */
function playJob(job, { stars = 5, mistakes = 0 } = {}) {
  const started = beginJob(job.id);
  startBuildPhase();
  for (const step of STEPS) markPlaced(step);
  const done = finishJob({
    stars,
    payout: job.fee,
    xp: job.xp,
    cost: Math.round(job.budget * 0.8),
    mistakes,
    evaluation: { score: 0.9 },
  });
  return { started, done };
}

describe('the compatibility checker catches a real fault', () => {
  test('an AMD processor in an Intel board is flagged', () => {
    const board = byCat('motherboard').find((m) => m.specs.socket.startsWith('LGA'));
    const cpu = byCat('cpu').find((c) => c.specs.socket.startsWith('AM'));

    const { status, titles } = verdictFor(rigWith({ motherboard: [board.id], cpu: [cpu.id] }));
    assert.equal(status, 'incompatible', 'an AMD processor in an Intel board must be incompatible');
    assert.ok(titles.length > 0, 'the checker must say why');
  });

  test('memory of the wrong generation is flagged', () => {
    const board = byCat('motherboard').find((m) => {
      const types = m.specs.memoryTypes;
      return Array.isArray(types) && types.length === 1 && types[0] === 'DDR4';
    });
    const ram = byCat('ram').find((r) => r.specs.type === 'DDR5');

    const { status } = verdictFor(rigWith({ motherboard: [board.id], ram: [ram.id] }));
    assert.equal(status, 'incompatible', 'wrong-generation memory must be incompatible');
  });

  test('a card too long for the case is flagged', () => {
    const smallCase = [...byCat('case')].sort(
      (a, b) => (a.specs.maxGpuLength || 9999) - (b.specs.maxGpuLength || 9999)
    )[0];
    const longGpu = [...byCat('gpu')].sort(
      (a, b) => (b.specs.length || 0) - (a.specs.length || 0)
    )[0];

    const { status } = verdictFor(rigWith({ case: [smallCase.id], gpu: [longGpu.id] }));
    assert.equal(status, 'incompatible', 'a card too long for the case must be incompatible');
  });

  test('a cooler too tall for the case is flagged', () => {
    const tallCooler = [...byCat('cooler')].sort(
      (a, b) => (b.specs.height || 0) - (a.specs.height || 0)
    )[0];
    const lowCase = [...byCat('case')].sort(
      (a, b) => (a.specs.maxCoolerHeight || 9999) - (b.specs.maxCoolerHeight || 9999)
    )[0];

    const { status } = verdictFor(rigWith({ cooler: [tallCooler.id], case: [lowCase.id] }));
    assert.equal(status, 'incompatible', 'a cooler too tall for the case must be incompatible');
  });

  test('a power supply too weak for the card is flagged', () => {
    const hungriest = [...byCat('gpu')].sort(
      (a, b) => (b.specs.peakPower || b.specs.tdp || 0) - (a.specs.peakPower || a.specs.tdp || 0)
    )[0];
    const weakest = [...byCat('psu')].sort(
      (a, b) => (a.specs.wattage || 0) - (b.specs.wattage || 0)
    )[0];

    const { status } = verdictFor(rigWith({ psu: [weakest.id], gpu: [hungriest.id] }));
    assert.equal(status, 'incompatible', 'a power supply too weak for the card must be incompatible');
  });

  test('an empty build is not mistaken for a faulty one', () => {
    const result = evaluateBuild(emptyBuild());
    assert.equal(result.status, 'empty', 'a build with no parts must read as empty');
    assert.equal((result.errors || []).length, 0, 'an empty build must not raise errors');
  });

  test('junk input is refused without throwing', () => {
    for (const junk of [null, undefined, {}, { items: null }]) {
      const result = evaluateBuild(junk);
      assert.equal(result.status, 'empty', `${JSON.stringify(junk)} should read as empty`);
    }
  });
});

describe('a career job runs from start to payout', () => {
  beforeEach(() => {
    resetCareer();
  });

  test('every job in the catalogue can be started and finished', () => {
    for (const job of JOBS) {
      resetCareer();
      const { started, done } = playJob(job);

      assert.notEqual(started?.ok, false, `${job.id} refused to start: ${started?.reason}`);
      assert.ok(done, `${job.id} produced no result on finish`);
      assert.equal(done.stars, 5, `${job.id} lost its stars`);
    }
  });

  test('a job pays exactly its own fee', () => {
    const job = JOBS[0];
    const before = getProfile().wallet;
    const { done } = playJob(job);

    assert.equal(done.payout, job.fee, 'the payout must be the job fee');
    assert.equal(getProfile().wallet, before + job.fee, 'the wallet must grow by the fee');
  });

  test('a job awards exactly its own experience', () => {
    const job = JOBS[0];
    const before = getProfile().xp;
    playJob(job);
    assert.equal(getProfile().xp - before, job.xp, 'experience must match the job');
  });

  test('playing every job once reaches the top level and leaves nothing locked', () => {
    for (const job of JOBS) {
      playJob(job);
    }

    const profile = getProfile();
    const level = getLevelInfo();

    assert.equal(profile.jobsDone, JOBS.length, 'every job should count as done');
    assert.ok(level.level >= 10, `expected at least level 10, reached ${level.level}`);

    const locked = JOBS.filter((job) => (job.level || 1) > level.level);
    assert.equal(locked.length, 0, `jobs still locked at the end: ${locked.map((j) => j.id).join(', ')}`);
  });

  test('money and experience add up to the whole job board', () => {
    for (const job of JOBS) {
      playJob(job);
    }

    const profile = getProfile();
    const totalFees = JOBS.reduce((sum, job) => sum + job.fee, 0);
    const totalXp = JOBS.reduce((sum, job) => sum + job.xp, 0);

    assert.equal(profile.earned, totalFees, 'earned money must equal every fee combined');
    assert.equal(profile.xp, totalXp, 'experience must equal every reward combined');
  });

  test('a clean five-star run credits every career counter', () => {
    playJob(JOBS[0], { stars: 5, mistakes: 0 });
    const profile = getProfile();

    assert.equal(profile.cleanJobs, 1, 'a mistake-free job must count as clean');
    assert.equal(profile.fiveStars, 1, 'a five-star job must count');
    assert.equal(profile.noHintJobs, 1, 'a job with no hint must count');
  });

  test('finishing with no job in progress is refused, not thrown', () => {
    const result = finishJob({ stars: 5, payout: 100, xp: 10 });
    assert.equal(result, null, 'finishing with nothing in progress must return null');
  });

  test('a job cannot be finished twice for double pay', () => {
    const job = JOBS[0];
    playJob(job);
    const paid = getProfile().wallet;

    finishJob({ stars: 5, payout: job.fee, xp: job.xp });
    assert.equal(getProfile().wallet, paid, 'a second finish must not pay again');
  });

  test('levels above the last title keep that title instead of going blank', () => {
    assert.equal(levelTitle(10), 'Shop owner');
    assert.equal(levelTitle(11), 'Shop owner');
    assert.equal(levelTitle(99), 'Shop owner');
    assert.equal(levelTitle(-5), 'Apprentice');
  });
});
