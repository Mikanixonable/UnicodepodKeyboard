(function () {

const D = window.App.Data;
const { MyLists } = window.App.MyLists;
const { History } = window.App.History;
const { OutputArea } = window.App.Output;
const { Grid } = window.App.Grid;
const { BlockHeader } = window.App.BlockHeader;
const { Legend } = window.App.Legend;
const { BlockSidebar } = window.App.BlockSidebar;
const { DetailModal } = window.App.Modal;
const { ColorMode } = window.App.ColorMode;
const { FavHighlight } = window.App.FavHighlight;
const { BlockFavorites } = window.App.BlockFavorites;
const { UnicodeArt } = window.App.Artworks;
const { Inserter } = window.App.Inserter;
const { Tabs } = window.App.Tabs;
const { ArtLists } = window.App.ArtLists;
const { ArtPatterns } = window.App.ArtPatterns;
const Toast = window.App.Toast;
const ArtShare = window.App.ArtShare;
const MyListMenu = window.App.MyListMenu;
const {
  ListsPanel,
  OutputBar, ArtEditModal, ArtPanel, PatternEditModal, PatternPanel, ConvertPanel,
  DisplaySettings, MobileLayout,
} = window.App;

async function main() {
  await D.loadCore();

  const $ = (s) => document.querySelector(s);

  // ---- toast -------------------------------------------------------------
  Toast.init($('#toast'));

  // ---- stores --------------------------------------------------------
  const mylists = new MyLists();
  const history = new History();
  const colorMode = new ColorMode();
  const favHighlight = new FavHighlight();
  const blockFavorites = new BlockFavorites();
  const art = new UnicodeArt();
  const artLists = new ArtLists();
  const artPatterns = new ArtPatterns();
  let revealInAll = null;
  let drawers = null;
  let outputBar = null;
  let listsPanel = null;

  // ---- output area -------------------------------------------------------
  // Its onChange also fires during construction, before the views exist.
  const output = new OutputArea($('#output'), {
    countEl: $('#count'),
    onCopyDone: () => outputBar.flashCopyDone(),
    onPasteFail: () => Toast.show('クリップボードを読み取れませんでした（Cmd/Ctrl+V で貼付けてください）'),
    onChange: () => {
      if (outputBar) outputBar.update();
      if (listsPanel && listsPanel.view === 'output') listsPanel.renderBoard();
    },
  });
  // Every app-driven insertion records the character(s) into history.
  const inserter = new Inserter({ output, history });

  // ---- output controls (copy/paste/caret/delete/undo-redo/bulk lists) ----
  outputBar = OutputBar.init({ output, mylists });

  // ---- modal, block header, grid ----------------------------------------
  // color-mode buttons and legend in the 表示 sidebar
  new Legend($('#attr-legend'), colorMode);

  const modal = new DetailModal($('#modal'), {
    onInsert: inserter.insertCp,
    onReveal: (cp) => revealInAll && revealInAll(cp),
    onAddMenu: (cp, rect) => MyListMenu.openForCp(mylists, cp, rect.left + rect.width / 2, rect.bottom + 8),
    onCopyDone: () => Toast.show('コピーしました'),
    mylists,
  });
  const header = new BlockHeader($('#block-header'), {
    colorMode,
    onOpen: () => drawers.openRight(),
    onJump: (cp) => revealInAll && revealInAll(cp),
  });
  // The move sidebar is reachable from any tab, so jumping also switches to
  // 符号表 and closes the drawer it was picked from.
  const sidebar = new BlockSidebar($('#block-sidebar'), {
    onJump: (cp) => {
      revealInAll && revealInAll(cp);
      drawers && drawers.close();
    },
    colorMode,
    blockFavorites,
  });
  const grid = new Grid($('#grid'), {
    onInsert: inserter.insertCp,
    onCharMenu: (cp, x, y, anchor) => MyListMenu.openForChar({
      mylists, cp, x, y, anchor, onDetail: (c) => modal.open(c),
    }),
    mylists,
    colorMode,
    favHighlight,
    onTopCpChange: (cp) => { header.setTopCp(cp); sidebar.setTopCp(cp); },
  });

  // ---- 文字リスト panel (入力内容 / 履歴 / マイリスト) ------------------------
  listsPanel = new ListsPanel($('#panel-lists'), {
    mylists, history, colorMode,
    getOutputText: () => output.ta.value,
    onInsert: inserter.insertCp,
    onDetail: (cp) => modal.open(cp),
    onReveal: (cp) => revealInAll(cp),
  });
  colorMode.subscribe(() => listsPanel.renderBoard());
  favHighlight.subscribe(() => grid.rerender());
  listsPanel.render();

  // ---- Unicode Art edit modal (rewrite a saved work's whole text) --------
  const artEditModal = new ArtEditModal($('#art-edit-modal'), { art });

  // ---- Unicode Art panel (作品ビューと、作品/パターン工房の切替) -------------
  new ArtPanel($('#panel-art'), {
    art, artLists, artEditModal, inserter,
    getOutputText: () => output.ta.value,
  });

  // ---- パターン編集モーダル ----------------------------------------------
  const patternEditModal = new PatternEditModal($('#pattern-edit-modal'), { artPatterns });

  // ---- パターン工房のボード ------------------------------------------------
  new PatternPanel($('#pattern-board'), {
    artPatterns, art, patternEditModal, inserter,
  });

  // ---- 文字変換 (input string -> restyled string, e.g. 丸囲みカタカナ) ----
  new ConvertPanel({ inserter });

  // ---- display settings and sidebars ------------------------------------
  DisplaySettings.init({ favHighlight });
  drawers = MobileLayout.init({ sidebar });

  // ---- mode toggle -------------------------------------------------------
  const tabs = new Tabs({
    onChange: (mode) => { if (mode === 'all') grid.refreshLayout(true); },
  });

  // Shared Unicode Art link: load the shared text into the output area and
  // land on the Art tab. It's shown, not auto-saved -- the recipient decides
  // whether to keep it with 保存, same as any other output.
  ArtShare.consume({
    onReceive: (text) => {
      inserter.insertText(text);
      tabs.setMode('art');
    },
  });

  revealInAll = (cp, flash = true) => {
    tabs.setMode('all');
    modal.close();
    grid.scrollToCp(cp, flash);
  };

  // start names/descriptions prefetch in the background (non-blocking) for snappy modals
  D.ensureNames();
  D.ensureDescriptions();
  $('#loading').remove();

  // debug handle (harmless in production; used by tests)
  window.__app = { output, mylists, history, grid, header, modal, insert: inserter.insertCp };
}

main().catch((err) => {
  console.error(err);
  document.body.innerHTML = `<p style="padding:2rem;color:#f88">読み込みに失敗しました: ${err.message}</p>`;
});

})();
