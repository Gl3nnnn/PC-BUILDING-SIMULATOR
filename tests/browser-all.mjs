// Runs every browser check in one go.
//
// Each check is its own script because each one covers a different question:
// do the pages load, do the clicks work, does the drag land, does search filter,
// does the keyboard stay in a dialog, does a phone screen fit. Running them
// separately is fine; running them together is how you know the app as a whole
// still works after a pile of small changes.
//
// The list is discovered from package.json rather than written here, so a new
// browser check is picked up the moment its script exists. A test enforces that.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SELF = 'browser-all.mjs';

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

// Every `check:<name>` script that drives a browser lives in tests/ and is not us.
const checks = Object.entries(pkg.scripts)
  .filter(([name, command]) => name.startsWith('check:') && command.includes('node tests/'))
  .filter(([, command]) => !command.includes(SELF))
  .map(([name, command]) => ({ name, script: command.replace(/^node\s+/, '') }));

if (checks.length === 0) {
  console.error('No browser checks found in package.json.');
  process.exit(2);
}

console.log(`Running ${checks.length} browser checks.\n`);

const results = [];

for (const check of checks) {
  const started = Date.now();
  const run = spawnSync(process.execPath, [check.script], {
    cwd: ROOT,
    stdio: 'pipe',
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '' },
  });

  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const output = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  const killed = run.status === null;
  const status = run.status ?? 1;
  const passed = status === 0;

  // Keep the useful line, so a failure reads as a sentence rather than a dump.
  const summary = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => /passed|FAIL|failed|could not|error|Error/.test(line))
    .slice(-1)[0] ?? (killed ? `was killed after ${seconds}s with no summary` : '(no summary line)');

  results.push({ ...check, status, passed, seconds, summary });
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${check.name} (${seconds}s) — ${summary}`);

  if (!passed) {
    // Show what went wrong rather than only that something did.
    const detail = output.split(/\r?\n/).filter((line) => /FAIL|could not/.test(line)).slice(0, 6);
    for (const line of detail) console.log(`         ${line.trim()}`);

    // Silence with no exit code means the check never finished, not that the
    // page is wrong. Say which, so a loaded machine is not read as a bug.
    if (killed || !output.trim()) {
      console.log(`         ${check.name} produced no result in ${seconds}s.`);
      console.log('         Run it alone to tell a slow machine apart from a broken page:');
      console.log(`           npm run ${check.name}`);
    }

    // A browser that will not start is told apart from a page that is broken.
    if (status === 2) {
      console.log('\nA browser could not start. The app was not tested.');
      process.exit(2);
    }
  }
}

const failed = results.filter((result) => !result.passed);

console.log('');
if (failed.length === 0) {
  console.log(`Browser check passed: all ${results.length} checks in Chrome.`);
  process.exit(0);
}

// A check that never produced a line is not the same as a page that failed.
const silent = failed.filter((result) => /no summary line|no result/.test(result.summary));
const real = failed.filter((result) => !/no summary line|no result/.test(result.summary));

if (real.length) {
  console.log(`Browser check failed: ${real.length} of ${results.length} checks failed.`);
  for (const result of real) console.log(`  - ${result.name}: ${result.summary}`);
} else {
  console.log(`Browser check incomplete: ${silent.length} of ${results.length} checks returned no result.`);
  for (const result of silent) console.log(`  - ${result.name}: run \`npm run ${result.name}\` on its own to see it`);
}

process.exit(1);
