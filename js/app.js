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
const { ArtPatterns, sanitizeName: sanitizePatternName } = window.App.ArtPatterns;
const PatternEngine = window.App.ArtPatterns.Engine;
const { STYLES: CONVERT_STYLES } = window.App.Convert;
const UrlState = window.App.UrlState;
const { escapeHtml, bindLongPressMenu, distinctCodepoints, copyText: copyTextToClipboard } = window.App.Util;
const Toast = window.App.Toast;
const CharBoard = window.App.CharBoard;
const TileBoard = window.App.TileBoard;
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

  const PATTERN_MODE_LABELS = { whole: '全体', char: '1文字ごと', line: '行ごと' };
  const patternBoard = $('#pattern-board');
  const resolvePatternBody = (name) => artPatterns.bodyByName(name);
  const patternIsEffect = (pat) => PatternEngine.needsInput(pat.body, resolvePatternBody);

  // Tile previews re-expand on every render, so random patterns show a fresh
  // sample each time the board redraws. 技 previews show 「あ ⇒ 結果」.
  function patternPreviewFor(pat, isFx) {
    const r = isFx
      ? PatternEngine.applyToText(pat.body, resolvePatternBody, 'あ', pat.mode)
      : PatternEngine.expand(pat.body, resolvePatternBody);
    let text = r.text;
    const lines = text.split('\n');
    if (lines.length > 4) text = lines.slice(0, 4).join('\n') + '\n…';
    if (text.length > 300) text = text.slice(0, 300) + '…';
    return isFx ? `あ ⇒ ${text}` : text;
  }

  function renderPatternBoard() {
    if (!artPatterns.items.length) {
      patternBoard.innerHTML = '<p class="fav-empty">パターンはまだありません。<br>「＋ 作成」から定義してください。</p>';
      return;
    }
    const generators = [];
    const effects = [];
    for (const pat of artPatterns.items) (patternIsEffect(pat) ? effects : generators).push(pat);

    const frag = document.createDocumentFragment();
    const appendSection = (title, pats, isFx) => {
      if (!pats.length) return;
      const heading = document.createElement('div');
      heading.className = 'pattern-section-title';
      heading.textContent = title;
      frag.appendChild(heading);
      const grid = document.createElement('div');
      grid.className = 'pattern-grid';
      for (const pat of pats) {
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'pattern-tile';
        tile.dataset.patternId = pat.id;
        const nameEl = document.createElement('span');
        nameEl.className = 'pattern-tile-name';
        nameEl.textContent = pat.name;
        if (isFx) {
          const badge = document.createElement('span');
          badge.className = 'pattern-tile-badge';
          badge.textContent = `技・${PATTERN_MODE_LABELS[pat.mode]}`;
          nameEl.appendChild(badge);
        }
        const previewEl = document.createElement('span');
        previewEl.className = 'pattern-tile-preview';
        previewEl.textContent = patternPreviewFor(pat, isFx);
        tile.append(nameEl, previewEl);
        grid.appendChild(tile);
      }
      frag.appendChild(grid);
    };
    appendSection('パターン ─ タップで展開して挿入（毎回抽選）', generators, false);
    appendSection('技 ─ タップで出力部の文字列に適用', effects, true);
    patternBoard.replaceChildren(frag);
  }

  // 技: replace the output area's selection (or the whole text when nothing
  // is selected) with the applied result, then keep that range selected --
  // so tapping the same 技 again stacks it recursively.
  function applyPatternToOutput(pat, mode) {
    const ta = output.ta;
    const hasSel = ta.selectionStart !== ta.selectionEnd;
    const start = hasSel ? ta.selectionStart : 0;
    const target = hasSel ? ta.value.slice(ta.selectionStart, ta.selectionEnd) : ta.value;
    if (!target) { Toast.show('出力部が空です'); return; }
    const { text, truncated } = PatternEngine.applyToText(pat.body, resolvePatternBody, target, mode);
    if (!text) { Toast.show('適用結果が空です'); return; }
    if (!hasSel) ta.setSelectionRange(0, ta.value.length);
    output.insert(text);
    ta.setSelectionRange(start, start + text.length);
    output.updateFakeCaret();
    for (const cp of distinctCodepoints(text)) history.record(cp);
    Toast.show(truncated ? '長すぎるため途中で打ち切りました' : `技「${pat.name}」を適用しました`);
  }

  function activatePattern(id) {
    const pat = artPatterns.find(id);
    if (!pat) return;
    if (patternIsEffect(pat)) { applyPatternToOutput(pat, pat.mode); return; }
    const { text, truncated } = PatternEngine.expand(pat.body, resolvePatternBody);
    if (!text) { Toast.show('展開結果が空です'); return; }
    output.insert(text);
    for (const cp of distinctCodepoints(text)) history.record(cp);
    if (truncated) Toast.show('長すぎるため展開を途中で打ち切りました');
  }

  function patternMenuItems(id) {
    const pat = artPatterns.find(id);
    if (!pat) return [];
    const items = [
      { label: '📝 編集', onClick: () => openPatternEditModal(pat) },
      { label: '⧉ 複製', onClick: () => artPatterns.duplicate(id) },
    ];
    if (patternIsEffect(pat)) {
      for (const mode of ['whole', 'char', 'line']) {
        items.push({
          label: `技を適用（${PATTERN_MODE_LABELS[mode]}）`,
          onClick: () => applyPatternToOutput(pat, mode),
        });
      }
    } else {
      items.push({
        label: '🎨 展開して作品に保存',
        onClick: () => {
          const { text } = PatternEngine.expand(pat.body, resolvePatternBody);
          if (!text) { Toast.show('展開結果が空です'); return; }
          art.add(text, pat.name);
          Toast.show('作品として保存しました');
        },
      });
    }
    items.push({
      label: '削除',
      onClick: () => { if (window.confirm(`パターン「${pat.name}」を削除しますか？`)) artPatterns.remove(id); },
    });
    return items;
  }

  TileBoard.bind(patternBoard, '.pattern-tile[data-pattern-id]', 'patternId', activatePattern, patternMenuItems);
  artPatterns.subscribe(renderPatternBoard);
  renderPatternBoard();

  // ---- パターン編集モーダル ----------------------------------------------
  const patternEditModal = $('#pattern-edit-modal');
  const patternEditHeading = $('#pattern-edit-heading');
  const patternNameInput = $('#pattern-name-input');
  const patternBodyInput = $('#pattern-body-input');
  const patternModeRow = $('#pattern-mode-row');
  const patternModeOpts = patternModeRow.querySelectorAll('.pattern-mode-opt');
  const patternPreviewSample = $('#pattern-preview-sample');
  const patternPreviewOut = $('#pattern-preview-out');
  let patternEditingId = null;
  let patternEditMode = 'whole';

  // Resolves {自分の名前} against the *editing* body text (not the stored
  // one), so a self-recursive pattern previews its unsaved edits live.
  function patternEditResolver() {
    const editingName = sanitizePatternName(patternNameInput.value);
    return (name) => (editingName && name === editingName
      ? patternBodyInput.value
      : artPatterns.bodyByName(name));
  }

  function renderPatternEditPreview() {
    const body = patternBodyInput.value;
    const resolve = patternEditResolver();
    const isFx = body ? PatternEngine.needsInput(body, resolve) : false;
    // 適用単位/サンプル入力は技にしか意味がないので、生成パターンでは薄く無効化
    patternModeRow.classList.toggle('disabled', !isFx);
    patternPreviewSample.hidden = !isFx;
    if (!body) { patternPreviewOut.textContent = ''; return; }
    const r = isFx
      ? PatternEngine.applyToText(body, resolve, patternPreviewSample.value || 'あ', patternEditMode)
      : PatternEngine.expand(body, resolve);
    patternPreviewOut.textContent = r.text + (r.truncated ? ' …' : '');
  }

  function setPatternEditMode(mode) {
    patternEditMode = mode;
    patternModeOpts.forEach((o) => o.classList.toggle('active', o.dataset.patternMode === mode));
    renderPatternEditPreview();
  }

  function openPatternEditModal(pat) {
    patternEditingId = pat ? pat.id : null;
    patternEditHeading.textContent = pat ? 'パターンを編集' : '新しいパターン';
    patternNameInput.value = pat ? pat.name : '';
    patternBodyInput.value = pat ? pat.body : '';
    patternPreviewSample.value = 'あいう';
    setPatternEditMode(pat ? pat.mode : 'whole'); // renders the preview too
    patternEditModal.hidden = false;
    (pat ? patternBodyInput : patternNameInput).focus();
  }

  function closePatternEditModal() {
    patternEditModal.hidden = true;
    patternEditingId = null;
  }

  patternModeOpts.forEach((o) => o.addEventListener('click', () => setPatternEditMode(o.dataset.patternMode)));
  for (const el of [patternNameInput, patternBodyInput, patternPreviewSample])
    el.addEventListener('input', renderPatternEditPreview);
  $('#pattern-reroll-btn').addEventListener('click', renderPatternEditPreview);
  $('#pattern-add-btn').addEventListener('click', () => openPatternEditModal(null));
  $('#pattern-edit-close').addEventListener('click', closePatternEditModal);
  patternEditModal.querySelector('.modal-backdrop').addEventListener('click', closePatternEditModal);
  $('#pattern-edit-save').addEventListener('click', () => {
    const name = sanitizePatternName(patternNameInput.value);
    const body = patternBodyInput.value;
    if (!name) { Toast.show('名前を入力してください'); return; }
    if (!body) { Toast.show('本文が空です'); return; }
    if (patternEditingId) artPatterns.update(patternEditingId, { name, body, mode: patternEditMode });
    else artPatterns.add({ name, body, mode: patternEditMode });
    closePatternEditModal();
    Toast.show('パターンを保存しました');
  });
  document.addEventListener('keydown', (e) => {
    if (!patternEditModal.hidden && e.key === 'Escape') closePatternEditModal();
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
