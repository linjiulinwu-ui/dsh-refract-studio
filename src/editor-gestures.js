// A press is a selection. Only the first actual geometry change starts history.
let drag = null, panning = null;
$('canvas').addEventListener('pointerdown', e => {
  if (e.button !== 0 || !e.isPrimary) return;
  $('canvas').focus({preventScroll:true});
  const start = {pointer: e.pointerId, sx: e.clientX, sy: e.clientY};
  const h = e.target.dataset.h;
  if (spaceHeld || (!h && !e.target.closest('#frame'))) {
    panning = {...start, px:panX, py:panY};
    $('canvas').setPointerCapture(e.pointerId);
    e.preventDefault();
    return;
  }
  if (!h) {
    const hit = e.target.closest('.layer');
    selectEditorLayer(hit?.dataset.id || null, !!hit && e.shiftKey);
    if (!hit || e.shiftKey) return;
  }
  const l = layer();
  if (!l || (!h && (l.layout || l.parentId))) return;
  const locks = layerLayoutLocks(l);
  const {x,y,w,h:height} = editorLayerBox(l);
  drag = {...start, l, h, locks, x,y,w,height, changed:false};
  $('canvas').setPointerCapture(e.pointerId);
  e.preventDefault();
});
window.addEventListener('pointermove', e => {
  if (panning?.pointer === e.pointerId) {
    panX = panning.px + e.clientX - panning.sx;
    panY = panning.py + e.clientY - panning.sy;
    applyView();
    return;
  }
  if (!drag || drag.pointer !== e.pointerId || drag.l !== layer()) return;
  const {l,locks,h,x,y,w,height} = drag;
  const dx = (e.clientX - drag.sx) / zoom, dy = (e.clientY - drag.sy) / zoom;
  const next = {};
  if (!h) {
    const step = e.shiftKey ? 8 : 1;
    next.x = Math.round((x + dx) / step) * step;
    next.y = Math.round((y + dy) / step) * step;
  } else {
    const left = h.includes('l'), top = h.includes('t');
    if (!locks.includes('w')) {
      next.w = Math.max(8, Math.round(w + (left ? -dx : dx)));
      if (left && !locks.includes('x')) next.x = Math.round(x + w - next.w);
    }
    if (!locks.includes('h')) {
      next.h = Math.max(8, Math.round(height + (top ? -dy : dy)));
      if (top && !locks.includes('y')) next.y = Math.round(y + height - next.h);
    }
  }
  if (Object.keys(next).every(k => l[k] === next[k])) return;
  if (!drag.changed) snapshot();
  drag.changed = true;
  Object.assign(l, next);
  renderFrame();
  renderProps();
});
function finishGesture(e) {
  if (!e || panning?.pointer === e.pointerId) panning = null;
  if (!drag || (e && drag.pointer !== e.pointerId)) return;
  const changed = drag.changed;
  drag = null;
  if (changed) markDirty();
}
for (const event of ['pointerup','pointercancel','lostpointercapture']) {
  window.addEventListener(event, finishGesture);
}
$('canvas').addEventListener('wheel', e => {
  const scroll = e.target.closest('[data-stack-scroll]');
  if (scroll && scroll.scrollHeight > scroll.clientHeight && !e.ctrlKey && !e.metaKey && !e.shiftKey) return;
  e.preventDefault();
  if (e.shiftKey && !e.ctrlKey && !e.metaKey) {
    panX -= e.deltaX;
    panY -= e.deltaY;
  } else {
    const {left,top} = $('canvas').getBoundingClientRect();
    const next = Math.max(.05, Math.min(4, zoom * Math.exp(-e.deltaY * .001)));
    panX -= (e.clientX - left - panX) * (next / zoom - 1);
    panY -= (e.clientY - top - panY) * (next / zoom - 1);
    zoom = next;
  }
  applyView();
}, {passive:false});
