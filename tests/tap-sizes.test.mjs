// Locks in the tap sizes for the three control families that were under the
// floor at tablet width: home feature links, lesson step dots, workshop Install.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const comfort = await readFile('css/comfort.css', 'utf8');

/** Pull one rule block out of the stylesheet, or null when it is not there. */
function rule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = comfort.match(new RegExp(`(^|\\n)${escaped}\\s*\\{([^}]*)\\}`));
  return match ? match[2] : null;
}

function sizeOf(body, property) {
  if (!body) return null;
  const found = body.match(new RegExp(`${property}\\s*:\\s*(\\d+)px`));
  return found ? Number(found[1]) : null;
}

test('the home feature links are tall enough to tap', () => {
  const body = rule('.feature-card .text-link');
  assert.ok(body, 'the rule must exist, or the links fall back to 21px');
  assert.ok(sizeOf(body, 'min-height') >= 32, 'feature links need at least 32px of height');
});

test('the lesson step dots are big enough to tap', () => {
  const body = rule('.learn-dot');
  assert.ok(body, 'the rule must exist, or the dots stay 24x24');
  assert.ok(sizeOf(body, 'min-width') >= 36, 'a dot needs 36px of width');
  assert.ok(sizeOf(body, 'min-height') >= 36, 'a dot needs 36px of height');
});

test('the workshop install buttons are tall enough to tap', () => {
  const body = rule('.ws-part__go');
  assert.ok(body, 'the rule must exist, or Install stays 28px tall');
  assert.ok(sizeOf(body, 'min-height') >= 36, 'Install needs at least 36px of height');
});

test('the tap floor still loads after every page stylesheet', async () => {
  const html = await readFile('index.html', 'utf8');
  const comfortAt = html.indexOf('comfort.css');
  assert.ok(comfortAt > 0, 'comfort.css must be linked');

  const others = [...html.matchAll(/href="css\/([a-z-]+)\.css"/g)].map((m) => m[1]);
  const last = others[others.length - 1];
  assert.equal(last, 'comfort', 'comfort.css must be the last stylesheet so its sizes win');
});
