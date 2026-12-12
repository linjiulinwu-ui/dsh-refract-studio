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
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeToolDefinitions } from '../src/tools.js';
import { sanitizeDesign } from '../src/sanitize.js';
import { inlineJson, loadAssets } from '../src/build.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const requireFromRoot = createRequire(process.env.DSH_PLAYWRIGHT_REQUIRE || path.join(root, 'package.json'));
const { chromium } = requireFromRoot('playwright');
const launch = () => chromium.launch(process.env.DSH_CHROMIUM_PATH ? { executablePath: process.env.DSH_CHROMIUM_PATH } : {});

const ctx = { get: () => undefined };
const [templates, apply, exportTool] = makeToolDefinitions(ctx);

const list = await templates.execute({});
const bundled = loadAssets().design;
const layers = bundled.pages.reduce((sum,page) => sum + page.layers.length, 0);
assert.deepEqual(list.templates.map(t => t.id), bundled.pages.map(p => p.id));
assert.equal(list.templates.reduce((n, t) => n + t.layers, 0), layers);
assert.ok(list.templates.some(t => t.id === 'mao-P01'));
const fixture = fs.existsSync(path.join(root, 'test/legacy-design.json'))
  ? fs.readFileSync(path.join(root, 'test/legacy-design.json'), 'utf8')
  : JSON.stringify(bundled);

const good = await apply.execute({ instruction: '标题再大一点', design_json: fixture, page: '01-archive' });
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
await page.goto(pathToFileURL(exported.editor).href, { waitUntil: 'load' });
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

const maomaoDir = 'study/out/maomao-export';
fs.rmSync(path.resolve(maomaoDir), { recursive: true, force: true });
const maomaoExport = await exportTool.execute({ output_dir: maomaoDir, include_prototype: true });
const b2 = await launch();
const p2 = await b2.newPage({viewport:{width:1440,height:1000}});
const imgErrors = [];
p2.on('pageerror', (e) => imgErrors.push(e.message));
await p2.goto(pathToFileURL(maomaoExport.editor).href, { waitUntil: 'load' });
await p2.locator('.tab', { hasText: 'P01' }).click();
await p2.waitForTimeout(300);
await p2.waitForFunction(() => {
  const img = document.querySelector('#frame img');
  return !!img && img.complete && img.naturalWidth > 0;
}, { timeout: 3000 });
const maomaoProbe = await p2.evaluate(() => {
  const img = document.querySelector('#frame img');
  const frame = document.querySelector('#frame');
  return {
    pages: window.__editor.state.pages.length,
    images: document.querySelectorAll('#frame img').length,
    width: img ? img.naturalWidth : 0,
    complete: img ? img.complete : false,
    frameW: frame ? frame.getBoundingClientRect().width : 0,
    frameH: frame ? frame.getBoundingClientRect().height : 0,
  };
});
await p2.screenshot({ path: path.resolve(maomaoDir, 'maomao-p01.png') });
await p2.goto(pathToFileURL(maomaoExport.prototype).href, { waitUntil: 'load' });
await p2.waitForTimeout(300);
await p2.evaluate(() => window.__proto.go('mao-P01'));
await p2.waitForTimeout(600);
await p2.waitForFunction(() => {
  const frames = document.querySelectorAll('#frames .frame');
  const last = frames[frames.length - 1];
  const img = last ? last.querySelector('img') : null;
  return !!img && img.complete && img.naturalWidth > 0;
}, { timeout: 3000 });
const protoProbe = await p2.evaluate(() => {
  const frames = document.querySelectorAll('#frames .frame');
  const last = frames[frames.length - 1];
  const img = last ? last.querySelector('img') : null;
  const dev = document.querySelector('#device');
  return {
    cur: window.__proto.cur,
    frames: frames.length,
    imageWidth: img ? img.naturalWidth : 0,
    deviceW: dev ? dev.getBoundingClientRect().width : 0,
    deviceH: dev ? dev.getBoundingClientRect().height : 0,
  };
});
await b2.close();
assert.equal(imgErrors.length, 0);
assert.equal(maomaoProbe.pages, bundled.pages.length);
assert.equal(maomaoProbe.images, 1);
assert.ok(maomaoProbe.width > 300);
assert.equal(maomaoProbe.complete, true);
assert.equal(protoProbe.cur, 'mao-P01');
assert.ok(protoProbe.imageWidth > 300);
assert.equal(Math.round(protoProbe.deviceW), 390);
assert.equal(Math.round(protoProbe.deviceH), 872);

console.log(JSON.stringify({
  tools: 3,
  templates: list.templates.length,
  layers,
  apply: `${good.target.name}: ${good.before.fontSize} -> ${good.after.fontSize}`,
  rejected: miss.reason,
  traversal: 'blocked',
  exported: { editor: exported.editor, prototype: exported.prototype, bytes: fs.statSync(exported.editor).size },
  security: probe,
  maomao: { ...maomaoProbe, shot: path.resolve(maomaoDir, 'maomao-p01.png') },
  prototype: protoProbe,
}, null, 1));
