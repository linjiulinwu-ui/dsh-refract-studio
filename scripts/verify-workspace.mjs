// Exercise the same generated documents the right sidebar and prototype serve.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadAssets, renderEditor, renderPrototype } from '../src/build.js';

const require = createRequire(process.env.DSH_PLAYWRIGHT_REQUIRE || import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ executablePath: process.env.DSH_CHROMIUM_PATH || undefined });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(5000);
  const errors = [];
  p.context().on('page', child => child.on('pageerror', e => errors.push(e.message)));
  p.on('pageerror', e => errors.push(e.message));
  const {design} = loadAssets();
  await p.context().route('http://studio.test/**', route => {
    const url = new URL(route.request().url());
    const body = url.pathname === '/editor' ? renderEditor(design, {host:true}) : renderPrototype(design);
    return route.fulfill({ contentType:'text/html; charset=utf-8', body });
  });
  await p.goto('http://studio.test/editor');
  const sizes = [[1366,768],[1090,720],[1080,720],[768,600],[621,720],[440,900],[390,720],[320,480]];
  for (const [width,height] of sizes) {
    await p.setViewportSize({width,height});
    await p.waitForFunction(() => {
      const c = document.querySelector('#canvas').getBoundingClientRect();
      const f = document.querySelector('#frame').getBoundingClientRect();
      return f.width > 0 && f.height > 0 && f.left >= c.left && f.right <= c.right &&
        f.top >= c.top && f.bottom <= c.bottom &&
        Math.abs(f.left + f.right - c.left - c.right) < 1 &&
        Math.abs(f.top + f.bottom - c.top - c.bottom) < 1;
    });
    assert.ok(await p.locator('#top').evaluate(el => el.scrollWidth <= el.clientWidth), 'toolbar '+width);
    if (width <= 1080) {
      await p.click('#more');
      for (const id of ['addRect','addText','addImage','dup','del','impBtn','exp','undo','redo']) {
        assert.ok(await p.locator('#'+id).isVisible(), id+' at '+width);
      }
      await p.keyboard.press('Escape');
      await p.click('#mRight');
      await p.keyboard.press('Escape');
      assert.ok(await p.locator('#right').isHidden());
    }
  }
  await p.click('#more');
  await p.click('#addText');
  await p.setViewportSize({width:1366,height:768});
  const count = () => p.evaluate(() => window.__editor.page().layers.length);
  const added = await count();
  await p.click('#undo');
  const box = await p.locator('#frame').boundingBox();
  await p.mouse.click(box.x + 10,box.y + 10);
  await p.click('#redo');
  assert.equal(await count(),added,'a click must not consume redo');
  await p.click('#fit');
  const x = box.x + 20, y = box.y + 20;
  await p.mouse.click(x,y);
  const beforePan = await p.evaluate(() => JSON.stringify(window.__editor.state));
  await p.keyboard.down('Space');
  await p.mouse.move(x,y);
  await p.mouse.down();
  await p.mouse.move(x+42,y+20);
  await p.mouse.up();
  await p.keyboard.up('Space');
  assert.ok(await p.evaluate(() => JSON.stringify(window.__editor.state)) === beforePan,'pan changed layers');
  assert.ok(Math.abs((await p.locator('#frame').boundingBox()).x - box.x - 42) < 1);
  await p.click('#fit');
  await p.click('#projectBtn');
  await p.click('#projNew');
  await p.fill('#projNameInput','测试项目');
  await p.click('#projSubmit');
  await p.click('#addText');
  await p.fill('#ptext','__MODEL__ / 编辑稿');
  await p.press('#ptext','Tab');
  const popup = p.waitForEvent('popup');
  await p.click('#protoLink');
  const draft = await popup;
  await draft.waitForSelector('#frames .frame');
  assert.ok((await draft.locator('#frames').innerText()).includes('__MODEL__ / 编辑稿'));
  await draft.close();
  await p.click('#layers button:last-child');
  await p.click('#layers button:nth-last-child(2)',{modifiers:['Shift']});
  await p.click('#groupColumn');
  assert.equal(await p.inputValue('#stackDirection'),'column');
  assert.equal(await p.locator('#frame .layer .layer').count(),2);
  await p.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('quota','QuotaExceededError'); }; });
  await p.click('#addRect');
  assert.equal(await p.innerText('#sSaved'),'未保存');
  await p.click('#projectBtn');
  assert.ok(await p.locator('#projects').isHidden());
  assert.deepEqual(errors,[]);
  console.log('PASS: 8 viewports, compact actions, history, pan, draft preview, grouping, storage failure');
} finally {
  await browser.close();
}
