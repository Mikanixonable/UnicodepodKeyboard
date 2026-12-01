(function () {

const Board = window.App.Board;
const Toast = window.App.Toast;
const MyListMenu = window.App.MyListMenu;
const { LIST_SYMBOLS } = window.App.MyLists;
const { openMenu } = window.App.Menu;
const { escapeHtml, icon, nextListName, distinctCodepoints } = window.App.Util;

// 「文字リスト」タブ: 入力内容・入力履歴・文字マイリストを横並びのチップで
// 切り替える。どれも「文字の一覧」なので同じ操作で扱う。選択中のビューは
// セッション限り。
window.App.ListsPanel = class ListsPanel {
  constructor(rootEl, deps) {
    this.deps = deps;
    const { mylists, history, onInsert } = deps;
    this.view = 'output'; // 'output' / 'history' / a mylist id
    this.chips = rootEl.querySelector('#list-chips');
    this.board = rootEl.querySelector('#list-board');
    this.moreBtn = rootEl.querySelector('#mylist-more');

    rootEl.querySelector('#mylist-add').addEventListener('click', () => {
      const name = window.prompt('新しいマイリスト名を入力してください', nextListName(mylists.lists));
      if (!name) return;
      this.setView(mylists.createList(name).id);
    });
    this.moreBtn.addEventListener('click', (e) => this.openListMenu(e.currentTarget.getBoundingClientRect()));
    Board.bindChars(this.board, onInsert, (cp, x, y, anchor) => this.openCharMenu(cp, x, y, anchor));

    mylists.subscribe(() => this.render());
    history.subscribe(() => this.renderBoard());
  }

  entries() {
    return [
      { id: 'output', label: '入力内容', iconName: 'text' },
      { id: 'history', label: '履歴', iconName: 'clock' },
      ...this.deps.mylists.lists.map((list) => ({ id: list.id, label: list.name, symbol: list.icon })),
    ];
  }

  setView(view) {
    this.view = view;
    if (this.deps.mylists.findList(view)) this.deps.mylists.setActive(view);
    this.render();
  }

  render() {
    this.renderChips();
    this.renderBoard();
  }

  renderChips() {
    const scrollLeft = this.chips.scrollLeft;
    this.chips.innerHTML = '';
    for (const entry of this.entries()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.classList.toggle('active', entry.id === this.view);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(entry.id === this.view));
      b.innerHTML = (entry.iconName ? icon(entry.iconName) : `<span class="chip-symbol">${escapeHtml(entry.symbol)}</span>`) +
        `<span>${escapeHtml(entry.label)}</span>`;
      b.addEventListener('click', () => this.setView(entry.id));
      this.chips.appendChild(b);
    }
    this.chips.scrollLeft = scrollLeft;
    const list = this.deps.mylists.findList(this.view);
    // 入力内容 mirrors the output and お気に入り is fixed: nothing to manage
    this.moreBtn.disabled = this.view === 'output' || !!(list && list.builtIn);
  }

  renderBoard() {
    const { mylists, history, colorMode, getOutputText } = this.deps;
    let list;
    let emptyHtml;
    if (this.view === 'output') {
      list = distinctCodepoints(getOutputText());
      emptyHtml = '出力部に文字を入力すると、ここに使われている文字が表示されます。';
    } else if (this.view === 'history') {
      list = history.list;
      emptyHtml = '入力履歴はまだありません。<br>文字を入力すると、ここに新しい順で表示されます。';
    } else {
      const found = mylists.findList(this.view) || mylists.activeList;
      this.view = found.id;
      list = found.items;
      emptyHtml = `${escapeHtml(found.icon)} ${escapeHtml(found.name)} はまだありません。<br>文字を右クリック（または長押し）して追加してください。`;
    }
    Board.renderChars(this.board, list, { mylists, colorMode, emptyHtml });
  }

  openCharMenu(cp, x, y, anchor) {
    const { mylists, history, onDetail, onReveal } = this.deps;
    const view = this.view;
    const extras = [{ label: '符号表で表示', icon: 'locate', onClick: () => onReveal(cp) }];
    if (view === 'history') {
      extras.push({
        label: '履歴から削除', icon: 'trash', danger: true,
        onClick: () => {
          const before = [...history.list];
          history.remove(cp);
          Toast.show('履歴から削除しました', { onClick: () => history.restore(before) });
        },
      });
    }
    if (mylists.findList(view)) {
      // move() works on the active list, which is the one shown
      extras.push(
        { label: '前へ移動', icon: 'left', onClick: () => { mylists.setActive(view); mylists.move(cp, -1); } },
        { label: '次へ移動', icon: 'right', onClick: () => { mylists.setActive(view); mylists.move(cp, 1); } },
      );
    }
    MyListMenu.openForChar({ mylists, cp, x, y, anchor, onDetail, extras });
  }

  // The "…" button: actions on the list being shown.
  openListMenu(rect) {
    const { mylists, history } = this.deps;
    const x = rect.right, y = rect.bottom + 6;
    if (this.view === 'history') {
      openMenu(x, y, [{
        label: '履歴を消去', icon: 'trash', danger: true,
        onClick: () => {
          const before = [...history.list];
          history.clear();
          Toast.show('履歴を消去しました', { onClick: () => history.restore(before) });
        },
      }], { align: 'right' });
      return;
    }
    const list = mylists.findList(this.view);
    if (!list || list.builtIn) return;
    openMenu(x, y, [
      {
        label: '名前を変更', icon: 'edit',
        onClick: () => {
          const name = window.prompt('新しい名前を入力してください', list.name);
          if (name) mylists.renameList(list.id, name);
        },
      },
      {
        label: 'リスト印を変更', icon: 'star',
        onClick: () => openMenu(x, y, LIST_SYMBOLS.map((symbol) => ({
          symbol,
          label: `印を ${symbol} にする`,
          checked: list.icon === symbol,
          onClick: () => mylists.setIcon(list.id, symbol),
        })), { align: 'right' }),
      },
      {
        label: 'このリストを削除', icon: 'trash', danger: true,
        onClick: () => {
          const index = mylists.lists.findIndex((l) => l.id === list.id);
          const snapshot = { id: list.id, name: list.name, icon: list.icon, items: [...list.items], builtIn: list.builtIn };
          mylists.removeList(list.id);
          this.setView('favorites');
          Toast.show(`「${list.name}」を削除しました`, {
            onClick: () => { mylists.restoreList(snapshot, index); this.setView(snapshot.id); },
          });
        },
      },
    ], { align: 'right' });
  }
};

})();
