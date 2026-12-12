/**
 * Build the Client bundle for the right-sidebar tab.
 *
 * The tab uses srcDoc because the rightbar rejects same-origin iframe URLs.
 * Rendering the editor at pack time keeps the bundle self-contained and avoids
 * any Client-side fetch. Run by `prepack`; the result is also committed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAssets, renderEditor } from '../src/build.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const template = fs.readFileSync(path.join(root, 'client.tpl.js'), 'utf8');
const html = renderEditor(loadAssets().design, {host:true})
  .replace('<head>', '<head><base href="/refract-studio/">');
const out = template.replace('__EDITOR_HTML__', () => JSON.stringify(html));

if (out.includes('__EDITOR_HTML__')) throw new Error('client template placeholder was not replaced');
fs.writeFileSync(path.join(root, 'client.js'), out);
console.log('client.js', out.length, 'bytes');
