import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const SCRIPT = new URL('../scripts/check-live.mjs', import.meta.url);
const WORKER = new URL('../sw.js', import.meta.url);

const source = readFileSync(WORKER, 'utf8');

test('the live check can find the version it compares', () => {
  const match = source.match(/const VERSION = '([^']+)'/);
  assert.ok(match, 'sw.js must keep a single-quoted VERSION line the check can read');
  assert.match(match[1], /^pcbs-v\d+-[0-9a-f]+$/, 'VERSION must be the generated content hash');
});

test('the live check can find the precache markers it slices between', () => {
  const start = source.indexOf('// PRECACHE:START');
  const end = source.indexOf('// PRECACHE:END');
  assert.ok(start !== -1, 'the PRECACHE:START marker must exist');
  assert.ok(end !== -1, 'the PRECACHE:END marker must exist');
  assert.ok(start < end, 'the markers must be in order');
});

test('every entry in the generated list names a file that really exists', () => {
  const start = source.indexOf('// PRECACHE:START');
  const end = source.indexOf('// PRECACHE:END');
  const block = source.slice(start, end);
  const entries = [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]);

  assert.ok(entries.length > 50, `expected a full list, found ${entries.length}`);

  const missing = entries
    .filter((entry) => entry !== './')
    .filter((entry) => !existsSync(`${ROOT}${entry.replace(/^\.\//, '')}`));

  assert.deepEqual(missing, [], 'a cached entry with no file behind it would 404 on install');
});

test('an unreachable site is reported as unreachable, not as a deploy mismatch', () => {
  // A closed local port answers instantly and needs no network, so this tests
  // the real code path without depending on the internet.
  const result = spawnSync(process.execPath, [SCRIPT.pathname.replace(/^\/([A-Za-z]:)/, '$1')], {
    env: { ...process.env, PCBS_LIVE_URL: 'http://127.0.0.1:1/' },
    encoding: 'utf8',
    timeout: 60_000,
  });

  assert.equal(result.status, 2, 'exit code 2 means "could not reach it", which is not a mismatch');
  assert.match(result.stderr, /Could not reach the live site/);
  assert.match(
    result.stderr,
    /not a deploy mismatch/,
    'the message must not blame the deploy for a network failure',
  );
});

test('the full check is available without being part of the offline suite', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

  assert.ok(pkg.scripts['check:live'], 'check:live must exist');
  assert.ok(pkg.scripts['check:live:full'], 'check:live:full must exist');
  assert.doesNotMatch(
    pkg.scripts.check,
    /check:live/,
    'the umbrella check must stay offline: it runs on every push and in CI',
  );
});
