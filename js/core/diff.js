/**
 * Build diffs.
 *
 * A saved build keeps every past version, but a list of versions tells you
 * nothing about what actually changed between them. This module turns two
 * snapshots into a short, human list: which parts were swapped, added or
 * removed, which category each belongs to, and what it did to the price.
 *
 * Kept pure so it can be tested without a browser.
 */

import { CATEGORIES, getHardware } from '../data/hardware.js';
import { getIds } from './build.js';

const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((category) => [category.id, category.label]));

function idsOf(build, categoryId) {
  return getIds(build || { items: {} }, categoryId);
}

function priceOf(id) {
  return Number(getHardware(id)?.price) || 0;
}

function nameOf(id) {
  return getHardware(id)?.name || id;
}

/**
 * Compare two builds.
 *
 * @returns {{
 *   changes: Array<{ type: 'added'|'removed'|'swapped', category: string, label: string, from?: string, to?: string, delta: number }>,
 *   totalDelta: number,
 *   renamed: { from: string, to: string } | null,
 *   budgetChanged: boolean,
 *   summary: string,
 * }}
 */
export function diffBuilds(from, to) {
  const changes = [];
  let totalDelta = 0;

  CATEGORIES.forEach((category) => {
    const before = idsOf(from, category.id);
    const after = idsOf(to, category.id);
    const label = CATEGORY_LABEL[category.id] || category.id;

    // A single-slot category is a swap when both sides have a different part.
    if (!category.multi) {
      const a = before[0] || null;
      const b = after[0] || null;
      if (a === b) return;
      if (!a && b) {
        const delta = priceOf(b);
        totalDelta += delta;
        changes.push({ type: 'added', category: category.id, label, to: nameOf(b), delta });
      } else if (a && !b) {
        const delta = -priceOf(a);
        totalDelta += delta;
        changes.push({ type: 'removed', category: category.id, label, from: nameOf(a), delta });
      } else {
        const delta = priceOf(b) - priceOf(a);
        totalDelta += delta;
        changes.push({ type: 'swapped', category: category.id, label, from: nameOf(a), to: nameOf(b), delta });
      }
      return;
    }

    // Multi-slot categories (memory, storage, fans): report the net change and
    // name the parts, rather than pretending one slot was swapped.
    const removed = before.filter((id) => !after.includes(id));
    const added = after.filter((id) => !before.includes(id));
    if (!removed.length && !added.length) return;
    const delta = added.reduce((sum, id) => sum + priceOf(id), 0)
      - removed.reduce((sum, id) => sum + priceOf(id), 0);
    totalDelta += delta;
    if (added.length && !removed.length) {
      changes.push({ type: 'added', category: category.id, label, to: added.map(nameOf).join(', '), delta });
    } else if (removed.length && !added.length) {
      changes.push({ type: 'removed', category: category.id, label, from: removed.map(nameOf).join(', '), delta });
    } else {
      changes.push({
        type: 'swapped',
        category: category.id,
        label,
        from: removed.map(nameOf).join(', '),
        to: added.map(nameOf).join(', '),
        delta,
      });
    }
  });

  const renamed = from?.name && to?.name && from.name !== to.name
    ? { from: from.name, to: to.name }
    : null;
  const budgetChanged = (from?.budget ?? null) !== (to?.budget ?? null);

  let summary;
  if (!changes.length && !renamed && !budgetChanged) {
    summary = 'No part changes between these two versions.';
  } else {
    const parts = [];
    if (changes.length) parts.push(`${changes.length} part change${changes.length === 1 ? '' : 's'}`);
    if (renamed) parts.push(`renamed to "${renamed.to}"`);
    if (budgetChanged) parts.push('budget changed');
    summary = parts.join(', ');
  }

  return { changes, totalDelta, renamed, budgetChanged, summary };
}

/** One line for a single change, ready to print. */
export function describeChange(change) {
  const money = (value) => `${value >= 0 ? '+' : '-'}`;
  if (change.type === 'added') return `${money(change.delta)}${Math.abs(change.delta)} - added ${change.to} (${change.label})`;
  if (change.type === 'removed') return `${money(change.delta)}${Math.abs(change.delta)} - removed ${change.from} (${change.label})`;
  return `${money(change.delta)}${Math.abs(change.delta)} - ${change.label}: ${change.from} -> ${change.to}`;
}
