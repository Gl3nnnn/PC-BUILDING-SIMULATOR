import { PRESETS, PRESETS_BY_ID } from './data/presets.js';
import { getHardware } from './data/hardware.js';
import { store, on, initLibrary } from './core/store.js';
import { loadPrices } from './core/prices.js';
import { buildFromFile, buildTotal, decodeBuild, getIds, sanitizeBuild, selectedCount } from './core/build.js';
import { evaluateBuild } from './core/compat.js';
import { escapeHtml, peso } from './core/format.js';
import { copyText, exportBuildJSON, printBuildSummary, shareUrl } from './core/export.js';
import { icon } from './ui/icons.js';
import { compare } from './ui/compare.js';
import { closeModal, confirmDialog, openModal } from './ui/modal.js';
import { toast } from './ui/toast.js';
import { componentDetailsHTML, syncCompareButtons, syncProductButtons } from './ui/product.js';
import { buildRowsHTML, buildStatsHTML, statusBadge } from './ui/summary.js';
import { openCommandPalette, openShortcutsDialog } from './ui/command.js';
import { openBuildWizard } from './ui/wizard.js';
import { presetCard, presetDetailsHTML } from './ui/preset.js';
import { render as renderHome } from './pages/home.js';
import { render as renderBuilder } from './pages/builder.js';
import { render as renderDatabase } from './pages/database.js';
import { render as renderCompatibility } from './pages/compatibility.js';
import { render as renderPerformance } from './pages/performance.js';
import { render as renderVisualizer } from './pages/visualizer.js';
import { render as renderSaved } from './pages/saved.js';
import { render as renderData } from './pages/data.js';
import { render as renderShowcase } from './pages/showcase.js';
import { render as renderAbout } from './pages/about.js';
import { render as renderCareer } from './pages/career.js';
import { render as renderWorkshop } from './pages/workshop.js';
import { render as renderBoot } from './pages/boot.js';
import { render as renderBenchmark } from './pages/benchmark.js';
import { render as renderRepair } from './pages/repair.js';
import { render as renderLearn } from './pages/learn.js';
import { getActiveModeId, setActiveMode, canonicalRoute } from './core/mode.js';
import { hydrateModeSwitch } from './ui/modebar.js';
import { initialiseLanguage, onSettings } from './core/settings.js';
import { applyShell, applyPageCopy, pageTitle, tp } from './core/i18n.js';
import { reportError } from './core/report.js';
import { setStorageFailureHandler } from './core/local-store.js';
import { onCurrencyChange } from './core/currency.js';
import { sfx, unlockAudio } from './core/audio.js';
import { record } from './core/achievements.js';

const PAGES = {
  home: { title: 'PC Building Simulator', render: renderHome },
  career: { title: 'Career Mode', render: renderCareer },
  workshop: { title: '3D PC Workshop', render: renderWorkshop },
  boot: { title: 'BIOS & Boot System', render: renderBoot },
  benchmark: { title: 'Benchmark Dashboard', render: renderBenchmark },
  repair: { title: 'Repair Bench', render: renderRepair },
  learn: { title: 'Learning Mode', render: renderLearn },
  builder: { title: 'PC Builder', render: renderBuilder },
  database: { title: 'Hardware Database', render: renderDatabase },
  compatibility: { title: 'Compatibility Checker', render: renderCompatibility },
  performance: { title: 'Performance Estimator', render: renderPerformance },
  visualizer: { title: '3D Visualizer', render: renderVisualizer },
  saved: { title: 'My Builds', render: renderSaved },
  builds: { title: 'My Builds', render: renderSaved },
  data: { title: 'Settings', render: renderData },
  settings: { title: 'Settings', render: renderData },
  showcase: { title: 'Build Showcase', render: renderShowcase },
  about: { title: 'About', render: renderAbout },
};

const ROOT = document.querySelector('#app');
const HEADER = document.querySelector('.site-header');
const NAV = document.querySelector('#site-nav');
const NAV_TOGGLE = document.querySelector('[data-action="toggle-menu"]');

let currentCleanup = null;
let menuOpen = false;
let pendingSharedBuild = null;

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const name = path.split('/').filter(Boolean)[0] || 'home';
  return { name, params: new URLSearchParams(query) };
}

function updateHeader() {
  const count = selectedCount(store.getCurrent());
  const total = buildTotal(store.getCurrent());
  const countEl = document.querySelector('#header-build-count');
  const totalEl = document.querySelector('#header-build-total');
  const pill = document.querySelector('#header-build-pill');
  const partWord = tp('pillParts', 'parts');
  if (countEl) countEl.textContent = `${count} ${partWord}`;
  if (totalEl) totalEl.textContent = peso(total);
  if (pill) pill.classList.toggle('is-empty', count === 0);
  const savedCount = document.querySelector('#nav-saved-count');
  if (savedCount) {
    const saved = store.getSaved().length;
    savedCount.textContent = String(saved);
    savedCount.hidden = saved === 0;
  }
}

function updateNav(name) {
  document.querySelectorAll('[data-nav]').forEach((link) => {
    const active = link.dataset.nav === name;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

function setMenu(open) {
  menuOpen = Boolean(open);
  HEADER?.classList.toggle('is-menu-open', menuOpen);
  NAV?.classList.toggle('is-open', menuOpen);
  if (NAV_TOGGLE) NAV_TOGGLE.setAttribute('aria-expanded', String(menuOpen));
  document.body.classList.toggle('has-nav-open', menuOpen);
}

function setDocumentTitle(name) {
  const page = PAGES[name];
  const title = page ? pageTitle(name, page.title) : 'PC Build Studio';
  document.title = `${title} — PC Build Studio`;
}

function errorMarkup(error, routeName = '') {
  const message = error?.message || 'This page could not be rendered.';
  // A page that throws once is often fine on the second try (a price file that
  // was still loading, a model built before its textures). So the error screen
  // offers a retry of that same page, not only a reload of the whole app.
  return `
    <div class="route-error">
      <span class="route-error-icon">${icon('alert', 30)}</span>
      <h1>${escapeHtml(tp('errorTitle', 'Something went wrong'))}</h1>
      <p>${escapeHtml(message)}</p>
      <div class="route-error-actions">
        ${routeName ? `<button class="btn btn--primary" type="button" data-action="retry-route" data-route="${escapeHtml(routeName)}">${icon('refresh', 15)}<span>${escapeHtml(tp('errorRetry', 'Try again'))}</span></button>` : ''}
        <a class="btn btn--ghost" href="#/home">${icon('home', 15)}<span>Back home</span></a>
        <button class="btn btn--ghost" type="button" data-action="reload-app">${icon('refresh', 15)}<span>${escapeHtml(tp('errorReload', 'Reload the app'))}</span></button>
      </div>
    </div>
  `;
}

function notFoundMarkup(attempted) {
  const shown = escapeHtml(String(attempted || '').slice(0, 60));
  return `
    <div class="route-error route-error--missing">
      <span class="route-error-icon">${icon('search', 30)}</span>
      <h1>${escapeHtml(tp('notFoundTitle', 'Page not found'))}</h1>
      <p>${escapeHtml(tp('notFoundBody', 'There is no page at this address.'))}${shown ? ` <code>#/${shown}</code>` : ''}</p>
      <div class="route-error-actions">
        <a class="btn btn--primary" href="#/home">${icon('home', 15)}<span>${escapeHtml(tp('notFoundHome', 'Back home'))}</span></a>
        <a class="btn btn--ghost" href="#/builder">${icon('search', 15)}<span>${escapeHtml(tp('notFoundBrowse', 'Browse the parts catalogue'))}</span></a>
      </div>
    </div>
  `;
}

function renderRoute() {
  const parsed = parseHash();
  if (parsed.name === 'share') {
    handleShareRoute(parsed.params);
    return;
  }
  // A mistyped or retired address used to fall through to Home while the
  // address bar kept the typo, so the player could not tell the page was
  // missing. It now says so, and offers the way back.
  const known = Boolean(PAGES[parsed.name]);
  const routeName = known ? parsed.name : 'home';
  const page = PAGES[routeName];

  document.body.dataset.route = routeName;

  if (currentCleanup) {
    try {
      currentCleanup();
    } catch (error) {
      console.error(error);
    }
    currentCleanup = null;
  }

  closeModal();
  setMenu(false);
  ROOT.innerHTML = '';

  if (!known) {
    currentCleanup = null;
    reportError('route', new Error(`Unknown address #/${parsed.name}`), `The address #/${parsed.name} does not match any page.`, { silent: true });
    ROOT.innerHTML = notFoundMarkup(parsed.name);
  } else {
    try {
      const cleanup = page.render(ROOT, { params: parsed.params, route: routeName });
      currentCleanup = typeof cleanup === 'function' ? cleanup : null;
    } catch (error) {
      console.error(error);
      reportError('route', error, `The ${page.title} page could not be opened.`, { silent: true });
      ROOT.innerHTML = errorMarkup(error, routeName);
    }
  }

  // A save that never happened used to be invisible. The storage layer calls
  // this hook once per problem per session, so the player learns that the
  // browser refused to keep their build while the console keeps the details.
  setStorageFailureHandler(({ key, error }) => {
    reportError('storage', error, `Your browser would not save ${key}. Turn off private mode or free some space, then save again.`);
  });

  updateHeader();
  // No menu link is highlighted for a missing page: claiming Home is current
  // would tell the player they are somewhere they are not.
  // An alias route (an old link such as #/data or #/builds) shows the same page
  // as its target, so the shell highlights that target instead of leaving the
  // whole menu unlit.
  const pageName = known ? canonicalRoute(routeName) : '';
  updateNav(pageName);
  hydrateModeSwitch(HEADER, pageName || 'home');
  applyShell(document);
  // Shell first, then the page's own copy: the page walk skips anything the
  // shell already translated, so order here is what prevents double work.
  applyPageCopy(document);
  if (known) setDocumentTitle(pageName);
  else document.title = 'Page not found \u2014 PC Build Studio';
  window.scrollTo(0, 0);
}

function handleShareRoute(params) {
  const encoded = params.get('d');
  history.replaceState(null, '', '#/home');
  renderRoute();
  if (!encoded) {
    toast('This share link does not contain any build data.', 'error');
    return;
  }
  try {
    const build = decodeBuild(encoded);
    openSharedModal(build);
  } catch (error) {
    toast(error?.message || 'This shared build could not be opened.', 'error');
  }
}

function goBuilder() {
  if (parseHash().name !== 'builder') location.hash = '#/builder';
}

function notifyComponentResult(result) {
  if (!result || !result.item) return;
  if (result.action === 'added') {
    toast(`${result.item.name} added to your build.`, 'success', { duration: 2200 });
  } else if (result.action === 'remove' || result.action === 'removed') {
    toast(`${result.item.name} removed.`, 'info', { duration: 2000 });
  } else if (result.action === 'replaced') {
    const previous = result.previous?.name ? `${result.previous.name} replaced with ` : 'Component replaced with ';
    toast(`${previous}${result.item.name}.`, 'success', { duration: 2600 });
  } else if (result.action === 'limit') {
    toast('You can add up to 12 items in this category.', 'warn');
  }
}

function openDetails(id) {
  const item = getHardware(id);
  if (!item) return;
  const selected = getIds(store.getCurrent(), item.category).includes(id);
  const overlay = openModal({
    title: item.name,
    size: 'lg',
    className: 'modal--detail',
    body: componentDetailsHTML(item, { selected }),
  });
  overlay.querySelector('.detail-art')?.setAttribute('aria-hidden', 'true');
}

function openPresetsDialog() {
  openModal({
    title: 'Build presets',
    eyebrow: 'Curated starting points',
    subtitle: 'Every preset is checked for compatibility. Load one, then swap any component you like.',
    size: 'xl',
    body: `<div class="preset-grid preset-grid--modal">${PRESETS.map((preset) => presetCard(preset, { actionLabel: 'Load' })).join('')}</div>`,
    footer: `<button class="btn btn--ghost" type="button" data-modal-close>Close</button>`,
  });
}

function openPresetDetails(id) {
  const preset = PRESETS_BY_ID[id];
  if (!preset) return;
  openModal({
    title: preset.name,
    eyebrow: 'Preset preview',
    size: 'lg',
    body: presetDetailsHTML(preset),
  });
}

async function loadPresetById(id) {
  const preset = PRESETS_BY_ID[id];
  if (!preset) return;
  if (selectedCount(store.getCurrent()) > 0) {
    const confirmed = await confirmDialog({
      title: `Load “${preset.name}”?`,
      message: 'This replaces every component in your current build. Your budget setting is kept.',
      confirmLabel: 'Load preset',
    });
    if (!confirmed) return;
  }
  store.loadPreset(id);
  closeModal();
  toast(`${preset.name} loaded. Customise any part from the builder.`, 'success');
  goBuilder();
}

function openSaveDialog() {
  const build = store.getCurrent();
  if (selectedCount(build) === 0) {
    toast('Add at least one component before saving.', 'warn');
    return;
  }
  const existing = build.sourceId ? store.getSavedById(build.sourceId) : null;
  const count = selectedCount(build);
  const total = buildTotal(build);
  const overlay = openModal({
    title: existing ? 'Save build changes' : 'Save this build',
    eyebrow: existing ? 'Editing a saved build' : 'Local to this browser',
    size: 'sm',
    body: `
      <form id="save-build-form" class="stack-form">
        <label class="field-label" for="save-build-name">Build name</label>
        <input class="text-input" id="save-build-name" name="name" maxlength="60" value="${escapeHtml(build.name)}" autofocus autocomplete="off">
        <div class="form-summary">
          <span>${icon('cpu', 14)} ${count} component${count === 1 ? '' : 's'}</span>
          <span>${icon('money', 14)} ${peso(total)}</span>
        </div>
        <p class="form-hint">${icon('lock', 13)} Saved to your local build library in this browser. Back it up any time from Data &amp; Storage.</p>
      </form>
    `,
    footer: `
      <button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>
      ${existing ? `<button class="btn btn--ghost" type="button" data-save-copy>Save as copy</button>` : ''}
      <button class="btn btn--primary" type="submit" form="save-build-form">${icon('save', 15)}<span>${existing ? 'Save changes' : 'Save build'}</span></button>
    `,
  });

  const form = overlay.querySelector('#save-build-form');
  // Select the existing name so typing replaces it instead of appending to it.
  const nameInput = overlay.querySelector('#save-build-name');
  if (nameInput) {
    nameInput.focus();
    nameInput.select();
  }
  const commit = (asCopy) => {
    const name = overlay.querySelector('#save-build-name')?.value || '';
    if (!name.trim()) {
      toast('Give your build a name before saving.', 'warn');
      overlay.querySelector('#save-build-name')?.focus();
      return;
    }
    try {
      const result = store.saveSnapshot(name, {
        updateId: !asCopy && existing ? existing.id : null,
      });
      closeModal();
      toast(result.action === 'updated' ? 'Saved build updated.' : 'Build saved.', 'success');
    } catch (error) {
      toast(error?.message || 'This build could not be saved.', 'error');
    }
  };
  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    commit(false);
  });
  overlay.querySelector('[data-save-copy]')?.addEventListener('click', () => commit(true));
}

function openRenameSaved(id) {
  const entry = store.getSavedById(id);
  if (!entry) return;
  const overlay = openModal({
    title: 'Rename saved build',
    eyebrow: 'Saved build',
    size: 'sm',
    body: `
      <form id="rename-saved-form" class="stack-form">
        <label class="field-label" for="rename-saved-input">Build name</label>
        <input class="text-input" id="rename-saved-input" maxlength="60" value="${escapeHtml(entry.name)}" autofocus autocomplete="off">
        <p class="form-hint">${icon('info', 13)} Only the saved copy is renamed. Your current build is unaffected unless it is the same entry.</p>
      </form>
    `,
    footer: `
      <button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>
      <button class="btn btn--primary" type="submit" form="rename-saved-form">${icon('edit', 15)}<span>Rename</span></button>
    `,
  });
  overlay.querySelector('#rename-saved-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = overlay.querySelector('#rename-saved-input')?.value || '';
    if (!value.trim()) {
      toast('The build name cannot be empty.', 'warn');
      return;
    }
    store.updateSaved(id, { name: value });
    closeModal();
    toast('Saved build renamed.', 'success');
  });
}

function openShareDialog(build) {
  if (selectedCount(build) === 0) {
    toast('Add components before sharing a build.', 'warn');
    return;
  }
  const url = shareUrl(build);
  const count = selectedCount(build);
  const total = buildTotal(build);
  const overlay = openModal({
    title: 'Share this build',
    eyebrow: 'Encoded link',
    subtitle: 'The build is compressed into the link itself. No account or server is involved.',
    size: 'md',
    body: `
      <div class="share-dialog">
        <p class="share-copy">Anyone with this link can preview and load the configuration. It contains component IDs, the build name, and the optional budget — no personal data.</p>
        <div class="share-field">
          <input id="share-link" class="text-input" readonly value="${escapeHtml(url)}" aria-label="Shareable build link">
          <button class="btn btn--primary btn--sm" type="button" data-action="copy-share">${icon('copy', 15)}<span>Copy</span></button>
        </div>
        <div class="share-meta">
          <span>${icon('cpu', 14)} ${count} part${count === 1 ? '' : 's'}</span>
          <span>${icon('money', 14)} ${peso(total)}</span>
          <span>${icon('lock', 14)} No server</span>
        </div>
        <p class="detail-note">${icon('info', 13)} Links are permanent only while this site is hosted at the same address. Very large builds create long URLs.</p>
      </div>
    `,
    footer: `<button class="btn btn--ghost" type="button" data-modal-close>Done</button>`,
  });
  const input = overlay.querySelector('#share-link');
  input?.addEventListener('focus', () => input.select());
  setTimeout(() => input?.select(), 120);
}

function openSharedModal(build) {
  pendingSharedBuild = build;
  const result = evaluateBuild(build);
  const total = buildTotal(build);
  const count = selectedCount(build);
  openModal({
    title: `Shared build: ${build.name}`,
    eyebrow: 'Import preview',
    subtitle: 'Review this encoded configuration before loading it into your builder.',
    size: 'lg',
    body: `
      <div class="shared-preview">
        <div class="shared-preview-head">
          ${statusBadge(result)}
          <span class="shared-preview-total">${peso(total)}</span>
        </div>
        ${buildStatsHTML(result)}
        <div class="build-list">${buildRowsHTML(build, { interactive: false })}</div>
        <p class="detail-note">${icon('alert', 13)} Loading this build replaces your current components. Budget information is included only if the sender set one.</p>
      </div>
    `,
    footer: `
      <button class="btn btn--ghost" type="button" data-modal-close>Discard</button>
      <button class="btn btn--primary" type="button" data-action="import-shared">${icon('download', 15)}<span>Load ${count} part${count === 1 ? '' : 's'}</span></button>
    `,
    onClose: () => {
      pendingSharedBuild = null;
    },
  });
}

function importJSONFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.hidden = true;
  document.body.appendChild(input);
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) {
      input.remove();
      return;
    }
    try {
      const text = await file.text();
      const imported = buildFromFile(text);
      if (selectedCount(store.getCurrent()) > 0) {
        const confirmed = await confirmDialog({
          title: 'Import this build?',
          message: 'Importing replaces every component in your current build.',
          confirmLabel: 'Import build',
        });
        if (!confirmed) return;
      }
      store.replaceBuild(imported, { reason: 'import', name: imported.name });
      toast('Build imported from JSON.', 'success');
      goBuilder();
    } catch (error) {
      toast(error?.message || 'That file could not be imported.', 'error');
    } finally {
      input.remove();
    }
  });
  input.click();
}

async function exportSavedToPDF(id) {
  const entry = store.getSavedById(id);
  if (!entry) return;
  printBuildSummary(sanitizeBuild(entry, entry.name));
}

const actionHandlers = {
  'toggle-menu'() {
    setMenu(!menuOpen);
  },
  'reload-app'() {
    location.reload();
  },
  'retry-route'(button) {
    // Re-run the same page without touching the URL, so a transient failure
    // (a slow price file, a model that was not ready) clears itself.
    const route = button?.dataset?.route || parseHash().name;
    if (route && PAGES[route]) {
      history.replaceState(null, '', `#/${route}`);
      renderRoute();
    } else {
      location.reload();
    }
  },
  'open-command'() {
    openCommandPalette();
  },
  'open-wizard'() {
    openBuildWizard();
  },
  'open-shortcuts'() {
    openShortcutsDialog();
  },
  'open-presets'() {
    openPresetsDialog();
  },
  'preset-details'(button) {
    openPresetDetails(button.dataset.id);
  },
  'load-preset'(button) {
    loadPresetById(button.dataset.id);
  },
  'save-build'() {
    openSaveDialog();
  },
  'share-build'(button) {
    if (selectedCount(store.getCurrent()) > 0) record('shares');
    openShareDialog(store.getCurrent());
  },
  'copy-share'() {
    const input = document.querySelector('#share-link');
    if (!input) return;
    copyText(input.value).then((success) => {
      if (success) toast('Share link copied to clipboard.', 'success');
      else {
        input.focus();
        input.select();
        toast('Copy the selected link manually.', 'info');
      }
    });
  },
  'import-shared'() {
    if (!pendingSharedBuild) return;
    const build = pendingSharedBuild;
    store.replaceBuild(build, { reason: 'shared', name: build.name });
    pendingSharedBuild = null;
    closeModal();
    toast('Shared build loaded into the builder.', 'success');
    goBuilder();
  },
  'export-pdf'() {
    if (selectedCount(store.getCurrent()) === 0) {
      toast('Add components before exporting a PDF summary.', 'warn');
      return;
    }
    record('exportsReport');
    printBuildSummary(store.getCurrent());
  },
  'reset-build'() {
    confirmDialog({
      title: 'Reset your build?',
      message: 'This removes every selected component and clears the build name. Saved builds are not affected.',
      confirmLabel: 'Reset build',
      danger: true,
    }).then((confirmed) => {
      if (!confirmed) return;
      store.clearBuild();
      toast('Build reset. Start fresh whenever you are ready.', 'info');
    });
  },
  'add-component'(button) {
    const result = store.addComponent(button.dataset.category, button.dataset.id);
    if (result.action === 'added' || result.action === 'replaced') record('swaps');
    notifyComponentResult(result);
    syncProductButtons(document, store.getCurrent());
  },
  'remove-component'(button) {
    const item = getHardware(button.dataset.id);
    const removed = store.removeComponent(button.dataset.category, button.dataset.id);
    if (removed && item) toast(`${item.name} removed.`, 'info', { duration: 2000 });
    syncProductButtons(document, store.getCurrent());
  },
  details(button) {
    openDetails(button.dataset.id);
  },
  'toggle-compare'(button) {
    compare.toggle(button.dataset.id);
  },
  'import-json'() {
    importJSONFile();
  },
  'load-saved'(button) {
    const entry = store.getSavedById(button.dataset.id);
    if (!entry) return;
    if (store.loadSavedBuild(button.dataset.id)) {
      record('loads');
      toast(`${entry.name} loaded into the builder.`, 'success');
      goBuilder();
    }
  },
  'rename-saved'(button) {
    openRenameSaved(button.dataset.id);
  },
  'delete-saved'(button) {
    const entry = store.getSavedById(button.dataset.id);
    if (!entry) return;
    confirmDialog({
      title: `Delete “${entry.name}”?`,
      message: 'This permanently removes the saved build from this browser. Your current build is not changed.',
      confirmLabel: 'Delete build',
      danger: true,
    }).then((confirmed) => {
      if (!confirmed) return;
      store.deleteSaved(button.dataset.id);
      toast('Saved build deleted.', 'info');
    });
  },
  'duplicate-saved'(button) {
    const copy = store.duplicateSaved(button.dataset.id);
    if (copy) {
      record('duplicates');
      toast(`Created “${copy.name}”.`, 'success');
    }
  },
  'share-saved'(button) {
    const entry = store.getSavedById(button.dataset.id);
    if (!entry) return;
    record('shares');
    openShareDialog(sanitizeBuild(entry, entry.name));
  },
  'open-data'() {
    location.hash = '#/data';
  },
  'pdf-saved'(button) {
    record('exportsReport');
    exportSavedToPDF(button.dataset.id);
  },
  'export-saved'(button) {
    const entry = store.getSavedById(button.dataset.id);
    if (!entry) return;
    record('exportsJson');
    exportBuildJSON(sanitizeBuild(entry, entry.name));
    toast('Build exported as JSON.', 'success');
  },
  'set-mode'(button) {
    const mode = button.dataset.mode;
    if (!mode) return;
    setActiveMode(mode);
    hydrateModeSwitch(HEADER, routeName);
    const destination = { free: '#/builder', career: '#/career', learn: '#/learn' }[mode];
    if (destination && location.hash !== destination) location.hash = destination;
  },
  'clear-saved'() {
    confirmDialog({
      title: 'Clear all saved builds?',
      message: 'Every saved build in this browser will be permanently deleted. This cannot be undone.',
      confirmLabel: 'Delete all builds',
      danger: true,
    }).then((confirmed) => {
      if (!confirmed) return;
      store.clearSaved();
      toast('All saved builds cleared.', 'info');
    });
  },
};

document.addEventListener('click', (event) => {
  const actionEl = event.target.closest('[data-action]');
  if (!actionEl) {
    if (menuOpen && !event.target.closest('.site-header')) setMenu(false);
    return;
  }
  const handler = actionHandlers[actionEl.dataset.action];
  if (!handler) return;
  if (actionEl.disabled || actionEl.getAttribute('aria-disabled') === 'true') return;
  handler(actionEl, event);
});

document.addEventListener('click', (event) => {
  if (!event.target.closest('.site-header')) setMenu(false);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menuOpen) setMenu(false);
});

let goPrefixAt = 0;
const isTypingTarget = () => {
  const element = document.activeElement;
  return Boolean(element && (
    element.isContentEditable
    || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName)
  ));
};

document.addEventListener('keydown', (event) => {
  if (event.isComposing) return;
  const modifier = event.ctrlKey || event.metaKey;
  if (modifier && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openCommandPalette();
    return;
  }
  if (modifier && event.key.toLowerCase() === 's' && !document.body.classList.contains('has-modal')) {
    event.preventDefault();
    actionHandlers['save-build']();
    return;
  }
  if (isTypingTarget() || document.body.classList.contains('has-modal')) return;
  if (event.key === '?') {
    event.preventDefault();
    openShortcutsDialog();
    return;
  }
  if (event.key.toLowerCase() === 'g') {
    goPrefixAt = Date.now();
    return;
  }
  if (goPrefixAt && Date.now() - goPrefixAt < 1200) {
    const destinations = {
      h: '#/home',
      b: '#/builder',
      w: '#/workshop',
      m: '#/benchmark',
      l: '#/learn',
      d: '#/database',
      v: '#/visualizer',
      p: '#/performance',
      c: '#/compatibility',
      s: '#/saved',
      g: '#/data',
    };
    const destination = destinations[event.key.toLowerCase()];
    goPrefixAt = 0;
    if (destination) {
      event.preventDefault();
      location.hash = destination;
    }
  }
});

document.addEventListener('compare:changed', (event) => {
  syncCompareButtons(document, event.detail?.ids || []);
});

window.addEventListener('hashchange', renderRoute);

on('build', updateHeader);
on('saved', updateHeader);

if (!location.hash || location.hash === '#') {
  history.replaceState(null, '', '#/home');
}

const yearEl = document.querySelector('#footer-year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

await loadPrices();
await initLibrary();
compare.init();
initialiseLanguage();
renderRoute();

// Sound: unlock the audio context on the first real interaction, then play a
// quiet tick for plain buttons. Buttons that make a specific noise (boot, coin,
// error) call their own sound and are left alone here.
const SILENT_ACTIONS = new Set(['wb-power', 'wb-collect', 'wb-rate', 'continue-job', 'daily-start', 'order-parts']);
document.addEventListener('pointerdown', () => unlockAudio(), { once: true });
document.addEventListener('click', (event) => {
  const button = event.target.closest('button, a.btn, [data-diagnose], [data-take]');
  if (!button || button.disabled) return;
  if (button.dataset.action && SILENT_ACTIONS.has(button.dataset.action)) return;
  sfx.click();
});

// A currency or language change only affects display copy, so the cheapest
// correct response is to repaint the current route.
onCurrencyChange(() => {
  updateHeader();
});

// A language change rewrites the copy that is already on screen, so the last
// rendered route has to be built again from its English source. Re-rendering
// the same route is cheap (no navigation, no scroll reset beyond the top).
let lastLang = initialiseLanguage();
onSettings(() => {
  updateHeader();
  const lang = initialiseLanguage();
  if (lang !== lastLang) {
    lastLang = lang;
    renderRoute();
  }
});

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((error) => {
      console.warn('Offline cache registration failed.', error);
    });
  });
}
