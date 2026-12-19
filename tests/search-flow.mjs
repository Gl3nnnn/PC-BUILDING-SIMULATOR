import { launch, startServer, openPage, evaluate, click } from './browser.mjs';

/**
 * The search box is debounced, so this checks the two things a debounce can
 * break: results must still arrive, and a queued search must not land after
 * a filter the player picked later and undo it.
 */
const results = [];
const check = (name, pass, detail) => results.push({ name, pass, detail });

const typeQuery = (client, sessionId, text) => evaluate(client, sessionId, `(() => {
  const input = document.querySelector('#db-search');
  if (!input) return false;
  input.value = ${JSON.stringify(text)};
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`);

const pause = (client, sessionId, ms = 400) =>
  evaluate(client, sessionId, `new Promise((done) => setTimeout(done, ${ms}))`, { awaitPromise: true });

const server = await startServer();
const { client, stop } = await launch();

try {
  const page = await openPage(client, `${server.origin}/index.html#/database`, { width: 1440, height: 900 });

  await typeQuery(client, page.sessionId, 'rtx');
  await pause(client, page.sessionId);

  const typed = await evaluate(client, page.sessionId, `(() => ({
    cards: document.querySelectorAll('#db-grid .product-card').length,
    results: (document.querySelector('#db-results-head') || {}).textContent.trim().split('\\n')[0],
    names: Array.from(document.querySelectorAll('#db-grid .product-name-btn'))
      .slice(0, 3).map((button) => button.textContent.trim()).join(' | '),
    url: location.hash,
  }))()`);
  check('typing a query returns matches', typed.cards > 0, `${typed.cards} cards, "${typed.results}"`);
  check('the matches really are the query', /rtx/i.test(typed.names), typed.names);
  check('the address keeps the query', typed.url.includes('q=rtx'), typed.url);

  // A search queued a moment before a filter must never land after it.
  await typeQuery(client, page.sessionId, '');
  await typeQuery(client, page.sessionId, 'rtx');
  await click(client, page.sessionId, '[data-db-category="gpu"]');
  await pause(client, page.sessionId);

  const afterChip = await evaluate(client, page.sessionId, `(() => ({
    active: (document.querySelector('.db-cat-chip.is-active') || {}).textContent || '',
    url: location.hash,
  }))()`);
  check('a picked category survives a queued search', /graphics/i.test(afterChip.active), afterChip.active);

  await typeQuery(client, page.sessionId, 'zzzznothing');
  await pause(client, page.sessionId);

  const empty = await evaluate(client, page.sessionId, `(() => ({
    cards: document.querySelectorAll('#db-grid .product-card').length,
    hasReset: !!document.querySelector('#db-grid [data-db-clear]'),
    text: (document.querySelector('#db-grid') || {}).textContent.trim().slice(0, 24),
  }))()`);
  check('no matches shows the empty state with a reset', empty.cards === 0 && empty.hasReset, empty.text);

  const errors = page.errors();
  check('the page logged no errors', errors.length === 0, errors.join(' | '));
  await page.close();
} finally {
  await stop();
  await server.close();
}

for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}  -  ${r.detail}`);
const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
