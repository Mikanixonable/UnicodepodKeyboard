(function () {

const { openMenu } = window.App.Menu;
const Toast = window.App.Toast;

function openForCp(mylists, cp, x, y) {
  const items = [];
  for (const list of mylists.lists) {
    const label = mylists.hasIn(list.id, cp)
      ? `${list.icon} ${list.name} から外す`
      : `${list.icon} ${list.name} に追加`;
    items.push({ label, onClick: () => mylists.toggleIn(list.id, cp) });
  }
  openMenu(x, y, items);
}

// Bulk add/remove: every distinct codepoint currently in the output area,
// to/from whichever mylist the user picks from the popup menu.
function openForBulk(mylists, cps, x, y, mode, align) {
  const items = mylists.lists.map((list) => ({
    label: `${list.icon} ${list.name}${mode === 'add' ? 'へ追加' : 'から削除'}`,
    onClick: () => {
      if (!cps.length) return;
      for (const cp of cps) {
        if (mode === 'add') mylists.addTo(list.id, cp);
        else mylists.removeFrom(list.id, cp);
      }
      Toast.show(mode === 'add' ? `${cps.length} 文字を追加しました` : `${cps.length} 文字を削除しました`);
    },
  }));
  openMenu(x, y, items, { align });
}

window.App = window.App || {};
window.App.MyListMenu = { openForCp, openForBulk };

})();
