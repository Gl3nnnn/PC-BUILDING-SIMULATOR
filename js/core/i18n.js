// The shell translator.
//
// Before this file the Filipino switch only changed <html lang>: every page
// still rendered its English copy, because the page modules never imported a
// translation helper. This module carries the shell's own dictionary (top
// navigation, page titles, the header pill, the mode switch, empty states and
// the handful of words shared by every screen) and applies it to the live DOM.
//
// Two rules keep it honest:
//   * a missing key falls back to the English word, never to the key name;
//   * pages that own long prose keep their English text, and the shell says so
//     in the settings page rather than pretending the whole app is translated.

import { t, currentLang } from './settings.js';

export const SHELL_DICT = {
  en: {
    brand: 'PC Build',
    navHome: 'Dashboard',
    navWorkshop: 'Workshop',
    navDatabase: 'Components',
    navCompatibility: 'Compatibility',
    navBenchmark: 'Benchmark',
    navCareer: 'Career',
    navLearn: 'Learning',
    navBuilds: 'My Builds',
    navSettings: 'Settings',
    modeFree: 'Free build',
    modeCareer: 'Career',
    modeLearn: 'Learn',
    pillLabel: 'Your build',
    pillParts: 'parts',
    titleHome: 'PC Building Simulator',
    titleCareer: 'Career Mode',
    titleWorkshop: '3D PC Workshop',
    titleBoot: 'BIOS & Boot System',
    titleBenchmark: 'Benchmark Dashboard',
    titleRepair: 'Repair Bench',
    titleLearn: 'Learning Mode',
    titleBuilder: 'PC Builder',
    titleDatabase: 'Hardware Database',
    titleCompatibility: 'Compatibility Checker',
    titlePerformance: 'Performance Estimator',
    titleVisualizer: '3D Visualizer',
    titleSaved: 'My Builds',
    titleData: 'Settings',
    titleShowcase: 'Build Showcase',
    titleAbout: 'About',
    emptyBuilds: 'No saved builds yet. Press Save in the builder to keep one here.',
    emptyJobs: 'No jobs yet. Finish the ones you have taken first.',
    emptyLessons: 'No lessons passed yet. Open any lesson and answer its assessment.',
    emptyHistory: 'No earlier versions. Saving the same build twice starts a history.',
    errorTitle: 'Something went wrong',
    errorReload: 'Reload the app',
    errorRetry: 'Try again',
    loading: 'Loading…',
    searchPlaceholder: 'Search and commands',
  },
  fil: {
    brand: 'PC Build',
    navHome: 'Dashboard',
    navWorkshop: 'Workshop',
    navDatabase: 'Mga Pyesa',
    navCompatibility: 'Tugmaan',
    navBenchmark: 'Benchmark',
    navCareer: 'Karera',
    navLearn: 'Pagsasanay',
    navBuilds: 'Mga Build Ko',
    navSettings: 'Settings',
    modeFree: 'Malayang build',
    modeCareer: 'Karera',
    modeLearn: 'Mag-aral',
    pillLabel: 'Build mo',
    pillParts: 'piyesa',
    titleHome: 'PC Building Simulator',
    titleCareer: 'Career Mode',
    titleWorkshop: '3D PC Workshop',
    titleBoot: 'BIOS at Pag-boot',
    titleBenchmark: 'Benchmark Dashboard',
    titleRepair: 'Repair Bench',
    titleLearn: 'Learning Mode',
    titleBuilder: 'PC Builder',
    titleDatabase: 'Database ng Pyesa',
    titleCompatibility: 'Tsek ng Tugmaan',
    titlePerformance: 'Tantya ng Bilis',
    titleVisualizer: '3D na Tanawin',
    titleSaved: 'Mga Build Ko',
    titleData: 'Settings',
    titleShowcase: 'Showcase ng Build',
    titleAbout: 'Tungkol',
    emptyBuilds: 'Wala pang naka-save na build. Pindutin ang Save sa builder.',
    emptyJobs: 'Wala pang trabaho. Tapusin muna ang mga kinuha mo.',
    emptyLessons: 'Wala pang napasang lesson. Buksan ang isa at sagutan ang pagsusulit.',
    emptyHistory: 'Wala pang lumang bersyon. Dalawang save ng parehong build ang magsisimula nito.',
    errorTitle: 'May nagkamali',
    errorReload: 'I-reload ang app',
    errorRetry: 'Subukan muli',
    loading: 'Naglo-load…',
    searchPlaceholder: 'Maghanap at utos',
  },
};

/**
 * Shell lookup: the shell dictionary wins, then the game dictionary in
 * settings.js, then the English text the caller passed. Never the key name.
 */
export function tp(key, englishFallback = '') {
  const lang = currentLang();
  const table = SHELL_DICT[lang] || SHELL_DICT.en;
  const shell = table[key] || SHELL_DICT.en[key];
  if (shell) return shell;
  const game = t(key, '');
  if (game && game !== key) return game;
  return englishFallback || '';
}

const NAV_KEYS = {
  home: 'navHome',
  workshop: 'navWorkshop',
  database: 'navDatabase',
  compatibility: 'navCompatibility',
  benchmark: 'navBenchmark',
  career: 'navCareer',
  learn: 'navLearn',
  builds: 'navBuilds',
  settings: 'navSettings',
};

const TITLE_KEYS = {
  home: 'titleHome',
  career: 'titleCareer',
  workshop: 'titleWorkshop',
  boot: 'titleBoot',
  benchmark: 'titleBenchmark',
  repair: 'titleRepair',
  learn: 'titleLearn',
  builder: 'titleBuilder',
  database: 'titleDatabase',
  compatibility: 'titleCompatibility',
  performance: 'titlePerformance',
  visualizer: 'titleVisualizer',
  saved: 'titleSaved',
  builds: 'titleSaved',
  data: 'titleData',
  settings: 'titleData',
  showcase: 'titleShowcase',
  about: 'titleAbout',
};

export function pageTitle(routeName, englishFallback = '') {
  const key = TITLE_KEYS[routeName];
  return key ? tp(key, englishFallback) : englishFallback;
}

function setText(el, text) {
  if (!el || !text) return;
  // Keep a trailing child (the saved-builds counter) intact.
  const first = el.firstChild;
  if (first && first.nodeType === Node.TEXT_NODE) first.nodeValue = text;
  else el.insertBefore(document.createTextNode(text), el.firstChild);
}

/**
 * Rewrite the static chrome in place. Cheap enough to run on every route
 * render, and it never touches the page body: pages own their own copy.
 */
export function applyShell(root = document) {
  const lang = currentLang();
  document.documentElement.lang = lang === 'fil' ? 'fil' : 'en';
  document.documentElement.dataset.lang = lang;

  root.querySelectorAll('[data-nav]').forEach((link) => {
    const key = NAV_KEYS[link.dataset.nav];
    if (key) setText(link, tp(key));
  });

  const brand = root.querySelector('.brand-text strong');
  if (brand) setText(brand, tp('brand', 'PC Build'));

  root.querySelectorAll('[data-mode]').forEach((button) => {
    const map = { free: 'modeFree', career: 'modeCareer', learn: 'modeLearn' };
    const key = map[button.dataset.mode];
    if (!key) return;
    const label = button.querySelector('.mode-chip-label') || button;
    setText(label, tp(key));
    button.title = tp(key);
  });

  const pillLabel = root.querySelector('.header-pill-label');
  if (pillLabel) setText(pillLabel, tp('pillLabel'));

  const commandBtn = root.querySelector('.header-command-btn');
  if (commandBtn) {
    commandBtn.title = tp('searchPlaceholder');
    commandBtn.setAttribute('aria-label', tp('searchPlaceholder'));
  }

  root.querySelectorAll('[data-i18n]').forEach((el) => {
    setText(el, tp(el.dataset.i18n));
  });
}

/** Every shell key in one place, for tests and the settings screen. */
export function translatedKeyCount() {
  return Object.keys(SHELL_DICT.en).length;
}
// ---------------------------------------------------------------------------
// Page copy
//
// The page modules build their own markup with English literals, and there are
// hundreds of them. Rewriting sixteen files to thread a translate call through
// every sentence would be a large, error-prone change for no extra benefit: the
// text is already on screen in one tree when a route finishes rendering, so the
// cheap and complete place to translate is that tree.
//
// applyPageCopy() walks the live DOM and swaps any text node or short attribute
// whose whole value is a known English phrase for the Filipino one. Three rules:
//   * only a whole match is replaced, never a fragment inside a sentence, so
//     numbers, prices and part names are never mangled;
//   * anything already translated by the shell is skipped (no double work);
//   * unknown text is left exactly as it was, so the app never shows a blank.
// ---------------------------------------------------------------------------

export const PAGE_DICT = {
  fil: {
    // Pages and headings
    'PC Builder': 'Tagabuo ng PC',
    'Hardware Database': 'Database ng Pyesa',
    'Compatibility Checker': 'Tsek ng Tugmaan',
    'Performance Estimator': 'Tantya ng Bilis',
    '3D Build Visualizer': '3D na Tanawin ng Build',
    'Build Showcase': 'Showcase ng Build',
    'Learning Mode': 'Mode ng Pagsasanay',
    'Career Mode': 'Mode ng Karera',
    'Benchmark Dashboard': 'Dashboard ng Benchmark',
    'BIOS & Boot System': 'BIOS at Pag-boot',
    'Curated showcase': 'Maingat na showcase',
    'Build gallery': 'Galeriya ng build',
    'Interactive preview': 'Buhay na preview',
    'Step-by-step build': 'Hakbang-hakbang na build',
    '3D PC Workshop': '3D na Workshop',
    'Summary': 'Buod',
    'Overview': 'Pangkalahatan',
    'Filters': 'Mga filter',
    'Preferences': 'Mga setting',
    'Settings': 'Mga setting',
    'History': 'Kasaysayan',
    'Saved versions': 'Mga naka-save na bersyon',
    'Results': 'Mga resulta',
    'Details': 'Mga detalye',
    'Performance': 'Bilis',
    'Compatibility': 'Tugmaan',
    'Warnings & verification': 'Mga babala at tsek',
    'Blocking issues': 'Mga sagabal',
    // Actions
    'Load': 'I-load',
    'Load preset': 'I-load ang preset',
    'Save build': 'I-save ang build',
    'Save changes': 'I-save ang pagbabago',
    'Explore components': 'Tingnan ang mga pyesa',
    'Start your build': 'Simulan ang build mo',
    'Back to builder': 'Balik sa builder',
    '3D view': '3D na tanaw',
    'Guided setup': 'Gabay na setup',
    'How it works': 'Paano ito gumagana',
    'Try again': 'Subukan muli',
    'Reload the app': 'I-reload ang app',
    'Export JSON': 'I-export ang JSON',
    'Print summary': 'I-print ang buod',
    'Share build': 'I-share ang build',
    'Copy link': 'Kopyahin ang link',
    'Clear filters': 'I-clear ang mga filter',
    'Compare': 'Ihambing',
    'Reset': 'I-reset',
    // States and short labels
    'Not selected': 'Wala pang napili',
    'In stock': 'May stock',
    'Low stock': 'Kakaunti ang stock',
    'Out of stock': 'Wala nang stock',
    'Best value': 'Sulit',
    'Sample estimate': 'Tantyang halaga',
    'Live price feed': 'Buhay na presyo',
    'Any size': 'Kahit anong laki',
    'Any brand': 'Kahit anong tatak',
    'Any price': 'Kahit anong presyo',
    'Any form factor': 'Kahit anong sukat',
    'Price: low to high': 'Presyo: mababa sa mataas',
    'Price: high to low': 'Presyo: mataas sa mababa',
    'Name: A to Z': 'Pangalan: A hanggang Z',
    'Name: Z to A': 'Pangalan: Z hanggang A',
    'No components match': 'Walang tugmang pyesa',
    'Try a different search, brand, or availability filter.': 'Subukan ang ibang hanap, tatak, o filter ng stock.',
    'Nothing here yet': 'Wala pa dito',
    'Loading…': 'Naglo-load…',
    'Close': 'Isara',
    'Close dialog': 'Isara ang dialog',
    'Cancel': 'Kanselahin',
    'Confirm': 'Kumpirmahin',
    'Next': 'Susunod',
    'Back': 'Bumalik',
  },
};

// ---------------------------------------------------------------------------
// Page copy, second batch
//
// The first batch covered headings and the actions a build screen needs. This
// batch fills the rest: the labels on every filter row, the states a part can be
// in, the words the career and learning screens use, and the short buttons. It
// is merged into PAGE_DICT.fil rather than pasted into the literal above so the
// two batches stay readable and a later batch is one more merge.
const FIL_MORE = {
  // Navigation and page names
  'Dashboard': 'Dashboard',
  'Workshop': 'Workshop',
  'Career': 'Karera',
  'Learning': 'Pagsasanay',
  'My Builds': 'Mga Build Ko',
  'Benchmarks': 'Mga Benchmark',
  'Repair Bench': 'Gawaan ng Repaso',
  'About': 'Tungkol',
  'About the project': 'Tungkol sa proyekto',
  'Benchmark dashboard': 'Dashboard ng Benchmark',
  'Browse hardware': 'Tingnan ang pyesa',
  'Browse presets': 'Tingnan ang mga preset',
  'Browse by component': 'Tingnan ayon sa piyesa',

  // Actions
  'Save': 'I-save',
  'Save build': 'I-save ang build',
  'Load': 'I-load',
  'Install': 'I-install',
  'Uninstall': 'Tanggalin',
  'Remove': 'Alisin',
  'Delete': 'Burahin',
  'Next': 'Susunod',
  'Back': 'Bumalik',
  'Finish': 'Tapusin',
  'Continue': 'Magpatuloy',
  'Continue building': 'Ituloy ang build',
  'Submit': 'Ipasa',
  'Start': 'Simulan',
  'Stop': 'Itigil',
  'Retry': 'Subukan muli',
  'Undo': 'I-undo',
  'Skip': 'Laktawan',
  'Buy': 'Bilhin',
  'Order parts': 'Umorder ng piyesa',
  'Change parts': 'Palitan ang piyesa',
  'Check compatibility': 'Tsekan ang tugmaan',
  'Check performance': 'Tsekan ang bilis',
  'Check answers': 'Tsekan ang sagot',
  'Export': 'I-export',
  'Export PDF': 'I-export na PDF',
  'Import': 'I-import',
  'Share': 'I-share',
  'Copy': 'Kopyahin',
  'Copy link': 'Kopyahin ang link',
  'Copy share link': 'Kopyahin ang share link',
  'Download': 'I-download',
  'Download image': 'I-download ang larawan',
  'Back up all': 'I-back up lahat',
  'Back up everything': 'I-back up lahat',
  'Clear all': 'I-clear lahat',
  'Clear filters': 'I-clear ang mga filter',
  'Fix conflicts': 'Ayusin ang sagabal',
  'Give up': 'Sumuko',
  'Got it': 'Naintindihan',
  'Discard': 'Itapon',
  'Done': 'Tapos',
  'Exit full': 'Lumabas sa fullscreen',
  'Enter BIOS': 'Pumasok sa BIOS',

  // Filters and labels
  'Brand': 'Tatak',
  'Category': 'Kategorya',
  'Component': 'Piyesa',
  'Components': 'Mga piyesa',
  'Component list': 'Listahan ng piyesa',
  'Budget': 'Budyet',
  'Budget fit': 'Sukat sa budyet',
  'Build budget': 'Budyet ng build',
  'Build name': 'Pangalan ng build',
  'Build presets': 'Mga preset ng build',
  'All brands': 'Lahat ng tatak',
  'Price': 'Presyo',
  'Total': 'Kabuuan',
  'Estimated total': 'Tantyang kabuuan',
  'Est. price': 'Tantyang presyo',
  'Est. peak draw': 'Tantyang kunin ng kuryente',
  'Estimated peak draw': 'Tantyang kunin ng kuryente',
  'Stock': 'Stock',
  'Armour': 'Proteksyon',
  'Level': 'Antas',
  'Stars': 'Mga bituin',
  'Score': 'Puntos',
  'Status': 'Kalagayan',
  'Difficulty': 'Hirap',
  'Deadline': 'Huling araw',
  'Timer': 'Oras',
  'Hints': 'Mga hint',
  'Tips': 'Mga tip',
  'Notes': 'Mga tala',
  'Specs': 'Detalye',
  'Features': 'Mga feature',
  'Dimensions': 'Sukat',
  'Power': 'Kuryente',
  'Noise': 'Ingay',
  'Assembly steps': 'Mga hakbang sa pagkabit',
  'Boot stages': 'Mga yugto ng pag-boot',
  'Boot device priority': 'Prayoridad ng boot device',
  'Beep code': 'Tunog ng beep',
  'Drivers': 'Mga driver',
  'Checks': 'Mga tsek',
  'Checks passed': 'Pumasa ang mga tsek',
  'Bench checks': 'Tsek sa mesa',
  'Diagnostics progress': 'Pag-usad ng diagnostic',
  'Compatibility report': 'Ulat ng tugmaan',
  'Compatibility issues': 'Mga isyu sa tugmaan',
  'Cable management': 'Ayos ng kable',
  'Glass panel': 'Salamin na panel',
  'Glass tint': 'Kulay ng salamin',
  'Air cooling': 'Hangin na paglamig',
  'Estimated gaming performance': 'Tantyang bilis sa laro',
  'Game caps at 60 FPS': 'Hanggang 60 FPS ang laro',
  'Games estimated at 60 FPS or higher': 'Mga larong tantyang 60 FPS pataas',
  'Gaming estimates': 'Tantya sa laro',
  'Game estimates': 'Tantya sa laro',

  // States
  'Compatible': 'Tugma',
  'Not compatible': 'Hindi tugma',
  'Incompatible': 'Hindi tugma',
  'Selected': 'Napili',
  'Not selected': 'Wala pang napili',
  'Passed': 'Pumasa',
  'Failed': 'Bigo',
  'Completed': 'Tapos na',
  'Locked': 'Naka-lock',
  'Available': 'Magagamit',
  'Unavailable': 'Wala',
  'Empty': 'Walang laman',
  'Fixed': 'Naayos na',
  'Waiting': 'Naghihintay',
  'Closed': 'Sarado',
  'Open': 'Bukas',

  // Short buttons and view words
  'Front': 'Harap',
  'Rear': 'Likod',
  'Top': 'Taas',
  'Side': 'Gilid',
  'Glass': 'Salamin',
  'Explode': 'Ihiwalay',
  'Full 3D view': 'Buong 3D na tanaw',
  '3D view': '3D na tanaw',
  'Change': 'Palitan',
  'Clear': 'I-clear',
  'Assemble': 'Buuin',
  'Repair': 'Repasuhin',
  'Test': 'Subukan',
  'Preview': 'Preview',
  'Back home': 'Balik sa home',
  'Back to bench': 'Balik sa mesa',
  'Back to workshop': 'Balik sa workshop',
  'Drop a part here': 'Ihulog ang piyesa dito',
  'Everything in one place': 'Lahat sa isang lugar',
  'Good to know': 'Dapat malaman',
  'Frequently asked questions': 'Mga madalas itanong',
  'Feature tour': 'Paglibot sa mga feature',
  'Design principles': 'Mga prinsipyo sa disenyo',
  'Data & disclaimer': 'Data at paunawa',
  'Automatic validation': 'Awtomatikong tsek',
};

// Second batch merged in. A later batch is one more Object.assign here.
Object.assign(PAGE_DICT.fil, FIL_MORE);

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'OPTION', 'CODE', 'PRE']);
const ATTRS = ['placeholder', 'title', 'aria-label'];

/** Translate one string, or return the original when it is not a known phrase. */
export function pageCopy(text, lang = currentLang()) {
  const table = PAGE_DICT[lang];
  if (!table) return text;
  const trimmed = text.trim();
  const hit = table[trimmed];
  if (!hit) return text;
  // Keep the surrounding whitespace so layout and spacing are untouched.
  return text.replace(trimmed, hit);
}

/**
 * Translate the copy a page has just rendered.
 * Safe to call on any subtree, and safe to call twice.
 */
export function applyPageCopy(root = document, lang = currentLang()) {
  const table = PAGE_DICT[lang];
  if (!table || !root) return 0;
  let changed = 0;

  const walker = (root.ownerDocument || document).createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  let node = walker.nextNode();
  while (node) {
    nodes.push(node);
    node = walker.nextNode();
  }

  for (const textNode of nodes) {
    const parent = textNode.parentElement;
    if (!parent || SKIP_TAGS.has(parent.tagName)) continue;
    const value = textNode.nodeValue;
    if (!value || !value.trim()) continue;
    if (parent.dataset?.i18n) continue; // the shell owns this one
    const next = pageCopy(value, lang);
    if (next !== value) {
      textNode.nodeValue = next;
      changed += 1;
    }
  }

  root.querySelectorAll?.('*').forEach((el) => {
    for (const attr of ATTRS) {
      const value = el.getAttribute?.(attr);
      if (!value) continue;
      const next = pageCopy(value, lang);
      if (next !== value) {
        el.setAttribute(attr, next);
        changed += 1;
      }
    }
  });

  return changed;
}

/** How many phrases each language carries, for tests and the settings screen. */
export function pageCopyKeyCount(lang = 'fil') {
  return Object.keys(PAGE_DICT[lang] || {}).length;
}
