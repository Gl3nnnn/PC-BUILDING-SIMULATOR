/**
 * Job grading and hands-on assembly rules.
 *
 * Everything here is a pure function of (job, build). No DOM, no state: the
 * career page, the workbench and the tests can all call the same graders.
 */

import { CATEGORIES, getHardware } from '../data/hardware.js';
import { buildPowerDraw, getItems, recommendedPsu, selectedCount } from './build.js';
import { evaluateBuild } from './compat.js';
import { estimatePerformance } from './perf.js';

const RES_LABEL = { '1080p': '1080p', '1440p': '1440p', '4k': '4K' };
const QUAL_LABEL = { low: 'low', medium: 'medium', high: 'high', ultra: 'ultra' };

/** "Up to 25.6 dBA" -> 25.6 */
export function parseDb(value) {
  const match = String(value ?? '').match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}

export function ramCapacity(build) {
  return getItems(build, 'ram').reduce((sum, kit) => sum + (Number(kit.specs.capacity) || 0), 0);
}

export function storageCapacity(build) {
  // Drives carry `capacityGB` (memory kits carry `capacity`), so read both -
  // the wrong field silently made every storage requirement fail.
  return getItems(build, 'storage').reduce((sum, drive) => {
    const specs = drive?.specs || {};
    return sum + (Number(specs.capacityGB) || Number(specs.capacity) || 0);
  }, 0);
}

export function hasRgb(build) {
  return [build.items?.ram ? getItems(build, 'ram') : [], getItems(build, 'cooler'), getItems(build, 'fans'), getItems(build, 'case'), getItems(build, 'gpu')]
    .flat()
    .some((item) => item?.specs?.rgb === true);
}

/** Loudest part in the build, in dBA. */
export function noiseLevel(build) {
  const readings = [];
  const cooler = getItems(build, 'cooler')[0];
  if (cooler) {
    const db = parseDb(cooler.specs.noise);
    if (db !== null) readings.push(db);
  }
  getItems(build, 'fans').forEach((kit) => {
    const db = Number(kit.specs.noise);
    if (Number.isFinite(db)) readings.push(db);
  });
  const pcCase = getItems(build, 'case')[0];
  if (pcCase && Number(pcCase.specs.includedFans) > 0) {
    const db = parseDb(pcCase.specs.noise);
    if (db !== null) readings.push(db);
  }
  if (!readings.length) return null;
  return Math.max(...readings);
}

export function fpsFor(build, resolution = '1080p', quality = 'high') {
  const cpu = getItems(build, 'cpu')[0] || null;
  const gpu = getItems(build, 'gpu')[0] || null;
  const result = estimatePerformance({ cpu, gpu, resolution, quality });
  if (!result.ready) return null;
  return result.average;
}

/** Critical faults that stop a PC from POSTing. */
export function bootFaults(build) {
  const faults = [];
  if (selectedCount(build) === 0) {
    faults.push({ id: 'empty', title: 'No parts installed', detail: 'There is nothing inside the case to boot.', severity: 'critical' });
    return faults;
  }
  const compat = evaluateBuild(build);
  compat.errors.forEach((error) => {
    faults.push({ id: `compat-${error.title}`, title: error.title, detail: error.detail, severity: 'critical' });
  });

  const cpu = getItems(build, 'cpu')[0];
  const gpu = getItems(build, 'gpu')[0];
  const psu = getItems(build, 'psu')[0];
  const motherboard = getItems(build, 'motherboard')[0];

  if (!cpu) faults.push({ id: 'no-cpu', title: 'No processor', detail: 'The socket is empty, so the board has nothing to boot with.', severity: 'critical' });
  if (!motherboard) faults.push({ id: 'no-board', title: 'No motherboard', detail: 'Parts have nowhere to sit without a motherboard.', severity: 'critical' });
  if (!psu) faults.push({ id: 'no-psu', title: 'No power supply', detail: 'Nothing supplies electricity to the system.', severity: 'critical' });
  if (!gpu && cpu && Number(cpu.specs.igpuScore) === 0) {
    faults.push({ id: 'no-output', title: 'No display output', detail: 'This CPU has no integrated graphics and no GPU is installed, so the monitor stays black.', severity: 'critical' });
  }
  if (psu && Number(psu.specs.wattage) < recommendedPsu(build)) {
    faults.push({
      id: 'psu-weak',
      title: 'Power supply too small',
      detail: `The system wants about ${recommendedPsu(build)} W under load; this unit delivers ${psu.specs.wattage} W. Expect shutdowns under stress.`,
      severity: 'warning',
    });
  }
  const cooler = getItems(build, 'cooler')[0];
  if (!cooler && cpu && !cpu.specs.includedCooler) {
    faults.push({ id: 'no-cooler', title: 'CPU has no cooler', detail: `${cpu.name} ships without a stock cooler. It will thermal throttle within minutes.`, severity: 'warning' });
  }
  if (cooler && cpu && Number(cooler.specs.tdp) && Number(cooler.specs.tdp) < Number(cpu.specs.peakPower)) {
    faults.push({ id: 'cooler-tight', title: 'Cooler undersized', detail: `${cooler.name} is rated for ${cooler.specs.tdp} W, while ${cpu.name} can boost to ${cpu.specs.peakPower} W.`, severity: 'warning' });
  }
  return faults;
}

/** The customer scorecard: every requirement becomes a weighted check. */
export function evaluateJob(job, build) {
  if (!job) return null;
  const need = job.need || {};
  const checks = [];
  const add = (id, label, weight, ok, detail) => checks.push({ id, label, weight, ok: Boolean(ok), detail });

  const evaluation = evaluateBuild(build);
  const cost = evaluation.total;
  add('budget', 'Fits the customer budget', 2, cost <= (job.budget || 0), cost === 0 ? 'Nothing selected yet.' : `${cost.toLocaleString('en-PH')} of ${Number(job.budget || 0).toLocaleString('en-PH')} pesos used.`);

  const required = CATEGORIES.filter((category) => category.required);
  const missing = required.filter((category) => getItems(build, category.id).length === 0).map((category) => category.label);
  add('complete', 'Every essential part is installed', 2, missing.length === 0, missing.length ? `Missing: ${missing.join(', ')}.` : 'All core parts are in the case.');

  const compatible = evaluation;
  add('compat', 'Parts are compatible', 3, compatible.errors.length === 0, compatible.errors.length ? compatible.errors[0].title : 'No blocking compatibility errors.');

  if (need.gpu) {
    add('gpu', 'Has a dedicated graphics card', 2, getItems(build, 'gpu').length > 0, getItems(build, 'gpu').length ? '' : 'Integrated graphics will not reach the target.');
  }

  if (need.minRam) {
    const ram = ramCapacity(build);
    add('ram', `${need.minRam} GB memory or more`, 1, ram >= need.minRam, `${ram} GB installed.`);
  }

  if (need.storageGb) {
    const total = storageCapacity(build);
    add('storage', `${need.storageGb} GB storage or more`, 1, total >= need.storageGb, `${total} GB installed.`);
  }

  if (need.minVram) {
    const gpu = getItems(build, 'gpu')[0];
    const vram = gpu ? Number(gpu.specs.vram) || 0 : 0;
    add('vram', `${need.minVram} GB VRAM or more`, 1, vram >= need.minVram, gpu ? `${vram} GB on ${gpu.name}.` : 'No GPU installed.');
  }

  if (need.minCores) {
    const cpu = getItems(build, 'cpu')[0];
    const cores = cpu ? Number(cpu.specs.cores) || 0 : 0;
    add('cores', `${need.minCores} cores or more`, 1, cores >= need.minCores, cpu ? `${cores} cores on ${cpu.name}.` : 'No CPU installed.');
  }

  if (need.minFps) {
    const target = need.minFps;
    const fps = fpsFor(build, target.resolution, target.quality);
    add(
      'fps',
      `${target.value} FPS at ${RES_LABEL[target.resolution] || target.resolution} ${QUAL_LABEL[target.quality] || target.quality}`,
      3,
      fps !== null && fps >= target.value,
      fps === null ? 'Performance could not be estimated yet.' : `Estimated ${fps} FPS average.`,
    );
  }

  if (need.rgb) {
    add('rgb', 'Has RGB lighting', 1, hasRgb(build), hasRgb(build) ? 'Some parts light up.' : 'Nothing in this build is RGB.');
  }

  if (need.quiet || need.maxNoise) {
    const noise = noiseLevel(build);
    const limit = need.maxNoise || 26;
    const ok = noise !== null && noise <= limit;
    add('quiet', 'Quiet enough for the room', 2, ok, noise === null ? 'No noise figures on these parts - riskier than it looks.' : `Loudest part is rated ${noise} dBA (limit ${limit} dBA).`);
  }

  if (need.wifi) {
    const board = getItems(build, 'motherboard')[0];
    add('wifi', 'Wi-Fi on the board', 1, Boolean(board?.specs?.wifi), board ? (board.specs.wifi ? 'Board has Wi-Fi.' : 'Board needs a separate Wi-Fi card.') : 'No motherboard installed.');
  }

  if (need.headroom) {
    const psu = getItems(build, 'psu')[0];
    const load = buildPowerDraw(build);
    const wanted = Math.ceil((load * (1 + need.headroom / 100)) / 50) * 50;
    add('headroom', `${need.headroom}% power supply headroom`, 1, Boolean(psu) && Number(psu.specs.wattage) >= wanted, psu ? `Needs a ${wanted} W unit, fitted ${psu.specs.wattage} W.` : 'No power supply installed.');
  }

  // Unknown check id (job data typo) should never happen - keep it visible rather than silent.
  //
  // Customer personality: the same brief scored by a different client. A "quiet
  // first" client weighs noise heavily and does not care about RGB; an "RGB"
  // client is the opposite. The weights multiply the base weight, so a check
  // that does not exist for the job simply never appears.
  const personality = PERSONALITIES[job.personality] || null;
  if (personality) {
    checks.forEach((check) => {
      const bonus = personality.weights[check.id];
      if (Number.isFinite(bonus)) check.weight = Math.max(1, check.weight * bonus);
    });
  }

  const totalWeight = checks.reduce((sum, check) => sum + check.weight, 0);
  const earned = checks.reduce((sum, check) => sum + (check.ok ? check.weight : 0), 0);
  const score = totalWeight ? Math.round((earned / totalWeight) * 100) : 0;
  const failed = checks.filter((check) => !check.ok);

  return {
    checks,
    failed,
    score,
    stars: starsFor(score, failed),
    pass: failed.length === 0,
    cost,
    warnings: compatible.warnings.length,
    personality,
  };
}

function unusedRequireStorage() {}

export function starsFor(score, failed = []) {
  if (failed.some((check) => check.id === 'compat')) return 1;
  if (score >= 100) return 5;
  if (score >= 88) return 4;
  if (score >= 72) return 3;
  if (score >= 50) return 2;
  return 1;
}

/**
 * Customer personalities.
 *
 * Each one is a weighting table over the check ids the job rules already
 * produce, so no new rules are needed: the same build graded for a different
 * client comes out at a different score, and a player learns to read the brief
 * rather than the spec sheet.
 */
export const PERSONALITIES = {
  quiet: {
    id: 'quiet',
    label: 'Light sleeper',
    note: 'Will hear the fans at night. Noise counts double, lighting not at all.',
    weights: { quiet: 2.4, rgb: 0.4 },
  },
  rgb: {
    id: 'rgb',
    label: 'Show-off',
    note: 'Wants the machine to look expensive on camera. Lighting counts double.',
    weights: { rgb: 2.6, quiet: 0.5 },
  },
  budget: {
    id: 'budget',
    label: 'Tight budget',
    note: 'Pays from their own pocket. Overspending stings more than a slow part.',
    weights: { budget: 2.6, headroom: 0.7 },
  },
  speed: {
    id: 'speed',
    label: 'Frame counter',
    note: 'Measures everything in FPS. Quiet and neat matters less.',
    weights: { fps: 2.2, cores: 1.4, quiet: 0.6 },
  },
  reliability: {
    id: 'reliability',
    label: 'Brownout worrier',
    note: 'Has lost a PC to a surge before. Power headroom is what they ask about.',
    weights: { headroom: 2.6, compat: 1.5, storage: 0.8 },
  },
  neat: {
    id: 'neat',
    label: 'Neat freak',
    note: 'Cares that every part is present and fits together properly.',
    weights: { complete: 2.2, compat: 1.8 },
  },
};

/** The personality attached to a job, or null when the job has none. */
export function personalityFor(job) {
  return PERSONALITIES[job?.personality] || null;
}

/**
 * Delivery gate.
 *
 * A finished job is not always accepted: a customer below their threshold
 * refuses the PC and asks for it to be fixed, instead of paying for a machine
 * they never wanted. The threshold is 3 stars by default, so only a genuinely
 * adequate build is delivered.
 */
export function deliveryGate({ stars = 0, threshold = 3 } = {}) {
  const passed = stars >= threshold;
  return {
    passed,
    threshold,
    stars,
    reason: passed
      ? 'The customer accepted the build.'
      : `The customer refused delivery: ${stars} star${stars === 1 ? '' : 's'} is below the ${threshold} they expect. Fix the parts and try again.`,
  };
}

/** Final money + XP for a finished job, including penalties. */
export function gradeResult({ job, build, mistakes = 0, seconds = 0, isDaily = false }) {
  const evaluation = evaluateJob(job, build);
  const faults = bootFaults(build);
  const critical = faults.filter((fault) => fault.severity === 'critical');
  const stars = critical.length ? 1 : evaluation.stars;
  const timeTarget = job.timeLimit || 300;
  const timePenalty = seconds > timeTarget * 1.5 ? 1 : 0;
  const adjustedStars = Math.max(1, stars - (mistakes > 4 ? 1 : 0) - timePenalty);
  const fee = Number(job.fee) || 0;
  const payout = Math.round((fee * (adjustedStars / 5)) / 50) * 50;
  const xp = Math.round((Number(job.xp) || 40) * (adjustedStars / 5));
  return {
    evaluation,
    faults,
    stars: adjustedStars,
    rawStars: stars,
    payout,
    xp,
    pass: critical.length === 0,
    mistakes,
    seconds,
    isDaily,
    summary: summarize(adjustedStars, critical, evaluation, mistakes),
  };
}

/* ------------------------------------------------------------------ */
/* Free-build score                                                     */
/* ------------------------------------------------------------------ */

/**
 * A score for a rig that was built for fun instead of for a customer.
 *
 * Free build has no brief to grade against, so the score is built from what the
 * parts actually do: value for money, how balanced the machine is, whether it
 * boots at all, and how quiet it runs. Every input is already computed by
 * evaluateJob, so this adds no new hardware knowledge.
 */
export function scoreFreeBuild(build) {
  const evaluation = evaluateJob({ need: { gpu: false } }, build);
  const faults = bootFaults(build);
  const critical = faults.filter((fault) => fault.severity === 'critical');
  const total = evaluation.cost || 0;
  const gpu = selectedCount(build, 'gpu') > 0;

  // Balance: a gaming rig without a GPU, or a card with 8 GB of RAM, is lopsided.
  const ramGb = ramCapacity(build);
  const balance = (gpu ? 1 : 0.7) * (ramGb >= 16 ? 1 : 0.6);

  // Value: frames per peso, capped so a very cheap rig cannot win on price alone.
  const fps = fpsFor(build, '1080p', 'high');
  const fpsValue = total > 0 ? Math.min(1, (fps / 144) * (45000 / Math.max(total, 1))) : 0;

  // Quiet: fewer decibels score higher, 30 dBA is the floor of the scale.
  const noise = noiseLevel(build);
  const quiet = Math.max(0, Math.min(1, (48 - noise) / 18));

  const base = 0.3 + fpsValue * 0.35 + balance * 0.2 + quiet * 0.15;
  const score = critical.length ? Math.round(base * 100 * 0.2) : Math.round(base * 100);

  return {
    score: Math.max(0, Math.min(100, score)),
    grade: score >= 85 ? 'S' : score >= 70 ? 'A' : score >= 55 ? 'B' : score >= 35 ? 'C' : 'D',
    parts: { fps, fpsValue: Math.round(fpsValue * 100), balance: Math.round(balance * 100), quiet: Math.round(quiet * 100), total },
    boots: critical.length === 0,
    reason: critical.length ? `It would not boot: ${critical[0].title.toLowerCase()}.` : 'Built for fun, scored on its parts.',
  };
}

function summarize(stars, critical, evaluation, mistakes) {
  if (critical.length) return `It did not boot: ${critical[0].title.toLowerCase()}.`;
  if (stars >= 5) return 'The customer is thrilled - everything met the brief.';
  if (stars === 4) return 'Great build. One or two details were not exactly what they asked for.';
  if (stars === 3) return 'It works. The customer noticed a few corners were cut.';
  if (mistakes > 3) return 'It boots, but the messy assembly cost you stars.';
  return evaluation.failed.length ? `It runs, but "${evaluation.failed[0].label}" was missed.` : 'It runs, but the customer is not impressed.';
}

/* ------------------------------------------------------------------ */
/* Hands-on assembly                                                   */
/* ------------------------------------------------------------------ */

export const BAYS = [
  { id: 'case', label: 'Case shell', accepts: ['case'], hint: 'The empty case goes on the bench first.' },
  { id: 'motherboard', label: 'Motherboard', accepts: ['motherboard'], hint: 'Motherboard goes in before anything sits on it.' },
  { id: 'cpu', label: 'CPU socket', accepts: ['cpu'], hint: 'The processor goes into the socket.' },
  { id: 'cooler', label: 'Cooler mount', accepts: ['cooler'], hint: 'Thermal paste, then the cooler.' },
  { id: 'ram', label: 'Memory slots', accepts: ['ram'], hint: 'Both sticks, in the right slots.' },
  { id: 'storage', label: 'Drive bays', accepts: ['storage'], hint: 'NVMe sits straight into the board.' },
  { id: 'psu', label: 'PSU bay', accepts: ['psu'], hint: 'Power supply and its cables.' },
  { id: 'gpu', label: 'PCIe slot', accepts: ['gpu'], hint: 'Longest card, seated until it clicks.' },
  { id: 'fans', label: 'Fan mounts', accepts: ['fans'], hint: 'Front intake, rear exhaust.' },
  { id: 'cables', label: 'Cable routing', accepts: [], hint: 'Route the cables behind the board, then press Check.', check: true },
];

/** Which bays this specific build actually needs, in the right order. */
export function baysFor(build) {
  return BAYS.filter((bay) => bay.check || getItems(build, bay.accepts[0]).length > 0);
}

/** Parts still to be installed, as tray entries. */
export function trayFor(build) {
  return CATEGORIES
    .flatMap((category) => getItems(build, category.id).map((item) => ({ category: category.id, item })))
    // Accessories such as cables have no bay to go into, so they stay off the tray.
    .filter((entry) => bayForCategory(entry.category));
}

export function bayForCategory(categoryId) {
  return BAYS.find((bay) => bay.accepts.includes(categoryId)) || null;
}

export function partPrice(id) {
  const item = getHardware(id);
  return item ? Number(item.price) || 0 : 0;
}
