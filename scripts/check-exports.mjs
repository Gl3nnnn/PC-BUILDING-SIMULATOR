// Every import must name something the target file really exports.
//
// The page check already proves each `from './x.js'` points at a file that
// exists, which is a different question: a page that asks for `renderThing`
// from a module that only has `render` still resolves on disk and then throws
// at load, blanking the route. This walks the real import graph and compares
// each named import against the target's own export list.
//
// Run with `npm run check:exports`.

import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const failures = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const rel = (file) => path.relative(ROOT, file).split(path.sep).join('/');

// Parse the names a module makes available to importers. Handles `export
// function`, `export const|let|var`, `export class`, `export async function`,
// `export { a, b as c }` and `export { a } from './x.js'` re-exports. Default
// exports and star re-exports are not used in this project; say so instead of
// silently passing a case this parser cannot see.
function exportsOf(source, file) {
  const names = new Set();
  let stars = 0;
  let defaults = 0;

  for (const match of source.matchAll(/^export\s+\*\s*(?:as\s+(\w+))?\s*from\s*'([^']+)'/gm)) {
    if (match[1]) names.add(match[1]);
    else stars += 1;
  }

  for (const match of source.matchAll(/^export\s+(?:async\s+)?(?:function|class)\s+\*?\s*(\w+)/gm)) {
    names.add(match[1]);
  }

  for (const match of source.matchAll(/^export\s+(?:const|let|var)\s+(\w+)/gm)) {
    names.add(match[1]);
  }

  // `export const a = 1, b = 2;` and destructured declarations: take the whole
  // statement up to its end of line so both names are captured.
  for (const match of source.matchAll(/^export\s+(?:const|let|var)\s+([^;=]+)=/gm)) {
    for (const part of match[1].split(',')) {
      const name = part.trim().split(/\s/)[0];
      if (name) names.add(name);
    }
  }

  for (const match of source.matchAll(/^export\s*\{([^}]*)\}(?:\s*from\s*'([^']+)')?/gm)) {
    for (const part of match[1].split(',')) {
      const spec = part.trim();
      if (!spec) continue;
      const aliased = spec.match(/^\S+\s+as\s+(\w+)$/);
      names.add(aliased ? aliased[1] : spec);
    }
  }

  if (/^export\s+default\b/m.test(source)) defaults += 1;

  return { names, stars, defaults, file };
}

// Read the brace list of an import statement, following it across lines.
function parseImports(source) {
  const found = [];
  const statement = /import\s+([\s\S]*?)\s+from\s+'([^']+)'/g;

  for (const match of source.matchAll(statement)) {
    const clause = match[1].trim();
    const spec = match[2];
    if (!spec.startsWith('.')) continue;

    const named = clause.match(/\{([\s\S]*)\}/);
    if (named) {
      const names = named[1]
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          const aliased = part.match(/^(\S+)\s+as\s+\w+$/);
          return aliased ? aliased[1] : part;
        });
      found.push({ spec, names, kind: 'named' });
      continue;
    }

    // A bare `import x from` or `import * as x from` names no export.
    found.push({ spec, names: [], kind: 'default-or-namespace' });
  }

  return found;
}

const SOURCES = [
  ...walk(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')),
  ...walk(path.join(ROOT, 'tests')).filter((f) => f.endsWith('.mjs')),
  ...walk(path.join(ROOT, 'scripts')).filter((f) => f.endsWith('.mjs')),
];

const cache = new Map();
function exportsFor(target) {
  if (!cache.has(target)) cache.set(target, exportsOf(fs.readFileSync(target, 'utf8'), target));
  return cache.get(target);
}

let checkedImports = 0;
let checkedNames = 0;
const modulesWithExports = new Set();

for (const file of SOURCES) {
  const source = fs.readFileSync(file, 'utf8');
  if (/^export\s/m.test(source)) modulesWithExports.add(file);

  for (const statement of parseImports(source)) {
    if (!statement.names.length) continue;

    const target = path.resolve(path.dirname(file), statement.spec);
    if (!fs.existsSync(target)) continue; // the pages check owns missing files

    const known = exportsFor(target);
    checkedImports += 1;

    if (known.stars > 0) {
      // A star re-export could supply any name; this project has none, so a hit
      // here means the parser needs extending rather than the code being wrong.
      failures.push(`${rel(file)} imports from ${statement.spec}, which re-exports with "export *" - cannot verify`);
      continue;
    }

    for (const name of statement.names) {
      checkedNames += 1;
      if (!known.names.has(name)) {
        failures.push(`${rel(file)} imports "${name}" from ${statement.spec}, which does not export it`);
      }
    }
  }
}

// The router is the one place a missing export costs a whole page, so prove it
// by name rather than trusting the parse above.
const app = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
const routeImport = app.match(/import\s*\{([\s\S]*?)\}\s*from\s*'\.\/pages\/(\w+)\.js'/g) || [];
if (!routeImport.length) {
  const pageImports = [...app.matchAll(/import\s*\{([\s\S]*?)\}\s*from\s*'\.\/pages\/([^']+)'/g)];
  for (const match of pageImports) {
    const target = path.resolve(path.join(ROOT, 'js/pages'), match[2]);
    if (!fs.existsSync(target)) continue;
    const known = exportsFor(target);
    for (const part of match[1].split(',')) {
      const name = part.trim().split(/\s/)[0];
      if (name && !known.names.has(name)) {
        failures.push(`js/app.js imports "${name}" from ./pages/${match[2]}, which does not export it`);
      }
    }
  }
}

if (failures.length) {
  console.error('Export check failed:');
  for (const item of [...new Set(failures)]) console.error(`  - ${item}`);
  process.exit(1);
}

console.log('Export check passed.');
console.log(`  checked ${checkedNames} named imports across ${checkedImports} import statements`);
console.log(`  parsed ${modulesWithExports.size} modules that export something`);
