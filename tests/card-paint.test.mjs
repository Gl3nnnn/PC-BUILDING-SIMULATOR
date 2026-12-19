import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const comfort = readFileSync(new URL('../css/comfort.css', import.meta.url), 'utf8');
const database = readFileSync(new URL('../js/pages/database.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('off-screen product cards skip layout instead of being laid out', () => {
  assert.match(
    comfort,
    /\.product-card\s*\{[^}]*content-visibility:\s*auto/,
    'every card must skip layout while it is off screen',
  );
});

test('the reserved height keeps the scrollbar honest', () => {
  // auto lets the browser remember each card's real height after its first
  // paint, so one number covers both the full and the tablet column widths.
  assert.match(
    comfort,
    /contain-intrinsic-size:\s*auto\s+\d+px/,
    'a card must reserve a measured height, not collapse to zero',
  );

  const match = comfort.match(/contain-intrinsic-size:\s*auto\s+(\d+)px/);
  const reserved = Number(match[1]);

  // The grid measured 392px tall at 1280 wide and 370px at 768. A reservation
  // far from those would make the page jump as cards come into view.
  assert.ok(reserved >= 320 && reserved <= 460, `reserved height ${reserved}px is not a real card height`);
});

test('the rule lands after the card styling it overrides', () => {
  // comfort.css is linked last, so an earlier stylesheet can never win.
  const order = [...index.matchAll(/href="css\/([^"]+\.css)"/g)].map((entry) => entry[1]);
  assert.equal(order[order.length - 1], 'comfort.css', 'comfort.css must stay the last stylesheet');
});

test('filters still work because no card is removed from the page', () => {
  // content-visibility keeps the nodes in the DOM, so the page's own filter
  // and sort logic is untouched. If the page were rewritten to virtualise,
  // this guard should fail and force a deliberate decision.
  assert.match(database, /items\.map\(\(item\) => productCard\(/, 'the grid must still render one card per item');
  assert.doesNotMatch(database, /slice\(0,\s*\d+\)\s*\.map\(/, 'the grid must not be silently truncated');
});

test('cards stay in reading order for the keyboard', () => {
  assert.doesNotMatch(
    comfort,
  /\.product-card\s*\{[^}]*(order|position:\s*absolute|display:\s*none)/,
    'a card must not be reordered or removed for the tab order to stay true',
  );
});
