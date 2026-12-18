/**
 * The workshop bench.
 *
 * The bench used to be built inline in the 3D scene, which meant none of its
 * sizes could be checked. That mattered: the anti-static mat was shorter than
 * the case, so the front and rear feet stood half off it on bare wood, and
 * nothing anywhere noticed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { makeKit, countDrawables } from './model-kit.mjs';
import { BENCH, PEGBOARD, TRAY, MAT, matCoversFeet, createWorkbench } from '../js/three/rig/workbench.js';

/* --- the real case, so the mat is measured against what actually ships ---- */

const CASE_W = 0.6;
const CASE_D = 0.88;
const PLATFORM_Y = -0.86;
// Straight from parts/case.js: feet sit 0.07 in from each edge, 0.027 radius.
const FOOT_INSET = 0.07;
const FOOT_RADIUS = 0.027;

/* --- the bug that started this file --------------------------------------- */

test('the mat is long enough for the case feet to stand on it', () => {
  const fit = matCoversFeet(CASE_W, CASE_D, FOOT_INSET, FOOT_RADIUS);
  assert.equal(fit.fits, true, `feet overhang the mat by ${fit.overhangZ} on z`);
});

test('the old mat really did leave the feet hanging off it', () => {
  // The size before this module existed. Kept as a guard against shrinking the
  // mat back to a number that looks tidy but is too short for the case.
  const oldHalfDepth = 0.72 / 2;
  const footEdgeZ = CASE_D / 2 - FOOT_INSET + FOOT_RADIUS;
  assert.ok(footEdgeZ > oldHalfDepth, 'the old mat should have been too short');

  const newHalfDepth = MAT.depth / 2;
  assert.ok(newHalfDepth > footEdgeZ, 'the new mat must clear the same foot');
});

test('the mat covers the feet in both directions, not just one', () => {
  assert.ok(MAT.width / 2 > CASE_W / 2 - FOOT_INSET + FOOT_RADIUS);
  assert.ok(MAT.depth / 2 > CASE_D / 2 - FOOT_INSET + FOOT_RADIUS);
});

test('a case too deep for the mat is reported, not silently overhung', () => {
  const fit = matCoversFeet(0.6, 1.4, FOOT_INSET, FOOT_RADIUS);
  assert.equal(fit.fits, false);
  assert.ok(fit.overhangZ > 0);
});

/* --- the bench must sit under and behind the rig, not over it ------------ */

test('the worktop sits below the platform the rig stands on', () => {
  // The worktop is the widest flat piece; nothing else should be at its height.
  const top = worktopHeight();
  assert.ok(top < PLATFORM_Y, `the worktop reaches ${top}, above the feet at ${PLATFORM_Y}`);
});

test('the pegboard stays behind the case', () => {
  assert.ok(PEGBOARD.z < -CASE_D / 2, 'the pegboard must stand behind the case, not inside it');
});

test('the parts tray stays in front of the case', () => {
  assert.ok(TRAY.z > CASE_D / 2, 'the tray must sit in front of the case where the hands go');
});

test('nothing in the bench stands taller than the pegboard it hangs on', () => {
  const pegTop = PLATFORM_Y + PEGBOARD.yOffset + PEGBOARD.height / 2 + PEGBOARD.railHeight;
  const top = benchTop();
  assert.ok(top <= pegTop + 0.02, `something stands ${(top - pegTop).toFixed(3)} above the pegboard`);
});

/* --- it must actually build a bench --------------------------------------- */

test('the bench builds a real group of meshes', () => {
  const group = createWorkbench(benchOptions());
  assert.equal(group.type, 'Group');
  const { meshes } = countDrawables(group);
  assert.ok(meshes > 15, `a bench is more than a slab and a tray (got ${meshes} meshes)`);
});

test('a second bench reuses the same materials instead of growing the cache', () => {
  // One kit, two benches: the material objects must be the very same ones, or
  // a rebuild would leak a fresh set of textures every time.
  const kit = benchOptions();
  const first = materialsOf(createWorkbench(kit));
  const second = materialsOf(createWorkbench(kit));
  assert.deepEqual(second, first, 'a second bench must reuse the same material objects');
  assert.ok(first.size >= 6, `the bench should ask for its own materials (got ${first.size})`);
});

test('the sizes live in the exported tables, not typed inside the builder', () => {
  const source = readFileSync('js/three/rig/workbench.js', 'utf8');
  assert.ok(source.includes('BENCH.width'), 'the bench must use BENCH.width');
  assert.ok(source.includes('MAT.depth'), 'the mat must use MAT.depth');
  // The old mat depth, written out as a bare number, is gone.
  assert.ok(!/0\.72\s*,\s*0\.005|0\.005,\s*0\.72/.test(source), 'the old 0.72 mat depth must be gone');
});

/* --- helpers -------------------------------------------------------------- */

function benchOptions() {
  const { addBox, addCylinder, mat } = makeKit();
  return { addBox, addCylinder, mat, platformY: PLATFORM_Y };
}

// Material identities, keyed by the colour they were built with.
function materialsOf(group) {
  const found = new Map();
  group.traverse((child) => {
    if (child.type !== 'Mesh' || !child.material) return;
    found.set(child.material.uuid, child.material.color?.getHex() ?? null);
  });
  return found;
}

// Every mesh measured in world space: the bench is built around PLATFORM_Y, so
// a box's own geometry says nothing about where it ends up.
function meshHeights() {
  const group = createWorkbench(benchOptions());
  group.updateMatrixWorld(true);
  const heights = [];
  group.traverse((child) => {
    if (child.type !== 'Mesh') return;
    child.geometry.computeBoundingBox();
    const box = child.geometry.boundingBox.clone().applyMatrix4(child.matrixWorld);
    heights.push({ top: box.max.y, widthX: box.max.x - box.min.x });
  });
  return heights;
}

function benchTop() {
  return Math.max(...meshHeights().map((entry) => entry.top));
}

// The worktop is the widest piece in the bench: 2.45 across against the
// pegboard's 2.1 and the tray's 0.56.
function worktopHeight() {
  const widest = meshHeights().sort((a, b) => b.widthX - a.widthX)[0];
  assert.ok(widest.widthX > BENCH.width - 0.01, 'the widest piece should be the worktop');
  return widest.top;
}
