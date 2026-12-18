/**
 * Every part in the catalogue must build geometry you could actually see.
 *
 * The existing tests ask "did anything come back?" — a model that draws one
 * piece passes. That leaves a whole class of bug invisible: a missing
 * specification turned into NaN, a zero height, a division by a field that was
 * not there. three.js accepts all of those without complaint and draws nothing,
 * so the part silently disappears from the rig and no test notices.
 *
 * This builds all 258 parts with the real models and reads the geometry back.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THREE, makeKit, countDrawables,
  HARDWARE, getItems, PRESETS,
  buildCaseModel, buildMotherboardModel, buildCoolingModel, buildMemoryModel,
  buildGpuModel, buildPowerModel, buildFansModel,
} from './model-kit.mjs';

/** Walk a built group and collect every way a mesh can end up invisible. */
function faultsIn(group) {
  const faults = [];
  group.traverse((node) => {
    if (!node.isMesh) return;
    const label = node.name || node.type;

    for (const axis of ['x', 'y', 'z']) {
      if (!Number.isFinite(node.position[axis])) faults.push(`${label}: position.${axis} is ${node.position[axis]}`);
      if (!Number.isFinite(node.scale[axis])) faults.push(`${label}: scale.${axis} is ${node.scale[axis]}`);
      if (node.scale[axis] === 0) faults.push(`${label}: scale.${axis} is 0`);
    }

    const geometry = node.geometry;
    if (!geometry) {
      faults.push(`${label}: no geometry`);
      return;
    }
    const position = geometry.attributes?.position;
    if (!position) {
      faults.push(`${label}: geometry has no vertices`);
      return;
    }
    // A vertex count of 0 means the shape was built from bad numbers.
    if (position.count === 0) faults.push(`${label}: geometry has 0 vertices`);

    const array = position.array;
    for (let index = 0; index < array.length; index += 1) {
      if (!Number.isFinite(array[index])) {
        faults.push(`${label}: vertex ${index} is ${array[index]}`);
        break;
      }
    }

    // A material whose colour is NaN renders black or not at all.
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (!material || !material.color) continue;
      if (!Number.isFinite(material.color.r) || !Number.isFinite(material.color.g)
        || !Number.isFinite(material.color.b)) {
        faults.push(`${label}: material colour is not a number`);
      }
    }
  });
  return faults;
}

/** Build one part in its own fresh kit and report anything broken. */
function checkPart(builder, item, target) {
  const kit = makeKit();
  try {
    builder(kit, item);
  } catch (error) {
    return [`threw: ${error.message}`];
  }
  if (countDrawables(target(kit)).meshes === 0) return ['drew nothing'];
  return faultsIn(target(kit));
}

const BUILD_BY_CATEGORY = {
  motherboard: buildMotherboardModel,
  cpu: buildCoolingModel,
  cooler: buildCoolingModel,
  ram: buildMemoryModel,
  gpu: buildGpuModel,
  psu: buildPowerModel,
  storage: buildPowerModel,
  fans: buildFansModel,
  cables: buildPowerModel,
};

test('every part in the catalogue builds geometry with no broken numbers', () => {
  assert.ok(HARDWARE.length >= 250, `expected the full catalogue, got ${HARDWARE.length}`);
  const failures = [];

  for (const item of HARDWARE) {
    if (item.category === 'case') {
      const kit = makeKit();
      try {
        buildCaseModel(kit, item);
      } catch (error) {
        failures.push(`${item.id}: threw ${error.message}`);
        continue;
      }
      if (countDrawables(kit.caseGroup).meshes === 0) failures.push(`${item.id}: case drew nothing`);
      else {
        const faults = faultsIn(kit.caseGroup);
        if (faults.length) failures.push(`${item.id}: ${faults[0]}`);
      }
      continue;
    }

    const builder = BUILD_BY_CATEGORY[item.category];
    if (!builder) {
      failures.push(`${item.id}: no builder for category ${item.category}`);
      continue;
    }
    const kit = makeKit();
    const build = { items: { [item.category]: [item.id] } };
    try {
      builder(kit, build);
    } catch (error) {
      failures.push(`${item.id}: threw ${error.message}`);
      continue;
    }
    const drawn = countDrawables(kit.partsGroup).meshes;
    if (drawn === 0) failures.push(`${item.id} (${item.category}): drew nothing`);
    else {
      const faults = faultsIn(kit.partsGroup);
      if (faults.length) failures.push(`${item.id} (${item.category}): ${faults[0]}`);
    }
  }

  assert.deepEqual(failures, [], `these parts build broken geometry:\n${failures.join('\n')}`);
});

test('a bay whose part disappeared shows a placeholder, not a hole', () => {
  // A saved build can point at an id the catalogue no longer has. The model
  // must not throw, and it must draw the ghost outline so the empty bay still
  // reads as "a card goes here" instead of silently vanishing.
  const kit = makeKit();
  buildGpuModel(kit, { items: { gpu: ['part-that-no-longer-exists'] } });

  const { meshes } = countDrawables(kit.partsGroup);
  assert.ok(meshes > 0, 'a missing part left an empty bay with nothing in it');
  assert.deepEqual(faultsIn(kit.partsGroup), [], 'the placeholder itself is broken');

  const ghost = kit.partsGroup.children.find((node) => node.material?.wireframe);
  assert.ok(ghost, 'the placeholder should be a wireframe outline, so it reads as "not fitted"');
});

test('every preset draws a sane number of pieces', () => {
  const failures = [];
  for (const preset of PRESETS) {
    const build = { items: preset.items };
    const kit = makeKit();

    const cases = getItems(build, 'case');
    if (cases.length) buildCaseModel(kit, cases[0]);
    buildMotherboardModel(kit, build);
    buildCoolingModel(kit, build);
    buildMemoryModel(kit, build);
    buildGpuModel(kit, build);
    buildPowerModel(kit, build);
    buildFansModel(kit, build);

    const { meshes } = countDrawables(kit.partsGroup);
    if (meshes < 20) failures.push(`${preset.id}: only ${meshes} pieces`);

    const faults = faultsIn(kit.partsGroup);
    if (faults.length) failures.push(`${preset.id}: ${faults[0]}`);

    // Nothing may be thrown out of the case: the rig is 0.6 wide, 1.34 tall and
    // 0.88 deep, and a part outside that box is drawn where nobody can see it.
    const box = new THREE.Box3().setFromObject(kit.partsGroup);
    if (!Number.isFinite(box.min.x) || !Number.isFinite(box.max.y)) {
      failures.push(`${preset.id}: bounds are not finite`);
    } else if (box.max.x > 1.2 || box.min.x < -1.2 || box.max.y > 1.6 || box.min.y < -1.6) {
      failures.push(`${preset.id}: parts reach outside the rig (${box.min.x.toFixed(2)}..${box.max.x.toFixed(2)} x, ${box.min.y.toFixed(2)}..${box.max.y.toFixed(2)} y)`);
    }
  }
  assert.deepEqual(failures, [], `these presets have a part problem:\n${failures.join('\n')}`);
});
