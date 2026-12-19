import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ROUTE_ALIASES, canonicalRoute, modeForRoute } from '../js/core/mode.js';

const appSource = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const shell = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/** The pages the router knows about, read from the real route table. */
const routes = [...appSource.matchAll(/^ {2}(\w+): \{ title:/gm)].map((match) => match[1]);

/** The pages the menu can highlight, read from the real markup. */
const navPages = [...shell.matchAll(/data-nav="(\w+)"/g)].map((match) => match[1]);

test('every alias points at a page the router really has', () => {
  assert.ok(Object.keys(ROUTE_ALIASES).length > 0, 'there should be at least one alias');

  for (const [alias, target] of Object.entries(ROUTE_ALIASES)) {
    assert.ok(routes.includes(alias), `alias ${alias} is not a route`);
    assert.ok(routes.includes(target), `alias ${alias} points at ${target}, which is not a route`);
    assert.notEqual(alias, target, `alias ${alias} points at itself`);
  }
});

test('an alias resolves to its target, and a normal route resolves to itself', () => {
  for (const [alias, target] of Object.entries(ROUTE_ALIASES)) {
    assert.equal(canonicalRoute(alias), target);
    // A second hop is not allowed: an alias target must be a real page.
    assert.equal(canonicalRoute(target), target, `${target} must not be an alias too`);
  }

  for (const route of routes) {
    if (route in ROUTE_ALIASES) continue;
    assert.equal(canonicalRoute(route), route);
  }
});

test('an alias and its target agree about the game mode', () => {
  for (const [alias, target] of Object.entries(ROUTE_ALIASES)) {
    assert.equal(
      modeForRoute(alias),
      modeForRoute(target),
      `${alias} and ${target} must report the same mode`,
    );
  }
});

test('every alias and target has a menu link that can light up', () => {
  // An alias that renders a page the menu cannot highlight leaves the visitor
  // on a page where no menu link is current -- the bug this table prevents.
  for (const [alias, target] of Object.entries(ROUTE_ALIASES)) {
    const page = canonicalRoute(alias);
    assert.ok(
      navPages.includes(page),
      `no menu link has data-nav="${page}" (reached from ${alias}), so nothing would highlight`,
    );
  }
});

test('the router follows aliases for the menu, the mode and the title', () => {
  assert.match(appSource, /canonicalRoute\(routeName\)/);
  assert.match(appSource, /updateNav\(pageName\)/);
  assert.match(appSource, /hydrateModeSwitch\(HEADER, pageName \|\| 'home'\)/);
  assert.match(appSource, /setDocumentTitle\(pageName\)/);
  // The old direct calls would silently bypass the alias table.
  assert.doesNotMatch(appSource, /updateNav\(known \? routeName : ''\)/);
  assert.doesNotMatch(appSource, /setDocumentTitle\(routeName\)/);
});

test('unknown routes still highlight nothing', () => {
  assert.equal(canonicalRoute('not-a-real-page'), 'not-a-real-page');
  assert.equal(modeForRoute('not-a-real-page'), null);
});
