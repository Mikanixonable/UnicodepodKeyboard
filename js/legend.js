// Color-mode legend: swatch labels for whichever color-coding mode is active,
// plus the self-contained widget (mode buttons + matching legend) in the left
// sidebar. The move sidebar reuses legendHtmlFor for its filter chips.

(function () {

const D = window.App.Data;

// Legend content depends on the current color-coding mode, so the grid,
// boards, and block picker all read it from a single place.
function legendHtmlFor(mode) {
  if (mode === 'none') {
    return '<span class="legend-item legend-none">色分けなし（No coloring）</span>';
  }
  if (mode === 'ios') return window.App.PuaEnv.legendHtml();
  if (mode === 'age') {
    // Version name + year range are already combined into one string (e.g.
    // "v1.x(1991-1993)") -- a single label, not a ja/en pair, so it fits on
    // one line without duplicating the version number.
    return D.ERAS
      .map((e) => `<span class="legend-item"><span class="swatch" data-group="${e.key}"></span><span class="legend-label"><span class="legend-ja">${e.en}</span></span></span>`)
      .join('');
  }
  return Object.entries(D.GROUP_LABELS)
    .map(([g, [ja, en]]) =>
      `<span class="legend-item"><span class="swatch" data-group="${g}"></span><span class="legend-label"><span class="legend-ja">${ja}</span><span class="legend-en">${en}</span></span></span>`)
    .join('');
}

// Self-contained legend widget: the color-mode toggle (なし/種類/追加時期)
// plus the matching legend for whichever mode is active. Instantiate one per
// place the legend should appear (the shared bar above all four tabs, and
// the block picker popup) -- each re-renders itself on color-mode change.
class Legend {
  constructor(root, colorMode) {
    this.root = root;
    this.colorMode = colorMode;
    this.render();
    this.colorMode.subscribe(() => this.render());
  }

  render() {
    const mode = this.colorMode.get();
    this.root.innerHTML =
      `<div class="colormode-toggle" role="group" aria-label="色分け方式">
        <span class="colormode-label">色分け</span>
        <button type="button" class="colormode-opt" data-colormode="none">なし</button>
        <button type="button" class="colormode-opt" data-colormode="category">種類</button>
        <button type="button" class="colormode-opt" data-colormode="age">追加時期</button>
        <button type="button" class="colormode-opt" data-colormode="ios" title="私用領域が iOS の Discord / X で表示されるか">iOS表示</button>
      </div>
      <div class="legend-items">${legendHtmlFor(mode)}</div>`;
    for (const btn of this.root.querySelectorAll('.colormode-opt')) {
      btn.classList.toggle('active', btn.dataset.colormode === mode);
      btn.addEventListener('click', () => this.colorMode.set(btn.dataset.colormode));
    }
  }
}

window.App = window.App || {};
window.App.Legend = { Legend, legendHtmlFor };

})();
