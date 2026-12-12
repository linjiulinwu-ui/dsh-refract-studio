/**
 * Build self-contained studio pages from the bundled templates.
 *
 * Both outputs embed the design and share the layout renderer.
 * The prototype embeds Jiandu’s catalog only for designs that contain it.
 * `__BASELINE__` carries the imported maomao UI token layer; embedded JSON
 * escapes `<` so a design containing `</script>` cannot break out of the
 * generated script block.
 */
import fs from 'node:fs';
import { resolveLayout } from './layout.js';
import { NO_EXPLANATORY_COPY } from './design-rules.js';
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
      jiandu: fs.existsSync(new URL('jiandu.json', ASSETS)) ? JSON.parse(read('jiandu.json')) : null,
      hasApp: fs.existsSync(new URL('app.html', ASSETS)),
      workspaceCss: read('workspace.css'),
      workspaceView: readSrc('editor-view.js'),
      gestures: readSrc('editor-gestures.js'),
      sanitize: readSrc('layout.js').replace(/export /g, '') + '\n'
        + readSrc('sanitize.js').replace(/^import .*;\r?\n/m, '').replace(/export /g, ''),
      layoutDom: readSrc('layout-dom.js').replace(/export /g, ''),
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

// One substitution pass. User text may itself contain placeholder names.
function compose(tpl, assets, design, extra) {
  const parts = {BASELINE:assets.baseline, CSS:assets.css, MODEL:inlineJson(design),
    LAYOUT_DOM:assets.layoutDom, SANITIZE:assets.sanitize, ...extra};
  return tpl.replace(/__([A-Z][A-Z_]+)__/g, (token,key) => Object.hasOwn(parts,key) ? parts[key] : token);
}

export function renderEditor(design, { host = false } = {}) {
  const assets = loadAssets();
  return compose(assets.editorTpl, assets, design, {
    WORKSPACE_CSS: assets.workspaceCss, WORKSPACE_VIEW: assets.workspaceView,
    EDITOR_GESTURES: assets.gestures, HAS_APP: String(host && assets.hasApp),
    TUNE_CORE: assets.core, JIANDU:inlineJson(assets.jiandu),
    NO_EXPLANATORY_COPY,
  });
}

export function renderPrototype(design) {
  const assets = loadAssets();
  const resolved = structuredClone(design);
  for (const page of resolved.pages) resolveLayout(page);
  const useCatalog = assets.jiandu && resolved.pages.some(page => page.id === 'jd-catalog');
  const catalog = useCatalog ? {
    ...JSON.parse(read('jiandu-catalog.json')),
    previews: JSON.parse(read('jiandu-previews.json')),
    covers: 'data:image/webp;base64,' + fs.readFileSync(new URL('jiandu-covers.webp', ASSETS)).toString('base64'),
  } : null;
  return compose(assets.prototypeTpl, assets, resolved, {
    JIANDU_CATALOG_CSS: useCatalog ? read('jiandu-catalog.css') : '',
    JIANDU_CATALOG_SCRIPT: useCatalog ? read('jiandu-catalog.js') :
      'const createJianduCatalog = () => ({ mount() {}, back() { return false; } });',
    JIANDU_CATALOG_DATA: inlineJson(catalog),
  });
}
