/**
 * Run the 250-case resolver corpus against the bundled five-page design.
 * Each case asserts target layer, property, sign, and magnitude band. The
 * corpus is an authored regression fixture, not a general NLU benchmark.
 *
 * Usage: node scripts/verify-cases.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tune, TUNE_SPEC } from '../src/core.js';
import { sanitizeDesign } from '../src/sanitize.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const corpus = JSON.parse(fs.readFileSync(path.join(root, 'test', 'cases-250.json'), 'utf8'));
const design = sanitizeDesign(JSON.parse(fs.readFileSync(path.join(root, 'assets', 'design.json'), 'utf8')));

const failures = [];
for (const item of corpus.cases) {
  const page = design.pages.find((p) => p.id === (item.page || '01-archive'));
  if (!page) { failures.push({ id: item.id, why: 'page-missing' }); continue; }
  const r = tune(item.utter, page, TUNE_SPEC);
  if (!r.ok) { failures.push({ id: item.id, why: r.reason, utter: item.utter }); continue; }
  if (r.layerId !== item.target) { failures.push({ id: item.id, why: 'target', want: item.target, got: r.layerId }); continue; }
  if (r.prop !== item.prop) { failures.push({ id: item.id, why: 'prop', want: item.prop, got: r.prop }); continue; }
  const bucket = TUNE_SPEC.magnitudes[item.bucket];
  const band = r.prop === 'fontSize' ? bucket.rangeFont : bucket.rangeGeom;
  const magnitude = Math.abs(r.delta);
  if (Math.sign(r.delta) !== item.sign) { failures.push({ id: item.id, why: 'sign', want: item.sign, got: r.delta }); continue; }
  if (magnitude < band[0] || magnitude > band[1]) {
    failures.push({ id: item.id, why: 'band', want: band, got: r.delta, utter: item.utter });
  }
}

const report = {
  total: corpus.cases.length,
  pass: corpus.cases.length - failures.length,
  failures,
};
console.log(JSON.stringify(report, null, 1));
process.exit(failures.length ? 2 : 0);
