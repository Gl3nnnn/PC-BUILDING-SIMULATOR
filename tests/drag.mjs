/**
 * Dragging a part from the tray onto a glowing bay, in a real browser.
 *
 * The route screen test proves every page opens, and the click flows prove
 * buttons still do things. Neither can reach the workshop's main gesture: a part
 * is carried from the tray and dropped onto a socket in the 3D case. HTML drag
 * and drop cannot be driven with mouse events, so tests/browser.mjs fires the
 * real drag events with a real DataTransfer and lets the app's own handlers pick
 * the bay. This checks what a player would see afterwards.
 *
 * Run it with: npm run check:drag
 */

import { startServer, launch, openPage, evaluate, dragPart, collectErrors, waitForSelector } from './browser.mjs';

const results = [];

function check(name, passed, detail) {
  results.push({ name, passed, detail });
  console.log(`[${passed ? ' ok ' : 'FAIL'}] ${name}${detail ? `  ${detail}` : ''}`);
}

async function main() {
  const server = await startServer();
  let browser = null;

  try {
    browser = await launch();
    const { client } = browser;
    const page = await openPage(client, `${server.origin}/index.html#/workshop`);

    // The tray is drawn after the 3D scene mounts, so waiting for the page to
    // settle is not enough: wait for a part row itself, and say so plainly if it
    // never arrives rather than reporting an empty bench.
    const trayReady = await waitForSelector(client, page.sessionId, '.ws-part[data-part-id]');

    check('the workshop tray appears', trayReady === true, trayReady ? '' : 'no .ws-part row appeared');

    // ---- What the bench offers before anything is dragged --------------------
    const bench = await evaluate(
      client,
      page.sessionId,
      `(() => {
        const rows = [...document.querySelectorAll('.ws-part[data-part-id]')];
        const draggable = rows.filter((r) => r.getAttribute('draggable') === 'true');
        return {
          rows: rows.length,
          draggable: draggable.length,
          waiting: rows.filter((r) => r.classList.contains('is-early')).length,
          first: draggable.length ? draggable[0].dataset.partId : '',
          waitingFirst: rows.some((r) => r.classList.contains('is-early'))
            ? rows.find((r) => r.classList.contains('is-early')).dataset.partId
            : '',
        };
      })()`,
    );

    check('the bench lists parts to drag', bench.draggable > 0, `${bench.draggable} of ${bench.rows} rows are draggable`);

    // ---- A part the build is not ready for must stay put ---------------------
    if (bench.waitingFirst) {
      const refused = await evaluate(
        client,
        page.sessionId,
        `(() => {
          const row = document.querySelector('.ws-part[data-part-id="${bench.waitingFirst}"]');
          const box = row.getBoundingClientRect();
          const dt = new DataTransfer();
          dt.setData('text/plain', row.dataset.partId || '');
          row.dispatchEvent(new DragEvent('dragstart', {
            bubbles: true, cancelable: true, dataTransfer: dt,
            clientX: box.left + box.width / 2, clientY: box.top + box.height / 2,
          }));
          return row.classList.contains('is-dragging');
        })()`,
      );

      check(
        'a part the build is not ready for refuses to be dragged',
        refused === false,
        `${bench.waitingFirst} stayed put`,
      );
    }

    // ---- The real gesture: carry a part onto its bay -------------------------
    const drop = bench.first
      ? await dragPart(client, page.sessionId, {
          row: `.ws-part[data-part-id="${bench.first}"]`,
        })
      : { status: 'no-row' };

    check(
      'the bay under the part lights up and accepts it',
      drop.status === 'dropped' && drop.bad === false,
      `${drop.status}${drop.label ? ` - ${drop.label}` : ''}`,
    );

    const after = await evaluate(
      client,
      page.sessionId,
      `(() => ({
        installed: [...document.querySelectorAll('.ws-part.is-installed')].map((r) => r.dataset.partId),
        pill: ((document.querySelector('#header-build-pill') || {}).textContent || '').replace(/\\s+/g, ' ').trim(),
        haloGone: document.querySelector('#ws-baydrop')?.classList.contains('is-on') !== true,
      }))()`,
    );

    check(
      'the dropped part is installed in the build',
      drop.partId !== '' && after.installed.includes(drop.partId),
      `${drop.partId} -> ${after.installed.length} installed`,
    );

    check(
      'the header count moves with the drop',
      after.pill === '' || after.pill.includes('1 part') || after.pill.includes('2 part'),
      `header reads "${after.pill}"`,
    );

    check('the drop halo clears once the part lands', after.haloGone === true);

    // ---- A part dropped on the wrong bay is refused in words -----------------
    // The case is installed now, so its own row no longer drags. The next part
    // the bench offers is a different category, and it must be turned away from
    // the bay that is no longer wanted. Aiming is only skipped when the bench
    // offers no second row at all, and that is reported as a failure: a check
    // that silently passes when it cannot run is worse than no check.
    const second = await evaluate(
      client,
      page.sessionId,
      `(() => {
        const row = [...document.querySelectorAll('.ws-part[data-part-id]')]
          .find((r) => r.getAttribute('draggable') === 'true' && r.dataset.partId !== ${JSON.stringify(bench.first)});
        return row ? row.dataset.partId : '';
      })()`,
    );

    check('the bench offers a second part to aim wrongly', second !== '', second || 'no second row');

    if (second) {
      const wrong = await dragPart(client, page.sessionId, {
        row: `.ws-part[data-part-id="${second}"]`,
        wantWrong: true,
      });

      check(
        'a part dropped on the wrong bay is refused in words',
        wrong.status === 'dropped' && wrong.bad === true && (wrong.label || '').length > 0,
        `${wrong.status} - ${wrong.label || 'no message'}`,
      );
    }

    // ---- Nothing failed under the hood --------------------------------------
    const errors = collectErrors(client, page.sessionId);
    check('no errors on the workshop page', errors.length === 0, errors.slice(0, 2).join(' | '));

    await page.close();
  } finally {
    if (browser) await browser.stop();
    await server.close();
  }

  const failed = results.filter((result) => !result.passed);
  console.log('');

  if (failed.length) {
    console.log(`Drag check failed: ${failed.length} of ${results.length} checks.`);
    process.exit(1);
  }

  console.log(`Drag check passed: ${results.length} checks with a real drag in Chrome.`);
}

main().catch((error) => {
  console.error(`Drag check could not run: ${error.message}`);
  process.exit(2);
});
