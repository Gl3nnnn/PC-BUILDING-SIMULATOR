/**
 * Distance detail: the finest trim is drawn only when the camera is close
 * enough for it to cover a pixel.
 *
 * The orbit camera is clamped to a radius between 2.05 and 6.4, so the rule has
 * a real range to work with. A fan corner screw is roughly 8 mm across: at the
 * far end of the orbit it lands well under one pixel, yet it was still a draw
 * call on every frame.
 *
 * Half of this file is arithmetic that needs no browser. The other half builds
 * real fans with the real fan kit and checks the screws are registered, because
 * a rule nothing obeys is worth nothing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { FINE_DETAIL_RADIUS, showsFineDetail } from '../js/three/rig/distance.js';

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

const THREE = await import('three');
const { createSurfaceKit } = await import('../js/three/rig/surfaces.js');
const { createFanKit } = await import('../js/three/rig/fan.js');
const { brandStyle, brandHub } = await import('../js/three/brands.js');

/* --- the rule itself ------------------------------------------------------ */

test('the closest zoom keeps its detail', () => {
  // 2.05 is the camera's own near clamp.
  assert.equal(showsFineDetail(2.05), true);
});

test('the furthest zoom drops its detail', () => {
  // 6.4 is the camera's own far clamp.
  assert.equal(showsFineDetail(6.4), false);
});

test('the switch over sits between the two limits', () => {
  assert.ok(FINE_DETAIL_RADIUS > 2.05, 'must not hide detail at the near limit');
  assert.ok(FINE_DETAIL_RADIUS < 6.4, 'must hide detail before the far limit');
});

test('a nonsense distance shows detail rather than hiding it', () => {
  // Showing detail costs a little; hiding it by mistake looks like a broken
  // model, so every unknown reads as "show".
  for (const bad of [undefined, null, Number.NaN, Infinity]) {
    assert.equal(showsFineDetail(bad), true, `${String(bad)} must show detail`);
  }
});

test('the rule changes exactly once across the whole zoom range', () => {
  let changes = 0;
  let previous = showsFineDetail(2.05);
  for (let radius = 2.05; radius <= 6.4; radius += 0.01) {
    const now = showsFineDetail(radius);
    if (now !== previous) changes += 1;
    previous = now;
  }
  assert.equal(changes, 1, 'a mid-zoom flicker would read as trim blinking');
});

/* --- real fans actually obey it ------------------------------------------- */

function buildFans() {
  const surfaces = createSurfaceKit({ ownedTextures: [], accent: new THREE.Color(0x3ba3ff) });
  const state = { accent: new THREE.Color(0x3ba3ff) };
  const fanRotors = [];
  const fineDetails = [];
  const addFan = createFanKit({
    state, fanRotors, fineDetails, surfaces, brandStyle, brandHub,
  });
  const parent = new THREE.Group();
  addFan(parent, new THREE.Vector3(0, 0, 0), 0.12, { brand: 'Lian Li' });
  return { parent, fanRotors, fineDetails };
}

test('a framed fan registers its screws as fine detail', () => {
  const { fineDetails } = buildFans();
  assert.equal(fineDetails.length, 1, 'one fan has one screw mesh');
  const screws = fineDetails[0];
  assert.ok(screws.isInstancedMesh, 'the screws are one instanced draw');
  assert.equal(screws.count, 4, 'four corner screws');
});

test('the frame, blades and hub are never registered as fine detail', () => {
  const { fineDetails } = buildFans();
  assert.equal(fineDetails.length, 1, 'only the screws are switchable');
  // The screws are an InstancedMesh of a tiny cylinder; nothing else may be in
  // the list, or the fan would lose parts of itself at a distance.
  const screws = fineDetails[0];
  assert.ok(screws.geometry.parameters.radiusTop <= 0.12 * 0.045 + 0.0001);
});

test('the fan itself still draws every piece it needs', () => {
  const { parent } = buildFans();
  const fan = parent.children[0];
  assert.ok(fan.children.length >= 8, `a fan draws its frame, ring, rotor and screws, got ${fan.children.length}`);
  let rotors = 0;
  fan.traverse((node) => { if (node.isInstancedMesh && node.count === 9) rotors += 1; });
  assert.equal(rotors, 1, 'the nine blades are still one instanced draw');
});

/* --- the scene really applies it ------------------------------------------ */

const sceneSource = readFileSync(new URL('../js/three/scene.js', import.meta.url), 'utf8');

test('the scene hides fine detail by the rule, not by a fixed number', () => {
  assert.match(sceneSource, /showsFineDetail\(/, 'the scene must ask the rule');
  assert.match(sceneSource, /mesh\.visible = fineVisible/, 'the scene must apply the answer');
});

test('a rebuild clears the fine-detail list so dead meshes are not kept', () => {
  assert.match(sceneSource, /fineDetails\.length = 0;/, 'a rebuild must not keep destroyed meshes');
});

test('the fan kit receives the list it registers into', () => {
  assert.match(sceneSource, /createFanKit\(\{[^}]*fineDetails[^}]*\}\)/, 'the kit must be given the list');
});
