/**
 * Job data and the checks that grade it.
 *
 * These exist because a job can be broken in ways nothing else notices: a
 * requirement reading a field no part has (storage did exactly that), a typo
 * in a `need` key the grader never looks at, or a budget no real rig can meet.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { HARDWARE, HARDWARE_BY_ID } from '../js/data/hardware.js';
import { JOBS, getJob, jobsForLevel } from '../js/data/jobs.js';
import { emptyBuild } from '../js/core/build.js';
import { evaluateJob, storageCapacity } from '../js/core/gameplay.js';
import { levelFromXp } from '../js/core/career.js';

/** Quick build from a list of part ids - the same shape the app stores. */
function buildOf(ids) {
  const build = emptyBuild('Test rig');
  ids.forEach((id) => {
    const part = HARDWARE_BY_ID[id];
    assert.ok(part, `fixture part ${id} must exist in the catalogue`);
    build.items[part.category] = [...(build.items[part.category] || []), id];
  });
  return build;
}

const NEED_FIELDS = new Set([
  'gpu', 'headroom', 'maxNoise', 'minCores', 'minFps', 'minRam', 'minVram',
  'quiet', 'rgb', 'storageGb', 'wifi',
]);

/** A rig that really wins each hard-tier brief, found by searching the catalogue. */
const WINNING_RIGS = {
  'job-vfx-farm': [
    'gpu-rtx-5090', 'cpu-i7-14700k', 'mb-msi-b760m-a-ddr4', 'ram-lpx-32-3600',
    'ssd-fanxiang-s101-480gb', 'ssd-kingston-a400-480', 'ssd-kingston-nv2-500gb',
    'hdd-seagate-2tb', 'case-tecware-forge-m2', 'cooler-thermalright-ax120-r-se', 'psu-bequiet-1200',
  ],
  'job-clinic-network': [
    'cpu-i7-14700k', 'mb-msi-b760m-a-ddr4', 'ram-lpx-32-3600',
    'ssd-fanxiang-s101-480gb', 'ssd-kingston-a400-480', 'ssd-kingston-nv2-500gb',
    'hdd-seagate-2tb', 'ssd-teamgroup-mp44-1tb', 'case-tecware-forge-m2',
    'cooler-thermalright-ax120-r-se', 'psu-corsair-cv450',
  ],
  'job-esports-stage': [
    'gpu-rtx-4080-super', 'cpu-i5-13400f', 'mb-msi-pro-h610m-e', 'ram-lpx-32-3600',
    'ssd-fanxiang-s101-480gb', 'case-tecware-forge-m2', 'cooler-intel-stock', 'psu-msi-a750gl',
  ],
  'job-lab-render': [
    'gpu-rx-7900xtx', 'cpu-i7-14700k', 'mb-gigabyte-b760m-ds3h', 'ram-fury-renegade-64-6000',
    'ssd-fanxiang-s101-480gb', 'ssd-kingston-a400-480', 'ssd-kingston-nv2-500gb',
    'hdd-seagate-2tb', 'ssd-teamgroup-mp44-1tb', 'case-tecware-forge-m2',
    'cooler-idcooling-se214', 'psu-corsair-rm1000e',
  ],
};

test('storage capacity reads the field drives actually carry', () => {
  const drive = HARDWARE.find((p) => p.category === 'storage' && p.specs.capacityGB >= 2000);
  assert.ok(drive, 'the catalogue must have at least one large drive');

  const one = buildOf([drive.id]);
  assert.equal(storageCapacity(one), drive.specs.capacityGB);

  const two = HARDWARE.filter((p) => p.category === 'storage').slice(0, 2);
  const both = buildOf(two.map((p) => p.id));
  assert.equal(storageCapacity(both), two.reduce((sum, p) => sum + p.specs.capacityGB, 0));
});

test('a storage requirement is met by a drive that is big enough', () => {
  const job = getJob('job-school-pc');
  const drive = HARDWARE.find((p) => p.category === 'storage' && p.specs.capacityGB >= job.need.storageGb);
  const build = buildOf([
    'cpu-i5-12400f', 'mb-msi-pro-h610m-e', 'ram-fury-16-3200', drive.id,
    'case-tecware-forge-m2', 'cooler-intel-stock', 'psu-corsair-cv450',
  ]);
  const result = evaluateJob(job, build);
  const storageCheck = result.checks.find((c) => c.id === 'storage');
  assert.ok(storageCheck, 'the job must be graded on storage');
  assert.equal(storageCheck.ok, true, storageCheck.detail);
});

test('every storage requirement can be met by the catalogue', () => {
  const biggest = Math.max(...HARDWARE.filter((p) => p.category === 'storage').map((p) => p.specs.capacityGB || 0));
  for (const job of JOBS) {
    if (!job.need?.storageGb) continue;
    assert.ok(
      job.need.storageGb <= biggest * 2,
      `${job.id} asks for ${job.need.storageGb} GB but the largest usable amount is about ${biggest * 2} GB`,
    );
  }
});

test('no job asks for a field the grader never reads', () => {
  for (const job of JOBS) {
    for (const key of Object.keys(job.need || {})) {
      assert.ok(NEED_FIELDS.has(key), `${job.id} uses need.${key}, which the grader ignores`);
    }
  }
});

test('every hard-tier job can really be won, at five stars', () => {
  for (const [id, ids] of Object.entries(WINNING_RIGS)) {
    const job = getJob(id);
    assert.ok(job, `${id} must exist`);
    const result = evaluateJob(job, buildOf(ids));
    const failed = result.checks.filter((c) => !c.ok).map((c) => `${c.id}: ${c.detail}`);
    assert.equal(failed.length, 0, `${id} should pass, but: ${failed.join(' | ')}`);
    assert.equal(result.cost <= job.budget, true, `${id} rig costs ${result.cost} of ${job.budget}`);
    assert.equal(result.stars, 5, `${id} should reach five stars, got ${result.stars}`);
  }
});

test('a hard-tier job is not winnable by leaving parts out', () => {
  const job = getJob('job-lab-render');
  const partial = buildOf(['gpu-rx-7900xtx', 'cpu-i7-14700k', 'case-tecware-forge-m2']);
  const result = evaluateJob(job, partial);
  assert.ok(result.stars < 5, 'an unfinished rig must not score five stars');
});

test('every level above ten has at least one job', () => {
  const byLevel = new Map();
  for (const job of JOBS) byLevel.set(job.level, (byLevel.get(job.level) || 0) + 1);
  const topLevel = Math.max(...JOBS.map((j) => j.level));
  for (let level = 1; level <= topLevel; level += 1) {
    assert.ok(byLevel.get(level) >= 1, `level ${level} has no job`);
  }
});

test('every level a player can reach has work waiting', () => {
  const totalXp = JOBS.reduce((sum, job) => sum + job.xp, 0);
  const reachable = levelFromXp(totalXp);
  const topJobLevel = Math.max(...JOBS.map((j) => j.level));
  assert.ok(
    topJobLevel + 1 >= reachable,
    `a player finishing every job reaches level ${reachable}, but jobs only go to ${topJobLevel}`,
  );
});

test('job ids are unique and every job is well formed', () => {
  const seen = new Set();
  for (const job of JOBS) {
    assert.ok(!seen.has(job.id), `duplicate job id ${job.id}`);
    seen.add(job.id);
    assert.ok(job.title && job.customer && job.brief, `${job.id} is missing text`);
    assert.equal(Number.isFinite(job.level) && job.level >= 1, true, `${job.id} has a bad level`);
    assert.equal(Number.isFinite(job.budget) && job.budget > 0, true, `${job.id} has a bad budget`);
    assert.equal(Number.isFinite(job.fee) && job.fee > 0, true, `${job.id} has a bad fee`);
    assert.equal(Number.isFinite(job.xp) && job.xp > 0, true, `${job.id} has a bad xp`);
    assert.equal(Array.isArray(job.tips) && job.tips.length > 0, true, `${job.id} has no tips`);
    assert.ok(job.timeLimit >= 120, `${job.id} has an impossible time limit`);
  }
});

test('fee does not fall as levels rise', () => {
  const byLevel = new Map();
  for (const job of JOBS) {
    const list = byLevel.get(job.level) || [];
    list.push(job);
    byLevel.set(job.level, list);
  }
  const levels = [...byLevel.keys()].sort((a, b) => a - b);
  const meanFee = (level) => {
    const fees = byLevel.get(level).map((j) => j.fee);
    return fees.reduce((sum, fee) => sum + fee, 0) / fees.length;
  };
  for (let i = 1; i < levels.length; i += 1) {
    const lower = meanFee(levels[i - 1]);
    const higher = meanFee(levels[i]);
    assert.ok(
      higher >= lower,
      `level ${levels[i]} averages ${Math.round(higher)} a job, below level ${levels[i - 1]} at ${Math.round(lower)}`,
    );
  }
});

test('a player only sees jobs at or below their level', () => {
  const low = jobsForLevel(1);
  assert.ok(low.length >= 1);
  assert.equal(low.every((job) => job.level === 1), true);
  assert.equal(jobsForLevel(99).length, JOBS.length);
});
