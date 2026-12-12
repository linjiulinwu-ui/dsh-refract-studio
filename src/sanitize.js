import { resolveLayout, validateStackTree } from './layout.js';

/**
 * Refract Studio — design-document sanitizer.
 *
 * The editor accepts JSON from the clipboard/file picker, and the plugin
 * accepts JSON from agent tools. Both paths go through this module, so a
 * hostile document cannot inject markup, CSS resource loads, or arbitrary
 * keys into the rendered canvas.
 *
 * Pure ESM, no Node or DOM APIs: the same source is bundled into the
 * standalone editor by `scripts/build-assets.mjs`.
 */

export const LIMITS = {
  maxBytes: 1_000_000,
  maxPages: 60,
  maxLayersPerPage: 800,
  maxTotalLayers: 4000,
  maxText: 2000,
  maxName: 80,
  maxStyleValue: 200,
  minCoord: -400,
  maxCoord: 2400,
  minSize: 1,
  maxSize: 2400,
  minFrame: 200,
  maxFrame: 2000,
};

/** CSS properties the renderer understands; anything else is dropped. */
export const SAFE_STYLE_KEYS = [
  'background', 'border', 'borderBottom', 'borderRadius', 'borderTop', 'boxShadow',
  'clipPath', 'color', 'fontFamily', 'fontSize', 'fontWeight', 'letterSpacing',
  'lineHeight', 'opacity', 'textAlign', 'transform',
];

const LAYER_TYPES = ['rect', 'text', 'chip', 'iconbutton', 'meter', 'row', 'button', 'image'];
const MATERIAL_NAME = /^material-[a-z]+$/;
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const UNSAFE_TOKENS = /url\(|@import|expression\(|javascript:|data:|behavior:|var\(|[;{}<>\\]/i;
const COLOR = /^(#[0-9a-f]{3,8}|(?:rgb|rgba|hsl|hsla)\([^)]*\)|[a-z]+)$/i;
const NUMBER_UNIT = /^-?\d+(?:\.\d+)?(?:px|em|rem|%|vw|vh)?$/;
const ANGLE_FUNC = /^(?:rotate|translate|translateX|translateY|scale|scaleX|scaleY)\([-\d.,%deg\s]+\)$/;
const POLYGON = /^polygon\([-\d.,%()\s]+\)$/;
const GENERIC_FONT = /^[\w\s,"'.-]+$/;

/** Image layers may only use bundled maomao assets or an embedded bitmap. */
const IMAGE_SRC = /^(?:\/refract-studio\/maomao\/[A-Za-z0-9._-]+\.(?:png|jpe?g|webp)|data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$/;
const IMAGE_SRC_MAX = 1_500_000;

function safeImageSrc(value) {
  const raw = clean(value);
  return raw && raw.length <= IMAGE_SRC_MAX && IMAGE_SRC.test(raw) ? raw : null;
}

const num = (value, min, max, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};
const clean = (value) => String(value ?? '').trim();

/** Accept only a solid color or a gradient built from colors, never a URL. */
export function safeColor(value, fallback = '#0B0D12') {
  const raw = clean(value);
  if (!raw || UNSAFE_TOKENS.test(raw)) return fallback;
  if (COLOR.test(raw)) return raw;
  if (/^(?:linear|radial|conic)-gradient\(/.test(raw) && /^[#a-zA-Z0-9(),.%\s\-]+$/.test(raw)) return raw;
  return fallback;
}

function safeStyleValue(key, value) {
  const raw = clean(value);
  if (!raw || raw.length > LIMITS.maxStyleValue) return null;
  if (UNSAFE_TOKENS.test(raw)) return null;

  switch (key) {
    case 'background':
      if (COLOR.test(raw)) return raw;
      return /^(?:linear|radial|conic)-gradient\(/.test(raw) && /^[#a-zA-Z0-9(),.%\s\-]+$/.test(raw) ? raw : null;
    case 'color':
      return COLOR.test(raw) ? raw : null;
    case 'fontSize':
    case 'letterSpacing':
    case 'lineHeight':
      return NUMBER_UNIT.test(raw) ? raw : null;
    case 'borderRadius':
      return /^[-\d.]+(?:px|%)?[-\d.%\s]*$/.test(raw) ? raw : null;
    case 'opacity':
      return /^(?:0?\.\d+|0|1)$/.test(raw) ? raw : null;
    case 'fontWeight':
      return /^(?:[1-9]\d{0,2})$/.test(raw) && Number(raw) >= 100 && Number(raw) <= 900 ? raw : null;
    case 'fontFamily':
      return GENERIC_FONT.test(raw) ? raw : null;
    case 'textAlign':
      return ['left', 'right', 'center', 'justify'].includes(raw) ? raw : null;
    case 'transform':
      return ANGLE_FUNC.test(raw) ? raw : null;
    case 'clipPath':
      return POLYGON.test(raw) ? raw : null;
    case 'border':
    case 'borderTop':
    case 'borderBottom':
    case 'boxShadow':
      return /^[#a-zA-Z0-9(),.%\s\-]+$/.test(raw) ? raw : null;
    default:
      return null;
  }
}

/** Keep only allow-listed CSS properties with validated values. */
export function safeStyle(style) {
  const out = {};
  if (!style || typeof style !== 'object' || Array.isArray(style)) return out;
  for (const key of SAFE_STYLE_KEYS) {
    if (!(key in style)) continue;
    const value = safeStyleValue(key, style[key]);
    if (value !== null && value !== '') out[key] = value;
  }
  return out;
}

/**
 * Validate and normalize a `refract/design@1` document.
 * Throws a descriptive Error on structural failure; never returns partial
 * pages, unknown layer types, unsafe styles, or dangling navigation actions.
 */
function cleanLayerLayout(layout) {
  if (!layout || !ID_RE.test(String(layout.anchor || ''))) throw new Error('图层关系缺少有效参照');
  if (!['right', 'below', 'cover', 'inside-left', 'inside-right'].includes(layout.position)) throw new Error('图层关系方向无效');
  return {
    anchor: String(layout.anchor),
    position: layout.position,
    gap: num(layout.gap, 0, 120, 0),
    align: ['start', 'center', 'end'].includes(layout.align) ? layout.align : 'start',
    matchSize: layout.matchSize === true,
  };
}

function cleanStack(stack) {
  if (!stack || !['row', 'column'].includes(stack.direction)) throw new Error('容器排列方向无效');
  return {
    direction: stack.direction,
    gap: num(stack.gap, 0, 120, 0),
    paddingX: num(stack.paddingX, 0, 120, 0),
    paddingY: num(stack.paddingY, 0, 120, 0),
    align: ['start', 'center', 'end'].includes(stack.align) ? stack.align : 'start',
    justify: ['start', 'center', 'end', 'space-between'].includes(stack.justify) ? stack.justify : 'start',
    scroll: stack.scroll === true,
  };
}

function cleanStackLayer(layer) {
  const out = {};
  if (layer.stack != null) {
    if (layer.type !== 'rect') throw new Error('布局容器必须是矩形图层');
    out.stack = cleanStack(layer.stack);
  }
  if (layer.parentId != null) {
    out.parentId = String(layer.parentId);
    if (!ID_RE.test(out.parentId)) throw new Error('容器 id 无效');
  }
  if (layer.sizing != null) {
    out.sizing = {};
    for (const axis of ['w', 'h']) {
      const mode = layer.sizing[axis] ?? 'fixed';
      if (!['fixed', 'hug', 'fill'].includes(mode)) throw new Error('图层尺寸模式无效');
      if (mode === 'hug' && !out.stack && !['text', 'chip', 'button', 'iconbutton', 'row'].includes(layer.type)) {
        throw new Error('仅文字、按钮或布局容器可随内容调整');
      }
      out.sizing[axis] = mode;
    }
  }
  return out;
}

export function sanitizeDesign(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('设计文件必须是对象');
  if (!Array.isArray(raw.pages) || raw.pages.length === 0) throw new Error('缺 pages');
  if (raw.pages.length > LIMITS.maxPages) throw new Error('页面过多（上限 ' + LIMITS.maxPages + '）');

  const out = { format: 'refract/design@1', pages: [] };
  const pageIds = new Set();
  const rawLayers = new Map();
  for (const page of raw.pages) {
    if (!page || typeof page !== 'object') throw new Error('页面结构不合法');
    const id = String(page.id || '');
    if (!ID_RE.test(id) || pageIds.has(id)) throw new Error('页面 id 非法或重复: ' + id);
    pageIds.add(id);
    rawLayers.set(id, Array.isArray(page.layers) ? page.layers : []);
    const frame = page.frame && typeof page.frame === 'object' ? page.frame : {};
    const fw = num(frame.w, LIMITS.minFrame, LIMITS.maxFrame, 390);
    const fh = num(frame.h, LIMITS.minFrame, LIMITS.maxFrame, 760);
    const layers = [];
    const layerIds = new Set();
    for (const layer of rawLayers.get(id)) {
      if (!layer || typeof layer !== 'object') continue;
      const lid = String(layer.id || '');
      if (!ID_RE.test(lid) || layerIds.has(lid)) throw new Error('图层 id 非法或重复: ' + lid);
      layerIds.add(lid);
      if (!LAYER_TYPES.includes(layer.type)) continue;
      const src = layer.type === 'image' ? safeImageSrc(layer.src) : null;
      if (layer.type === 'image' && !src) continue;
      layers.push({
        id: lid,
        name: String(layer.name || lid).slice(0, LIMITS.maxName),
        type: layer.type,
        x: num(layer.x, LIMITS.minCoord, LIMITS.maxCoord, 0),
        y: num(layer.y, LIMITS.minCoord, LIMITS.maxCoord, 0),
        w: num(layer.w, LIMITS.minSize, LIMITS.maxSize, 10),
        h: num(layer.h, LIMITS.minSize, LIMITS.maxSize, 10),
        style: safeStyle(layer.style),
        material: Array.isArray(layer.material)
          ? [...new Set(layer.material.filter((m) => typeof m === 'string' && MATERIAL_NAME.test(m)))]
          : [],
        text: typeof layer.text === 'string' ? layer.text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, LIMITS.maxText) : null,
        ...(src ? { src } : {}),
        action: null,
        ...(layer.layout == null ? {} : { layout: cleanLayerLayout(layer.layout) }),
        ...cleanStackLayer(layer),
      });
      if (layers.length > LIMITS.maxLayersPerPage) throw new Error('单页图层过多');
    }
    out.pages.push({
      id,
      level: num(page.level, 1, 3, 1),
      name: String(page.name || id).slice(0, LIMITS.maxName),
      frame: { w: fw, h: fh, bg: safeColor(frame.bg) },
      layers,
    });
  }
  if (!out.pages.length) throw new Error('没有有效页面');
  if (out.pages.reduce((sum, p) => sum + p.layers.length, 0) > LIMITS.maxTotalLayers) throw new Error('图层总量过多');

  // Actions may only point at a page that survived sanitization.
  for (const page of raw.pages) {
    const target = out.pages.find((p) => p.id === page.id);
    if (!target) continue;
    for (const layer of rawLayers.get(page.id) || []) {
      const copy = target.layers.find((l) => l.id === layer.id);
      if (copy && typeof layer.action === 'string' && pageIds.has(layer.action)) copy.action = layer.action;
    }
  }
  for (const page of out.pages) {
    validateStackTree(page);
    resolveLayout(page);
  }
  return out;
}
