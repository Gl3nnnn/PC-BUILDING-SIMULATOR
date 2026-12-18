#!/usr/bin/env node
/**
 * Is the deployed site the same build as this working copy?
 *
 * The app ships as static files on GitHub Pages, so a push is the deploy.
 * Nothing in `npm run check` proves the live copy caught up: a failed Pages
 * build, a stale artifact upload or a rollback all leave a green laptop
 * serving an old site to everyone else.
 *
 * This compares the two things the offline cache is keyed on:
 *   1. the service worker's VERSION (a content hash of every shipped file)
 *   2. the CORE precache list (so a file added locally but missing live shows up)
 *
 * Default run: 2 requests. `--full` also confirms every CORE file answers 200.
 *
 * Exit 0 = live matches. Exit 1 = live differs (the reason is printed).
 * Exit 2 = could not reach the site at all (offline, Pages down).
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIVE = process.env.PCBS_LIVE_URL || 'https://gl3nnnn.github.io/PC-BUILDING-SIMULATOR/';

const FULL = process.argv.includes('--full');

/* --- local side ---------------------------------------------------------- */

function readLocalWorker() {
  return readFileSync(join(ROOT, 'sw.js'), 'utf8');
}

function versionOf(source) {
  const match = source.match(/const VERSION = '([^']+)'/);
  return match ? match[1] : null;
}

function coreOf(source) {
  // The generated list lives between the two PRECACHE markers.
  const start = source.indexOf('// PRECACHE:START');
  const end = source.indexOf('// PRECACHE:END');
  if (start === -1 || end === -1) return null;

  const block = source.slice(start, end);
  const entries = [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  return entries;
}

/* --- network ------------------------------------------------------------- */

async function fetchText(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(30_000),
    // Pages sits behind a CDN: a cached answer is exactly what a visitor sees.
    cache: 'no-cache',
    headers: { 'user-agent': 'pcbs-live-check' },
  });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.text();
}

/* --- comparison ---------------------------------------------------------- */

function compareList(label, local, live) {
  const missing = local.filter((entry) => !live.includes(entry));
  const extra = live.filter((entry) => !local.includes(entry));

  if (missing.length === 0 && extra.length === 0) {
    console.log(`  ${label}: ${local.length} entries, identical`);
    return true;
  }

  if (missing.length) {
    console.log(`  ${label}: ${missing.length} file(s) committed but not live`);
    for (const entry of missing.slice(0, 10)) console.log(`    - ${entry}`);
    if (missing.length > 10) console.log(`    ... and ${missing.length - 10} more`);
  }
  if (extra.length) {
    console.log(`  ${label}: ${extra.length} file(s) live but not committed`);
    for (const entry of extra.slice(0, 10)) console.log(`    + ${entry}`);
  }
  return false;
}

async function checkFull(liveCore) {
  console.log(`  --full: requesting all ${liveCore.length} cached files`);

  const failures = [];
  // Small batches: Pages rate-limits a burst of a hundred parallel requests.
  const batchSize = 8;
  for (let index = 0; index < liveCore.length; index += batchSize) {
    const batch = liveCore.slice(index, index + batchSize);
    const results = await Promise.all(
      batch.map(async (entry) => {
        const url = new URL(entry.replace(/^\.\//, ''), LIVE).href;
        try {
          const response = await fetch(url, {
            method: 'HEAD',
            signal: AbortSignal.timeout(20_000),
          });
          return response.ok ? null : `${entry} -> ${response.status}`;
        } catch (error) {
          return `${entry} -> ${error.message}`;
        }
      }),
    );
    failures.push(...results.filter(Boolean));
  }

  if (failures.length === 0) {
    console.log(`  every cached file answers 200`);
    return true;
  }

  console.log(`  ${failures.length} file(s) did not answer 200`);
  for (const failure of failures.slice(0, 10)) console.log(`    - ${failure}`);
  return false;
}

/* --- main ---------------------------------------------------------------- */

async function main() {
  console.log(`Live deploy check against ${LIVE}`);

  const localSource = readLocalWorker();
  const localVersion = versionOf(localSource);
  const localCore = coreOf(localSource);

  if (!localVersion) {
    console.error('Local sw.js has no VERSION line: run `npm run precache` first.');
    return 1;
  }
  if (!localCore || localCore.length === 0) {
    console.error('Local sw.js has no generated precache list: run `npm run precache` first.');
    return 1;
  }

  console.log(`  local VERSION: ${localVersion}`);
  console.log(`  local CORE:    ${localCore.length} entries`);

  let liveSource;
  try {
    liveSource = await fetchText(new URL('sw.js', LIVE).href);
  } catch (error) {
    console.error(`\nCould not reach the live site: ${error.message}`);
    console.error('This is not a deploy mismatch: the site was unreachable. Try again when online.');
    return 2;
  }

  const liveVersion = versionOf(liveSource);
  const liveCore = coreOf(liveSource);

  if (!liveVersion || !liveCore) {
    console.error('\nThe live sw.js has no VERSION or no precache list.');
    console.error('That usually means Pages is serving a build from before the generator landed.');
    return 1;
  }

  console.log(`  live VERSION:  ${liveVersion}`);
  console.log(`  live CORE:     ${liveCore.length} entries`);
  console.log('');

  let ok = true;

  if (localVersion === liveVersion) {
    console.log('  VERSION matches: the deployed build is this exact working copy');
  } else {
    console.log('  VERSION DIFFERS: the live site is running a different build');
    console.log(`    committed: ${localVersion}`);
    console.log(`    live:      ${liveVersion}`);
    console.log('    A push that has not finished deploying looks like this. Check the Pages run.');
    ok = false;
  }

  if (!compareList('precache list', localCore, liveCore)) ok = false;

  if (FULL && ok) {
    if (!(await checkFull(liveCore))) ok = false;
  }

  console.log('');
  if (!ok) {
    console.log('Live deploy check FAILED: the site and this working copy are not the same build.');
    return 1;
  }

  console.log('Live deploy check passed: the site is serving this working copy.');
  return 0;
}

process.exitCode = await main();
