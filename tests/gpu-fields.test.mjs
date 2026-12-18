import test from 'node:test';
import assert from 'node:assert/strict';
import { HARDWARE } from '../js/data/hardware.js';
import { specRows, SPEC_SCHEMA } from '../js/ui/specs.js';
import { productArt } from '../js/ui/art.js';

const gpus = HARDWARE.filter((x) => x.category === 'gpu');
const withFans = gpus.filter((g) => Number.isFinite(Number(g.specs?.coolerFans)));
const withoutFans = gpus.filter((g) => !Number.isFinite(Number(g.specs?.coolerFans)));

test('the catalogue really stores the two fields the cards never showed', () => {
  assert.ok(gpus.length > 20, 'sanity: there are graphics cards');
  assert.ok(withFans.length >= 5, 'some cards list their cooler fan count');
  assert.ok(withFans.every((g) => g.specs.coolerFans > 0 && g.specs.coolerFans <= 4));
  assert.ok(withFans.some((g) => Boolean(g.specs.boardPartner)), 'some list the board partner');
});

test('a card that lists its fan count shows that row on the spec sheet', () => {
  for (const g of withFans) {
    const rows = specRows(g);
    const row = rows.find((r) => r.label === 'Cooler fans');
    assert.ok(row, `${g.id} should show the cooler fan row`);
    assert.equal(row.value, `${g.specs.coolerFans} fans`);
  }
});

test('a card that does not list it leaves the row off instead of padding "Not listed"', () => {
  for (const g of withoutFans) {
    assert.ok(!specRows(g).some((r) => r.label === 'Cooler fans'), `${g.id} must not pad a row`);
    assert.ok(!specRows(g).some((r) => r.label === 'Board partner'));
  }
});

test('the board partner is shown when known, and only then', () => {
  for (const g of gpus) {
    const row = specRows(g).find((r) => r.label === 'Board partner');
    if (g.specs?.boardPartner) {
      assert.ok(row, `${g.id} lists its board partner, so show it`);
      assert.equal(row.value, g.specs.boardPartner);
    } else {
      assert.ok(!row, `${g.id} has no board partner, so show no row`);
    }
  }
});

test('optional rows never remove a required one', () => {
  const sample = gpus[0];
  const rows = specRows(sample);
  const required = SPEC_SCHEMA.gpu.length;
  /* Every gpu schema row is required except the two optional ones, so a sheet
     must always carry at least (required - 2) rows plus the physical rows. */
  assert.ok(rows.length >= required - 2, `expected at least ${required - 2} rows, got ${rows.length}`);
  assert.ok(rows.every((r) => r.value !== ''), 'no blank values on the sheet');
});

test('every card in the catalogue still renders a full picture', () => {
  for (const item of HARDWARE) {
    const svg = productArt(item);
    assert.ok(svg && svg.length > 400, `${item.id} produced thin art (${svg?.length} chars)`);
  }
});

test('no two graphics cards draw the same picture', () => {
  const seen = new Map();
  for (const g of gpus) seen.set(productArt(g), g.id);
  assert.equal(seen.size, gpus.length, 'each card must be visually distinguishable');
});

test('a card follows its stored fan count, not its model name', () => {
  /* The name test is only a fallback. Pin it: a card that stores 2 fans must be
     drawn with exactly 2, even when its name would have guessed more. */
  const marked = gpus.filter((g) => (productArt(g).match(/data-fan="1"/g) || []).length > 0);
  assert.equal(marked.length, gpus.length, 'every card must mark its fans, or this test proves nothing');

  for (const g of gpus) {
    const hubs = (productArt(g).match(/data-fan="1"/g) || []).length;
    const stated = Number(g.specs?.coolerFans);
    if (Number.isFinite(stated) && stated > 0) {
      assert.equal(hubs, Math.min(3, stated), `${g.id} stores ${stated} fans, art drew ${hubs}`);
    } else {
      const guess = /4090|4080|5090|5080|3090|3080|7900|4070|7800|7700/i.test(g.name) ? 3 : 2;
      assert.equal(hubs, guess, `${g.id} has no stored count, so it should fall back to ${guess}`);
    }
  }
});
