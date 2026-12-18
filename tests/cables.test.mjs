/**
 * Cables must look like cables.
 *
 * Every cable used to be a plain cylinder in one flat colour with two identical
 * grey blocks as plugs, so a bundle of runs read as plastic rods. These tests
 * build real cables and check the sleeve carries a weave and each end has a
 * real connector stack.
 *
 * Wiring follows part-models.test.mjs: a stand-in canvas for the generated
 * weave, since Node has none.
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
const { buildCable, sleeveMaterial } = await import('../js/three/rig/cable.js');

/* --- helpers -------------------------------------------------------------- */

const CASE_LIMIT = { x: 0.245, y: 0.615, z: 0.385 };

/** The clamp the scene applies, so a test route stays inside the shell. */
function clampInside(v) {
  return v.set(
    Math.max(-CASE_LIMIT.x, Math.min(CASE_LIMIT.x, v.x)),
    Math.max(-CASE_LIMIT.y, Math.min(CASE_LIMIT.y, v.y)),
    Math.max(-CASE_LIMIT.z, Math.min(CASE_LIMIT.z, v.z)),
  );
}

/** A short run between two sockets, in case coordinates. */
const ROUTE = [
  new THREE.Vector3(0.1, -0.235, -0.17),
  new THREE.Vector3(-0.05, -0.15, -0.2),
  new THREE.Vector3(-0.19, 0.02, 0.155),
];

/** Collect every mesh under a node, however deep. */
function meshesOf(node, out = []) {
  node.traverse((child) => {
    if (child.isMesh || child.type === 'Mesh') out.push(child);
  });
  return out;
}

/** Read the first colour a mesh's material reports, whatever its shape. */
function colourOf(mesh) {
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  return material?.color ? `#${material.color.getHexString()}` : null;
}

/* --- tests ---------------------------------------------------------------- */

test('a cable is a braided sleeve, not a bare cylinder', () => {
  const { sleeve } = buildCable({ control: ROUTE, clamp: clampInside });

  assert.equal(sleeve.type, 'Mesh', 'the cable should be a mesh');
  assert.equal(sleeve.geometry.type, 'TubeGeometry', 'the sleeve should be a tube');

  const material = sleeve.material;
  assert.ok(material.map, 'the sleeve must carry a weave texture, not one flat colour');
  assert.equal(material.map.wrapS, THREE.RepeatWrapping, 'the weave must repeat along the run');
  assert.ok(material.map.repeat.x > 4, 'the weave must repeat many times along a cable');
  assert.ok(material.roughness > 0.6, 'sleeving is matte, never shiny');
});

test('the weave is drawn, not left blank', () => {
  const material = sleeveMaterial(0x14181f);
  assert.ok(material.map, 'a sleeve must have a texture');
  // The texture is a real canvas texture with a drawn image behind it.
  assert.ok(material.map.image, 'the weave must have an image behind it');
  assert.ok(material.userData.sleeveTexture, 'the texture must be reachable for disposal');
});

test('each end of a cable has a real connector, not a flat block', () => {
  const { group, plugs } = buildCable({ control: ROUTE, clamp: clampInside });

  assert.equal(plugs.length, 2, 'a cable has two ends, so two connectors');

  const names = new Set();
  for (const plug of plugs) {
    for (const mesh of meshesOf(plug)) names.add(mesh.name);
  }
  for (const part of ['plug-body', 'plug-collar', 'plug-boot']) {
    assert.ok(names.has(part), `a connector needs a ${part}, so the wire meets a real fitting`);
  }
});

test('a connector sits on the end of its cable and faces along it', () => {
  const { plugs } = buildCable({ control: ROUTE, clamp: clampInside });
  const [first, last] = plugs;

  // The ends are pulled inside the shell by the clamp, so compare against
  // the clamped route rather than the raw one.
  const start = clampInside(ROUTE[0].clone());
  const end = clampInside(ROUTE[ROUTE.length - 1].clone());

  assert.ok(first.position.distanceTo(start) < 1e-6, 'the first connector must sit on the route start');
  assert.ok(last.position.distanceTo(end) < 1e-6, 'the second connector must sit on the route end');

  // Facing: each plug's +z points away from its cable, so the boot lines up.
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(first.quaternion);
  const away = start.clone().sub(ROUTE[1]).normalize();
  assert.ok(forward.dot(away) > 0.9, 'the connector must point away from its cable, not across it');
});

test('a run that leaves the shell is pulled back inside it', () => {
  const wild = [
    new THREE.Vector3(4, 4, 4),
    new THREE.Vector3(-4, -4, -4),
    new THREE.Vector3(2, 3, -5),
  ];
  const { sleeve } = buildCable({ control: wild, clamp: clampInside });

  const box = new THREE.Box3().setFromObject(sleeve);
  assert.ok(box.max.x <= CASE_LIMIT.x + 0.02, `the cable left the shell on x (${box.max.x.toFixed(3)})`);
  assert.ok(box.min.x >= -CASE_LIMIT.x - 0.02, `the cable left the shell on -x (${box.min.x.toFixed(3)})`);
  assert.ok(box.max.y <= CASE_LIMIT.y + 0.02, `the cable left the shell on y (${box.max.y.toFixed(3)})`);
  assert.ok(box.min.z >= -CASE_LIMIT.z - 0.02, `the cable left the shell on -z (${box.min.z.toFixed(3)})`);
});

test('one shared sleeve is reused, so a bundle does not retexture per cable', () => {
  const shared = sleeveMaterial(0x14181f);
  const first = buildCable({ control: ROUTE, clamp: clampInside, sharedMaterial: shared });
  const second = buildCable({ control: ROUTE, clamp: clampInside, sharedMaterial: shared });

  assert.equal(first.sleeve.material, second.sleeve.material, 'cables must share one sleeve material');
  assert.ok(shared.userData.sleeveTexture ?? shared.map, 'the shared sleeve keeps its weave');
});

test('each colour gets its own sleeve, and the colour survives with no canvas', () => {
  const dark = sleeveMaterial(0x14181f);
  const red = sleeveMaterial(0x8f1d1d);

  // With a weave the colour is painted into the braid, so the two must be
  // different materials rather than one shared instance recoloured.
  assert.notEqual(dark, red, 'each colour needs its own material');
  assert.ok(dark.map && red.map, 'both sleeves keep their weave');

  // With no canvas the weave cannot be drawn, so the colour must land on the
  // material itself rather than being lost.
  const realDocument = globalThis.document;
  globalThis.document = undefined;
  try {
    const plainDark = sleeveMaterial(0x14181f);
    const plainRed = sleeveMaterial(0x8f1d1d);
    assert.equal(plainDark.map, null, 'with no canvas there is no weave to attach');
    assert.notEqual(
      plainDark.color.getHex(),
      plainRed.color.getHex(),
      'with no canvas the colour must still reach the material',
    );
  } finally {
    globalThis.document = realDocument;
  }
});
