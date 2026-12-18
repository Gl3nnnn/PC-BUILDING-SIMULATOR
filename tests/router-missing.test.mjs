import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync('js/app.js', 'utf8');

function routeNames() {
  const block = app.slice(app.indexOf('const PAGES = {'));
  const end = block.indexOf('\n};');
  const body = end === -1 ? block : block.slice(0, end);
  return [...body.matchAll(/^ {2}([a-zA-Z][\w-]*):\s*\{/gm)].map((m) => m[1]);
}

test('every registered route still resolves to a real page object', () => {
  const routes = routeNames();
  assert.ok(routes.length >= 18, `expected at least 18 routes, found ${routes.length}`);
  for (const route of ['home', 'builder', 'workshop', 'visualizer', 'career', 'learn', 'database']) {
    assert.ok(routes.includes(route), `route ${route} went missing`);
  }
});

test('an unknown address does not fall through to the home page', () => {
  // The old line was: const routeName = PAGES[parsed.name] ? parsed.name : 'home';
  assert.ok(
    !/const routeName = PAGES\[parsed\.name\] \? parsed\.name : 'home'/ .test(app),
    'the router still silently rewrites an unknown address to home'
  );
  assert.match(
    app,
    /const known = Boolean\(PAGES\[parsed\.name\]\);/,
    'the router must record whether the address matched a page'
  );
});

test('a missing page renders its own screen, not another page', () => {
  assert.match(app, /if \(!known\) \{/, 'the render path needs a branch for a missing page');
  assert.match(app, /ROOT\.innerHTML = notFoundMarkup\(parsed\.name\);/, 'the missing page must render its own markup');
  assert.match(app, /function notFoundMarkup\(attempted\) \{/, 'notFoundMarkup is missing');
  assert.match(app, /#\/builder/, 'the missing page should offer a way to the catalogue');
});

test('a missing page never claims a nav link is current', () => {
  assert.match(
    app,
    /updateNav\(known \? routeName : ''\)/,
    'updateNav must receive an empty name for a missing page so no link is marked current'
  );
});

test('a missing page sets its own title instead of a page title', () => {
  assert.match(app, /if \(known\) setDocumentTitle\(routeName\);/, 'the title must be conditional on a known page');
  assert.match(app, /Page not found/, 'the missing page needs a title');
});

test('the missing page reports the address it was given', () => {
  assert.match(
    app,
    /reportError\('route', new Error\(`Unknown address #\/\$\{parsed\.name\}`\)/,
    'a mistyped address should be reported with the address in it'
  );
  assert.match(app, /String\(attempted \|\| ''\)\.slice\(0, 60\)/, 'the attempted address must be trimmed before display');
});

test('the missing-page markup escapes the address it shows', () => {
  assert.match(app, /const shown = escapeHtml\(String\(attempted \|\| ''\)/, 'the address must be escaped, not injected raw');
});
