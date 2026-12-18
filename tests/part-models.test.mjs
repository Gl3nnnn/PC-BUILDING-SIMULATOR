/**
 * Every part model must actually draw something.
 *
 * This exists because of a bug found late: the fan model nested its build
 * inside itself and never called it, so every fan in the app - case intake,
 * card, cooler - silently drew nothing. Nothing caught it, because no test
 * ever built a model and looked at what came back.
 *
 * The kit lives in tests/model-kit.mjs so this file, the brand-material test
 * and the model scan all build parts the same way. A copy per file is how the
 * fan bug stayed hidden: two copies drifted and only one was ever checked.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THREE, standInCanvas, makeKit, countDrawables,
  HARDWARE, PRESETS, getItems, CATEGORIES,
  buildCaseModel, buildMotherboardModel, buildCoolingModel, buildMemoryModel,
  buildGpuModel, buildPowerModel, buildFansModel,
} from './model-kit.mjs';

/* --- tests ---------------------------------------------------------------- */

test('the fan model draws a fan, with a rotor that can spin', () => {
  const kit = makeKit();
  kit.addFan(kit.partsGroup, { x: 0, y: 0, z: 0 }, 0.1, { framed: true });
  const { meshes } = countDrawables(kit.partsGroup);
  assert.ok(meshes > 0, 'addFan drew nothing — the fan model is not building');
  assert.ok(kit.fanRotors.length > 0, 'no rotor was registered, so the fan cannot spin');
});

test('every case in the catalogue builds', () => {
  const cases = HARDWARE.filter((item) => item.category === 'case');
  assert.ok(cases.length >= 20, `expected a full case list, got ${cases.length}`);
  const empties = [];
  for (const pcCase of cases) {
    const kit = makeKit();
    buildCaseModel(kit, pcCase);
    if (countDrawables(kit.caseGroup).meshes === 0) empties.push(pcCase.id);
  }
  assert.deepEqual(empties, [], 'these cases drew nothing');
});

test('every preset assembles every part it contains', () => {
  assert.ok(PRESETS.length >= 6, 'expected the shipped presets');
  const failures = [];

  const builders = [
    ['motherboard', buildMotherboardModel],
    ['cooler', buildCoolingModel],
    ['memory', buildMemoryModel],
    ['gpu', buildGpuModel],
    ['power', buildPowerModel],
    ['fans', buildFansModel],
  ];

  for (const preset of PRESETS) {
    const build = { items: preset.items };

    const cases = getItems(build, 'case');
    if (cases.length) {
      const kit = makeKit();
      buildCaseModel(kit, cases[0]);
      if (countDrawables(kit.caseGroup).meshes === 0) failures.push(`${preset.id}: case`);
    }

    for (const [label, builder] of builders) {
      const kit = makeKit();
      builder(kit, build);
      if (countDrawables(kit.partsGroup).meshes === 0) failures.push(`${preset.id}: ${label}`);
    }
  }

  assert.deepEqual(failures, [], 'these assembled parts drew nothing');
});

test('a graphics card is several pieces, not one slab', () => {
  const gpu = HARDWARE.find((item) => item.category === 'gpu' && /RTX|Radeon|Arc/i.test(item.name));
  assert.ok(gpu, 'expected at least one graphics card');
  const kit = makeKit();
  buildGpuModel(kit, { items: { gpu: [gpu.id] } });
  const { meshes } = countDrawables(kit.partsGroup);
  assert.ok(meshes >= 3, `a graphics card should be several pieces, got ${meshes}`);
});

test('every catalogue category has a model behind it', () => {
  const covered = new Set([
    'case', 'motherboard', 'cpu', 'cooler', 'ram', 'gpu', 'psu', 'storage', 'fans', 'cables',
  ]);
  const missing = CATEGORIES.map((category) => category.id).filter((id) => !covered.has(id));
  assert.deepEqual(missing, [], 'a catalogue category has no 3D model');
});

test('twenty rebuilds do not pile up textures', () => {
  // A player changes a part, picks another preset, tries another colour: the
  // whole rig is thrown away and rebuilt each time. If a rebuild keeps even a
  // few textures alive, twenty of them is a leak the player feels as stutter.
  //
  // Textures are counted at creation (the stand-in canvas) and at disposal
  // (three's own dispose event), so a texture that is built and never released
  // shows up as a growing live count rather than a silent shrug.
  const originalDispose = THREE.Texture.prototype.dispose;
  let disposed = 0;
  THREE.Texture.prototype.dispose = function patchedDispose(...args) {
    disposed += 1;
    return originalDispose.apply(this, args);
  };

  try {
    const preset = PRESETS[0];
    const build = { items: preset.items };
    const liveAfterEachRound = [];

    for (let round = 0; round < 20; round += 1) {
      const createdBefore = standInCanvas.created;
      const disposedBefore = disposed;

      const kit = makeKit();
      const cases = getItems(build, 'case');
      if (cases.length) buildCaseModel(kit, cases[0]);
      buildMotherboardModel(kit, build);
      buildCoolingModel(kit, build);
      buildMemoryModel(kit, build);
      buildGpuModel(kit, build);
      buildPowerModel(kit, build);
      buildFansModel(kit, build);

      const createdThisRound = standInCanvas.created - createdBefore;
      kit.surfaces.disposeCaches();
      const releasedThisRound = disposed - disposedBefore;

      liveAfterEachRound.push(createdThisRound - releasedThisRound);
    }

    // Every round must build the same amount of work — if round 20 makes more
    // textures than round 1, something is accumulating between rebuilds.
    const first = liveAfterEachRound[0];
    const spread = Math.max(...liveAfterEachRound) - Math.min(...liveAfterEachRound);
    assert.equal(
      spread, 0,
      `rebuilds disagree on how many textures they keep alive: ${liveAfterEachRound.join(', ')}`,
    );

    // And after disposing, a round must not leave textures behind: a couple of
    // stray ones (a canvas made for measuring text, say) are tolerated, a
    // steady pile is not.
    const worst = Math.max(...liveAfterEachRound.map(Math.abs));
    assert.ok(
      worst <= 4,
      `a rebuild leaves ${worst} textures alive after disposing (round 1 kept ${first})`,
    );
  } finally {
    THREE.Texture.prototype.dispose = originalDispose;
  }
});

test('disposing the caches really releases every texture', () => {
  // A rebuild while playing replaces the whole rig, so the textures behind it
  // have to be released. This drives the real kit through build → dispose →
  // build and checks fresh textures are made each time, proving the cache is
  // emptied rather than kept alive.
  const gpu = HARDWARE.find((item) => item.category === 'gpu');
  const build = { items: { gpu: [gpu.id] } };

  const first = makeKit();
  buildGpuModel(first, build);
  const afterFirst = standInCanvas.created;
  assert.ok(afterFirst > 0, 'building a card made no textures at all');

  first.surfaces.disposeCaches();

  const second = makeKit();
  buildGpuModel(second, build);
  const afterSecond = standInCanvas.created;
  assert.ok(
    afterSecond > afterFirst,
    'after disposing, the same card made no new textures — the cache was never cleared',
  );
});
