/**
 * A person's path through the app, driven in a real browser with real clicks.
 *
 * The route screen test proves every page opens. This goes further and proves
 * the app still *does* things: that a click adds a part, that the total moves,
 * that saving a build puts it on the saved list, and that undoing a part in the
 * workshop takes it back out. Those are the flows a broken handler takes away
 * silently — the page still renders, so nothing else would notice.
 *
 * Run it with: npm run check:flows
 */

import { startServer, launch, openPage, evaluate, click, collectErrors } from './browser.mjs';

const results = [];

function check(name, passed, detail) {
  results.push({ name, passed, detail });
  console.log(`[${passed ? ' ok ' : 'FAIL'}] ${name}${detail ? `  ${detail}` : ''}`);
}

/** Read the build's live totals from the page, whatever the layout. */
const TOTALS = `(() => {
  const text = document.querySelector('#app').textContent.replace(/\\s+/g, ' ');
  const pill = document.querySelector('#header-build-pill');
  const saved = document.querySelectorAll('[data-saved-card]').length;

  return {
    pill: pill ? pill.textContent.replace(/\\s+/g, ' ').trim() : '',
    savedCount: saved,
    text: text.slice(0, 4000),
  };
})()`;

/** Every part installed, counted by the add buttons that are pressed. */
const CHOSEN = `document.querySelectorAll('[data-action="add-component"][aria-pressed="true"]').length`;

async function main() {
  const server = await startServer();
  let browser = null;

  try {
    browser = await launch();
    const { client } = browser;
    const origin = server.origin;

    // ---- 1. A part goes in, and the page says so ----------------------------
    const builder = await openPage(client, `${origin}/index.html#/builder`);
    const before = await evaluate(client, builder.sessionId, CHOSEN);
    await click(client, builder.sessionId, '[data-action="add-component"]');
    const after = await evaluate(client, builder.sessionId, CHOSEN);
    check(
      'clicking Add installs the part',
      after === before + 1,
      `${before} parts -> ${after} parts`,
    );

    const chosen = await evaluate(client, builder.sessionId, CHOSEN);
    const totals = await evaluate(client, builder.sessionId, TOTALS);
    check(
      'the header pill counts the part',
      totals.pill.includes(String(chosen)) && /₱[1-9]/.test(totals.pill),
      `pill reads "${totals.pill}"`,
    );

    // ---- 2. Adding the same part again takes it back out --------------------
    await click(client, builder.sessionId, '[data-action="add-component"][aria-pressed="true"]');
    const toggled = await evaluate(client, builder.sessionId, CHOSEN);
    check(
      'clicking the chosen part again removes it',
      toggled === before,
      `${chosen} parts -> ${toggled} parts`,
    );

    // ---- 3. Save a build and find it on the saved list ----------------------
    await click(client, builder.sessionId, '[data-action="add-component"]');
    await click(client, builder.sessionId, '[data-action="save-build"]');

    const dialogOpen = await evaluate(
      client,
      builder.sessionId,
      `Boolean(document.querySelector('#save-build-name'))`,
    );
    check('the save dialog opens and names the build', dialogOpen === true);

    await click(client, builder.sessionId, 'button[type="submit"][form="save-build-form"]');
    const dialogClosed = await evaluate(
      client,
      builder.sessionId,
      `Boolean(document.querySelector('#save-build-name'))`,
    );
    check('saving closes the dialog', dialogClosed === false);

    const saved = await openPage(client, `${origin}/index.html#/saved`);
    const savedTotals = await evaluate(client, saved.sessionId, TOTALS);
    check(
      'the saved build appears on the saved page',
      savedTotals.savedCount >= 1,
      `${savedTotals.savedCount} saved card(s)`,
    );

    const savedName = await evaluate(
      client,
      saved.sessionId,
      `(() => {
        const card = document.querySelector('[data-saved-card]');
        return card ? card.textContent.replace(/\\s+/g, ' ').trim().slice(0, 70) : '';
      })()`,
    );
    check('the saved card carries a name', savedName.length > 0, `"${savedName}"`);

    // ---- 4. Start a career job, then undo a part in the workshop -----------
    const career = await openPage(client, `${origin}/index.html#/career`);
    const takeButton = await evaluate(
      client,
      career.sessionId,
      `(() => {
        const button = document.querySelector('[data-take]');
        return button ? button.dataset.take : null;
      })()`,
    );
    check('the job board offers a job to take', Boolean(takeButton), `job "${takeButton}"`);

    await click(client, career.sessionId, '[data-take]');
    await new Promise((done) => setTimeout(done, 500));

    // Taking a job sends the player to the builder to pick parts, so come back
    // to the career page to find the job's own work panel.
    const careerActive = await openPage(client, `${origin}/index.html#/career`);

    const jobStarted = await evaluate(
      client,
      careerActive.sessionId,
      `(() => ({
        orderParts: Boolean(document.querySelector('[data-action="order-parts"]')),
        hint: Boolean(document.querySelector('[data-action="buy-hint"]')),
        giveUp: Boolean(document.querySelector('[data-action="abandon-job"]')),
      }))()`,
    );
    check(
      'a taken job shows its work panel',
      jobStarted.hint === true && jobStarted.giveUp === true,
      JSON.stringify(jobStarted),
    );

    // Order the parts, which is the step that sends the job to the bench.
    if (jobStarted.orderParts) {
      await click(client, careerActive.sessionId, '[data-action="order-parts"]');
      await new Promise((done) => setTimeout(done, 500));
    }

    // The bench is an overlay opened from the job's own panel, not a page, so
    // reach it the way a player does rather than by URL.
    const bench = await openPage(client, `${origin}/index.html#/career`);
    const openBench = await evaluate(
      client,
      bench.sessionId,
      `Boolean(document.querySelector('[data-action="continue-job"]'))`,
    );
    check('the job panel offers the bench once parts are ordered', openBench === true);

    if (openBench) {
      await click(client, bench.sessionId, '[data-action="continue-job"]');
      await new Promise((done) => setTimeout(done, 700));
    }

    const undoState = await evaluate(
      client,
      bench.sessionId,
      `(() => {
        const button = document.querySelector('[data-action="wb-undo"]');
        return {
          found: Boolean(button),
          label: button ? button.textContent.replace(/\\s+/g, ' ').trim() : '',
        };
      })()`,
    );
    check(
      'the bench offers an Undo control',
      undoState.found === true,
      undoState.found ? `reads "${undoState.label}"` : 'no Undo button found',
    );

    // ---- 5. Installing a tray part, then Undo, takes it back out -----------
    const trayBefore = await evaluate(
      client,
      bench.sessionId,
      `document.querySelectorAll('.wb-part:not([disabled])').length`,
    );

    const canInstall = trayBefore > 0;
    check(
      'the bench shows parts waiting to go in',
      canInstall,
      `${trayBefore} part(s) in the tray`,
    );

    if (canInstall) {
      await click(client, bench.sessionId, '.wb-part:not([disabled])');
      const installed = await evaluate(
        client,
        bench.sessionId,
        `document.querySelectorAll('.wb-part[disabled]').length`,
      );
      check(
        'a tray part installs into the rig',
        installed > 0,
        `${trayBefore} parts left -> ${installed} installed`,
      );

      await click(client, bench.sessionId, '[data-action="wb-undo"]');
      const afterUndo = await evaluate(
        client,
        bench.sessionId,
        `document.querySelectorAll('.wb-part[disabled]').length`,
      );
      check(
        'Undo takes the part back out of the rig',
        afterUndo === installed - 1,
        `${installed} installed -> ${afterUndo} after undo`,
      );
    }

    // ---- 6. No errors anywhere along the way --------------------------------
    for (const [label, page] of [
      ['builder', builder],
      ['saved', saved],
      ['career', career],
      ['career panel', careerActive],
      ['bench', bench],
    ]) {
      const errors = collectErrors(client, page.sessionId);
      check(`no errors on the ${label} page`, errors.length === 0, errors.slice(0, 2).join(' | '));
    }

    await builder.close();
    await saved.close();
    await career.close();
    await careerActive.close();
    await bench.close();
  } finally {
    if (browser) await browser.stop();
    await server.close();
  }

  const failed = results.filter((result) => !result.passed);
  console.log('');

  if (failed.length) {
    console.log(`Flow check failed: ${failed.length} of ${results.length} checks.`);
    process.exit(1);
  }

  console.log(`Flow check passed: ${results.length} checks through real clicks in Chrome.`);
}

main().catch((error) => {
  console.error(`Flow check could not run: ${error.message}`);
  process.exit(2);
});
