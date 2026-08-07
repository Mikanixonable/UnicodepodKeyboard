(function () {

const CharBoard = window.App.CharBoard;
const { escapeHtml, nextListName } = window.App.Util;

// 「マイリスト」タブ: リスト選択・作成・名前変更・削除・文字ボード描画。
window.App.MyListPanel = class MyListPanel {
  constructor(rootEl, deps) {
    this.rootEl = rootEl;
    this.deps = deps;
    const { mylists, onInsert, onDetail, onReveal } = deps;

    this.favBoard = rootEl.querySelector('#fav-board');
    this.mylistSelect = rootEl.querySelector('#mylist-select');
    this.mylistAddBtn = rootEl.querySelector('#mylist-add');
    this.mylistRenameBtn = rootEl.querySelector('#mylist-rename');
    this.mylistDeleteBtn = rootEl.querySelector('#mylist-delete');
    this.mylistStatus = rootEl.querySelector('#mylist-status');

    this.mylistSelect.addEventListener('change', () => { mylists.setActive(this.mylistSelect.value); });
    this.mylistAddBtn.addEventListener('click', () => {
      const suggested = nextListName(mylists.lists);
      const name = window.prompt('新しいマイリスト名を入力してください', suggested);
      if (!name) return;
      mylists.createList(name);
    });
    this.mylistRenameBtn.addEventListener('click', () => {
      const active = mylists.activeList;
      if (!active || active.builtIn) return;
      const name = window.prompt('新しい名前を入力してください', active.name);
      if (!name) return;
      mylists.renameList(active.id, name);
    });
    this.mylistDeleteBtn.addEventListener('click', () => {
      const active = mylists.activeList;
      if (!active || !mylists.canDeleteActive()) return;
      if (!window.confirm(`「${active.name}」を削除しますか？`)) return;
      mylists.removeList(active.id);
    });

    CharBoard.bind(this.favBoard, onInsert, (cp) => [
      { label: '詳細を表示', onClick: () => onDetail(cp) },
      { label: '符号表', onClick: () => onReveal(cp) },
      { label: '← 前へ移動', onClick: () => mylists.move(cp, -1) },
      { label: '次へ移動 →', onClick: () => mylists.move(cp, 1) },
      { label: `${mylists.activeList.icon} ${mylists.activeList.name}から外す`, onClick: () => mylists.remove(cp) },
    ]);
  }

  renderMyListControls() {
    const { mylists } = this.deps;
    this.mylistSelect.innerHTML = mylists.lists.map((list) => {
      const label = `${list.icon} ${list.name}`;
      return `<option value="${list.id}">${escapeHtml(label)}</option>`;
    }).join('');
    this.mylistSelect.value = mylists.activeId;
    const active = mylists.activeList;
    this.mylistStatus.textContent = `${active.icon} ${active.name} ・ ${active.items.length} 件`;
    this.mylistDeleteBtn.disabled = !mylists.canDeleteActive();
    this.mylistDeleteBtn.title = mylists.canDeleteActive() ? `${active.name} を削除` : 'お気に入りは削除できません';
    this.mylistRenameBtn.disabled = active.builtIn;
    this.mylistRenameBtn.title = active.builtIn ? 'お気に入りは名前を変更できません' : `${active.name} の名前を変更`;
  }

  // false: every item shown here is already a member of whichever list is
  // active (お気に入り or another マイリスト), so highlighting them all
  // would just be noise -- see CharBoard.render's `highlight` param.
  drawFav() {
    const { mylists, colorMode } = this.deps;
    CharBoard.render(this.favBoard, mylists.activeList.items, {
      mylists, colorMode,
      emptyHtml: `${mylists.activeLabel} はまだありません。<br>文字を右クリック（または長押し）して「${mylists.activeLabel}に追加」してください。`,
      highlight: false,
    });
  }

  render() {
    this.drawFav();
    this.renderMyListControls();
  }
};

})();
