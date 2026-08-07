(function () {

const UrlState = window.App.UrlState;

// ---- main mode tabs (符号表/入力内容/入力履歴/マイリスト/Unicode Art/文字変換) ----
class Tabs {
  constructor({ onChange }) {
    this.onChange = onChange;
    this.tabs = document.querySelectorAll('.mode-tab');
    this.panels = {
      all: document.querySelector('#panel-all'), current: document.querySelector('#panel-current'),
      history: document.querySelector('#panel-history'), fav: document.querySelector('#panel-fav'),
      art: document.querySelector('#panel-art'), convert: document.querySelector('#panel-convert'),
    };
    this.currentMode = 'all';

    this.tabs.forEach((t) => t.addEventListener('click', () => this.setMode(t.dataset.mode)));

    window.addEventListener('hashchange', () => {
      const mode = UrlState.get('mode');
      if (mode && mode !== this.currentMode && this.panels[mode]) this.setMode(mode, false);
    });

    this.setMode(UrlState.get('mode') || 'all');
  }

  setMode(mode, updateUrl = true) {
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
