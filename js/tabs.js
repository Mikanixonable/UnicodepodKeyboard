(function () {

const UrlState = window.App.UrlState;

// ---- main mode tabs (符号表/文字リスト/Unicode Art/文字変換) ----
// 入力内容, 入力履歴 and マイリスト used to be tabs of their own; their old
// `mode` values still open the 文字リスト tab.
const ALIASES = { current: 'lists', history: 'lists', fav: 'lists' };
class Tabs {
  constructor({ onChange }) {
    this.onChange = onChange;
    this.tabs = document.querySelectorAll('.mode-tab');
    this.panels = {
      all: document.querySelector('#panel-all'), lists: document.querySelector('#panel-lists'),
      art: document.querySelector('#panel-art'), convert: document.querySelector('#panel-convert'),
    };
    this.currentMode = 'all';

    this.tabs.forEach((t) => t.addEventListener('click', () => this.setMode(t.dataset.mode)));

    window.addEventListener('hashchange', () => {
      const raw = UrlState.get('mode');
      const mode = ALIASES[raw] || raw;
      if (mode && mode !== this.currentMode && this.panels[mode]) this.setMode(mode, false);
    });

    this.setMode(UrlState.get('mode') || 'all');
  }

  setMode(mode, updateUrl = true) {
    mode = ALIASES[mode] || mode;
    if (!this.panels[mode]) return;
    this.currentMode = mode;
    this.tabs.forEach((x) => x.classList.toggle('active', x.dataset.mode === mode));
    for (const key in this.panels) this.panels[key].hidden = mode !== key;
    if (this.onChange) this.onChange(mode);
    if (updateUrl) UrlState.set('mode', mode);
  }

  get current() { return this.currentMode; }
}

window.App = window.App || {};
window.App.Tabs = { Tabs };

})();
