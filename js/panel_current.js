(function () {

const CharBoard = window.App.CharBoard;
const { distinctCodepoints } = window.App.Util;

// 「入力内容」タブ: 出力欄で現在使われている文字を表示する。
window.App.CurrentPanel = class CurrentPanel {
  constructor(el, deps) {
    this.el = el;
    this.deps = deps;
    const { onInsert, onDetail, onReveal, onAddMenu } = deps;
    CharBoard.bind(el, onInsert, (cp, x, y) => [
      { label: '詳細を表示', onClick: () => onDetail(cp) },
      { label: '符号表', onClick: () => onReveal(cp) },
      { label: 'マイリストへ追加…', onClick: () => onAddMenu(cp, x, y) },
    ]);
  }

  render(text) {
    const { mylists, colorMode, favHighlight } = this.deps;
    CharBoard.render(this.el, distinctCodepoints(text), {
      mylists, colorMode,
      emptyHtml: '出力欄に文字を入力すると、ここに使われている文字が表示されます。',
      highlight: favHighlight.get(),
    });
  }
};

})();
