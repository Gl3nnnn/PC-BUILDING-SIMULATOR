import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../js/ui/modal.js', import.meta.url), 'utf8');

test('a dialog keeps Tab inside, even when focus starts behind it', () => {
  // The browser restores focus after an alt-tab, and a click can land on a
  // control that is behind the dialog. Tab then walks the page underneath
  // unless the dialog pulls focus back in first.
  assert.match(
    source,
    /!activeOverlay\.contains\(document\.activeElement\)/,
    'the Tab trap must recognise focus sitting outside the dialog',
  );
  assert.match(
    source,
    /event\.preventDefault\(\);\s*\(event\.shiftKey \? last : first\)\.focus\(\);/,
    'focus outside the dialog must be brought back in, forwards or backwards',
  );
});

test('the dialog still wraps at both ends', () => {
  assert.match(source, /document\.activeElement === first[\s\S]*last\.focus\(\)/, 'Shift+Tab on the first control wraps to the last');
  assert.match(source, /document\.activeElement === last[\s\S]*first\.focus\(\)/, 'Tab on the last control wraps to the first');
});

test('Escape closes the dialog and focus goes back where it came from', () => {
  assert.match(source, /event\.key === 'Escape' && activeOverlay/, 'Escape must be handled while a dialog is open');
  assert.match(source, /lastFocused = document\.activeElement/, 'the control that opened the dialog is remembered');
  assert.match(source, /lastFocused\?\.focus\?\.\(\)/, 'focus returns to the opener when the dialog closes');
});

test('the dialog is announced as a modal', () => {
  assert.match(source, /role="dialog"/, 'the panel carries the dialog role');
  assert.match(source, /aria-modal="true"/, 'assistive tech is told the page behind is inert');
});

test('a control hidden with display:none is skipped by the trap', () => {
  // Tab must not land on an invisible button: offsetParent is null for those.
  assert.match(source, /!element\.disabled && element\.offsetParent !== null/, 'hidden and disabled controls are skipped');
});
