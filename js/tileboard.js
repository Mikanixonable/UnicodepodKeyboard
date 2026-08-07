(function () {

const { openMenu } = window.App.Menu;
const { bindLongPressMenu } = window.App.Util;

// Same long-press-vs-tap pattern as CharBoard.bind, keyed by an arbitrary
// data attribute instead of data-cp -- shared by the Unicode Art tiles
// (data-art-id) and the パターン工房 tiles (data-pattern-id).
function bind(root, selector, dataKey, activate, menuItems) {
  bindLongPressMenu(root, {
    resolve: (t) => { const el = t.closest(selector); return el ? el.dataset[dataKey] : null; },
    onTap: activate,
    onMenu: (id, x, y) => openMenu(x, y, menuItems(id, x, y)),
  });
}

window.App = window.App || {};
window.App.TileBoard = { bind };

})();
