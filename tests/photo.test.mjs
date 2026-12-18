import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  PHOTO_PRESETS,
  PHOTO_SIZES,
  nextPhotoPreset,
  photoSize,
  resolvePhotoPreset,
} from '../js/three/rig/photo.js';

const sceneSource = fs.readFileSync(new URL('../js/three/scene.js', import.meta.url), 'utf8');
const pageSource = fs.readFileSync(new URL('../js/pages/visualizer.js', import.meta.url), 'utf8');

test('photo mode offers more than one look', () => {
  assert.ok(PHOTO_PRESETS.length >= 3, 'a single look is not a choice');
  const ids = PHOTO_PRESETS.map((preset) => preset.id);
  assert.equal(new Set(ids).size, ids.length, 'preset ids must be unique');
});

test('each look brings its own backdrop and exposure', () => {
  const backgrounds = PHOTO_PRESETS.map((preset) => preset.background);
  const exposures = PHOTO_PRESETS.map((preset) => preset.exposure);
  assert.equal(new Set(backgrounds).size, backgrounds.length, 'two looks share a backdrop');
  assert.equal(new Set(exposures).size, exposures.length, 'two looks share an exposure');
  for (const preset of PHOTO_PRESETS) {
    assert.match(preset.label, /\S/, `${preset.id} needs a label`);
    assert.match(preset.description, /\S/, `${preset.id} needs a description`);
  }
});

test('a dark backdrop lifts the exposure rather than staying flat', () => {
  const dark = PHOTO_PRESETS.find((preset) => preset.id === 'dark');
  const studio = PHOTO_PRESETS.find((preset) => preset.id === 'studio');
  assert.ok(dark.exposure > studio.exposure, 'the darkest look must be exposed higher');
});

test('an unknown preset falls back instead of failing', () => {
  assert.equal(resolvePhotoPreset('does-not-exist').id, PHOTO_PRESETS[0].id);
  assert.equal(resolvePhotoPreset(undefined).id, PHOTO_PRESETS[0].id);
  assert.equal(resolvePhotoPreset('dark').id, 'dark');
});

test('cycling the look wraps around and never sticks', () => {
  let id = PHOTO_PRESETS[0].id;
  const seen = new Set();
  for (let step = 0; step < PHOTO_PRESETS.length; step += 1) {
    seen.add(id);
    id = nextPhotoPreset(id).id;
  }
  assert.equal(id, PHOTO_PRESETS[0].id, 'the cycle must return to the first look');
  assert.equal(seen.size, PHOTO_PRESETS.length, 'every look must be reachable');
});

test('an export size keeps the shape of the view', () => {
  const wide = photoSize('uhd', 16 / 9, 1280);
  assert.equal(wide.width, 3840);
  assert.equal(wide.height, 2160);
  const tall = photoSize('uhd', 1, 1280);
  assert.equal(tall.width, tall.height, 'a square view must export square');
});

test('an export never asks for a canvas a browser will refuse', () => {
  const huge = photoSize('uhd', 1 / 4, 1280);
  assert.ok(huge.width <= 4096, `width ${huge.width} is past the canvas limit`);
  assert.ok(huge.height <= 4096, `height ${huge.height} is past the canvas limit`);
  const tiny = photoSize('screen', 16 / 9, 40);
  assert.ok(tiny.width >= 320, 'a tiny panel must still export something usable');
});

test('screen size means whatever the canvas already is', () => {
  const native = photoSize('screen', 16 / 9, 900);
  assert.equal(native.width, 900);
  const unknown = photoSize('nonsense', 16 / 9, 900);
  assert.equal(unknown.width, 900, 'an unknown size must behave like screen size');
});

test('the scene really applies the preset and puts the exposure back', () => {
  assert.match(sceneSource, /setPhoto\(on, preset\)/, 'setPhoto must accept a preset');
  assert.match(sceneSource, /defaultExposure/, 'the normal exposure must be remembered');
  assert.match(
    sceneSource,
    /renderer\.toneMappingExposure = enabled \? look\.exposure : defaultExposure/,
    'the exposure must be restored when photo mode is switched off',
  );
});

test('a big export is drawn at true pixels and the canvas is restored', () => {
  assert.match(sceneSource, /snapshot\(sizeId\)/, 'snapshot must accept a size');
  assert.match(sceneSource, /renderer\.setPixelRatio\(1\)/, 'an export must draw at true pixels');
  assert.match(sceneSource, /finally \{/, 'the canvas must be restored even if the draw throws');
  assert.match(sceneSource, /renderer\.setPixelRatio\(savedRatio\)/, 'the pixel ratio must be restored');
  assert.match(sceneSource, /camera\.aspect = savedAspect/, 'the aspect must be restored');
  assert.match(sceneSource, /resize\(\);/, 'the live size must be restored');
});

test('the page wires the look button and the size buttons', () => {
  assert.match(pageSource, /data-viz="photo-look"/, 'there is no look button');
  assert.match(pageSource, /sceneApi\?\.setPhoto\?\.\(controls\.photo, controls\.photoLook\)/, 'the look is never sent to the scene');
  assert.match(pageSource, /data-rig-size="\$\{size\.id\}"/, 'the size buttons are never rendered');
  assert.match(pageSource, /sceneApi\.snapshot\(sizeId\)/, 'a size choice never reaches the snapshot');
});

test('choosing a look while photo mode is off still shows it', () => {
  assert.match(
    pageSource,
    /action === 'photo-look'[\s\S]{0,400}controls\.photo = true/,
    'picking a backdrop must turn photo mode on',
  );
});
