/**
 * Build self-contained studio pages from the bundled templates.
 *
 * The editor template expects five placeholders (`__BASELINE__`, `__MODEL__`,
 * `__CSS__`, `__SANITIZE__`, `__TUNE_CORE__`); the prototype expects three.
 * `__BASELINE__` carries the imported maomao UI token layer; embedded JSON
 * escapes `<` so a design containing `</script>` cannot break out of the
 * generated script block.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ASSETS = new URL('../assets/', import.meta.url);
const SRC = new URL('./', import.meta.url);

const read = (rel) => fs.readFileSync(fileURLToPath(new URL(rel, ASSETS)), 'utf8');
const readSrc = (rel) => fs.readFileSync(fileURLToPath(new URL(rel, SRC)), 'utf8');

let cache = null;

export function loadAssets() {
  if (!cache) {
    cache = {
      editorTpl: read('editor.tpl.html'),
      prototypeTpl: read('prototype.tpl.html'),
      baseline: read('maomao-ui-baseline.css'),
      css: read('refract.css'),
      design: JSON.parse(read('design.json')),
      sanitize: readSrc('sanitize.js').replace(/export /g, ''),
      core: readSrc('core.js').replace(/export /g, ''),
    };
  }
  return cache;
}

/** JSON for an inline <script>: escape `<`, U+2028 and U+2029. */
export function inlineJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function withShared(tpl, design, css, baseline) {
  return tpl
    .split('__BASELINE__').join(baseline)
    .split('__MODEL__').join(inlineJson(design))
    .split('__CSS__').join(css);
}

export function renderEditor(design) {
  const assets = loadAssets();
  return withShared(assets.editorTpl, design, assets.css, assets.baseline)
    .split('__SANITIZE__').join(assets.sanitize)
    .split('__TUNE_CORE__').join(assets.core);
}

export function renderPrototype(design) {
  const assets = loadAssets();
  return withShared(assets.prototypeTpl, design, assets.css, assets.baseline);
}
