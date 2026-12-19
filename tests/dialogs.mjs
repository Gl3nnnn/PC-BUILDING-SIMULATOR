/**
 * Dialogs must hold the keyboard: focus starts inside, Tab cannot leave,
 * Shift+Tab wraps backwards, and Escape closes and returns focus.
 */
import { launch, openPage, evaluate, startServer } from './browser.mjs';

const server = await startServer();
const { client, stop } = await launch();
const results = [];
let failed = 0;
const record = (name, ok, detail) => {
  results.push({ name, ok, detail });
  if (!ok) failed += 1;
};

const send = (m, p) => client.send(m, p, page.sessionId);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (e) => evaluate(client, page.sessionId, e);

const page = await openPage(client, server.origin + '/index.html#/saved', {
  width: 1280,
  height: 900,
});

const before = await run(`document.activeElement?.tagName || 'NONE'`);

// Ctrl+K is the command palette: a real dialog with many controls.
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75, modifiers: 2 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75, modifiers: 2 });
await wait(450);

const opened = await run(`(() => {
  const o = document.querySelector('.modal-overlay');
  if (!o) return { error: 'no dialog' };
  const list = [...o.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((e) => !e.disabled && e.offsetParent !== null);
  return { count: list.length, inside: o.contains(document.activeElement), tag: document.activeElement?.tagName };
})()`);

record('a dialog opens from the keyboard', !opened.error, opened.error || 'opened');
record('focus starts inside it', opened.inside === true, `${opened.tag} inside=${opened.inside}`);
record('it has real controls to reach', (opened.count || 0) > 5, `${opened.count} focusable`);

const trap = await run(`(() => {
  const o = document.querySelector('.modal-overlay');
  if (!o) return { error: 'dialog gone' };
  const press = (shift) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift, bubbles: true, cancelable: true }));
  const outside = document.querySelector('.skip-link');

  outside.focus();
  const escaped = o.contains(document.activeElement);
  const forward = press(false);
  const afterForward = { inside: o.contains(document.activeElement), tag: document.activeElement?.tagName };

  outside.focus();
  const backward = press(true);
  const afterBackward = { inside: o.contains(document.activeElement), tag: document.activeElement?.tagName };

  return { escaped, forward, afterForward, backward, afterBackward };
})()`);

record('focus really did leave the dialog', trap.escaped === false, `inside before Tab = ${trap.escaped}`);
// dispatchEvent returns false when preventDefault() was called, which is
// exactly what the trap must do to keep the browser from moving focus out.
record('Tab is captured and pulls focus back in', trap.forward === false && trap.afterForward.inside === true, `cancelled=${trap.forward === false}, landed ${trap.afterForward.tag}`);
record('Shift+Tab is captured and pulls focus back in too', trap.backward === false && trap.afterBackward.inside === true, `cancelled=${trap.backward === false}, landed ${trap.afterBackward.tag}`);

const wrap = await run(`(() => {
  const o = document.querySelector('.modal-overlay');
  const list = [...o.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((e) => !e.disabled && e.offsetParent !== null);
  const first = list[0];
  const last = list[list.length - 1];

  first.focus();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
  const fromFirst = document.activeElement === last;

  last.focus();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: false, bubbles: true, cancelable: true }));
  const fromLast = document.activeElement === first;

  return { fromFirst, fromLast };
})()`);

record('Shift+Tab on the first control wraps to the last', wrap.fromFirst === true);
record('Tab on the last control wraps to the first', wrap.fromLast === true);

await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await wait(500);

const closed = await run(`(() => ({
  gone: !document.querySelector('.modal-overlay'),
  tag: document.activeElement?.tagName,
}))()`);

record('Escape closes the dialog', closed.gone === true);
record('focus returns to where it started', closed.tag === before, `${before} -> ${closed.tag}`);

const errors = page.errors();
record('no page errors', errors.length === 0, errors.slice(0, 2).map((e) => e.text || e.url).join(' | '));

for (const r of results) {
  console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? ' — ' + r.detail : ''}`);
}
console.log(`\nDialog check: ${results.length - failed}/${results.length} passed`);

if (failed) process.exitCode = 1;

await page.close();
await stop();
await server.close();
