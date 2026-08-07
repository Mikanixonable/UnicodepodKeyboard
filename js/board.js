(function () {

const D = window.App.Data;
const { openMenu } = window.App.Menu;
const { escapeHtml, bindLongPressMenu } = window.App.Util;

// Render a list of codepoints as a clickable keyboard (mylist / history).
// `highlight` controls the fav-star box-shadow (see .cell.fav): callers
// showing a mylist's own contents (お気に入り or another マイリスト) pass
// false, since every item there is trivially "favorited" by definition and
// highlighting all of them is just noise -- only 符号表/入力内容/入力履歴
// respect the actual お気に入り強調 setting.
function renderChars(el, list, opts) {
  const { mylists, colorMode, emptyHtml, highlight = true } = opts;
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
    b.className = 'cell' + (highlight && mylists.has(cp) ? ' fav' : '');
    b.dataset.cp = cp;
    b.dataset.group = D.groupForMode(mode, cp) || '';
    b.dataset.badge = mylists.activeList.icon;
    b.style.setProperty('--list-badge-color', mylists.activeList.icon === '★' ? 'var(--fav)' : 'var(--accent)');
    const controlAbbr = D.controlAbbr(cp);
    if (controlAbbr) b.classList.add('control');
    b.innerHTML = `<span class="glyph">${controlAbbr || escapeHtml(D.glyphFor(cp))}</span><span class="cp">U+${D.hex(cp)}</span>`;
    wrap.appendChild(b);
  }
  el.replaceChildren(wrap);
}

// Shared long-press-vs-tap wiring: resolve the tapped/long-pressed element to
// a payload (a codepoint, or an arbitrary id), then dispatch to onTap or a
// context menu built from menuItems.
function bindBoard(root, resolve, onTap, menuItems) {
  bindLongPressMenu(root, {
    resolve,
    onTap: onTap,
    onMenu: (payload, x, y) => openMenu(x, y, menuItems(payload, x, y)),
  });
}

// Wire tap-to-insert + long-press/right-click menu on a char keyboard.
function bindChars(root, onTap, menuItems) {
  bindBoard(root, (t) => { const b = t.closest('.cell[data-cp]'); return b ? Number(b.dataset.cp) : null; }, onTap, menuItems);
}

// Same long-press-vs-tap pattern as bindChars, keyed by an arbitrary
// data attribute instead of data-cp -- shared by the Unicode Art tiles
// (data-art-id) and the パターン工房 tiles (data-pattern-id).
function bindTiles(root, selector, dataKey, activate, menuItems) {
  bindBoard(root, (t) => { const el = t.closest(selector); return el ? el.dataset[dataKey] : null; }, activate, menuItems);
}

window.App = window.App || {};
window.App.Board = { renderChars, bindChars, bindTiles };

})();
