// Rebuilds the service worker's cache list from what is actually on disk, and
// stamps the cache name with a fingerprint of that content.
//
// The list used to be typed by hand, and twice in one session a new file shipped
// without being cached, so the offline copy kept serving last week's code. This
// script walks the shipped folders, writes the array between the
// PRECACHE:START / PRECACHE:END markers in sw.js, and sets VERSION to
// pcbs-v<entry count>-<checksum of every entry's path and bytes>.
//
// Run it before a commit; `--check` fails when the list or the version no longer
// matches what is on disk, and the Pages check runs that for you.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SW = path.join(ROOT, 'sw.js');
const START = '// PRECACHE:START';
const END = '// PRECACHE:END';

const STAGED_FOLDERS = ['css', 'js', 'data', 'vendor'];
const STAGED_ROOT = ['index.html', 'favicon.svg', 'manifest.webmanifest', 'robots.txt', 'sitemap.xml'];

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const rel = (file) => file.split(path.sep).join('/');

const files = [];
files.push(...STAGED_ROOT.filter((name) => fs.existsSync(path.join(ROOT, name))));
STAGED_FOLDERS.forEach((folder) => {
  walk(path.join(ROOT, folder)).forEach((full) => {
    const relative = rel(path.relative(ROOT, full));
    // Skip source maps and editor leftovers; cache only what a page requests.
    if (/\.(map|tmp|log)$/.test(relative)) return;
    files.push(relative);
  });
});

const entries = ['./', ...files.map((file) => `./${file}`)];

// One fingerprint over every entry: its path plus its bytes. `./` is the
// document root, which is index.html, so it reuses that file's contents.
const hash = crypto.createHash('sha1');
entries.forEach((entry) => {
  hash.update(entry);
  const target = entry === './' ? path.join(ROOT, 'index.html') : path.join(ROOT, entry.slice(2));
  if (fs.existsSync(target)) hash.update(fs.readFileSync(target));
});
const fingerprint = hash.digest('hex').slice(0, 8);
const version = `pcbs-v${entries.length}-${fingerprint}`;

const block = `const CORE = [\n${entries.map((entry) => `  '${entry}',`).join('\n')}\n];`;
const source = fs.readFileSync(SW, 'utf8');
const startIndex = source.indexOf(START);
const endIndex = source.indexOf(END);
if (startIndex === -1 || endIndex === -1) {
  console.error('sw.js is missing the PRECACHE markers.');
  process.exit(1);
}

const listBlock = source.slice(startIndex + START.length, endIndex).trim();
const versionPattern = /const VERSION = '[^']*';/;
const currentVersion = (source.match(versionPattern) || [''])[0];

const stampedList = `${source.slice(0, startIndex + START.length)}\n${block}\n${source.slice(endIndex)}`;
const stamped = stampedList.replace(versionPattern, `const VERSION = '${version}';`);

if (process.argv.includes('--check')) {
  const problems = [];
  if (listBlock !== block.trim()) {
    problems.push(`cache list is out of date: ${entries.length} entries should be listed`);
  }
  if (currentVersion !== `const VERSION = '${version}';`) {
    problems.push(`cache name should be ${version}`);
  }
  if (problems.length) {
    problems.forEach((problem) => console.error(`sw.js ${problem}. Run \`npm run precache\`.`));
    process.exit(1);
  }
  console.log(`Precache list is current: ${entries.length} entries, ${version}.`);
  process.exit(0);
}

fs.writeFileSync(SW, stamped);
console.log(`Wrote ${entries.length} precache entries, ${version}.`);
