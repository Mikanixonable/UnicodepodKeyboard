(function () {

// Switch the glyph font between the system stack and installed Noto fonts.
function setupFontToggle() {
  const KEY = 'unicode-app:font:v1';
  const FONTS = ['system', 'noto', 'extended'];
  const opts = document.querySelectorAll('.font-opt');
  const cur = () => FONTS.includes(document.documentElement.dataset.font) ? document.documentElement.dataset.font : 'extended';
  const apply = (font) => {
    document.documentElement.dataset.font = font;
    window.App.Util.storage.set(KEY, font);
    opts.forEach((o) => o.classList.toggle('active', o.dataset.font === font));
  };
  opts.forEach((o) => o.addEventListener('click', () => apply(o.dataset.font)));
  apply(cur());
}

// Light/dark theme switch (see the [data-theme] rules in css/styles.css and
// the pre-paint <script> in index.html's <head>). Unlike setupFontToggle,
// an unset choice isn't forced to one value -- it just follows the OS via
// prefers-color-scheme until the user actually picks a button, at which
// point that pick is saved and always wins.
function setupThemeToggle() {
  const KEY = 'unicode-app:theme:v1';
  const THEMES = ['light', 'dark'];
  const opts = document.querySelectorAll('.theme-opt');
  const stored = () => THEMES.includes(document.documentElement.dataset.theme) ? document.documentElement.dataset.theme : null;
  const systemTheme = () => (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
  const render = () => {
    const theme = stored() || systemTheme();
    opts.forEach((o) => o.classList.toggle('active', o.dataset.themeOpt === theme));
  };
  const apply = (theme) => {
    document.documentElement.dataset.theme = theme;
    window.App.Util.storage.set(KEY, theme);
    render();
  };
  opts.forEach((o) => o.addEventListener('click', () => apply(o.dataset.themeOpt)));
  render();
}

// OFF/ON toggle for お気に入り強調 (see favhighlight.js) -- same button-group
// pattern as setupFontToggle, just backed by the FavHighlight store instead
// of a plain localStorage key so other code can subscribe to changes.
function setupFavHighlightToggle(favHighlight) {
  const opts = document.querySelectorAll('.fav-highlight-opt');
  const render = () => {
    const on = favHighlight.get();
    opts.forEach((o) => o.classList.toggle('active', (o.dataset.favHighlight === 'on') === on));
  };
  opts.forEach((o) => o.addEventListener('click', () => favHighlight.set(o.dataset.favHighlight === 'on')));
  favHighlight.subscribe(render);
  render();
}

// Font toggle, theme toggle, and お気に入りハイライト toggle are three
// independent button groups: each only touches its own DOM (.font-opt /
// .theme-opt / .fav-highlight-opt), its own localStorage key (font/theme)
// or its own store (favHighlight), and none reads state from any other
// module's initialization. So unlike most of app.js's setup order, calling
// all three together here (rather than at their original, separate call
// sites) is safe.
function init({ favHighlight }) {
  setupFontToggle();
  setupThemeToggle();
  setupFavHighlightToggle(favHighlight);
}

window.App = window.App || {};
window.App.DisplaySettings = { init };

})();
