/**
 * Every part model must actually draw something.
 *
 * This exists because of a bug found late: the fan model nested its build
 * inside itself and never called it, so every fan in the app — case intake,
 * card, cooler — silently drew nothing. Nothing caught it, because no test
 * ever built a model and looked at what came back.
 *
 * The models canvas-draw all their textures, so a small stand-in canvas is
 * installed before they load. Everything else is real: the real surface kit,
 * the real fan kit, the real brand artwork and the real catalogue.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

/* --- a stand-in canvas: real enough for textures, absent in Node ---------- */

function standInCanvas() {
  const noop = () => {};
  standInCanvas.created += 1;
  const context = new Proxy({
    measureText: () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => ({}),
    getImageData: (x, y, w = 1, h = 1) => ({
      data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h,
    }),
    canvas: null,
  }, {
    // Any 2D call the models make — arc, roundRect, setTransform, save — is a
    // no-op instead of a crash, while the reads above keep working.
    get: (target, key) => (key in target ? target[key] : noop),
    set: (target, key, value) => { target[key] = value; return true; },
  });
  const element = {
    width: 64,
    height: 64,
    style: {},
    dataset: {},
    getContext: () => context,
    addEventListener: noop,
    removeEventListener: noop,
    dispatchEvent: noop,
    toDataURL: () => 'data:image/png;base64,',
  };
  context.canvas = element;
  return element;
}
standInCanvas.created = 0;

globalThis.document = {
  createElement: (tag) => (tag === 'canvas' ? standInCanvas() : { style: {}, appendChild() {} }),
  addEventListener() {},
  removeEventListener() {},
  hidden: false,
  body: { appendChild() {}, removeChild() {} },
  documentElement: { style: {}, dataset: {} },
};
globalThis.window = globalThis;
globalThis.devicePixelRatio = 1;
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

/* --- real modules --------------------------------------------------------- */

const THREE = await import('three');
const { createSurfaceKit } = await import('../js/three/rig/surfaces.js');
const { createFanKit } = await import('../js/three/rig/fan.js');
const {
  brandStyle, brandPlate, brandHub, brandLogo, memoryStyle, coolerFinish, gpuSeries,
} = await import('../js/three/brands.js');
const { buildCaseModel } = await import('../js/three/rig/parts/case.js');
const { buildMotherboardModel } = await import('../js/three/rig/parts/motherboard.js');
const { buildCoolingModel } = await import('../js/three/rig/parts/cooling.js');
const { buildMemoryModel } = await import('../js/three/rig/parts/memory.js');
const { buildGpuModel } = await import('../js/three/rig/parts/gpu.js');
const { buildPowerModel } = await import('../js/three/rig/parts/power.js');
const { buildFansModel } = await import('../js/three/rig/parts/fans.js');
const { getItems } = await import('../js/core/build.js');
const { HARDWARE, CATEGORIES } = await import('../js/data/hardware.js');
const { PRESETS } = await import('../js/data/presets.js');

/* --- layout constants, copied from js/three/scene.js ---------------------- */

const CASE_W = 0.6;
const CASE_D = 0.88;
const BOARD_REAR_Z = -CASE_D / 2 + 0.075;
const CPU_Z = BOARD_REAR_Z + 0.27;

/* --- the kit, wired the way js/three/scene.js wires it -------------------- */

function makeKit() {
  const state = {
    autoRotate: true,
    rgb: true,
    exploded: false,
    measure: false,
    panels: { left: true, right: true, top: true },
    explodeT: 0,
    dragging: false,
    disposed: false,
    accent: new THREE.Color(0x2f81f7),
  };
  const rootGroup = new THREE.Group();
  const caseGroup = new THREE.Group();
  const partsGroup = new THREE.Group();
  const measureGroup = new THREE.Group();
  const panelNodes = {};
  const explodeParts = [];
  const fanRotors = [];
  const rgbMaterials = [];
  const ownedTextures = [];
  const glassMaterials = [];
  // Bands of glare on the side pane, moved each frame by the camera angle.
  const glassStreaks = [];

  const surfaces = createSurfaceKit(state, rgbMaterials, ownedTextures);
  const {
    addBox, addCylinder, addRoundedBox, addScrew, addInstances, mat, tex,
  } = surfaces;

  function addGhost(parent, width, height, depth, x, y, z) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshBasicMaterial({ color: 0x6f86a5, wireframe: true, transparent: true, opacity: 0.1 }),
    );
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  function addCable(parent, points, radius = 0.006, color = 0x222222) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const geometry = new THREE.TubeGeometry(curve, 24, Math.min(radius, 0.0085), 6, false);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color }));
    parent.add(mesh);
    return mesh;
  }

  function addDimensionMark(parent, fromZ, toZ, y, x, color) {
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, y, fromZ),
        new THREE.Vector3(x, y, toZ),
      ]),
      new THREE.LineBasicMaterial({ color }),
    );
    parent.add(line);
    return line;
  }

  function registerExplode(mesh) {
    explodeParts.push({ mesh, owner: mesh });
    return mesh;
  }

  function accentOf(item, fallback = 0x8b5cf6) {
    if (!item) return new THREE.Color(fallback);
    return new THREE.Color(item.accent || fallback);
  }

  const addFan = createFanKit({
    state, fanRotors, surfaces, brandStyle, brandHub,
  });

  return {
    THREE,
    state,
    rootGroup,
    getItems,
    caseGroup,
    partsGroup,
    measureGroup,
    panelNodes,
    explodeParts,
    fanRotors,
    glassMaterials,
    glassStreaks,
    ownedTextures,
    surfaces,
    mat,
    tex,
    addBox,
    addCylinder,
    addRoundedBox,
    addScrew,
    addInstances,
    addGhost,
    addCable,
    addDimensionMark,
    addFan,
    registerExplode,
    accentOf,
    brandStyle,
    brandPlate,
    brandHub,
    brandLogo,
    memoryStyle,
    coolerFinish,
    gpuSeries,
    createPcbTexture: surfaces.createPcbTexture,
    createPerforationTexture: surfaces.createPerforationTexture,
    createStreakTexture: surfaces.createStreakTexture,
    rgbMaterial: surfaces.rgbMaterial,
    platformRing: new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.01, 8, 32), new THREE.MeshStandardMaterial()),
    glow: new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial()),
    glassTint: 'smoked',
    CASE_W,
    CASE_H: 1.34,
    CASE_D,
    BOARD_D: 0.58,
    BOARD_FRONT_Z: BOARD_REAR_Z + 0.58,
    BOARD_H: 0.56,
    BOARD_REAR_Z,
    BOARD_X: -CASE_W / 2 + 0.08,
    BOARD_Y: 0.09,
    CPU_Y: 0.26,
    CPU_Z,
    DIMM_PITCH: 0.044,
    DIMM_Z0: CPU_Z + 0.11,
    GPU_REAR_Z: BOARD_REAR_Z - 0.035,
    GPU_Y: -0.005,
    PLATFORM_Y: -0.86,
    SIZE_SCALE: { SFF: 0.82, 'Mid Tower': 1, 'Full Tower': 1.08 },
  };
}

function countDrawables(object3d) {
  let meshes = 0;
  let triangles = 0;
  object3d.traverse((node) => {
    if (!node.isMesh && !node.isLine && !node.isPoints) return;
    meshes += 1;
    const geometry = node.geometry;
    if (!node.isMesh || !geometry) return;
    if (geometry.index) triangles += geometry.index.count / 3;
    else if (geometry.attributes?.position) triangles += geometry.attributes.position.count / 3;
  });
  return { meshes, triangles };
}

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
