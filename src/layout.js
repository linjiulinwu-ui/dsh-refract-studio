export function hasLayoutSizeMatch(position) {
  return position === 'right' || position === 'below';
}

export function layerLayoutLocks(layer) {
  const relation = layer.layout;
  if (!relation) {
    const locks = layer.parentId ? ['x', 'y'] : [];
    for (const axis of ['w', 'h']) {
      if (layer.sizing?.[axis] && layer.sizing[axis] !== 'fixed') locks.push(axis);
    }
    return locks;
  }
  if (relation.position === 'cover') return ['x', 'y', 'w', 'h'];
  if (!relation.matchSize || !hasLayoutSizeMatch(relation.position)) return ['x', 'y'];
  return ['x', 'y', relation.position === 'right' ? 'w' : 'h'];
}

export function canUseLayerAnchor(layer) {
  return !layer.parentId && !layer.stack && !layer.sizing;
}

export function validateStackTree(page) {
  const byId = new Map(page.layers.map(layer => [layer.id, layer]));
  const done = new Set();
  const visiting = new Set();
  function visit(layer) {
    if (done.has(layer.id)) return;
    if (visiting.has(layer.id)) throw new Error('容器不能嵌套在自身内：' + layer.name);
    visiting.add(layer.id);
    if (layer.parentId) {
      const parent = byId.get(layer.parentId);
      if (!parent?.stack) throw new Error('找不到布局容器：' + layer.name);
      visit(parent);
    }
    if (!layer.parentId && Object.values(layer.sizing || {}).includes('fill')) {
      throw new Error('填满需要上级容器：' + layer.name);
    }
    if (layer.layout && (!canUseLayerAnchor(layer) || !canUseLayerAnchor(byId.get(layer.layout.anchor) || {}))) {
      throw new Error('容器布局与参照布局不能作用在同一组图层：' + layer.name);
    }
    visiting.delete(layer.id);
    done.add(layer.id);
  }
  for (const layer of page.layers) visit(layer);
}

export function resolveLayout(page) {
  const layers = new Map(page.layers.map(layer => [layer.id, layer]));
  const resolved = new Set();
  const visiting = new Set();
  function resolve(layer) {
    if (resolved.has(layer.id)) return;
    if (visiting.has(layer.id)) throw new Error('图层关系不能形成循环：' + layer.name);
    visiting.add(layer.id);
    const relation = layer.layout;
    if (relation) {
      const anchor = layers.get(relation.anchor);
      if (!anchor) throw new Error('找不到参照图层：' + layer.name);
      resolve(anchor);
      const align = relation.align === 'center' ? 0.5 : relation.align === 'end' ? 1 : 0;
      if (relation.position === 'cover') {
        Object.assign(layer, { x: anchor.x, y: anchor.y, w: anchor.w, h: anchor.h });
      } else if (relation.position === 'inside-left' || relation.position === 'inside-right') {
        const offset = relation.position === 'inside-left'
          ? relation.gap : anchor.w - layer.w - relation.gap;
        layer.x = anchor.x + offset;
        layer.y = Math.round(anchor.y + (anchor.h - layer.h) * align);
      } else if (relation.position === 'right') {
        if (relation.matchSize) layer.w = anchor.w;
        layer.x = anchor.x + anchor.w + relation.gap;
        layer.y = Math.round(anchor.y + (anchor.h - layer.h) * align);
      } else {
        if (relation.matchSize) layer.h = anchor.h;
        layer.x = Math.round(anchor.x + (anchor.w - layer.w) * align);
        layer.y = anchor.y + anchor.h + relation.gap;
      }
    }
    visiting.delete(layer.id);
    resolved.add(layer.id);
  }
  for (const layer of page.layers) resolve(layer);
}
