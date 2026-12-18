import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (file) => readFile(new URL(`../${file}`, import.meta.url), 'utf8');

test('the screen check is its own command, not part of the offline check', async () => {
  const pkg = JSON.parse(await read('package.json'));

  assert.ok(pkg.scripts['check:screens'], 'there must be a check:screens command');
  assert.match(pkg.scripts['check:screens'], /tests\/screens\.mjs/);

  // `npm run check` runs on every push and must never need a browser or network.
  assert.doesNotMatch(pkg.scripts.check, /screens/);
  assert.doesNotMatch(pkg.scripts.test, /screens/);
});

test('the screen check covers every route the router defines', async () => {
  const router = await read('js/app.js');
  const screen = await read('tests/screens.mjs');

  // It reads the route table rather than carrying its own list, so a new page
  // is covered the moment it is added.
  assert.match(screen, /routeIds/, 'it must read the router for route ids');
  assert.match(screen, /js\/app\.js/);

  const ids = [...router.matchAll(/^\s{2}([a-z-]+): \{ title:/gm)].map((match) => match[1]);
  assert.ok(ids.length >= 18, `expected at least 18 routes, found ${ids.length}`);
  assert.ok(ids.includes('visualizer') && ids.includes('workshop') && ids.includes('career'));
});

test('the screen check reports what a browser would hide', async () => {
  const screen = await read('tests/screens.mjs');

  // Each of these is a fault the node tests cannot see.
  for (const check of ['throw: ', 'console: ', 'request failed', 'rendered almost nothing', 'fell back to the home page']) {
    assert.ok(screen.includes(check), `the screen check must report: ${check}`);
  }
});

test('the screen check exits non-zero on failure and its own code when it cannot run', async () => {
  const screen = await read('tests/screens.mjs');

  assert.match(screen, /process\.exit\(1\)/, 'a failed route must fail the run');
  assert.match(screen, /process\.exit\(2\)/, 'a browser that will not start must be told apart');
});

test('the screen check never serves a file from outside the project', async () => {
  const screen = await read('tests/screens.mjs');

  // A static server that follows ../ would hand out anything on the disk.
  assert.match(screen, /startsWith\(ROOT\)/);
});

test('the screen check blocks the service worker so it tests the current build', async () => {
  const screen = await read('tests/screens.mjs');

  assert.match(screen, /setBlockedURLs/);
  assert.match(screen, /sw\.js/);
});
