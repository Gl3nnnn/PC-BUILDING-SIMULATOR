/**
 * Brands must look different in the 3D rig, not just in the profile table.
 *
 * The case frame, the power supply shroud and the cooler used to hardcode
 * metalness and roughness, so a brushed SilverStone case and a matte painted
 * DarkFlash one came out identical. These tests build the real models and read
 * the real materials, so a hardcoded finish fails them again.
 *
 * Wiring follows part-models.test.mjs: a stand-in canvas for the generated
 * textures, then the real surface kit, fan kit, brand artwork and catalogue.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

/* --- a stand-in canvas: real enough for textures, absent in Node ---------- */

function standInCanvas() {
  const noop = () => {};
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
const { buildCoolingModel } = await import('../js/three/rig/parts/cooling.js');
const { buildPowerModel } = await import('../js/three/rig/parts/power.js');
const { getItems } = await import('../js/core/build.js');
const { HARDWARE } = await import('../js/data/hardware.js');

/**
 * Wrap one catalogue part as a build, the way the app stores one: the part id
 * grouped under its category. Models read it back with the real getItems.
 *
 * @param {object} item The catalogue part.
 * @returns {object} A build holding only that part.
 */
function singlePartBuild(item) {
  return { items: { [item.category]: [item.id] } };
}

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
  const fanRotors = [];
  const rgbMaterials = [];
  const ownedTextures = [];

  const surfaces = createSurfaceKit(state, rgbMaterials, ownedTextures);
  const {
    addBox, addCylinder, addRoundedBox, mat, tex,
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
    measureGroup: new THREE.Group(),
    panelNodes: {},
    explodeParts: [],
    fanRotors,
    glassMaterials: [],
    glassStreaks: [],
    ownedTextures,
    surfaces,
    mat,
    tex,
    addBox,
    addCylinder,
    addRoundedBox,
    addScrew: surfaces.addScrew,
    addInstances: surfaces.addInstances,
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

/**
 * Build one part and collect every material it produced.
 *
 * The case model takes a single part, while every other family takes the whole
 * build and picks its own item out of it, so the argument is passed through.
 *
 * @param {Function} buildModel The model builder to exercise.
 * @param {object} subject The part, or a build holding it.
 * @returns {Array} The materials the model made.
 */
function materialsFor(buildModel, item) {
  const kit = makeKit();
  buildModel(kit, buildModel === buildCaseModel ? item : singlePartBuild(item));
  const materials = [];
  kit.partsGroup.traverse((node) => {
    if (node.isMesh && node.material) materials.push(node.material);
  });
  kit.caseGroup.traverse((node) => {
    if (node.isMesh && node.material) materials.push(node.material);
  });
  return materials;
}

/**
 * The material built with a particular base colour.
 *
 * @param {Array} materials Materials the model built.
 * @param {number} colorHex The colour the material was created with.
 * @returns {object|null} The matching material.
 */
function materialWithColor(materials, colorHex) {
  return materials.find((material) => material.color && material.color.getHex() === colorHex) || null;
}

/** Every brand the catalogue actually sells. */
const BRANDS = [...new Set(HARDWARE.map((item) => item.brand))].sort();

/* --- tests ---------------------------------------------------------------- */

test('no catalogue brand borrows the generic look any more', () => {
  const generic = BRANDS.filter((brand) => {
    const style = brandStyle(brand);
    return style.mark === 'PCBS' && style.accent === 0x8b5cf6 && style.style === 'minimal';
  });
  assert.deepEqual(generic, [], `these brands fall back to the generic profile: ${generic.join(', ')}`);
});

test('brand finishes are genuinely varied, not one value repeated', () => {
  const metalness = new Set(BRANDS.map((brand) => brandStyle(brand).metalness));
  const roughness = new Set(BRANDS.map((brand) => brandStyle(brand).roughness));
  assert.ok(metalness.size >= 15, `only ${metalness.size} distinct metalness values across ${BRANDS.length} brands`);
  assert.ok(roughness.size >= 12, `only ${roughness.size} distinct roughness values across ${BRANDS.length} brands`);
});

test('a brushed case and a painted case are built with different finishes', () => {
  const brushed = HARDWARE.find((item) => item.category === 'case' && item.brand === 'SilverStone');
  const painted = HARDWARE.find((item) => item.category === 'case' && item.brand === 'DarkFlash');
  assert.ok(brushed, 'the catalogue needs a SilverStone case for this test');
  assert.ok(painted, 'the catalogue needs a DarkFlash case for this test');

  const brushedStyle = brandStyle(brushed.brand);
  const paintedStyle = brandStyle(painted.brand);
  const brushedFrame = materialWithColor(materialsFor(buildCaseModel, brushed), brushedStyle.body);
  const paintedFrame = materialWithColor(materialsFor(buildCaseModel, painted), paintedStyle.body);

  assert.ok(brushedFrame, 'the case frame is built with the brand body colour');
  assert.ok(paintedFrame, 'the case frame is built with the brand body colour');
  assert.equal(brushedFrame.metalness, brushedStyle.metalness, 'the frame must take the brand metalness');
  assert.equal(brushedFrame.roughness, brushedStyle.roughness, 'the frame must take the brand roughness');
  assert.notEqual(brushedFrame.metalness, paintedFrame.metalness, 'a brushed case cannot read as painted plastic');
  assert.ok(brushedFrame.roughness < paintedFrame.roughness, 'the brushed case should be the smoother of the two');
});

test('the power supply shroud takes its own maker finish', () => {
  const makers = ['Seasonic', 'be quiet!', 'Corsair'];
  const finishes = makers.map((brand) => {
    const psu = HARDWARE.find((item) => item.category === 'psu' && item.brand === brand);
    assert.ok(psu, `the catalogue needs a ${brand} power supply for this test`);
    const style = brandStyle(psu.brand);
    const shroud = materialWithColor(materialsFor(buildPowerModel, psu), style.body);
    assert.ok(shroud, `the ${brand} shroud is built with its brand colour`);
    assert.equal(shroud.metalness, style.metalness, `the ${brand} shroud must take the brand metalness`);
    assert.equal(shroud.roughness, style.roughness, `the ${brand} shroud must take the brand roughness`);
    return `${shroud.metalness}/${shroud.roughness}`;
  });

  assert.equal(new Set(finishes).size, makers.length, 'the three shrouds must not share one finish');
});

test('a blacked-out air cooler keeps the maker coating, not bare chrome', () => {
  const tower = HARDWARE.find((item) => item.category === 'cooler' && item.brand === 'be quiet!');
  assert.ok(tower, 'the catalogue needs a be quiet! cooler for this test');

  const style = brandStyle(tower.brand);
  assert.ok(style.metalness < 0.6, 'be quiet! ships a coated finish, so its profile must say so');
  const materials = materialsFor(buildCoolingModel, tower);
  const metals = materials.filter((material) => material.color && material.metalness !== undefined);
  assert.ok(metals.length > 0, 'the cooler builds metal materials');
  const pureChrome = metals.filter((material) => material.metalness > 0.99).length;
  assert.ok(pureChrome <= 1, 'a coated black tower should not be built as bare chrome everywhere');
});
