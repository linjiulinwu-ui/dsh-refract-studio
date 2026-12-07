/**
 * Import the twelve maomao UI screens as image-backed Refract pages.
 *
 * Run: node scripts/import-maomao.mjs
 * Images: assets/maomao/P01.jpg … L08.jpg (780×1744, generated from the
 * 916×2048 shell previews; frame is 390×872).
 *
 * Geometry below is in the shell's 393×878.67 coordinate space and is
 * scaled by 390/393 when written. Hotspots are transparent rect layers with
 * `action` targets so the prototype keeps the original navigation.
 */
import fs from 'node:fs';

const DESIGN = new URL('../assets/design.json', import.meta.url);
const IMAGES = new URL('../assets/maomao/', import.meta.url);
const SCALE = 390 / 393;

const PAGES = [
  ['P01', '猫窝', 1],
  ['P02', '猫相册', 1],
  ['P03', '猫档案', 1],
  ['P04', 'AI', 1],
  ['L01', '猫窝互动', 2],
  ['L02', '选择素材', 2],
  ['L03', '素材原件', 2],
  ['L04', '采集与建模', 2],
  ['L05', '编辑档案', 2],
  ['L06', '对话历史', 2],
  ['L07', '应用设置', 2],
  ['L08', 'AI 设置', 2],
];

const ROUTES = [
  ['P01', 'L01', '七七的房间', [18, 691, 357, 77]],
  ['P02', 'L02', '添加素材', [332, 40, 44, 44]],
  ['P02', 'L03', '示例原件 · 七七在窗边走动', [18, 554, 115, 94]],
  ['P03', 'L05', '编辑档案', [18, 280, 357, 144]],
  ['P03', 'L04', '采集进度', [18, 438, 357, 256]],
  ['P03', 'L04', '补拍素材', [18, 711, 357, 52]],
  ['P03', 'L07', '应用设置', [332, 40, 44, 44]],
  ['P04', 'L08', 'AI 设置', [17, 40, 44, 44]],
  ['P04', 'L06', '对话历史', [332, 40, 44, 44]],
  ['P04', 'L01', '查看已执行动作', [32, 309, 329, 44]],
  ['P04', 'L03', '查看原视频', [32, 371, 329, 44]],
  ['P04', 'L02', '添加附件', [20, 739, 44, 44]],
  ['L01', 'L03', '查看参考原件', [30, 721, 333, 44]],
  ['L01', 'P01', '回到猫窝', [18, 798, 357, 52]],
  ['L03', 'P02', '返回来源', [18, 798, 357, 48]],
  ['L04', 'L02', '从相册选择', [18, 726, 357, 48]],
  ['L05', 'P03', '保存资料', [18, 798, 357, 52]],
  ['L06', 'P04', '打开示例历史会话', [18, 207, 357, 71]],
  ['L08', 'P04', '保存设置', [18, 798, 357, 52]],
];

const DOCK = [
  ['P01', '猫窝', [30, 805, 68, 44]],
  ['P02', '猫相册', [119, 805, 68, 44]],
  ['P03', '猫档案', [208, 805, 68, 44]],
  ['P04', 'AI', [286, 805, 76, 44]],
];

const r = (n) => Math.round(n * SCALE);
const box = ([x, y, w, h]) => ({ x: r(x), y: r(y), w: r(w), h: r(h) });
const idOf = (id) => `mao-${id}`;

function imagePage([id, title, level]) {
  const src = 'data:image/jpeg;base64,' + fs.readFileSync(new URL(id + '.jpg', IMAGES)).toString('base64');
  const layers = [{
    id: `${id.toLowerCase()}-bg`,
    name: `猫猫 ${id} · ${title}`,
    type: 'image',
    x: 0,
    y: 0,
    w: 390,
    h: 872,
    src,
    style: { borderRadius: '0px' },
    material: [],
    text: null,
    action: null,
  }];
  const hot = ROUTES.filter(([from]) => from === id);
  if (id.startsWith('P')) hot.push(...DOCK.map(([to, name, rect]) => [id, to, name, rect]));
  hot.forEach(([, to, name, rect], i) => {
    const b = box(rect);
    layers.push({
      id: `${id.toLowerCase()}-h${i + 1}`,
      name: `热区 · ${name}`,
      type: 'rect',
      ...b,
      style: { background: 'transparent' },
      material: [],
      text: null,
      action: idOf(to),
    });
  });
  return {
    id: idOf(id),
    level,
    name: `${title} (${id})`,
    frame: { w: 390, h: 872, bg: '#F1EEE9' },
    layers,
  };
}

const design = JSON.parse(fs.readFileSync(DESIGN, 'utf8'));
design.pages = design.pages.filter((p) => !p.id.startsWith('mao-'));
design.pages.push(...PAGES.map(imagePage));
fs.writeFileSync(DESIGN, JSON.stringify(design, null, 1), 'utf8');

const layers = design.pages.reduce((n, p) => n + p.layers.length, 0);
console.log(`pages=${design.pages.length} layers=${layers} maomao=${PAGES.length}`);
