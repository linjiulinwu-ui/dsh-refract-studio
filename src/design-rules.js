export const NO_EXPLANATORY_COPY = '禁止解释类文字：删除口号、副句、重复章名、装饰性脚注，以及复述常规操作的文字。只保留正文、控件标签、必要提示、真实状态和数据。';

export function validateGeneratedCopy(raw) {
  for (const page of raw.pages ?? []) {
    const chapterLabels = new Set();
    for (const layer of Array.isArray(page.layers) ? page.layers : []) {
      if (!layer || typeof layer.text !== 'string') continue;
      const text = layer.text.trim().replace(/[,，、。\s]/g, '');
      const namedExample = /在字里(?:独自)?走一段|一个人的读书房间?|点击章节跳转|当前阅读位置会自动保存|我有一段什么/.test(text);
      const redundantInstruction = /^(?:点按|点击|轻触)(?:此处|这里|按钮|任意位置).{0,55}(?:即可|就能|进行)/.test(text);
      const chapterLabel = /^第[零〇一二三四五六七八九十百千0-9]+章(?:[·：:].*)?$/.test(text);
      const duplicateChapter = layer.type === 'text' && chapterLabel && chapterLabels.has(text);
      if (layer.type === 'text' && chapterLabel) chapterLabels.add(text);
      if (namedExample || redundantInstruction || duplicateChapter || layer.copyRole === 'explanatory') {
        throw new Error(NO_EXPLANATORY_COPY + ' 请移除图层「' + (layer.name || layer.id) + '」。');
      }
    }
  }
}
