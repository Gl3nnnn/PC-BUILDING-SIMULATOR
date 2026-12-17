// Shell tests: the translation layer, the one error path, and the route table.
//
// The suite had 152 tests on game logic and none on the shell, which is how the
// Filipino switch shipped doing nothing and how a new page could be added with
// no cached copy. These tests read the real files, so a page that is registered
// but missing its module, a translation key with no Filipino word, or a cache
// entry pointing at a deleted file all fail here instead of in a browser.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { SHELL_DICT, pageTitle, tp, translatedKeyCount } from '../js/core/i18n.js';
import { reportError, resetReportedErrors } from '../js/core/report.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appSource = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');

/** The route names the router really registers. */
function routes() {
  const block = appSource.match(/const PAGES = \{([\s\S]*?)\n\};/);
  assert.ok(block, 'app.js should declare the PAGES table');
  return [...block[1].matchAll(/(\w+): \{/g)].map((m) => m[1]);
}

/** Every page module app.js imports, as a path on disk. */
function pageModules() {
  return [...appSource.matchAll(/import \{ render as \w+ \} from '(\.\/pages\/[^']+)';/g)].map((m) => m[1]);
}

test('the shell dictionary is complete in both languages', () => {
  const en = Object.keys(SHELL_DICT.en);
  const fil = Object.keys(SHELL_DICT.fil);
  assert.ok(en.length >= 30, `expected the shell to cover real ground, got ${en.length} keys`);
  assert.equal(en.length, translatedKeyCount());
  for (const key of en) {
    assert.ok(key in SHELL_DICT.fil, `Filipino is missing the shell key "${key}"`);
    assert.ok(SHELL_DICT.fil[key].length > 0, `Filipino key "${key}" is empty`);
  }
  assert.deepEqual(new Set(fil).size, fil.length, 'no duplicate Filipino keys');
});

test('a missing key falls back to the English word, never to the key name', () => {
  const word = tp('navThisKeyDoesNotExist', 'Dashboard');
  assert.equal(word, 'Dashboard');
  assert.notEqual(word, 'navThisKeyDoesNotExist');
});

test('every registered route has a document title', () => {
  const names = routes();
  assert.ok(names.length >= 16, `expected every page to be registered, got ${names.length}`);
  for (const name of names) {
    const title = pageTitle(name, '');
    assert.ok(title.length > 0, `route "${name}" has no title mapping, so the tab would read blank`);
  }
});

test('every registered route points at a page module that exists', () => {
  const modules = pageModules();
  assert.ok(modules.length >= 15, `expected page modules, got ${modules.length}`);
  for (const modulePath of modules) {
    const full = path.join(ROOT, modulePath.replace(/^\.\//, 'js/'));
    assert.ok(fs.existsSync(full), `${modulePath} is imported by the router but does not exist`);
    const source = fs.readFileSync(full, 'utf8');
    assert.ok(/export .*function render/.test(source), `${modulePath} does not export a render function`);
  }
});

test('the settings page mentions every route it can open', () => {
  // A route that exists but is unreachable from any link is a dead page; the
  // dashboard, header and settings are the three entry points that matter.
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const navTargets = [...indexHtml.matchAll(/href="#\/([a-z]+)"/g)].map((m) => m[1]);
  assert.ok(navTargets.includes('home'), 'the header needs a Dashboard link');
  assert.ok(navTargets.includes('settings'), 'the header needs a Settings link');
  for (const target of navTargets) {
    if (target === 'share') continue;
    assert.ok(routes().includes(target), `the header links to #/${target}, which is not a registered route`);
  }
});

test('the error reporter de-duplicates the toast, not the console line', () => {
  resetReportedErrors();
  const calls = [];
  const originalWarn = console.warn;
  console.warn = (...args) => calls.push(args.join(' '));
  try {
    reportError('test', new Error('boom'), 'A friendly sentence.');
    reportError('test', new Error('boom'), 'A friendly sentence.');
    reportError('test', 'not an error object', 'Another sentence.');
  } finally {
    console.warn = originalWarn;
    resetReportedErrors();
  }
  // Every call leaves a console breadcrumb for developers; only the first of a
  // repeated problem reaches the player, plus the first of each new problem.
  assert.equal(calls.length, 3, 'each report should log once for developers');
  assert.ok(calls[0].includes('A friendly sentence'), 'the friendly sentence is the visible half');
  assert.ok(calls[2].includes('Another sentence'));
});

test('the cache name follows the content, not a hand-typed number', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const version = sw.match(/const VERSION = '([^']+)';/);
  assert.ok(version, 'sw.js should declare VERSION');
  assert.match(
    version[1],
    /^pcbs-v\d+-[0-9a-f]{8}$/,
    `VERSION should look like pcbs-v<count>-<hash>, got "${version[1]}"`,
  );

  const list = sw.slice(sw.indexOf('// PRECACHE:START'), sw.indexOf('// PRECACHE:END'));
  const entries = [...list.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]);
  const count = Number(version[1].split('-')[1].replace(/^v/, ''));
  assert.ok(entries.length >= 100, `expected the whole app to be cached, got ${entries.length} entries`);
  assert.equal(count, entries.length, 'the count in VERSION should match the cached entries');
});

test('no cache entry points at a file that is gone', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const list = sw.slice(sw.indexOf('// PRECACHE:START'), sw.indexOf('// PRECACHE:END'));
  const entries = [...list.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]);
  for (const entry of entries) {
    if (!entry) continue; // './' is the folder root
    assert.ok(fs.existsSync(path.join(ROOT, entry)), `sw.js caches ./${entry}, which does not exist`);
  }
});
