// 「出力部へ入れたものは履歴に残る」というアプリ規約の唯一の実装。

(function () {

const { distinctCodepoints } = window.App.Util;

class Inserter {
  constructor({ output, history }) {
    this.output = output;
    this.history = history;
    // クラス外へ渡してもレシーバを失わないよう、メソッドをインスタンスに束縛する。
    this.insertCp = this.insertCp.bind(this);
    this.insertText = this.insertText.bind(this);
    this.recordText = this.recordText.bind(this);
    this.transformSelection = this.transformSelection.bind(this);
  }

  insertCp(cp) {
    this.output.insert(String.fromCodePoint(cp));
    this.history.record(cp);
  }

  insertText(text) {
    this.output.insert(text);
    for (const cp of distinctCodepoints(text)) this.history.record(cp);
  }

  recordText(text) {
    for (const cp of distinctCodepoints(text)) this.history.record(cp);
  }

  transformSelection(fn) {
    const res = this.output.transformSelection(fn);
    if (res.text !== null) this.recordText(res.text);
    return res;
  }
}

window.App = window.App || {};
window.App.Inserter = { Inserter };

})();
