/**
 * Dev-only verification: exercises the three tools without installing the
 * plugin, then opens the exported editor in Chromium to check that a hostile
 * design cannot inject markup or script into the page.
 *
 * Usage: node scripts/verify-tools.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { makeToolDefinitions } from '../src/tools.js';
import { sanitizeDesign } from '../src/sanitize.js';
import { inlineJson } from '../src/build.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const requireFromRoot = createRequire(process.env.DSH_PLAYWRIGHT_REQUIRE || path.join(root, 'package.json'));
const { chromium } = requireFromRoot('playwright');
const launch = () => chromium.launch(process.env.DSH_CHROMIUM_PATH ? { executablePath: process.env.DSH_CHROMIUM_PATH } : {});

const ctx = { get: () => undefined };
const [templates, apply, exportTool] = makeToolDefinitions(ctx);

const list = await templates.execute({});
assert.equal(list.templates.length, 5);
assert.equal(list.templates.reduce((n, t) => n + t.layers, 0), 107);

const good = await apply.execute({ instruction: '标题再大一点' });
assert.equal(good.ok, true);
assert.equal(good.target.id, 'title');
assert.equal(good.before.fontSize, 44);
assert.equal(good.after.fontSize, 46);

const miss = await apply.execute({ instruction: '把背景音乐调大' });
assert.equal(miss.ok, false);

await assert.rejects(() => exportTool.execute({ output_dir: '../escape' }), /不能包含 \.\./);

const outDir = 'study/out/plugin-export';
fs.rmSync(path.resolve(outDir), { recursive: true, force: true });

const evil = {
  format: 'refract/design@1',
  pages: [{
    id: '01-archive',
    name: '</script><script>window.__pwned=1</script>',
    level: 1,
    frame: { w: 390, h: 760, bg: 'url(http://127.0.0.1:9/x)' },
    layers: [{
      id: 'title', name: '主标题', type: 'text', x: 24, y: 100, w: 250, h: 60,
      style: { fontSize: '46px', background: 'url(http://127.0.0.1:9/x)', color: 'red;position:fixed' },
      text: '</script><script>window.__pwned=2</script>',
    }],
  }],
};
assert.equal(inlineJson(evil).includes('</script>'), false);
assert.equal(sanitizeDesign(evil).pages[0].layers[0].style.background, undefined);

const exported = await exportTool.execute({ output_dir: outDir, design_json: JSON.stringify(evil), include_prototype: true });
for (const key of ['editor', 'prototype', 'design']) assert.ok(fs.existsSync(exported[key]), key);
assert.equal(fs.readFileSync(exported.editor, 'utf8').includes('__SANITIZE__'), false);

const browser = await launch();
const page = await browser.newPage();
const errors = [];
const requests = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('request', (r) => { if (!r.url().startsWith('file:')) requests.push(r.url()); });
await page.goto('file:///' + exported.editor.replace(/\\/g, '/'), { waitUntil: 'load' });
await page.waitForTimeout(400);
const probe = await page.evaluate(() => ({
  pwned: window.__pwned ?? null,
  imgs: document.querySelectorAll('#frame img, #frame svg').length,
  scripts: document.querySelectorAll('script').length,
  pages: window.__editor.state.pages.length,
  text: window.__editor.state.pages[0].layers[0].text,
}));
await browser.close();

assert.equal(probe.pwned, null);
assert.equal(errors.length, 0);
assert.equal(requests.length, 0);
assert.equal(probe.imgs, 0);
assert.equal(probe.pages, 1);
assert.match(probe.text, /<\/script>/);

console.log(JSON.stringify({
  tools: 3,
  templates: list.templates.length,
  layers: 107,
  apply: `${good.target.name}: ${good.before.fontSize} -> ${good.after.fontSize}`,
  rejected: miss.reason,
  traversal: 'blocked',
  exported: { editor: exported.editor, prototype: exported.prototype, bytes: fs.statSync(exported.editor).size },
  security: probe,
}, null, 1));
