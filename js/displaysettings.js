// The 表示 sidebar: font, theme, the two on/off switches, and the sliding lens
// of the segmented controls.

(function () {

const { storage, bindSlidingLens } = window.App.Util;

const CODE_KEY = 'unicode-app:show-codepoints:v1';

// Switch the glyph font between the system stack and installed Noto fonts.
function setupFontToggle() {
  const KEY = 'unicode-app:font:v1';
  const FONTS = ['system', 'noto', 'extended'];
  const opts = document.querySelectorAll('.font-opt');
  const cur = () => FONTS.includes(document.documentElement.dataset.font) ? document.documentElement.dataset.font : 'extended';
  const apply = (font) => {
    document.documentElement.dataset.font = font;
    storage.set(KEY, font);
    opts.forEach((o) => o.classList.toggle('active', o.dataset.font === font));
  };
  opts.forEach((o) => o.addEventListener('click', () => apply(o.dataset.font)));
  apply(cur());
}

// auto/light/dark theme. "auto" removes the explicit attribute so the OS media
// query takes over again, and stores an empty choice (the pre-paint script in
// index.html ignores it).
function setupThemeToggle() {
  const KEY = 'unicode-app:theme:v1';
  const THEMES = ['light', 'dark'];
  const opts = document.querySelectorAll('.theme-opt');
  const stored = () => {
    const v = storage.get(KEY, null);
    return THEMES.includes(v) ? v : null;
  };
  const render = () => {
    const current = stored() || 'auto';
    opts.forEach((o) => o.classList.toggle('active', o.dataset.themeOpt === current));
  };
  const apply = (theme) => {
    if (theme === 'auto') {
      delete document.documentElement.dataset.theme;
      storage.set(KEY, '');
    } else {
      document.documentElement.dataset.theme = theme;
      storage.set(KEY, theme);
    }
    render();
  };
  opts.forEach((o) => o.addEventListener('click', () => apply(o.dataset.themeOpt)));
  render();
}

function setSwitch(btn, on) {
  btn.setAttribute('aria-checked', String(on));
  btn.classList.toggle('on', on);
}

// コードポイント: hidden by default. リスト印: the FavHighlight store. Both are
// applied as body classes, so cells need no re-render to hide them.
function setupSwitches(favHighlight) {
  const codeToggle = document.querySelector('#code-toggle');
  const markToggle = document.querySelector('#mark-toggle');
  const applyCode = (on) => {
    document.body.classList.toggle('show-cp', on);
    setSwitch(codeToggle, on);
    storage.set(CODE_KEY, on ? '1' : '0');
  };
  const applyMarks = (on) => {
    document.body.classList.toggle('show-marks', on);
    setSwitch(markToggle, on);
  };
  codeToggle.addEventListener('click', () => applyCode(!document.body.classList.contains('show-cp')));
  markToggle.addEventListener('click', () => favHighlight.set(!favHighlight.get()));
  favHighlight.subscribe(applyMarks);
  applyCode(storage.get(CODE_KEY, '0') === '1');
  applyMarks(favHighlight.get());
}

// Call after the move sidebar exists: its tabs are one of the segments.
function init({ favHighlight }) {
  setupFontToggle();
  setupThemeToggle();
  setupSwitches(favHighlight);
  for (const el of document.querySelectorAll('.tab-bar, .theme-toggle, .font-toggle, .art-subtabs, .block-sidebar-tabs'))
    bindSlidingLens(el);
}

window.App = window.App || {};
window.App.DisplaySettings = { init };

})();
