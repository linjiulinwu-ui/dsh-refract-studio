/** Mount the same nested layout tree in the editor and the exported prototype. */
export function mountLayerTree(page, root, renderLayer) {
  const nodes = new Map();
  const layerTree = new Map(page.layers.map(layer => [layer.id, layer]));

  for (const layer of page.layers) {
    const node = renderLayer(layer);
    const parent = layerTree.get(layer.parentId);
    const style = node.style;
    if (layer.stack) {
      const { direction, gap, paddingX, paddingY, align, justify, scroll } = layer.stack;
      Object.assign(style, {
        display: 'flex', flexDirection: direction, gap: gap + 'px',
        padding: paddingY + 'px ' + paddingX + 'px',
        alignItems: align === 'center' ? 'center' : 'flex-' + align,
        justifyContent: ['center', 'space-between'].includes(justify) ? justify : 'flex-' + justify,
      });
      if (scroll) {
        node.dataset.stackScroll = '';
        Object.assign(style, { overflowX: 'hidden', overflowY: 'auto', scrollbarWidth: 'none' });
      }
    }
    if (parent) {
      Object.assign(style, { position: 'relative', left: 'auto', top: 'auto', flex: '0 0 auto', minWidth: '0', minHeight: '0' });
      node.classList.remove('am');
    }
    const main = parent?.stack.direction === 'row' ? 'w' : 'h';
    for (const [key, dimension] of [['w', 'width'], ['h', 'height']]) {
      const mode = layer.sizing?.[key];
      if (mode === 'hug') style[dimension] = key === 'w' ? 'fit-content' : 'auto';
      if (mode === 'fill' && parent && parent.sizing?.[key] !== 'hug') {
        if (main === key) style.flex = '1 1 0px';
        else style.alignSelf = 'stretch';
        style[dimension] = 'auto';
      }
    }
    if (['text', 'button', 'chip', 'row', 'iconbutton'].includes(layer.type) && (layer.parentId || layer.sizing)) {
      style.overflowWrap = 'anywhere';
      style.whiteSpace = 'pre-wrap';
      style.maxWidth = '100%';
    }
    nodes.set(layer.id, node);
  }

  for (const layer of page.layers) {
    const host = nodes.get(layer.parentId) || root;
    host.appendChild(nodes.get(layer.id));
  }
  return nodes;
}
