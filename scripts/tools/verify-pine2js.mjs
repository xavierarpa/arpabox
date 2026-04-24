#!/usr/bin/env node
/**
 * Regenerate / verify scripts/pines/js/*.js from scripts/pines/pine/*.pine
 * using the exact same pipeline as the cockpit backend's POST /api/tools/run
 * (tool=pine2js): `parse(tokenize(src))` + `buildSettings(src)` + `generate()`.
 *
 * Usage:
 *   node scripts/tools/verify-pine2js.mjs            # verify only (exit 1 on drift)
 *   node scripts/tools/verify-pine2js.mjs --write    # write regenerated output to disk
 */
import { readFileSync, readdirSync, statSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, relative, join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '..', '..');
const pineDir = resolve(root, 'scripts/pines/pine');
const jsDir   = resolve(root, 'scripts/pines/js');
const write = process.argv.includes('--write');

// Same imports the backend uses (via @arpabox/tools exports).
const { tokenize, parse: parsePine } = await import(
  pathToFileURL(resolve(root, 'packages/tools/dist/pine-lib/index.js')).href
);
const { generate: generateJS } = await import(
  pathToFileURL(resolve(root, 'packages/tools/dist/pine2js/index.js')).href
);
// Real buildSettings from the compiled backend — mirrors what POST /api/tools/run does.
const { buildSettings } = await import(
  pathToFileURL(resolve(root, 'cockpit/backend/dist/api/pines.js')).href
);

function walkPine(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walkPine(full));
    else if (name.endsWith('.pine')) out.push(full);
  }
  return out;
}

const pineFiles = walkPine(pineDir).sort();
let ok = 0, missing = 0, mismatch = 0, errors = 0, written = 0;

for (const full of pineFiles) {
  const rel = relative(pineDir, full).replace(/\\/g, '/');
  const jsPath = resolve(jsDir, rel.replace(/\.pine$/, '.js'));

  let generated;
  try {
    const src = readFileSync(full, 'utf8');
    const ast = parsePine(tokenize(src));
    const settings = buildSettings(src);
    generated = generateJS(ast, settings);
  } catch (e) {
    errors++;
    console.log(`[ERROR]   ${rel} :: ${e.message}`);
    continue;
  }

  if (write) {
    mkdirSync(dirname(jsPath), { recursive: true });
    writeFileSync(jsPath, generated, 'utf8');
    written++;
    console.log(`[WRITE]   ${rel}`);
    continue;
  }

  if (!existsSync(jsPath)) { missing++; console.log(`[MISSING] ${rel}`); continue; }

  const a = readFileSync(jsPath, 'utf8').replace(/\r\n/g, '\n');
  const b = generated.replace(/\r\n/g, '\n');
  if (a === b) { ok++; continue; }
  mismatch++;
  const linesA = a.split('\n');
  const linesB = b.split('\n');
  let firstDiff = -1;
  for (let i = 0; i < Math.max(linesA.length, linesB.length); i++) {
    if (linesA[i] !== linesB[i]) { firstDiff = i; break; }
  }
  console.log(`[DIFF]    ${rel}  committed=${linesA.length}L regenerated=${linesB.length}L firstDiff=L${firstDiff + 1}`);
}

console.log(`\n=== pine2js ${write ? 'regeneration' : 'verification'} ===`);
if (write) {
  console.log(`Written:  ${written}`);
  console.log(`Errors:   ${errors}`);
  console.log(`Total:    ${pineFiles.length}`);
  process.exit(errors > 0 ? 1 : 0);
} else {
  console.log(`OK:        ${ok}`);
  console.log(`Missing:   ${missing}`);
  console.log(`Mismatch:  ${mismatch}`);
  console.log(`Errors:    ${errors}`);
  console.log(`Total:     ${pineFiles.length}`);
  process.exit((mismatch + errors) > 0 ? 1 : 0);
}
