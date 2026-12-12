// Keep the visible page centered in the actual workspace, including sidebars.
const compact = matchMedia('(max-width:1080px)');
const narrow = matchMedia('(max-width:620px)');
function fitCanvas() {
  const {clientWidth: w, clientHeight: h} = $('canvas');
  const {w: fw, h: fh} = page().frame;
  const margin = Math.min(24, w / 24, h / 24);
  zoom = Math.min(1.15, (w - margin * 2) / fw, (h - margin * 2) / fh);
  if (zoom <= 0) { zoom = 1; return; }
  panX = (w - fw * zoom) / 2;
  panY = (h - fh * zoom) / 2;
  applyView();
}
function closeTools() {
  $('tools').classList.remove('open');
  $('more').setAttribute('aria-expanded', 'false');
}
function syncWorkspace() {
  closeTools();
  closeDrawers();
  if (compact.matches) $('cmdbar').before($('tabs'));
  else $('layerHead').before($('tabs'));
  if (narrow.matches) $('tools').prepend($('historyTools'));
  else $('mLeft').before($('historyTools'));
  revealTab();
}
$('fit').onclick = fitCanvas;
$('more').onclick = () => {
  $('more').setAttribute('aria-expanded', $('tools').classList.toggle('open'));
};
$('tools').addEventListener('click', e => { if (e.target.closest('button')) closeTools(); });
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#more,#tools')) closeTools();
});
compact.onchange = narrow.onchange = syncWorkspace;
new ResizeObserver(fitCanvas).observe($('canvas'));
let spaceHeld = false;
function releaseSpace() { spaceHeld = false; $('canvas').classList.remove('pan'); }
window.addEventListener('keyup', e => { if (e.code === 'Space') releaseSpace(); });
window.addEventListener('blur', () => { releaseSpace(); finishGesture(); });
