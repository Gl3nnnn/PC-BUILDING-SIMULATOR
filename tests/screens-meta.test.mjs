import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (file) => readFile(new URL(`../${file}`, import.meta.url), 'utf8');

test('every browser check is reachable from one command', async () => {
  const pkg = JSON.parse(await read('package.json'));
  const runner = await read('tests/browser-all.mjs');

  assert.ok(pkg.scripts['check:browser'], 'there must be a check:browser command');
  assert.match(pkg.scripts['check:browser'], /tests\/browser-all\.mjs/);

  // It must discover the checks, not carry a hand-typed list that goes stale.
  assert.match(runner, /package\.json/, 'it must read the scripts from package.json');
  assert.doesNotMatch(
    runner,
    /tests\/(screens|flows|drag|narrow|dialogs|search-flow)\.mjs/,
    'a hardcoded list would silently skip the next check added',
  );

  // Each browser check must be a real command, so the discovery has something to find.
  const browserChecks = Object.entries(pkg.scripts).filter(
    ([name, command]) => name.startsWith('check:') && command.includes('node tests/'),
  );
  assert.ok(browserChecks.length >= 6, `expected at least 6 browser checks, found ${browserChecks.length}`);
});

test('the combined browser check tells a broken page apart from a browser that will not start', async () => {
  const runner = await read('tests/browser-all.mjs');

  assert.match(runner, /process\.exit\(1\)/, 'a failing page must fail the run');
  assert.match(runner, /process\.exit\(2\)/, 'a browser that will not start must be told apart');
  assert.match(runner, /status === 2/, 'it must act on that distinction');
});

test('the browser checks are their own commands, not part of the offline check', async () => {
  const pkg = JSON.parse(await read('package.json'));

  assert.ok(pkg.scripts['check:screens'], 'there must be a check:screens command');
  assert.match(pkg.scripts['check:screens'], /tests\/screens\.mjs/);
  assert.ok(pkg.scripts['check:flows'], 'there must be a check:flows command');
  assert.match(pkg.scripts['check:flows'], /tests\/flows\.mjs/);

  // `npm run check` runs on every push and must never need a browser or network.
  for (const script of ['check', 'test']) {
    assert.doesNotMatch(pkg.scripts[script], /screens|flows/, `${script} must stay offline`);
  }
});

test('the screen check covers every route the router defines', async () => {
  const router = await read('js/app.js');
  const harness = await read('tests/browser.mjs');

  // It reads the route table rather than carrying its own list, so a new page
  // is covered the moment it is added.
  assert.match(harness, /routeIds/, 'it must read the router for route ids');
  assert.match(harness, /js\/app\.js/);

  const ids = [...router.matchAll(/^\s{2}([a-z-]+): \{ title:/gm)].map((match) => match[1]);
  assert.ok(ids.length >= 18, `expected at least 18 routes, found ${ids.length}`);
  assert.ok(ids.includes('visualizer') && ids.includes('workshop') && ids.includes('career'));
});

test('the screen check reports what a browser would hide', async () => {
  const harness = await read('tests/browser.mjs');
  const screen = await read('tests/screens.mjs');

  // Each of these is a fault the node tests cannot see.
  for (const fault of ['throw: ', 'console: ', 'request failed']) {
    assert.ok(harness.includes(fault), `the harness must collect: ${fault}`);
  }

  for (const fault of ['rendered almost nothing', 'fell back to the home page']) {
    assert.ok(screen.includes(fault), `the screen check must report: ${fault}`);
  }
});

test('the browser checks exit non-zero on failure and their own code when they cannot run', async () => {
  for (const file of ['tests/screens.mjs', 'tests/flows.mjs']) {
    const source = await read(file);

    assert.match(source, /process\.exit\(1\)/, `${file}: a failure must fail the run`);
    assert.match(source, /process\.exit\(2\)/, `${file}: a browser that will not start must be told apart`);
  }
});

test('the static server never serves a file from outside the project', async () => {
  const harness = await read('tests/browser.mjs');

  // A static server that follows ../ would hand out anything on the disk.
  assert.match(harness, /startsWith\(ROOT\)/);
});

test('the browser tests block the service worker so they test the current build', async () => {
  const harness = await read('tests/browser.mjs');

  assert.match(harness, /setBlockedURLs/);
  assert.match(harness, /sw\.js/);
});

test('the flow check asserts what a click did, not just that it worked', async () => {
  const flows = await read('tests/flows.mjs');

  // A click that reports success without reading the result back proves nothing.
  assert.match(flows, /add-component/);
  assert.match(flows, /aria-pressed/);
  assert.match(flows, /wb-undo/);
  assert.match(flows, /saved-card/);

  // And a click must be checked against the viewport, or it silently misses.
  const harness = await read('tests/browser.mjs');
  assert.match(harness, /elementFromPoint/, 'a click must confirm what is under the point');
  assert.match(harness, /behavior: 'instant'/, 'a smooth scroll would move the target mid-click');
});
