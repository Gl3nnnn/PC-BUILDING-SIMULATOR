/**
 * Loads every route in a real Chrome and reports what the browser actually saw.
 *
 * This is deliberately NOT a *.test.mjs file: it needs Chrome installed and a
 * local server, so it stays out of `npm run check` and is run on demand with
 * `npm run check:screens`.
 *
 * For each route it answers four things the node tests cannot:
 *   - did the page load every file without a failed request,
 *   - did anything throw or log an error,
 *   - did the route render real content instead of an empty shell,
 *   - did the route silently fall back to Home.
 */

import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer as createNetServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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
async function routeIds() {
  const source = await readFile(path.join(ROOT, 'js/app.js'), 'utf8');
  const ids = [];
  const pattern = /^\s{2}([a-z-]+): \{ title:/gm;

  for (const match of source.matchAll(pattern)) ids.push(match[1]);

  return ids;
}

function startServer() {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    const relative = decodeURIComponent(url.pathname) === '/' ? 'index.html' : decodeURIComponent(url.pathname).slice(1);
    const file = path.join(ROOT, relative);

    if (!file.startsWith(ROOT)) {
      response.writeHead(403).end('forbidden');
      return;
    }

    try {
      const body = await readFile(file);
      response.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
      response.end(body);
    } catch {
      response.writeHead(404).end('not found');
    }
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ origin: `http://127.0.0.1:${port}`, close: () => new Promise((done) => server.close(done)) });
    });
  });
}

function findChrome() {
  return CHROME_CANDIDATES.find((candidate) => existsSync(candidate)) || null;
}

/** A port nothing is listening on, so two runs never collide. */
function freePort() {
  return new Promise((resolve) => {
    const probe = createNetServer();
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/** Minimal client for Chrome's debugging protocol over the built-in WebSocket. */
function connect(url) {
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
 * Wait until the route has painted, then look again after a grace period.
 *
 * The first version probed once, which could catch a page mid-render, and the
 * second waited for the text to stop changing, which a page with a live clock
 * never does. This waits for real content, gives the page a moment, and then
 * requires that the content is still there.
 */
const SETTLE = `new Promise((resolve) => {
  const started = Date.now();
  const filled = () => {
    const app = document.querySelector('#app');
    return Boolean(app && app.children.length && app.textContent.trim().length > 40);
  };

  const waitForContent = () => {
    if (filled()) {
      // Grace: let anything the page loads asynchronously finish, then insist
      // that the route still shows something once it has.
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
    cacheVersion: (document.querySelector('#footer-year') && document.querySelector('#footer-year').textContent || '').trim(),
  };
})()`;

async function loadRoute(client, origin, route) {
  const { targetId } = await client.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });

  client.events.length = 0;
  await client.send('Runtime.enable', {}, sessionId);
  await client.send('Log.enable', {}, sessionId);
  await client.send('Page.enable', {}, sessionId);
  // The service worker would keep serving the previous build between runs.
  await client.send('Network.enable', {}, sessionId);
  await client.send('Network.setBlockedURLs', { urls: ['*sw.js'] }, sessionId);

  const loaded = new Promise((resolve) => {
    const timer = setInterval(() => {
      if (client.events.some((event) => event.method === 'Page.loadEventFired' && event.sessionId === sessionId)) {
        clearInterval(timer);
        resolve();
      }
    }, 40);
    setTimeout(() => { clearInterval(timer); resolve(); }, 12000);
  });

  await client.send('Page.navigate', { url: `${origin}/index.html#/${route}` }, sessionId);
  await loaded;
  const settled = await client.send('Runtime.evaluate', { expression: SETTLE, awaitPromise: true }, sessionId);

  const probe = await client.send('Runtime.evaluate', { expression: PROBE, returnByValue: true }, sessionId);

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

  await client.send('Target.closeTarget', { targetId });

  return { probe: probe.result.value || {}, errors, settled: String((settled.result && settled.result.value) || '') };
}

async function main() {
  const chrome = findChrome();
  if (!chrome) {
    console.error('No Chrome or Edge found, so the screen test cannot run.');
    process.exit(2);
  }

  const routes = await routeIds();
  if (!routes.length) {
    console.error('No routes found in js/app.js, so the screen test cannot run.');
    process.exit(2);
  }

  const server = await startServer();
  const profile = await mkdtemp(path.join(tmpdir(), 'pcbs-screens-'));
  const debugPort = await freePort();
  const browser = spawn(chrome, [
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
  ], { stdio: 'ignore' });

  const failures = [];
  let client = null;

  try {
    // Chrome answers on its debug port a moment after it starts.
    let wsUrl = null;
    for (let attempt = 0; attempt < 200 && !wsUrl; attempt += 1) {
      try {
        const response = await fetch(`http://127.0.0.1:${debugPort}/json/version`, { signal: AbortSignal.timeout(1000) });
        if (response.ok) wsUrl = (await response.json()).webSocketDebuggerUrl || null;
      } catch {
        // Not listening yet.
      }
      if (!wsUrl) await new Promise((done) => setTimeout(done, 100));
    }

    if (!wsUrl) throw new Error('Chrome did not open its debugging port');

    // The browser socket address carries a per-run id, so it has to come from
    // Chrome itself rather than being built from the port.
    client = connect(wsUrl);
    await client.ready;

    const homeHead = {};
    for (const route of routes) {
      const { probe, errors, settled } = await loadRoute(client, server.origin, route);
      if (route === 'home') homeHead.text = probe.head;

      const notes = [];
      if (settled !== 'filled') notes.push(`never rendered content (${settled || 'unknown'})`);
      if (!probe.length || probe.length < 60) notes.push(`rendered almost nothing (${probe.length} chars)`);
      if (!probe.title) notes.push('no page title');
      if (errors.length) notes.push(...errors.map((line) => line.slice(0, 160)));
      if (route !== 'home' && homeHead.text && probe.head && probe.head === homeHead.text) {
        notes.push(`fell back to the home page (shows "${probe.head}")`);
      }

      const mark = notes.length ? 'FAIL' : ' ok ';
      console.log(`[${mark}] ${route.padEnd(14)} ${probe.length.toString().padStart(5)} chars  ${probe.head || '(no heading)'}`);
      for (const note of notes) console.log(`         - ${note}`);
      if (notes.length) failures.push({ route, notes });
    }
  } finally {
    if (client) client.close();
    browser.kill();
    await server.close();
    await rm(profile, { recursive: true, force: true }).catch(() => {});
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
