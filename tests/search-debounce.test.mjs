import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { debounce } from '../js/core/format.js';

const source = readFileSync(new URL('../js/pages/database.js', import.meta.url), 'utf8');

test('the debounce helper waits for a pause before running', async () => {
  let calls = 0;
  const run = debounce(() => { calls += 1; }, 40);

  run();
  run();
  run();
  assert.equal(calls, 0, 'nothing should run while the user is still typing');

  await new Promise((done) => setTimeout(done, 90));
  assert.equal(calls, 1, 'three keystrokes must produce exactly one rebuild');
});

test('the debounce helper passes the last call arguments through', async () => {
  const seen = [];
  const run = debounce((value) => seen.push(value), 20);

  run('r');
  run('rt');
  run('rtx');
  await new Promise((done) => setTimeout(done, 60));

  assert.deepEqual(seen, ['rtx'], 'only the final value matters');
});

test('flush runs a queued call immediately, once', async () => {
  let calls = 0;
  const run = debounce(() => { calls += 1; }, 5000);

  run();
  assert.equal(run.flush(), true, 'a queued call is there to flush');
  assert.equal(calls, 1, 'flush must run it');
  assert.equal(run.flush(), false, 'a flushed call must not run twice');

  await new Promise((done) => setTimeout(done, 20));
  assert.equal(calls, 1, 'the timer must not fire a second time');
});

test('cancel drops a queued call without running it', async () => {
  let calls = 0;
  const run = debounce(() => { calls += 1; }, 30);

  run();
  run.cancel();
  await new Promise((done) => setTimeout(done, 70));

  assert.equal(calls, 0, 'a cancelled call must never run');
});

test('the search box is debounced, not rebuilt on every keystroke', () => {
  assert.match(
    source,
    /applySearch = debounce\(/,
    'the search handler must go through the debounce helper',
  );
  assert.match(
    source,
    /searchInput\.addEventListener\('input',[\s\S]{0,120}applySearch\(\)/,
    'typing must queue the rebuild instead of running it inline',
  );
});

test('a queued search cannot undo a filter the player just picked', () => {
  assert.match(
    source,
    /data-db-category[\s\S]{0,220}applySearch\.cancel\(\)/,
    'picking a category must cancel a queued search first',
  );
  for (const select of ['sortSelect', 'brandSelect', 'stockSelect']) {
    assert.match(
      source,
      new RegExp(`${select}\\.addEventListener\\('change', \\(\\) => \\{\\s*applySearch\\.cancel\\(\\)`),
      `${select} must cancel a queued search so the two do not fight`,
    );
  }
});

test('leaving the page does not drop a search the player just typed', () => {
  assert.match(
    source,
    /return \(\) => \{[\s\S]{0,200}applySearch\.flush\(\)/,
    'the teardown must flush a queued search',
  );
});
