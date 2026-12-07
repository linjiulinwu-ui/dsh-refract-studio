/**
 * Refract Studio — deterministic instruction resolver.
 *
 * One instruction in, one concrete layer/property change out. There is no
 * model call and no `eval`: target discovery is string matching over curated
 * aliases plus the template's own layer names/text, and magnitudes come from
 * the fixed table below. That is why the 250-case suite is reproducible.
 *
 * Pure ESM so the same source can be embedded in the standalone editor.
 */

/** Four magnitude buckets; `geom` drives layout, `font` drives type size. */
export const TUNE_SPEC = {
  magnitudes: {
    '一点': { geom: 4, font: 2, rangeGeom: [2, 6], rangeFont: [1, 4] },
    '一些': { geom: 8, font: 4, rangeGeom: [5, 10], rangeFont: [3, 7] },
    '明显': { geom: 16, font: 9, rangeGeom: [10, 20], rangeFont: [6, 12] },
    '大幅': { geom: 28, font: 16, rangeGeom: [18, 36], rangeFont: [10, 20] },
  },
};

/**
 * Curated aliases per layer id. Shared ids (`title`, `num`, `tabbar`…) recur
 * across templates, so the same word works on every page. Template-specific
 * layers get their own entries.
 */
const CURATED = {
  title: ['主标题', '大标题', '标题'],
  date: ['日期', '时间'],
  num: ['编号', '大数字', '号码'],
  hero: ['主打卡', '打卡卡', '主卡', '卡片'],
  'hero-strip': ['光谱条', '彩条', '色带'],
  'hero-title': ['卡内标题', '金色时刻'],
  'hero-meta': ['卡内说明', '云量'],
  'list-title': ['列表标题', '近七日'],
  'chip-all': ['筛选', '胶囊', '全部12'],
  r0: ['第一行', '晨雾'],
  r1: ['第二行', '钢蓝'],
  tabbar: ['底栏', '标签栏', '底部栏'],
  search: ['搜索图标', '放大镜', '搜索框', '搜索'],
  'search-t': ['输入框', '色相输入', '输入色相'],
  clear: ['清除按钮', '清除', '叉号'],
  stamp: ['印记', '红章', '印章'],
  g0: ['第一张缩略图', '第一张', '缩略图一'],
  spectrum: ['光谱图', '光谱卡', '谱图'],
  plate: ['标签条', '采样标签'],
  m1: ['第一行参数', '色温行'],
  save: ['收藏按钮', '收进我的谱系', '收藏'],
  share: ['分享按钮', '分享'],
  next: ['下一张按钮', '翻页'],
  sheet: ['参数面板', '底部面板', '抽屉'],
  s1: ['曝光行', '曝光'],
  s1bar: ['曝光条', '曝光滑条'],
  m0: ['半调材质', '半调'],
  start: ['开始采集', '采集按钮'],
  handle: ['把手', '拖拽条'],
  cancel: ['取消按钮', '取消'],
  theme: ['主题卡', '外观卡'],
  'theme-swatch': ['色板', '主题色块'],
  reset: ['重置按钮', '重置'],
  ver: ['版本号', '版本'],
  note: ['笔记', '采样笔记'],
  count: ['计数', '份数'],
  foot: ['页脚', '脚注'],
};

/** Magnitude phrases, checked in order (大幅 before 一点). */
const MAG = [
  { keys: ['大幅', '狠', '很多', '特别大', '非常大', '特别', '拉开'], bucket: '大幅' },
  { keys: ['明显', '一大截', '得多', '不少', '挺多'], bucket: '明显' },
  { keys: ['一些', '有点多', '几分', '稍微', '稍稍'], bucket: '一些' },
  { keys: ['一点', '一丢丢', '一点点', '微调', '微', '轻轻'], bucket: '一点' },
];

const TEXT_TYPES = ['text', 'chip', 'row', 'button'];

/** Aliases for one layer: curated terms, its name, and its visible text. */
function aliasesFor(layer) {
  const set = new Set();
  for (const key of CURATED[layer.id] || []) set.add(key);
  if (layer.name && layer.name.length >= 2) set.add(layer.name.replace(/[·/ ]/g, ''));
  if (layer.text) {
    const text = String(layer.text).replace(/\s+/g, '');
    if (text.length >= 2) set.add(text.slice(0, 8));
    const cut = text.split(/[·/|,，、：:]/)[0];
    if (cut.length >= 2) set.add(cut.slice(0, 8));
  }
  return set;
}

/**
 * Resolve and apply one instruction against `page`.
 * @param {string} utterance user text, e.g. "标题再大一点"
 * @param {{layers: Array}} page a sanitized page
 * @param {typeof TUNE_SPEC} [spec] magnitude table override
 * @returns {{ok: true, layerId: string, prop: string, keys: string[], delta: number, props: Record<string, number>}
 *          | {ok: false, reason: string, layerId: string|null, props: Record<string, never>}}
 */
export function tune(utter, page, spec = TUNE_SPEC) {
  const u = String(utter || '').replace(/\s+/g, '');
  let best = null, bestScore = 0, bestAlias = '', tie = false;
  for (const layer of page.layers) {
    for (const alias of aliasesFor(layer)) {
      const a = alias.replace(/\s+/g, '');
      if (!a || !u.includes(a)) continue;
      const tier = (CURATED[layer.id] || []).some((x) => x.replace(/\s+/g, '') === a) ? 3 : 2;
      const score = tier * 100 + a.length;
      if (score > bestScore) { best = layer; bestScore = score; bestAlias = a; tie = false; }
      else if (score === bestScore && best && best.id !== layer.id) tie = true;
    }
  }
  if (!best) return { ok: false, reason: 'target-not-found', layerId: null, props: {} };
  if (tie) return { ok: false, reason: 'ambiguous', layerId: null, props: {} };

  // Strip the target's own alias before reading direction words: "缩略图"
  // must not be mistaken for "缩小", "放大镜" for "放大".
  const v = u.split(bestAlias).join('');
  let prop = null;
  if (/圆角/.test(v)) prop = 'borderRadius';
  else if (/宽|窄|收窄|加宽/.test(v)) prop = 'w';
  else if (/高|矮|高度|粗细/.test(v)) prop = 'h';
  else if (/左|右/.test(v)) prop = 'x';
  else if (/上|下|提|挪|移|压|抬/.test(v)) prop = 'y';
  else if (/大|小/.test(v)) prop = TEXT_TYPES.includes(best.type) ? 'fontSize' : 'size';
  if (!prop) return { ok: false, reason: 'prop-not-found', layerId: best.id, props: {} };

  let mag = null;
  for (const group of MAG) {
    if (group.keys.some((key) => v.includes(key))) { mag = spec.magnitudes[group.bucket]; break; }
  }
  if (!mag) return { ok: false, reason: 'magnitude-not-found', layerId: best.id, props: {} };

  let neg;
  if (/左|上|提|缩|压|矮|窄|小|减|降/.test(v)) neg = true;
  else if (/右|下|加|增|长|宽|高|放大|加大|扩|抬/.test(v)) neg = false;
  else neg = /小|窄|矮/.test(v);
  const sign = neg ? -1 : 1;

  let keys, delta;
  if (prop === 'fontSize') { keys = ['fontSize']; delta = mag.font; }
  else if (prop === 'size') { keys = ['w', 'h']; delta = mag.geom; }
  else { keys = [prop]; delta = mag.geom; }

  const style = best.style || {};
  const props = {};
  for (const key of keys) {
    const base = key === 'fontSize' || key === 'borderRadius'
      ? parseFloat(style[key]) || 0
      : Number(best[key]) || 0;
    props[key] = key === 'borderRadius'
      ? Math.max(0, base + sign * delta)
      : (key === 'w' || key === 'h' ? Math.max(1, base + sign * delta) : base + sign * delta);
  }
  return { ok: true, layerId: best.id, prop, keys, delta: sign * delta, props };
}
