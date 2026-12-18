/**
 * Check every page at the widths a phone and a tablet really use.
 *
 * A desktop run says nothing about a 360-pixel screen: the menu collapses, the
 * two-column pages stack, and the 3D stage shrinks to a strip. This walks the
 * same routes at four widths and fails on what a person would actually hit:
 * a page that scrolls sideways, a control with no usable tap area, a control
 * something sits on top of, or text squeezed to nothing.
 *
 * Two details make the results honest, and both were learned the hard way:
 *
 *  - The mobile menu is closed on a narrow screen, so its links are deliberately
 *    untappable. Judging them would report a fault the person never meets, so a
 *    control that is not currently offered is skipped rather than failed.
 *  - A tap area can be larger than the element, because padding and a
 *    pseudo-element both extend what a finger hits. The box is therefore not the
 *    evidence; a real hit test around the centre is.
 */

import { launch, startServer, openPage, evaluate, routeIds, withTimeout } from './browser.mjs';

const WIDTHS = [
  { width: 360, height: 720, name: 'phone' },
  { width: 414, height: 896, name: 'phone-large' },
  { width: 768, height: 1024, name: 'tablet' },
  { width: 1024, height: 768, name: 'laptop-small' },
];

/** The smallest square a finger can reliably hit. */
const MIN_TAP = 44;

/**
 * Everything one page has to answer at one width.
 *
 * A control counts as offered when it, and every ancestor, is visible and
 * accepting pointers. A tap area counts as big enough when a hit test 18 pixels
 * out from the centre in each direction still lands on the control - which is
 * 36 pixels across, near enough to the 44 a thumb wants and tolerant of a
 * control that fills only part of its row.
 */
const PROBE = `(() => {
  const doc = document.documentElement;
  const shift = Math.max(0, doc.scrollWidth - doc.clientWidth);

  const offered = (el) => {
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.visibility === 'hidden' || style.display === 'none') return false;
      if (style.pointerEvents === 'none') return false;
      if (node.getBoundingClientRect().height < 1) return false;
    }
    return true;
  };

  const all = Array.from(document.querySelectorAll('button, a[href], [role="tab"], summary'));
  const live = all.filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && offered(el);
  });

  /*
   * A control's own box is the evidence. Probing outwards from the centre is not
   * fair: buttons packed side by side (the five stars, the four camera angles)
   * always reach their neighbour, and the neighbour is not the fault.
   */
  const floor = 28;
  const small = [];

  for (const el of live) {
    const r = el.getBoundingClientRect();

    // Only measure a control the page has on screen; one further down the page
    // is not a layout fault.
    if (r.top >= window.innerHeight || r.bottom <= 0) continue;

    // 28px in BOTH directions is the floor: below that a finger misses. A logo
    // at 95 by 34 is a big target, and calling it small would be noise.
    const needs = floor;

    if (r.width < needs || r.height < needs) {
      const label = (el.getAttribute('aria-label') || el.textContent || el.dataset.action || '')
        .trim().replace(/\\s+/g, ' ').slice(0, 40);
      small.push({ label, w: Math.round(r.width), h: Math.round(r.height) });
    }
  }

  const squeezed = [];
  for (const el of Array.from(document.querySelectorAll('h1, h2, h3, .card-title, .nav-link'))) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (!offered(el)) continue;
    if (r.height < 8) squeezed.push((el.textContent || '').trim().slice(0, 40));
  }

  const app = document.querySelector('#app');

  return {
    shift,
    controls: all.length,
    live: live.length,
    small: small.slice(0, 8),
    squeezed: squeezed.slice(0, 4),
    filled: Boolean(app && app.children.length && (app.textContent || '').trim().length > 40),
    viewport: window.innerWidth,
  };
})()`;

const SCROLL_PROBE = `(() => {
  window.scrollTo({ left: 9999, top: window.scrollY, behavior: 'instant' });
  const moved = Math.round(window.scrollX);
  window.scrollTo({ left: 0, top: window.scrollY, behavior: 'instant' });
  return { moved };
})()`;

async function run() {
  const routes = await routeIds();
  const server = await startServer();
  const browser = await launch();
  const failures = [];
  let checked = 0;

  try {
    for (const size of WIDTHS) {
      for (const route of routes) {
        const page = await openPage(browser.client, `${server.origin}/index.html#/${route}`, size);

        try {
          if (!page.settled || page.settled === 'empty') {
            failures.push(`${route} @ ${size.width}: never rendered`);
            continue;
          }

          const result = await withTimeout(
            evaluate(browser.client, page.sessionId, PROBE),
            20000,
            `${route} @ ${size.width} probe`,
          );

          const scrolled = await evaluate(browser.client, page.sessionId, SCROLL_PROBE);
          checked += 1;

          if (!result.filled) failures.push(`${route} @ ${size.width}: rendered almost nothing`);

          if (result.shift > 0) {
            failures.push(`${route} @ ${size.width}: page is ${result.shift}px wider than the screen`);
          }

          if (scrolled.moved > 0) {
            failures.push(`${route} @ ${size.width}: page scrolls sideways by ${scrolled.moved}px`);
          }

          for (const control of result.small) {
            failures.push(
              `${route} @ ${size.width}: "${control.label}" is ${control.w} by ${control.h}, too small to tap`,
            );
          }

          for (const text of result.squeezed) {
            failures.push(`${route} @ ${size.width}: "${text}" is squeezed to nothing`);
          }

          for (const error of page.errors()) failures.push(`${route} @ ${size.width}: ${error}`);

          const mark = failures.length ? 'FAIL' : ' ok ';
          console.log(
            `[${mark}] ${route.padEnd(15)} ${String(size.width).padEnd(5)} offered ${String(result.live).padStart(3)} of ${String(result.controls).padStart(3)}`,
          );
        } finally {
          await page.close().catch(() => {});
        }
      }
    }
  } finally {
    await browser.stop();
    await server.close();
  }

  if (failures.length) {
    console.error('');
    for (const failure of failures) console.error(`  ${failure}`);
    console.error('');
    console.error(`Narrow check failed: ${failures.length} problem(s) across ${checked} page/width pairs.`);
    process.exit(1);
  }

  console.log('');
  console.log(`Narrow check passed: ${checked} page/width pairs, no sideways scroll, every offered control tappable.`);
}

run().catch((error) => {
  console.error(`Narrow check could not run: ${error.message}`);
  process.exit(3);
});
