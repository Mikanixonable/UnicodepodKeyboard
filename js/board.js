(function () {

const D = window.App.Data;
const { openMenu } = window.App.Menu;
const { markHtml } = window.App.Grid;
const { escapeHtml, bindLongPressMenu } = window.App.Util;

// Render a list of codepoints as a clickable keyboard (the 文字リスト tab):
// the same cells as the 符号表 table. List marks and code points are shown or
// hidden by body classes, so those switches need no re-render.
function renderChars(el, list, { mylists, colorMode, emptyHtml }) {
  if (!list.length) {
    el.innerHTML = `<p class="fav-empty">${emptyHtml}</p>`;
    return;
  }
  const mode = colorMode.get();
  const wrap = document.createElement('div');
  wrap.className = 'fav-grid';
  for (const cp of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cell';
    b.dataset.cp = cp;
    b.dataset.group = D.groupForMode(mode, cp) || '';
    const controlAbbr = D.controlAbbr(cp);
    if (controlAbbr) b.classList.add('control');
    else if (D.isBlankGlyph(cp)) b.classList.add('blank');
    b.innerHTML =
      `<span class="glyph">${controlAbbr || escapeHtml(D.glyphFor(cp))}</span>` +
      `<span class="cp">${D.hex(cp)}</span>` +
      markHtml(mylists, cp);
    wrap.appendChild(b);
  }
  el.replaceChildren(wrap);
}

// Shared long-press-vs-tap wiring: resolve the tapped/long-pressed element to
// a payload (a codepoint, or an arbitrary id), then dispatch to onTap or
// onMenu.
function bindBoard(root, resolve, onTap, onMenu) {
  bindLongPressMenu(root, { resolve, onTap, onMenu, suppressOnCancel: true });
}

// Tap-to-insert + long-press/right-click on a char keyboard.
// onMenu(cp, x, y, cellElement) opens the menu.
function bindChars(root, onTap, onMenu) {
  const resolve = (t) => { const b = t.closest('.cell[data-cp]'); return b ? Number(b.dataset.cp) : null; };
  bindBoard(root, resolve, onTap,
    (cp, x, y) => onMenu(cp, x, y, root.querySelector(`.cell[data-cp="${cp}"]`)));
}

// The same for tiles keyed by an arbitrary data attribute -- shared by the
// Unicode Art tiles (data-art-id) and the パターン工房 tiles (data-pattern-id).
function bindTiles(root, selector, dataKey, activate, menuItems) {
  const resolve = (t) => { const el = t.closest(selector); return el ? el.dataset[dataKey] : null; };
  bindBoard(root, resolve, activate, (id, x, y) => openMenu(x, y, menuItems(id, x, y)));
}

window.App = window.App || {};
window.App.Board = { renderChars, bindChars, bindTiles };

})();
