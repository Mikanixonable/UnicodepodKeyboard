(function () {

const D = window.App.Data;
const { MyLists } = window.App.MyLists;
const { History } = window.App.History;
const { OutputArea } = window.App.Output;
const { Grid } = window.App.Grid;
const { BlockHeader, Legend, BlockSidebar } = window.App.Blocks;
const { DetailModal } = window.App.Modal;
const { ColorMode } = window.App.ColorMode;
const { FavHighlight } = window.App.FavHighlight;
const { BlockFavorites } = window.App.BlockFavorites;
const { UnicodeArt } = window.App.Art;
const { ArtLists } = window.App.ArtLists;
const { ArtPatterns } = window.App.ArtPatterns;
const { STYLES: CONVERT_STYLES } = window.App.Convert;
const UrlState = window.App.UrlState;
const { escapeHtml, bindLongPressMenu, distinctCodepoints, copyText: copyTextToClipboard } = window.App.Util;
const Toast = window.App.Toast;
const ArtShare = window.App.ArtShare;
const MyListMenu = window.App.MyListMenu;
const { CurrentPanel, HistoryPanel, MyListPanel } = window.App;

async function main() {
  await D.loadCore();

  const $ = (s) => document.querySelector(s);

  // ---- toast -------------------------------------------------------------
  Toast.init($('#toast'));

  // ---- stores --------------------------------------------------------
  // Created before OutputArea: its onChange fires synchronously during
  // construction (initial updateCount() call), so anything it touches
  // must already exist.
  const mylists = new MyLists();
  const history = new History();
  const colorMode = new ColorMode();
  const favHighlight = new FavHighlight();
  const blockFavorites = new BlockFavorites();
  const art = new UnicodeArt();
  const artLists = new ArtLists();
  const artPatterns = new ArtPatterns();
  let revealInAll = null;
  let closeMobileDrawers = null;

  // Every app-driven insertion records the character into history.
  const insert = (cp) => { output.insert(String.fromCodePoint(cp)); history.record(cp); };
  // Same, but for a whole string (each distinct codepoint recorded once).
  const insertText = (text) => { output.insert(text); for (const cp of distinctCodepoints(text)) history.record(cp); };

  // ---- 入力内容 panel ------------------------------------------------------
  // Created before OutputArea: its onChange fires synchronously during
  // construction (initial updateCount() call), so anything it touches
  // must already exist.
  const currentPanel = new CurrentPanel($('#current-board'), {
    mylists, colorMode, favHighlight,
    onInsert: insert,
    onDetail: (cp) => modal.open(cp),
    onReveal: (cp) => revealInAll(cp),
    onAddMenu: (cp, x, y) => MyListMenu.openForCp(mylists, cp, x, y),
  });

  // ---- output area -------------------------------------------------------
  const output = new OutputArea($('#output'), {
    countEl: $('#count'),
    onCopyDone: () => Toast.show('コピーしました'),
    onPasteFail: () => Toast.show('クリップボードを読み取れませんでした（Cmd/Ctrl+V で貼付けてください）'),
    onChange: (text) => currentPanel.render(text),
  });

  // ---- output bar (copy/paste/caret/delete/undo-redo/bulk mylist ops) ----
  window.App.OutputBar.init({ output, mylists });

  // ---- modal, block header, grid ----------------------------------------
  // Shared legend + color-mode toggle (embeds "なし/種類/追加時期" buttons),
  // shown above all four tabs; the block picker popup has its own instance.
  new Legend($('#attr-legend'), colorMode);

  const modal = new DetailModal($('#modal'), {
    onInsert: insert,
    onReveal: (cp) => revealInAll && revealInAll(cp),
    onAddMenu: (cp, rect) => MyListMenu.openForCp(mylists, cp, rect.left + rect.width / 2, rect.bottom + 8),
    onCopyDone: () => Toast.show('コピーしました'),
    mylists,
  });
  const header = new BlockHeader($('#block-header'), {
    onJump: (cp, flash) => grid.scrollToCp(cp, flash),
    colorMode,
    jumpRoot: $('#jump-form-slot'),
    blockFavorites,
  });
  // right-menu-zone block list: same jump behavior as the modal, but also
  // switches to the 符号表 tab first (revealInAll), since it's reachable
  // from any tab.
  const sidebar = new BlockSidebar($('#block-sidebar'), {
    onJump: (cp) => {
      revealInAll && revealInAll(cp);
      // Mobile: this sidebar lives in the right-hand drawer, so picking a
      // block should close it and drop straight into the newly-scrolled
      // 符号表 grid instead of leaving the drawer covering it.
      closeMobileDrawers && closeMobileDrawers();
    },
    colorMode,
    blockFavorites,
  });
  const grid = new Grid($('#grid'), {
    onInsert: insert,
    onDetail: (cp) => modal.open(cp),
    onAddMenu: (cp, x, y) => MyListMenu.openForCp(mylists, cp, x, y),
    onReveal: (cp, flash) => revealInAll && revealInAll(cp, flash),
    mylists,
    colorMode,
    favHighlight,
    onTopCpChange: (cp) => { header.setTopCp(cp); sidebar.setTopCp(cp); },
  });

  // Mobile: opening the right drawer shows this same sidebar -- scroll it
  // to the block currently in view in the 符号表 grid, instead of leaving
  // it wherever it last was, so it reflects "where you are" right away
  // (same shortcut as the sidebar's own 現在地 button). Wired via
  // MobileLayout.init's onOpenRight below, which registers its listener
  // after its own 'open(right)' one (registration order), i.e. once the
  // drawer is actually opening.

  // ---- color-coding mode (none / category / age) -------------------------
  colorMode.subscribe(() => {
    mylistPanel.render();
    historyPanel.render();
    currentPanel.render(output.ta.value);
  });

  // ---- お気に入りハイライト (符号表/入力内容/入力履歴 only; off by default) ----
  favHighlight.subscribe(() => {
    grid.rerender();
    historyPanel.render();
    currentPanel.render(output.ta.value);
  });

  // ---- 入力履歴 panel ------------------------------------------------------
  const historyPanel = new HistoryPanel($('#history-board'), {
    history, mylists, colorMode, favHighlight,
    onInsert: insert,
    onDetail: (cp) => modal.open(cp),
    onReveal: (cp) => revealInAll(cp),
    onAddMenu: (cp, x, y) => MyListMenu.openForCp(mylists, cp, x, y),
  });

  // ---- マイリスト panel ----------------------------------------------------
  const mylistPanel = new MyListPanel($('#panel-fav'), {
    mylists, colorMode,
    onInsert: insert,
    onDetail: (cp) => modal.open(cp),
    onReveal: (cp) => revealInAll(cp),
  });

  // mylist changes affect the badge on all three boards
  mylists.subscribe(() => { mylistPanel.render(); historyPanel.render(); currentPanel.render(output.ta.value); });
  mylistPanel.render();
  historyPanel.render();

  // ---- Unicode Art edit modal (rewrite a saved work's whole text) --------
  const artEditModal = new window.App.ArtEditModal($('#art-edit-modal'), { art });

  // ---- Unicode Art panel (作品ビュー: ボード描画・タイルメニュー・マイリスト
  // CRUD・作品保存・作品/パターン工房のサブタブ切替) -----------------------
  const artPanel = new window.App.ArtPanel($('#panel-art'), {
    art, artLists, artEditModal,
    onInsertText: insertText,
    getOutputText: () => output.ta.value,
  });

  // ---- パターン編集モーダル ----------------------------------------------
  const patternEditModal = new window.App.PatternEditModal($('#pattern-edit-modal'), { artPatterns });

  // ---- パターン工房のボード ------------------------------------------------
  const recordText = (text) => { for (const cp of distinctCodepoints(text)) history.record(cp); };
  const patternPanel = new window.App.PatternPanel($('#pattern-board'), {
    artPatterns, art, patternEditModal, output,
    onRecordText: recordText,
  });

  // ---- 文字変換 (input string -> restyled string, e.g. 丸囲みカタカナ) ----
  // スタイル数が多いため、プルダウンではなく属性（category）ごとにグループ化した
  // タイル選択モーダルで選ばせる（各タイルに変換例を3文字添えてイメージしやすくする）。
  const convertInput = $('#convert-input');
  const convertOutput = $('#convert-output');
  const convertStyleBtn = $('#convert-style-btn');
  const convertStyleModal = $('#convert-style-modal');
  const convertStyleGroups = $('#convert-style-groups');
  let convertStyleId = CONVERT_STYLES[0].id;

  function currentConvertStyle() {
    return CONVERT_STYLES.find((s) => s.id === convertStyleId) || CONVERT_STYLES[0];
  }
  function renderConvertStyleBtn() {
    const style = currentConvertStyle();
    convertStyleBtn.innerHTML = `<span class="convert-style-btn-label">${escapeHtml(style.label)}</span><span class="convert-style-btn-preview">${escapeHtml(style.preview)}</span>`;
  }
  function renderConvertStyleGroups() {
    const groups = [];
    const byCategory = new Map();
    for (const style of CONVERT_STYLES) {
      if (!byCategory.has(style.category)) { byCategory.set(style.category, []); groups.push(style.category); }
      byCategory.get(style.category).push(style);
    }
    convertStyleGroups.innerHTML = groups.map((category) => `
      <div class="pattern-section-title">${escapeHtml(category)}</div>
      <div class="pattern-grid">
        ${byCategory.get(category).map((s) => `
          <button type="button" class="pattern-tile convert-style-tile${s.id === convertStyleId ? ' active' : ''}" data-convert-style-id="${s.id}">
            <span class="pattern-tile-name">${escapeHtml(s.label)}</span>
            <span class="pattern-tile-preview">${escapeHtml(s.preview)}</span>
          </button>
        `).join('')}
      </div>
    `).join('');
  }
  function openConvertStyleModal() {
    renderConvertStyleGroups();
    convertStyleModal.hidden = false;
  }
  function closeConvertStyleModal() { convertStyleModal.hidden = true; }
  convertStyleBtn.addEventListener('click', openConvertStyleModal);
  $('#convert-style-modal-close').addEventListener('click', closeConvertStyleModal);
  convertStyleModal.querySelector('.modal-backdrop').addEventListener('click', closeConvertStyleModal);
  document.addEventListener('keydown', (e) => {
    if (!convertStyleModal.hidden && e.key === 'Escape') closeConvertStyleModal();
  });
  convertStyleGroups.addEventListener('click', (e) => {
    const tile = e.target.closest('.convert-style-tile');
    if (!tile) return;
    convertStyleId = tile.dataset.convertStyleId;
    renderConvertStyleBtn();
    closeConvertStyleModal();
  });
  renderConvertStyleBtn();

  $('#convert-run-btn').addEventListener('click', () => {
    const text = convertInput.value;
    if (!text) { Toast.show('変換前の文字列が空です'); return; }
    convertOutput.value = currentConvertStyle().convert(text);
  });
  $('#convert-copy-btn').addEventListener('click', async () => {
    if (!convertOutput.value) { Toast.show('変換後の文字列が空です'); return; }
    const ok = await copyTextToClipboard(convertOutput.value);
    Toast.show(ok ? 'コピーしました' : 'コピーに失敗しました');
  });
  $('#convert-insert-btn').addEventListener('click', () => {
    const text = convertOutput.value;
    if (!text) { Toast.show('変換後の文字列が空です'); return; }
    output.insert(text);
    for (const cp of distinctCodepoints(text)) history.record(cp);
    Toast.show('出力部へ挿入しました');
  });

  // ---- display settings (font mode / theme / fav highlight toggles) -----
  window.App.DisplaySettings.init({ favHighlight });

  // ---- mobile drawers (left = settings, right = block picker) ------------
  closeMobileDrawers = window.App.MobileLayout.init({
    onOpenRight: () => sidebar.scrollToCurrentBlock(),
  }).close;

  // ---- mode toggle -------------------------------------------------------
  const tabs = new window.App.Tabs({
    onChange: (mode) => { if (mode === 'all') grid.refreshLayout(true); },
  });

  // Shared Unicode Art link: load the shared text into the output area and
  // land on the Art tab. It's shown, not auto-saved -- the recipient decides
  // whether to keep it via the normal "＋ 現在の出力部を保存" button, same as
  // any other output.
  ArtShare.consume({
    onReceive: (text) => {
      output.insert(text);
      for (const cp of distinctCodepoints(text)) history.record(cp);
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
  window.__app = { output, mylists, history, grid, header, modal, insert, drawCurrent: (text) => currentPanel.render(text) };
}

main().catch((err) => {
  console.error(err);
  document.body.innerHTML = `<p style="padding:2rem;color:#f88">読み込みに失敗しました: ${err.message}</p>`;
});

})();
