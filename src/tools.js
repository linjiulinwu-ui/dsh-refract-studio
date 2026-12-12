/**
 * Tool definitions for Refract Studio.
 *
 * Three small, composable tools:
 *   templates — discover the bundled templates (baseline + maomao) and the edit vocabulary
 *   apply     — resolve one natural-language edit deterministically
 *   export    — write a self-contained editor + prototype to the workspace
 *
 * All three validate input through `sanitizeDesign`; `apply` and `export`
 * never execute instructions, never touch the network, and only write below
 * the current workspace when an output path is explicitly requested.
 */
import fs from 'node:fs';
import path from 'node:path';
import { tune, TUNE_SPEC } from './core.js';
import { layerLayoutLocks, resolveLayout } from './layout.js';
import { NO_EXPLANATORY_COPY, validateGeneratedCopy } from './design-rules.js';
import { sanitizeDesign, LIMITS } from './sanitize.js';
import { loadAssets, renderEditor, renderPrototype } from './build.js';
import { resolveWorkspacePath } from './paths.js';

const TEMPLATE_META = {
  '01-archive': {
    title: 'Archive feed',
    summary: 'Layered archive feed: hero card, three archive rows, filter chips, giant count, tab bar.',
  },
  '02-browse': {
    title: 'Browse / search',
    summary: 'Search entry, time and weather chip groups, thumbnail grid, large count, tab bar.',
  },
  '03-detail': {
    title: 'Archive detail',
    summary: 'Spectrum plate, breadcrumb, metric rows, note block, save/share/next controls.',
  },
  '04-capture': {
    title: 'Capture sheet',
    summary: 'Dimmed backdrop with a bottom sheet, exposure and white-balance sliders, material chips.',
  },
  '05-settings': {
    title: 'Settings',
    summary: 'Settings rows, theme card with swatch, reset button, version footer.',
  },
};

function describeTemplate(page) {
  const meta = TEMPLATE_META[page.id] || { title: page.name, summary: page.name };
  return {
    id: page.id,
    title: meta.title,
    summary: meta.summary,
    frame: { w: page.frame.w, h: page.frame.h },
    layers: page.layers.length,
  };
}

function designFromArgs(args) {
  if (args.design_json !== undefined && args.design_json !== null && args.design_json !== '') {
    const raw = String(args.design_json);
    if (Buffer.byteLength(raw, 'utf8') > LIMITS.maxBytes) throw new Error('design_json 超过 1MB 上限');
    const supplied = JSON.parse(raw);
    const clean = sanitizeDesign(supplied);
    validateGeneratedCopy(supplied);
    return clean;
  }
  const assets = loadAssets();
  return sanitizeDesign(assets.jiandu && String(args.page || '').startsWith('jd-') ? assets.jiandu : assets.design);
}

function pickPage(design, requested) {
  if (requested) {
    const page = design.pages.find((p) => p.id === requested);
    if (!page) throw new Error('模板不存在: ' + requested);
    return page;
  }
  return design.pages[0];
}

function valueOf(layer, key) {
  return key === 'fontSize' || key === 'borderRadius'
    ? parseFloat(layer.style && layer.style[key]) || 0
    : Number(layer[key]) || 0;
}

function applyResult(design, page, result) {
  const layer = page.layers.find((l) => l.id === result.layerId);
  if (!layer) throw new Error('解析出的图层不在文档中');
  if (result.keys.some(key => layerLayoutLocks(layer).includes(key))) {
    return { ok: false, reason: '该属性由布局关系控制，请编辑参照图层或解除关系' };
  }
  const before = {};
  const after = {};
  for (const key of result.keys) {
    before[key] = valueOf(layer, key);
    const next = result.props[key];
    after[key] = next;
    if (key === 'fontSize') layer.style.fontSize = next + 'px';
    else if (key === 'borderRadius') layer.style.borderRadius = next + 'px';
    else layer[key] = Math.round(next);
  }
  resolveLayout(page);
  return {
    ok: true,
    template: page.id,
    target: { id: layer.id, name: layer.name, type: layer.type },
    prop: result.prop,
    keys: result.keys,
    delta: result.delta,
    before,
    after,
    changed: result.keys.map((key) => `${key}: ${before[key]} → ${after[key]}`),
  };
}

function makeTemplatesTool() {
  return {
    name: 'refract_studio_templates',
    description:
      'List Refract Studio templates and the design rules. Pass a listed page id when applying an edit.',
    parameters: {
      type: 'object',
      properties: {
        project: { type: 'string', enum: loadAssets().jiandu ? ['maomao', 'jiandu'] : ['maomao'], description: 'Project to list. Default: maomao.' },
      },
    },
    output: {
      schema: { type: 'object' },
      render(_args, value) {
        const lines = value.templates.map((t) => `- ${t.id} "${t.title}" ${t.frame.w}×${t.frame.h}, ${t.layers} layers — ${t.summary}`);
        return [{ type: 'text', text: lines.join('\n') + '\n\nVocabulary: ' + value.vocabulary.join('; ') }];
      },
    },
    async execute(args = {}) {
      const assets = loadAssets();
      if (args.project === 'jiandu' && !assets.jiandu) throw new Error('该安装包未包含此模板');
      const design = sanitizeDesign(args.project === 'jiandu' ? assets.jiandu : assets.design);
      return {
        templates: design.pages.map(describeTemplate),
        vocabulary: [
          'properties: fontSize, width/height, x/y position, borderRadius',
          'magnitudes: 一点 (2px type / 4px layout), 一些 (4/8), 明显 (9/16), 大幅 (16/28)',
          'phrases: 标题再大一点 · 底栏高一些 · 搜索框往左挪一丢丢 · 主打卡圆角明显加大',
          'Layout: layer.layout {anchor, position: right|below|cover|inside-left|inside-right, gap, align: start|center|end, matchSize}; anchor must be on the same page.',
          'Auto layout: rect layer.stack {direction: row|column, gap, paddingX, paddingY, align, justify, scroll}; assign child layer.parentId and optional layer.sizing {w,h}: fixed|fill|hug.',
          NO_EXPLANATORY_COPY,
          'unknown instructions fail with a reason instead of guessing',
        ],
      };
    },
  };
}

function makeApplyTool(ctx) {
  return {
    name: 'refract_studio_apply',
    description:
      'Apply one natural-language design edit to a Refract template and return the resolved layer, old/new values, and optionally the updated design. Resolution is deterministic string matching (no model call). Unknown targets or magnitudes return {ok:false, reason}.',
    parameters: {
      type: 'object',
      properties: {
        instruction: { type: 'string', description: 'One edit instruction, e.g. "标题再大一点" or "底栏高一些". 1–200 chars.' },
        page: {
          type: 'string',
          description: 'Page id from refract_studio_templates, e.g. mao-P01. Defaults to the first page in the selected design.',
        },
        design_json: { type: 'string', description: 'Optional full refract/design@1 JSON (≤1MB). Omit to edit the bundled five-page design.' },
        include_design: { type: 'boolean', description: 'Return the complete updated design JSON (large). Default false; prefer output_path.' },
        output_path: { type: 'string', description: 'Optional workspace-relative path to write the updated design JSON (≤1MB).' },
      },
      required: ['instruction'],
    },
    output: {
      schema: { type: 'object' },
      render(_args, value) {
        if (!value.ok) return [{ type: 'text', text: `未修改：${value.reason}。${value.hint || ''}` }];
        const target = value.target ? `${value.target.name} (${value.target.id})` : 'document';
        return [{ type: 'text', text: `已修改 ${value.template} · ${target} · ${value.changed.join(', ')}` + (value.output_path ? `\n已写入 ${value.output_path}` : '') }];
      },
    },
    async execute(args) {
      const instruction = String(args.instruction || '').trim();
      if (!instruction) throw new Error('instruction 不能为空');
      if (instruction.length > 200) throw new Error('instruction 超过 200 字符');
      const design = designFromArgs(args);
      const page = pickPage(design, args.page);
      const result = tune(instruction, page, TUNE_SPEC);
      if (!result.ok) {
        return {
          ok: false,
          reason: result.reason,
          hint: 'Try a layer name from the template or a curated alias; magnitudes: 一点/一些/明显/大幅.',
        };
      }
      const applied = applyResult(design, page, result);
      if (!applied.ok) return applied;
      if (args.output_path) {
        const abs = resolveWorkspacePath(ctx, undefined, args.output_path, 'output_path');
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, JSON.stringify(design, null, 1), 'utf8');
        applied.output_path = args.output_path;
      }
      if (args.include_design) applied.design_json = JSON.stringify(design);
      return applied;
    },
  };
}

function makeExportTool(ctx) {
  return {
    name: 'refract_studio_export',
    description:
      'Write a self-contained Refract Studio editor, clickable prototype, and design JSON. ' + NO_EXPLANATORY_COPY,
    parameters: {
      type: 'object',
      properties: {
        output_dir: { type: 'string', description: 'Workspace-relative directory. Default "refract-studio". Absolute paths and .. are rejected.' },
        design_json: { type: 'string', description: 'Optional full design JSON (≤1MB). Default uses the bundled templates.' },
        include_prototype: { type: 'boolean', description: 'Also write prototype.html. Default true.' },
      },
    },
    output: {
      schema: { type: 'object' },
      render(_args, value) {
        return [{ type: 'text', text: `已导出 ${value.pages} 页 / ${value.layers} 层到 ${value.dir}\n编辑器：${value.editor}${value.prototype ? '\n原型：' + value.prototype : ''}` }];
      },
    },
    async execute(args) {
      const design = designFromArgs(args);
      const dir = resolveWorkspacePath(ctx, undefined, args.output_dir || 'refract-studio', 'output_dir');
      fs.mkdirSync(dir, { recursive: true });
      const editor = path.join(dir, 'editor.html');
      const designFile = path.join(dir, 'design.json');
      fs.writeFileSync(editor, renderEditor(design), 'utf8');
      fs.writeFileSync(designFile, JSON.stringify(design, null, 1), 'utf8');
      const value = {
        dir,
        editor,
        design: designFile,
        pages: design.pages.length,
        layers: design.pages.reduce((sum, p) => sum + p.layers.length, 0),
      };
      if (args.include_prototype !== false) {
        const prototype = path.join(dir, 'prototype.html');
        fs.writeFileSync(prototype, renderPrototype(design), 'utf8');
        value.prototype = prototype;
      }
      return value;
    },
  };
}

export function makeToolDefinitions(ctx) {
  return [makeTemplatesTool(ctx), makeApplyTool(ctx), makeExportTool(ctx)];
}
