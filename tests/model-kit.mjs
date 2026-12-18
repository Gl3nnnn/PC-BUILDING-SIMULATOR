/**
 * The shared 3D test harness.
 *
 * Every test that builds a real part model used to wire the kit itself, which
 * meant a change to the wiring had to be made in several places. This is the
 * one copy: the real surface kit, the real fan kit, the real brand artwork and
 * the real catalogue, with a stand-in canvas because Node has none.
 *
 * Nothing here is faked except the canvas. A fake kit would repeat the mistake
 * that hid the fan bug: the models built, the helper did not, and no test
 * looked at what came back.
 */
const THREE = await import('three');

/* --- a stand-in canvas: real enough for textures, absent in Node ---------- */

export function standInCanvas() {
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

if (!globalThis.document) {
  globalThis.document = {
    createElement: (tag) => (tag === 'canvas' ? standInCanvas() : { style: {}, appendChild() {} }),
    addEventListener() {},
    removeEventListener() {},
    hidden: false,
    body: { appendChild() {}, removeChild() {} },
    documentElement: { style: {}, dataset: {} },
  };
}
globalThis.window = globalThis;
globalThis.devicePixelRatio = 1;
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

/* --- real modules --------------------------------------------------------- */

const surfacesModule = await import('../js/three/rig/surfaces.js');
const fanModule = await import('../js/three/rig/fan.js');
const brandsModule = await import('../js/three/brands.js');
const caseModule = await import('../js/three/rig/parts/case.js');
const motherboardModule = await import('../js/three/rig/parts/motherboard.js');
const coolingModule = await import('../js/three/rig/parts/cooling.js');
const memoryModule = await import('../js/three/rig/parts/memory.js');
const gpuModule = await import('../js/three/rig/parts/gpu.js');
const powerModule = await import('../js/three/rig/parts/power.js');
const fansModule = await import('../js/three/rig/parts/fans.js');
const buildModule = await import('../js/core/build.js');
const hardwareModule = await import('../js/data/hardware.js');
const presetsModule = await import('../js/data/presets.js');

export { THREE };

export const createSurfaceKit = surfacesModule.createSurfaceKit;
export const createFanKit = fanModule.createFanKit;
export const brandStyle = brandsModule.brandStyle;
export const brandPlate = brandsModule.brandPlate;
export const brandHub = brandsModule.brandHub;
export const brandLogo = brandsModule.brandLogo;
export const memoryStyle = brandsModule.memoryStyle;
export const coolerFinish = brandsModule.coolerFinish;
export const gpuSeries = brandsModule.gpuSeries;
export const buildCaseModel = caseModule.buildCaseModel;
export const buildMotherboardModel = motherboardModule.buildMotherboardModel;
export const buildCoolingModel = coolingModule.buildCoolingModel;
export const buildMemoryModel = memoryModule.buildMemoryModel;
export const buildGpuModel = gpuModule.buildGpuModel;
export const buildPowerModel = powerModule.buildPowerModel;
export const buildFansModel = fansModule.buildFansModel;
export const getItems = buildModule.getItems;
export const HARDWARE = hardwareModule.HARDWARE;
export const CATEGORIES = hardwareModule.CATEGORIES;
export const PRESETS = presetsModule.PRESETS;

/* --- layout constants, copied from js/three/scene.js ---------------------- */

const CASE_W = 0.6;
const CASE_D = 0.88;
const BOARD_REAR_Z = -CASE_D / 2 + 0.075;
const CPU_Z = BOARD_REAR_Z + 0.27;

/* --- the kit, wired the way js/three/scene.js wires it -------------------- */

export function makeKit() {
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
  // Screws and other sub-pixel detail, hidden when the camera pulls back.
  const fineDetails = [];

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

  function registerFineDetail(mesh) {
    fineDetails.push(mesh);
    return mesh;
  }

  function accentOf(item, fallback = 0x8b5cf6) {
    if (!item) return new THREE.Color(fallback);
    return new THREE.Color(item.accent || fallback);
  }

  // The list name matters: the fan kit reads `fineDetails`, and a misspelling
  // here would leave every fan screw unregistered and never hidden.
  const addFan = createFanKit({
    state, fanRotors, fineDetails, surfaces, brandStyle, brandHub,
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
    fineDetails,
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
    registerFineDetail,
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

export function countDrawables(object3d) {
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
