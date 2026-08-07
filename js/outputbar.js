(function () {

const { openMenu } = window.App.Menu;
const { distinctCodepoints } = window.App.Util;
const MyListMenu = window.App.MyListMenu;

function init({ output, mylists }) {
  const $ = (s) => document.querySelector(s);

  $('#copy-btn').addEventListener('click', () => output.copy());
  $('#paste-btn').addEventListener('click', () => output.paste());
  $('#caret-left-btn').addEventListener('click', () => output.moveCaret(-1));
  $('#caret-right-btn').addEventListener('click', () => output.moveCaret(1));
  $('#caret-up-btn').addEventListener('click', () => output.moveCaretLine(-1));
  $('#caret-down-btn').addEventListener('click', () => output.moveCaretLine(1));
  $('#del-btn').addEventListener('click', () => output.deleteBackward());
  $('#clear-btn').addEventListener('click', () => output.clearAll());
  $('#undo-btn').addEventListener('click', () => output.undo());
  $('#redo-btn').addEventListener('click', () => output.redo());

  // Bulk add/remove: every distinct codepoint currently in the output area,
  // to/from whichever mylist the user picks from the popup menu.
  function openOutputMyListMenu(x, y, mode, align) {
    MyListMenu.openForBulk(mylists, distinctCodepoints(output.ta.value), x, y, mode, align);
  }
  $('#output-add-mylist-btn').addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    openOutputMyListMenu(r.left, r.bottom + 6, 'add');
  });
  $('#output-remove-mylist-btn').addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    openOutputMyListMenu(r.left, r.bottom + 6, 'remove');
  });

  // Mobile: the two buttons above are hidden (see .output-bar .btn-group in
  // the max-width:768px media query) in favor of a single combined ★ button
  // in the top bar; tapping it offers the 追加/削除 choice first, then
  // chains into the same per-mylist menu as the desktop buttons. It sits at
  // the top bar's right edge, so the menu is right-aligned (anchored at the
  // button's right edge, hanging down-left) to match.
  $('#mobile-mylist-btn').addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = r.right, y = r.bottom + 6;
    openMenu(x, y, [
      { label: '★＋ 全て追加', onClick: () => openOutputMyListMenu(x, y, 'add', 'right') },
      { label: '★－ 全て削除', onClick: () => openOutputMyListMenu(x, y, 'remove', 'right') },
    ], { align: 'right' });
  });

  // Mobile: undo/redo are likewise hidden from .output-bar (see the
  // max-width:768px media query) in favor of one combined ↺ button in the
  // top bar, offering the choice first -- same pattern as ★ above. This one
  // sits at the top bar's left edge, so the menu stays left-aligned (the
  // default).
  $('#mobile-undo-redo-btn').addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    openMenu(r.left, r.bottom + 6, [
      { label: '↶ 元に戻す', onClick: () => output.undo() },
      { label: '↷ やり直す', onClick: () => output.redo() },
    ]);
  });
}

window.App = window.App || {};
window.App.OutputBar = { init };

})();
