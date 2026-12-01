// Menus that put characters into mylists. Every place uses the same check rows,
// and every change can be undone from the notice.

(function () {

const D = window.App.Data;
const { openMenu } = window.App.Menu;
const Toast = window.App.Toast;

// Check rows: which lists contain cp. Choosing a row toggles it.
function membershipItems(mylists, cp) {
  return mylists.lists.map((list) => ({
    symbol: list.icon,
    label: list.name,
    checked: mylists.hasIn(list.id, cp),
    onClick: () => {
      const wasPresent = mylists.hasIn(list.id, cp);
      const before = [...list.items];
      mylists.toggleIn(list.id, cp);
      Toast.show(`${list.icon} ${list.name}${wasPresent ? 'から削除' : 'に追加'}しました`,
        { onClick: () => mylists.setItems(list.id, before) });
    },
  }));
}

function openForCp(mylists, cp, x, y) {
  openMenu(x, y, membershipItems(mylists, cp));
}

// The menu of one character: its head opens the detail sheet, then the list
// rows, then whatever the board it came from adds (extras).
function openForChar({ mylists, cp, x, y, anchor = null, onDetail, extras = [] }) {
  const block = D.blockOf(cp);
  const blockName = block ? (D.blockLabel(block.n).ja || block.n) : '未割り当て';
  openMenu(x, y, membershipItems(mylists, cp).concat(extras), {
    anchor,
    head: {
      glyph: D.controlAbbr(cp) || D.glyphFor(cp),
      title: `U+${D.hex(cp)}`,
      sub: `${blockName}・詳細を見る`,
      onClick: () => onDetail(cp),
    },
  });
}

// Bulk add/remove of cps. The whole operation is one setItems() call, so one
// undo restores the exact previous order and content.
function openForBulk(mylists, cps, x, y, mode, align = 'right') {
  if (!cps.length) { Toast.show('出力部が空です'); return; }
  const adding = mode === 'add';
  const items = mylists.lists.map((list) => {
    const present = cps.filter((cp) => list.set.has(cp)).length;
    return {
      symbol: list.icon,
      label: `${list.name}${adding ? 'へ追加' : 'から削除'}`,
      checked: present === 0 ? false : (present === cps.length ? true : 'mixed'),
      onClick: () => {
        const before = [...list.items];
        const targets = new Set(cps);
        const next = adding
          ? before.concat(cps.filter((cp) => !list.set.has(cp)))
          : before.filter((cp) => !targets.has(cp));
        const changed = Math.abs(next.length - before.length);
        if (!changed) {
          Toast.show(adding ? '追加する新しい文字はありません' : '削除できる文字はありません');
          return;
        }
        mylists.setItems(list.id, next);
        Toast.show(`${list.icon} ${list.name}: ${changed} 文字を${adding ? '追加' : '削除'}しました`,
          { onClick: () => mylists.setItems(list.id, before) });
      },
    };
  });
  openMenu(x, y, items, {
    align,
    head: { glyph: '★', title: adding ? '一括追加' : '一括削除', sub: '出力部の文字' },
  });
}

window.App = window.App || {};
window.App.MyListMenu = { membershipItems, openForCp, openForChar, openForBulk };

})();
