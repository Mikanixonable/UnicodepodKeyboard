// The controls of the output area: inside the output box (undo/redo, bulk
// mylist add/remove, clear) and the key row under it (copy/paste/caret/delete).

(function () {

const MyListMenu = window.App.MyListMenu;
const Toast = window.App.Toast;
const { icon, armPress, bindRepeat, distinctCodepoints } = window.App.Util;

const COPY_DONE_MS = 1100;

// Returns { update, flashCopyDone }: update() refreshes undo/redo
// availability after the output changed; flashCopyDone() shows the result of
// a copy on the button itself.
function init({ output, mylists }) {
  const $ = (s) => document.querySelector(s);
  const undoBtn = $('#undo-btn');
  const redoBtn = $('#redo-btn');
  const copyBtn = $('#copy-btn');

  const update = () => {
    undoBtn.disabled = !output.canUndo;
    redoBtn.disabled = !output.canRedo;
  };

  const copyHtml = copyBtn.innerHTML;
  let copyTimer;
  const flashCopyDone = () => {
    copyBtn.classList.add('done');
    copyBtn.innerHTML = `${icon('check')}<span>コピー済</span>`;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copyBtn.classList.remove('done');
      copyBtn.innerHTML = copyHtml;
    }, COPY_DONE_MS);
  };

  copyBtn.addEventListener('click', () => output.copy());
  $('#paste-btn').addEventListener('click', () => output.paste());
  // press and hold repeats
  bindRepeat($('#caret-left-btn'), () => output.moveCaret(-1));
  bindRepeat($('#caret-right-btn'), () => output.moveCaret(1));
  bindRepeat($('#caret-up-btn'), () => output.moveCaretLine(-1));
  bindRepeat($('#caret-down-btn'), () => output.moveCaretLine(1));
  bindRepeat($('#del-btn'), () => output.deleteBackward());
  bindRepeat(undoBtn, () => { output.undo(); update(); });
  bindRepeat(redoBtn, () => { output.redo(); update(); });
  // two presses, like every delete
  $('#clear-btn').addEventListener('click', (e) => armPress(e.currentTarget, () => {
    output.clearAll();
    Toast.show('全削除しました', { onClick: () => { output.undo(); update(); } });
  }));

  // Bulk add/remove: every distinct codepoint currently in the output area.
  for (const [selector, mode] of [['#output-add-mylist-btn', 'add'], ['#output-remove-mylist-btn', 'remove']]) {
    $(selector).addEventListener('click', (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      MyListMenu.openForBulk(mylists, distinctCodepoints(output.ta.value), r.right, r.bottom + 6, mode, 'right');
    });
  }

  update();
  return { update, flashCopyDone };
}

window.App = window.App || {};
window.App.OutputBar = { init };

})();
