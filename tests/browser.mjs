/**
 * Shared machinery for driving the real app in a real browser.
 *
 * Both the route screen test and the interaction flow test need the same four
 * things: a static server over the project, a headless Chrome, a client for the
 * debugging protocol, and a way to wait until a page has finished painting.
 * Keeping one copy means a fix to the waiting logic cannot drift between them.
 *
 * Nothing here needs installing: the client uses Node's own WebSocket and fetch.
 */

import { createServer } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { spawn } from 'node:child_process';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const VIEWPORT = { width: 1440, height: 900 };

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

/** Route ids straight from the router, so a new page is covered automatically. */
export async function routeIds() {
  const source = await readFile(path.join(ROOT, 'js/app.js'), 'utf8');
  const ids = [];
  const pattern = /^\s{2}([a-z-]+): \{ title:/gm;

  for (const match of source.matchAll(pattern)) ids.push(match[1]);

  return ids;
}

export function startServer() {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    const relative =
      decodeURIComponent(url.pathname) === '/'
        ? 'index.html'
        : decodeURIComponent(url.pathname).slice(1);
    const file = path.join(ROOT, relative);

    if (!file.startsWith(ROOT)) {
      response.writeHead(403).end('forbidden');
      return;
    }

    try {
      const body = await readFile(file);
      response.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      });
      response.end(body);
    } catch {
      response.writeHead(404).end('not found');
    }
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        origin: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

export function findChrome() {
  return CHROME_CANDIDATES.find((candidate) => existsSync(candidate)) || null;
}

/** A port nothing is listening on, so two runs never collide. */
export function freePort() {
  return new Promise((resolve) => {
    const probe = createNetServer();
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/** Minimal client for Chrome's debugging protocol over the built-in WebSocket. */
export function connect(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  const events = [];
  let nextId = 1;

  const ready = new Promise((resolve, reject) => {
    socket.addEventListener('open', () => resolve());
    socket.addEventListener('error', (event) => {
      reject(new Error(`could not reach the browser (${(event && event.message) || 'socket error'})`));
    });
  });

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);

    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
      return;
    }

    events.push(message);
  });

  function send(method, params = {}, sessionId) {
    const id = nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;

    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify(payload));
    });
  }

  return { ready, send, events, close: () => socket.close() };
}

/**
 * Wait until the page has painted, then look again after a grace period.
 *
 * A single probe can catch a page mid-render, and waiting for the text to stop
 * changing never finishes on a page with a live clock. This waits for real
 * content, gives the page a moment, then requires the content is still there.
 */
export const SETTLE = `new Promise((resolve) => {
  const started = Date.now();
  const filled = () => {
    const app = document.querySelector('#app');
    return Boolean(app && app.children.length && app.textContent.trim().length > 40);
  };

  const waitForContent = () => {
    if (filled()) {
      setTimeout(() => resolve(filled() ? 'filled' : 'blanked'), 900);
      return;
    }

    if (Date.now() - started > 15000) {
      resolve('empty');
      return;
    }

    setTimeout(waitForContent, 80);
  };

  waitForContent();
})`;

/** Start a headless browser and hand back a connected client plus a stop function. */
export async function launch() {
  const chrome = findChrome();
  if (!chrome) throw new Error('No Chrome or Edge found, so the browser test cannot run.');

  const profile = await mkdtemp(path.join(tmpdir(), 'pcbs-browser-'));
  const debugPort = await freePort();
  const process = spawn(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--enable-unsafe-swiftshader',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--mute-audio',
      `--remote-debugging-port=${debugPort}`,
      // Newer Chrome refuses a WebSocket that did not come from an allowed origin.
      '--remote-allow-origins=*',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  let wsUrl = null;
  for (let attempt = 0; attempt < 200 && !wsUrl; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${debugPort}/json/version`, {
        signal: AbortSignal.timeout(1000),
      });
      if (response.ok) wsUrl = (await response.json()).webSocketDebuggerUrl || null;
    } catch {
      // Not listening yet.
    }
    if (!wsUrl) await new Promise((done) => setTimeout(done, 100));
  }

  if (!wsUrl) {
    process.kill();
    throw new Error('Chrome did not open its debugging port');
  }

  // The browser socket address carries a per-run id, so it comes from Chrome.
  const client = connect(wsUrl);
  await client.ready;

  return {
    client,
    async stop() {
      client.close();
      process.kill();
      await rm(profile, { recursive: true, force: true }).catch(() => {});
    },
  };
}

/**
 * Open a URL in its own tab, wait for it to settle, and collect its errors.
 * The session is kept open so a caller can click and type in the page.
 */
export async function openPage(client, url) {
  const { targetId } = await client.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });

  client.events.length = 0;
  await client.send('Runtime.enable', {}, sessionId);
  await client.send('Log.enable', {}, sessionId);
  await client.send('Page.enable', {}, sessionId);
  // The service worker would keep serving the previous build between runs.
  await client.send('Network.enable', {}, sessionId);
  await client.send('Network.setBlockedURLs', { urls: ['*sw.js'] }, sessionId);
  // Headless Chrome starts with a small window. A real mouse click can only
  // land on what is inside the viewport, so give every page a desktop size.
  await client.send(
    'Emulation.setDeviceMetricsOverride',
    { width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: 1, mobile: false },
    sessionId,
  );

  const loaded = new Promise((resolve) => {
    const timer = setInterval(() => {
      if (
        client.events.some(
          (event) => event.method === 'Page.loadEventFired' && event.sessionId === sessionId,
        )
      ) {
        clearInterval(timer);
        resolve();
      }
    }, 40);
    setTimeout(() => {
      clearInterval(timer);
      resolve();
    }, 12000);
  });

  await client.send('Page.navigate', { url }, sessionId);
  await loaded;
  const settled = await client.send(
    'Runtime.evaluate',
    { expression: SETTLE, awaitPromise: true },
    sessionId,
  );

  return {
    sessionId,
    targetId,
    settled: String((settled.result && settled.result.value) || ''),
    errors: () => collectErrors(client, sessionId),
    close: () => client.send('Target.closeTarget', { targetId }),
  };
}

/** Every JavaScript error, console error and failed request seen in a session. */
export function collectErrors(client, sessionId) {
  const errors = [];

  for (const event of client.events) {
    if (event.sessionId !== sessionId) continue;

    if (event.method === 'Runtime.exceptionThrown') {
      const detail = event.params.exceptionDetails || {};
      errors.push(`throw: ${(detail.exception && detail.exception.description) || detail.text}`);
    }

    if (event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error') {
      errors.push(`console: ${event.params.args.map((arg) => arg.value || arg.description || '').join(' ')}`);
    }

    if (event.method === 'Log.entryAdded' && event.params.entry.level === 'error') {
      errors.push(`log: ${event.params.entry.text}`);
    }

    if (event.method === 'Network.loadingFailed' && event.params.errorText !== 'net::ERR_ABORTED') {
      errors.push(`request failed: ${event.params.errorText}`);
    }
  }

  return errors;
}

/** Run an expression in the page and return its value. */
export async function evaluate(client, sessionId, expression, { awaitPromise = false } = {}) {
  const result = await client.send(
    'Runtime.evaluate',
    { expression, returnByValue: true, awaitPromise },
    sessionId,
  );

  if (result.exceptionDetails) {
    throw new Error(
      `page expression failed: ${
        (result.exceptionDetails.exception && result.exceptionDetails.exception.description) ||
        result.exceptionDetails.text
      }`,
    );
  }

  return result.result ? result.result.value : undefined;
}

/**
 * Click the first element matching a selector the way a person would, through a
 * real mouse event at its centre, and report what was there.
 */
export async function click(client, sessionId, selector) {
  // The app asks for smooth scrolling, so a scroll started here keeps running.
  // Measuring during that glide gives a position the button has already left,
  // and a press and release on different elements produces no click at all.
  // Scroll instantly, wait for the glide to finish, then measure.
  await evaluate(
    client,
    sessionId,
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (el) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      return true;
    })()`,
  );

  let box = null;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    await new Promise((done) => setTimeout(done, 120));

    box = await evaluate(
      client,
      sessionId,
      `new Promise((resolve) => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) { resolve(null); return; }

        requestAnimationFrame(() => requestAnimationFrame(() => {
          const r = el.getBoundingClientRect();
          const x = r.left + r.width / 2;
          const y = r.top + r.height / 2;
          const top = document.elementFromPoint(x, y);
          resolve({
            x, y,
            w: r.width,
            h: r.height,
            inside: x >= 0 && y >= 0 && x <= window.innerWidth && y <= window.innerHeight,
            hits: Boolean(top && (el === top || el.contains(top))),
          });
        }));
      })`,
      { awaitPromise: true },
    );

    if (!box) throw new Error(`nothing matched ${selector}`);
    if (box.inside && box.hits) break;

    // Still gliding: bring it back to the middle and measure again.
    await evaluate(
      client,
      sessionId,
      `(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (el) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
        return true;
      })()`,
    );
  }

  if (!box.inside) {
    throw new Error(
      `${selector} sits outside the ${VIEWPORT.width}x${VIEWPORT.height} viewport at (${Math.round(box.x)}, ${Math.round(box.y)}), so a click could not reach it`,
    );
  }
  if (!box.hits) {
    throw new Error(`${selector} is covered by another element, so a click would miss it`);
  }

  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    const params = { type, x: box.x, y: box.y, button: 'left', clickCount: 1 };

    if (type === 'mouseMoved') params.button = 'none';
    if (type === 'mouseReleased') params.button = 'left';

    await client.send('Input.dispatchMouseEvent', params, sessionId);
  }

  // Let the page react and repaint before the next assertion is read.
  await new Promise((done) => setTimeout(done, 220));

  return box;
}

/** Click, then report whether a selector now exists. */
export async function clickAndCheck(client, sessionId, selector) {
  await click(client, sessionId, selector);
  return evaluate(client, sessionId, `Boolean(document.querySelector(${JSON.stringify(selector)}))`);
}

export { ROOT };
