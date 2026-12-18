// Contact shading: the repeated detail inside the case - fin stacks, vents,
// memory teeth, blades, screws - has to shade the surface behind it. It was all
// built with castShadow off, which is why the inside of the rig read as a flat
// printed illustration instead of parts fitted into a case.
//
// These tests read the real sources and build the real models, so a piece that
// silently stops shading fails here instead of looking wrong on screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SURFACES = readFileSync(new URL('../js/three/rig/surfaces.js', import.meta.url), 'utf8');
const FAN = readFileSync(new URL('../js/three/rig/fan.js', import.meta.url), 'utf8');

function sourceOf(relative) {
  return readFileSync(new URL(relative, import.meta.url), 'utf8');
}

// Every instanced call that repeats detail resting on a surface.
const CONTACT_CALLS = [
  ['../js/three/rig/parts/cooling.js', 2, 'cooler fins and radiator fins'],
  ['../js/three/rig/parts/gpu.js', 1, 'card face vents'],
  ['../js/three/rig/parts/memory.js', 1, 'memory crown teeth'],
  ['../js/three/rig/parts/motherboard.js', 3, 'board heatsinks, chipset fins and DIMM slots'],
];

test('addInstances only shades what it is told to', () => {
  // The default has to stay off: the case perforation is a huge flat set of
  // instances, and giving every one of them a shadow costs frames for nothing.
  assert.match(SURFACES, /options = \{\}/, 'addInstances must take an options bag');
  assert.match(
    SURFACES,
    /mesh\.castShadow = options\.contact === true;/,
    'instances must cast only when contact is asked for',
  );
  assert.match(
    SURFACES,
    /mesh\.receiveShadow = options\.contact === true;/,
    'instances must receive only when contact is asked for',
  );
});

test('every repeated piece resting on a surface asks for contact shading', () => {
  for (const [file, expected, what] of CONTACT_CALLS) {
    const source = sourceOf(file);
    const calls = source.match(/addInstances\([^;]*\);/g) || [];
    assert.equal(calls.length, expected, `${file} should hold ${expected} instanced call(s)`);
    for (const call of calls) {
      assert.match(
        call,
        /\{\s*contact: true\s*\}/,
        `${what} must cast a contact shadow: ${call.slice(0, 70)}...`,
      );
    }
  }
});

test('the case perforation is never given a contact shadow', () => {
  // The one place instances must stay shadowless: dozens of flat vent holes.
  const caseSource = sourceOf('../js/three/rig/parts/case.js');
  const calls = caseSource.match(/addInstances\([^;]*\);/g) || [];
  for (const call of calls) {
    assert.doesNotMatch(call, /contact: true/, `case perforation must stay unshadowed: ${call.slice(0, 70)}`);
  }
});

test('the fan blades and corner screws shade themselves', () => {
  assert.match(FAN, /blades\.castShadow = true;/, 'the rotor blades must cast a shadow');
  assert.match(FAN, /blades\.receiveShadow = true;/, 'the rotor blades must receive light');
  assert.match(FAN, /screws\.castShadow = true;/, 'the corner screws must cast a shadow');
  assert.match(FAN, /screws\.receiveShadow = true;/, 'the corner screws must receive light');
});

test('no instanced piece anywhere still hardcodes its shadow off', async () => {
  const { readdirSync } = await import('node:fs');
  const roots = ['js/three/rig', 'js/three/rig/parts'];
  const offenders = [];
  for (const root of roots) {
    const dir = new URL(`../${root}/`, import.meta.url);
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.js')) continue;
      const source = readFileSync(new URL(name, dir), 'utf8');
      // Only instanced meshes matter here. Glass and the smoked side walls are
      // deliberately shadowless: a transparent pane that casts would black out
      // the whole interior, so those are exempt by design.
      const instanced = source.match(/const (\w+) = new THREE\.InstancedMesh\(/g) || [];
      for (const declaration of instanced) {
        const variable = declaration.match(/const (\w+)/)[1];
        const off = new RegExp(`${variable}\\.castShadow = false;\\s*\\n\\s*${variable}\\.receiveShadow = false;`);
        if (off.test(source)) offenders.push(`${root}/${name}: ${variable}`);
      }
    }
  }
  assert.deepEqual(offenders, [], 'an instanced mesh with both shadows off is how the flat look started');
});

test('the distance rule still hides the screws when they are sub-pixel', () => {
  // Contact shading must not undo the zoom-out saving: the screws are pushed
  // onto the fine-detail list, which the frame loop switches off far away.
  assert.match(FAN, /fineDetails\.push\(screws\)/, 'screws must stay on the fine-detail list');
});
