/**
 * Every route, loaded in a real browser, for errors nobody would see in Node.
 *
 * A page can render, look busy, and still be broken: a failed file request, a
 * console error, an empty fallback, or a silent redirect to the home page. None
 * of those show up in a file-reading test, and all of them have happened here.
 *
 * Run it with: npm run check:screens
 */

import { routeIds, startServer, launch, openPage, collectErrors } from './browser.mjs';

const PROBE = `(() => {
  const app = document.querySelector('#app');
  const text = (app && app.textContent || '').replace(/\\s+/g, ' ').trim();
  const current = document.querySelector('.site-nav [aria-current="page"]');
  const heading = app && app.querySelector('h1, h2');
  return {
    title: document.title,
    length: text.length,
    head: (heading && heading.textContent || '').trim(),
    snippet: text.slice(0, 90),
    navCurrent: (current && current.textContent || '').trim(),
  };
})()`;

async function main() {
  const routes = await routeIds();
  if (!routes.length) {
    console.error('No routes found in js/app.js, so the screen test cannot run.');
    process.exit(2);
  }

  const server = await startServer();
  const failures = [];
  let browser = null;

  try {
    browser = await launch();
    const { client } = browser;
    let homeHead = '';

    for (const route of routes) {
      const page = await openPage(client, `${server.origin}/index.html#/${route}`);
      const probe =
        (await client
          .send('Runtime.evaluate', { expression: PROBE, returnByValue: true }, page.sessionId)
          .then((result) => (result.result ? result.result.value : {}))) || {};

      if (route === 'home') homeHead = probe.head;

      const notes = [];
      if (page.settled !== 'filled') notes.push(`never rendered content (${page.settled || 'unknown'})`);
      if (!probe.length || probe.length < 60) notes.push(`rendered almost nothing (${probe.length} chars)`);
      if (!probe.title) notes.push('no page title');

      const errors = collectErrors(client, page.sessionId);
      if (errors.length) notes.push(...errors.map((line) => line.slice(0, 160)));

      if (route !== 'home' && homeHead && probe.head && probe.head === homeHead) {
        notes.push(`fell back to the home page (shows "${probe.head}")`);
      }

      const mark = notes.length ? 'FAIL' : ' ok ';
      console.log(
        `[${mark}] ${route.padEnd(14)} ${String(probe.length).padStart(5)} chars  ${probe.head || '(no heading)'}`,
      );
      for (const note of notes) console.log(`         - ${note}`);
      if (notes.length) failures.push({ route, notes });

      await page.close();
    }
  } finally {
    if (browser) await browser.stop();
    await server.close();
  }

  console.log('');
  if (failures.length) {
    console.log(`Screen check failed: ${failures.length} of ${routes.length} routes.`);
    process.exit(1);
  }

  console.log(`Screen check passed: ${routes.length} routes loaded in Chrome with no errors.`);
}

main().catch((error) => {
  console.error(`Screen check could not run: ${error.message}`);
  process.exit(2);
});
