// Singleton context menu shared by every board, tile, block and tool button.

(function () {

const { icon, armPress, escapeHtml } = window.App.Util;

let el = null;
let anchorEl = null;
let swallowClick = false;

function ensure() {
  if (el) return el;
  el = document.createElement('div');
  el.className = 'ctx-menu';
  el.setAttribute('role', 'menu');
  el.hidden = true;
  document.body.appendChild(el);
  // A tap outside only closes the menu: swallow the click that follows, so
  // it does not also act on whatever is underneath.
  window.addEventListener('pointerdown', (e) => {
    swallowClick = false;
    if (el.hidden || el.contains(e.target)) return;
    swallowClick = e.button === 0;
    hideMenu();
  }, true);
  window.addEventListener('click', (e) => {
    if (!swallowClick) return;
    swallowClick = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);
  window.addEventListener('scroll', (e) => { if (e.target !== el) hideMenu(); }, true);
  window.addEventListener('resize', () => hideMenu());
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || el.hidden) return;
    e.preventDefault();
    hideMenu();
  }, true);
  return el;
}

// The first row names what the menu acts on; with onClick it opens details.
function buildHead({ glyph, title, sub, onClick }) {
  const head = document.createElement(onClick ? 'button' : 'div');
  if (onClick) head.type = 'button';
  head.className = 'ctx-head';
  head.innerHTML =
    `<span class="ctx-head-glyph">${escapeHtml(glyph)}</span>` +
    `<span class="ctx-head-text"><b>${escapeHtml(title)}</b>${escapeHtml(sub || '')}</span>` +
    (onClick ? icon('right') : '');
  if (onClick) head.addEventListener('click', () => { hideMenu(); onClick(); });
  return head;
}

// Item: { label, onClick,
//   icon    -- sprite icon name
//   symbol  -- text shape (list symbols)
//   checked -- true / false / 'mixed': membership check mark
//   danger  -- delete: needs a second press }
function buildItem(item) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ctx-item';
  const checkable = item.checked !== undefined;
  b.setAttribute('role', checkable ? 'menuitemcheckbox' : 'menuitem');
  if (checkable) {
    b.setAttribute('aria-checked', String(item.checked));
    b.classList.toggle('is-checked', item.checked === true);
    b.classList.toggle('is-mixed', item.checked === 'mixed');
  }
  if (item.danger) b.classList.add('danger');
  const lead = item.symbol !== undefined
    ? `<span class="ctx-symbol">${escapeHtml(item.symbol)}</span>`
    : (item.icon ? icon(item.icon) : '');
  b.innerHTML = lead + `<span class="ctx-label">${escapeHtml(item.label)}</span>` +
    (checkable ? `<span class="ctx-check">${icon('check')}</span>` : '');
  b.addEventListener('click', () => {
    const run = () => { hideMenu(); item.onClick(); };
    if (item.danger) armPress(b, run, 'もう一度で削除');
    else run();
  });
  return b;
}

// align: 'left' (default) anchors the menu's left edge at x -- for triggers
// near the left of the screen. 'right' anchors the menu's *right* edge at x
// instead, so it hangs toward the same side as its button.
// anchor: element the menu acts on; shown as selected while the menu is open.
function openMenu(x, y, items, { align = 'left', head = null, anchor = null } = {}) {
  const m = ensure();
  hideMenu();
  m.innerHTML = '';
  if (head) m.appendChild(buildHead(head));
  for (const item of items) m.appendChild(buildItem(item));
  m.hidden = false;
  m.scrollTop = 0;
  anchorEl = anchor;
  if (anchorEl) anchorEl.classList.add('menu-anchor');
  // position, keeping the menu on-screen (offset sizes ignore the pop-in scale)
  const width = m.offsetWidth, height = m.offsetHeight;
  const left = align === 'right' ? x - width : x;
  const px = Math.min(left, window.innerWidth - width - 8);
  const py = Math.min(y, window.innerHeight - height - 8);
  m.style.left = Math.max(8, px) + 'px';
  m.style.top = Math.max(8, py) + 'px';
}

function hideMenu() {
  if (anchorEl) { anchorEl.classList.remove('menu-anchor'); anchorEl = null; }
  if (el) el.hidden = true;
}

window.App = window.App || {};
window.App.Menu = { openMenu, hideMenu };

})();
