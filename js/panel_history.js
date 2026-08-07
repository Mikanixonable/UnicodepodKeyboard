(function () {

const CharBoard = window.App.CharBoard;

// 「入力履歴」タブ: 最近入力した文字を新しい順に表示する。
window.App.HistoryPanel = class HistoryPanel {
  constructor(el, deps) {
    this.el = el;
    this.deps = deps;
    const { history, onInsert, onDetail, onReveal, onAddMenu } = deps;
    CharBoard.bind(el, onInsert, (cp, x, y) => [
      { label: '詳細を表示', onClick: () => onDetail(cp) },
      { label: '符号表', onClick: () => onReveal(cp) },
      { label: 'マイリストへ追加…', onClick: () => onAddMenu(cp, x, y) },
      { label: '履歴から削除', onClick: () => history.remove(cp) },
    ]);
    history.subscribe(() => this.render());

    document.querySelector('#clear-history').addEventListener('click', () => {
      if (history.list.length) history.clear();
    });
  }

  render() {
    const { history, mylists, colorMode, favHighlight } = this.deps;
    CharBoard.render(this.el, history.list, {
      mylists, colorMode,
      emptyHtml: '入力履歴はまだありません。<br>文字を入力すると、ここに新しい順で表示されます。',
      highlight: favHighlight.get(),
    });
  }
};

})();
