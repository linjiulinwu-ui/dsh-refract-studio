/**
 * Dev-only visual evidence: export the bundled design with the current light
 * shell and capture the editor and prototype at 1440x900.
 *
 * Usage:
 *   DSH_PLAYWRIGHT_REQUIRE=<playwright/package.json> \
 *   DSH_CHROMIUM_PATH=<chrome.exe> node scripts/preview-light.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { renderEditor, renderPrototype } from '../src/build.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const design = JSON.parse(fs.readFileSync(path.join(root, 'assets/design.json'), 'utf8'));
const out = path.join(root, 'study/out/light-preview');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'editor.html'), renderEditor(design));
fs.writeFileSync(path.join(out, 'prototype.html'), renderPrototype(design));

const requireFrom = createRequire(process.env.DSH_PLAYWRIGHT_REQUIRE || path.join(root, 'package.json'));
const { chromium } = requireFrom('playwright');
const launch = process.env.DSH_CHROMIUM_PATH ? { executablePath: process.env.DSH_CHROMIUM_PATH } : {};
const browser = await chromium.launch(launch);
const errors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('file:///' + path.join(out, 'editor.html').replace(/\\/g, '/'), { waitUntil: 'load' });
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(root, 'screenshots/editor.png') });
const facts = await page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const cs = (s) => getComputedStyle(q(s));
  return {
    body: cs('body').backgroundColor,
    top: cs('#top').backgroundColor,
    brand: cs('#top .brand').color,
    button: cs('#top .btn').borderRadius,
    frame: cs('#frame').borderRadius,
    tabs: document.querySelectorAll('.tab').length,
    layers: document.querySelectorAll('.lay').length,
    title: document.title,
  };
});

const proto = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
proto.on('pageerror', (e) => errors.push('prototype:' + e.message));
await proto.goto('file:///' + path.join(out, 'prototype.html').replace(/\\/g, '/'), { waitUntil: 'load' });
await proto.waitForTimeout(500);
await proto.screenshot({ path: path.join(root, 'screenshots/prototype.png') });
const pfacts = await proto.evaluate(() => ({ stage: getComputedStyle(document.querySelector('.stage')).backgroundImage, side: getComputedStyle(document.querySelector('.side')).color }));

console.log(JSON.stringify({ facts, pfacts, errors }, null, 1));
await browser.close();
