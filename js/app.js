(function () {

const D = window.App.Data;
const { MyLists, LIST_SYMBOLS } = window.App.MyLists;
const { History } = window.App.History;
const { OutputArea } = window.App.Output;
const { Grid, markHtml } = window.App.Grid;
const { BlockHeader, Legend, BlockSidebar } = window.App.Blocks;
const { DetailModal } = window.App.Modal;
const { openMenu } = window.App.Menu;
const { ColorMode } = window.App.ColorMode;
const { FavHighlight } = window.App.FavHighlight;
const { BlockFavorites } = window.App.BlockFavorites;
const { UnicodeArt } = window.App.Art;
const { ArtLists } = window.App.ArtLists;
const { ArtPatterns, sanitizeName: sanitizePatternName } = window.App.ArtPatterns;
const PatternEngine = window.App.ArtPatterns.Engine;
const UrlState = window.App.UrlState;
const { escapeHtml, bindLongPressMenu, bindRepeat, bindSlidingLens, armPress, icon } = window.App.Util;

const TOAST_MS = 1800;
const TOAST_UNDO_MS = 4000; // longer when there is an 取り消し button to reach
const COPY_DONE_MS = 1100;
const CODE_KEY = 'unicode-app:show-codepoints:v1';

async function main() {
  await D.loadCore();

  const $ = (s) => document.querySelector(s);

  // ---- toast (action button is used for undo) ----------------------------
  const toastEl = $('#toast');
  let toastTimer;
  function showToast(msg, action = null) {
    toastEl.innerHTML = '';
    const text = document.createElement('span');
    text.textContent = msg;
    toastEl.appendChild(text);
    if (action) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-action';
      btn.textContent = action.label || '取り消し';
      btn.addEventListener('click', () => {
        toastEl.classList.remove('show');
        action.onClick();
      });
      toastEl.appendChild(btn);
    }
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), action ? TOAST_UNDO_MS : TOAST_MS);
  }

  // ---- stores -------------------------------------------------------------
  const mylists = new MyLists();
  const history = new History();
  const colorMode = new ColorMode();
  const favHighlight = new FavHighlight();
  const blockFavorites = new BlockFavorites();
  const art = new UnicodeArt();
  const artLists = new ArtLists();
  const artPatterns = new ArtPatterns();

  const listChips = $('#list-chips');
  const listBoard = $('#list-board');
  const mylistAddBtn = $('#mylist-add');
  const mylistMoreBtn = $('#mylist-more');
  let listView = 'output'; // output / history / a character-mylist id

  let revealInAll = null;
  let drawers = null;
  let output = null;

  // ---- output area --------------------------------------------------------
  const undoBtn = $('#undo-btn');
  const redoBtn = $('#redo-btn');

  function updateOutputButtons() {
    if (!output) return;
    undoBtn.disabled = !output.canUndo;
    redoBtn.disabled = !output.canRedo;
  }

  output = new OutputArea($('#output'), {
    countEl: $('#count'),
    onCopyDone: () => flashCopyDone(),
    onPasteFail: () => showToast('クリップボードを読み取れませんでした（Cmd/Ctrl+V で貼付けてください）'),
    onChange: () => { drawListBoard(); updateOutputButtons(); },
  });

  const copyBtn = $('#copy-btn');
  const copyHtml = copyBtn.innerHTML;
  let copyTimer;
  function flashCopyDone() {
    copyBtn.classList.add('done');
    copyBtn.innerHTML = `${icon('check')}<span>コピー済</span>`;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copyBtn.classList.remove('done');
      copyBtn.innerHTML = copyHtml;
    }, COPY_DONE_MS);
  }

  // Every app-driven insertion records the character into history.
  const insert = (cp) => { output.insert(String.fromCodePoint(cp)); history.record(cp); };

  $('#copy-btn').addEventListener('click', () => output.copy());
  $('#paste-btn').addEventListener('click', () => output.paste());
  bindRepeat($('#caret-left-btn'), () => output.moveCaret(-1));
  bindRepeat($('#caret-right-btn'), () => output.moveCaret(1));
  bindRepeat($('#caret-up-btn'), () => output.moveCaretLine(-1));
  bindRepeat($('#caret-down-btn'), () => output.moveCaretLine(1));
  bindRepeat($('#del-btn'), () => output.deleteBackward());
  bindRepeat(undoBtn, () => { output.undo(); updateOutputButtons(); });
  bindRepeat(redoBtn, () => { output.redo(); updateOutputButtons(); });
  // two presses, like every delete
  $('#clear-btn').addEventListener('click', (e) => armPress(e.currentTarget, () => {
    output.clearAll();
    showToast('全削除しました', { onClick: () => { output.undo(); updateOutputButtons(); } });
  }));
  updateOutputButtons();

  // Bulk add/remove: every distinct codepoint currently in the output area.
  // The whole operation is one setItems() call, so one undo toast restores
  // the exact previous order/content instead of replaying many mutations.
  function openOutputMyListMenu(x, y, mode, align = 'right') {
    const cps = distinctCodepoints(output.ta.value);
    if (!cps.length) { showToast('出力部が空です'); return; }
    const items = mylists.lists.map((list) => {
      const present = cps.filter((cp) => list.set.has(cp)).length;
      const checked = present === 0 ? false : (present === cps.length ? true : 'mixed');
      return {
        symbol: list.icon,
        label: `${list.name}${mode === 'add' ? 'へ追加' : 'から削除'}`,
        checked,
        onClick: () => {
          const before = [...list.items];
          const outputSet = new Set(cps);
          const next = mode === 'add'
            ? before.concat(cps.filter((cp) => !list.set.has(cp)))
            : before.filter((cp) => !outputSet.has(cp));
          const changed = mode === 'add' ? next.length - before.length : before.length - next.length;
          if (!changed) {
            showToast(mode === 'add' ? '追加する新しい文字はありません' : '削除できる文字はありません');
            return;
          }
          mylists.setItems(list.id, next);
          showToast(
            `${list.icon} ${list.name}: ${changed} 文字を${mode === 'add' ? '追加' : '削除'}しました`,
            { label: '取り消し', onClick: () => mylists.setItems(list.id, before) },
          );
        },
      };
    });
    openMenu(x, y, items, {
      align,
      head: { glyph: '★', title: mode === 'add' ? '一括追加' : '一括削除', sub: '出力部の文字' },
    });
  }
  for (const [id, mode] of [['output-add-mylist-btn', 'add'], ['output-remove-mylist-btn', 'remove']]) {
    document.getElementById(id).addEventListener('click', (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      openOutputMyListMenu(r.right, r.bottom + 6, mode, 'right');
    });
  }

  // ---- modal, block header, grid -----------------------------------------
  new Legend($('#attr-legend'), colorMode);

  const modal = new DetailModal($('#modal'), {
    onInsert: insert,
    onReveal: (cp) => revealInAll && revealInAll(cp),
    onAddMenu: (cp, rect) => openMenu(rect.left + rect.width / 2, rect.bottom + 8, membershipItems(cp)),
    onCopyDone: () => showToast('コピーしました'),
    mylists,
  });

  const header = new BlockHeader($('#block-header'), {
    colorMode,
    onOpen: (focusSearch) => drawers.openRight(focusSearch),
  });
  const sidebar = new BlockSidebar($('#block-sidebar'), {
    onJump: (cp) => {
      revealInAll && revealInAll(cp);
      drawers && drawers.close();
    },
    colorMode,
    blockFavorites,
  });
  const grid = new Grid($('#grid'), {
    onInsert: insert,
    onCharMenu: (cp, x, y, anchor) => openCharMenu(cp, x, y, anchor, 'grid'),
    mylists,
    colorMode,
    favHighlight,
    onTopCpChange: (cp) => { header.setTopCp(cp); sidebar.setTopCp(cp); },
  });

  // ---- display switches ----------------------------------------------------
  const codeToggle = $('#code-toggle');
  const markToggle = $('#mark-toggle');
  function setSwitch(btn, on) {
    btn.setAttribute('aria-checked', String(on));
    btn.classList.toggle('on', on);
  }
  function applyCodeVisibility(on) {
    document.body.classList.toggle('show-cp', on);
    setSwitch(codeToggle, on);
    window.App.Util.storage.set(CODE_KEY, on ? '1' : '0');
  }
  function applyMarkVisibility(on) {
    document.body.classList.toggle('show-marks', on);
    setSwitch(markToggle, on);
  }
  codeToggle.addEventListener('click', () => applyCodeVisibility(!document.body.classList.contains('show-cp')));
  markToggle.addEventListener('click', () => favHighlight.set(!favHighlight.get()));
  applyCodeVisibility(window.App.Util.storage.get(CODE_KEY, '0') === '1');
  applyMarkVisibility(favHighlight.get());

  colorMode.subscribe(() => drawListBoard());
  favHighlight.subscribe(() => {
    applyMarkVisibility(favHighlight.get());
    grid.rerender();
    drawListBoard();
  });

  // ---- character list tab --------------------------------------------------
  function listEntries() {
    return [
      { id: 'output', label: '入力内容', iconName: 'text' },
      { id: 'history', label: '履歴', iconName: 'clock' },
      ...mylists.lists.map((list) => ({ id: list.id, label: list.name, symbol: list.icon, list })),
    ];
  }

  function renderListChips() {
    const scrollLeft = listChips.scrollLeft;
    listChips.innerHTML = '';
    for (const entry of listEntries()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.classList.toggle('active', entry.id === listView);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(entry.id === listView));
      b.innerHTML = (entry.iconName ? icon(entry.iconName) : `<span class="chip-symbol">${escapeHtml(entry.symbol)}</span>`) +
        `<span>${escapeHtml(entry.label)}</span>`;
      b.addEventListener('click', () => setListView(entry.id));
      listChips.appendChild(b);
    }
    listChips.scrollLeft = scrollLeft;
    const list = mylists.findList(listView);
    // 入力内容 mirrors the output and お気に入り is fixed: nothing to manage
    mylistMoreBtn.disabled = listView === 'output' || !!(list && list.builtIn);
  }

  function setListView(view) {
    listView = view;
    if (mylists.findList(view)) mylists.setActive(view);
    renderListChips();
    drawListBoard();
  }

  function drawListBoard() {
    if (!listBoard) return;
    let list = [];
    let empty = '';
    if (listView === 'output') {
      list = distinctCodepoints(output ? output.ta.value : $('#output').value);
      empty = '出力部に文字を入力すると、ここに使われている文字が表示されます。';
    } else if (listView === 'history') {
      list = history.list;
      empty = '入力履歴はまだありません。<br>文字を入力すると、ここに新しい順で表示されます。';
    } else {
      const active = mylists.findList(listView) || mylists.activeList;
      if (!mylists.findList(listView)) listView = active.id;
      list = active.items;
      empty = `${active.icon} ${active.name} はまだありません。<br>文字を右クリック（または長押し）して追加してください。`;
    }
    renderCharBoard(listBoard, list, mylists, colorMode, empty);
  }

  function openListMoreMenu(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = r.right, y = r.bottom + 6;
    const items = [];
    if (listView === 'history') {
      items.push({
        label: '履歴を消去', icon: 'trash', danger: true,
        onClick: () => {
          const before = [...history.list];
          history.clear();
          showToast('履歴を消去しました', { label: '取り消し', onClick: () => history.restore(before) });
        },
      });
    } else {
      const list = mylists.findList(listView);
      if (!list || list.builtIn) return;
      items.push(
        {
          label: '名前を変更', icon: 'edit',
          onClick: () => {
            const name = window.prompt('新しい名前を入力してください', list.name);
            if (name) mylists.renameList(list.id, name);
          },
        },
        {
          label: 'リスト印を変更', icon: 'star',
          onClick: () => openMenu(x, y, LIST_SYMBOLS.map((symbol) => ({
            symbol,
            label: `印を ${symbol} にする`,
            checked: list.icon === symbol,
            onClick: () => mylists.setIcon(list.id, symbol),
          })), { align: 'right' }),
        },
        {
          label: 'このリストを削除', icon: 'trash', danger: true,
          onClick: () => {
            const index = mylists.lists.findIndex((l) => l.id === list.id);
            const snapshot = { id: list.id, name: list.name, icon: list.icon, items: [...list.items], builtIn: list.builtIn };
            mylists.removeList(list.id);
            setListView('favorites');
            showToast(`「${list.name}」を削除しました`, {
              label: '取り消し',
              onClick: () => { mylists.restoreList(snapshot, index); setListView(snapshot.id); },
            });
          },
        },
      );
    }
    openMenu(x, y, items, { align: 'right' });
  }

  mylistAddBtn.addEventListener('click', () => {
    const suggested = nextMylistName(mylists.lists);
    const name = window.prompt('新しいマイリスト名を入力してください', suggested);
    if (!name) return;
    const list = mylists.createList(name);
    setListView(list.id);
  });
  mylistMoreBtn.addEventListener('click', openListMoreMenu);

  bindLongPressMenu(listBoard, {
    resolve: (t) => { const b = t.closest('.cell[data-cp]'); return b ? Number(b.dataset.cp) : null; },
    onTap: insert,
    onMenu: (cp, x, y) => openCharMenu(cp, x, y, listBoard.querySelector(`.cell[data-cp="${cp}"]`), listView),
    suppressOnCancel: true,
  });

  mylists.subscribe(() => { renderListChips(); drawListBoard(); });
  history.subscribe(() => drawListBoard());
  renderListChips();
  drawListBoard();

  // Membership rows: the same check menu wherever a character is put in lists.
  function membershipItems(cp) {
    return mylists.lists.map((list) => ({
      symbol: list.icon,
      label: list.name,
      checked: mylists.hasIn(list.id, cp),
      onClick: () => {
        const wasPresent = mylists.hasIn(list.id, cp);
        const before = [...list.items];
        mylists.toggleIn(list.id, cp);
        showToast(`${list.icon} ${list.name}${wasPresent ? 'から削除' : 'に追加'}しました`,
          { onClick: () => mylists.setItems(list.id, before) });
      },
    }));
  }

  // Shared character context menu. The head is the character itself and
  // opens the detail modal. Tapping a cell already inputs it.
  function openCharMenu(cp, x, y, anchor = null, source = 'board') {
    const controlAbbr = D.controlAbbr(cp);
    const glyph = controlAbbr || D.glyphFor(cp);
    const block = D.blockOf(cp);
    const blockName = block ? (D.blockLabel(block.n).ja || block.n) : '未割り当て';
    const items = membershipItems(cp);
    if (source !== 'grid') {
      items.push({ label: '符号表で表示', icon: 'locate', onClick: () => revealInAll(cp) });
    }
    if (source === 'history') {
      items.push({
        label: '履歴から削除', icon: 'trash', danger: true,
        onClick: () => {
          const before = [...history.list];
          history.remove(cp);
          showToast('履歴から削除しました', { label: '取り消し', onClick: () => history.restore(before) });
        },
      });
    }
    if (mylists.findList(source)) {
      items.push(
        { label: '← 前へ移動', icon: 'left', onClick: () => mylists.move(cp, -1) },
        { label: '次へ移動 →', icon: 'right', onClick: () => mylists.move(cp, 1) },
      );
    }
    openMenu(x, y, items, {
      anchor,
      head: {
        glyph,
        title: `U+${D.hex(cp)}`,
        sub: `${blockName}・詳細を見る`,
        onClick: () => modal.open(cp),
      },
    });
  }

  // ---- Unicode Art ---------------------------------------------------------
  function insertArt(id) {
    const work = art.items.find((w) => w.id === id);
    if (!work) return;
    output.insert(work.text);
    for (const cp of distinctCodepoints(work.text)) history.record(cp);
  }

  function renameArt(work) {
    const name = window.prompt('題名を入力してください（空欄で無題）', work.title || '');
    if (name === null) return;
    art.rename(work.id, name.trim());
  }

  const artEditModal = $('#art-edit-modal');
  const artEditTextarea = $('#art-edit-textarea');
  let artEditingId = null;

  function openArtEditModal(work) {
    artEditingId = work.id;
    artEditTextarea.value = work.text;
    artEditModal.hidden = false;
    artEditTextarea.focus();
  }
  function closeArtEditModal() {
    artEditModal.hidden = true;
    artEditingId = null;
  }
  $('#art-edit-close').addEventListener('click', closeArtEditModal);
  artEditModal.querySelector('.modal-backdrop').addEventListener('click', closeArtEditModal);
  $('#art-edit-save').addEventListener('click', () => {
    const text = artEditTextarea.value;
    if (!text) { showToast('内容が空です'); return; }
    art.editText(artEditingId, text);
    closeArtEditModal();
    showToast('作品を更新しました');
  });
  document.addEventListener('keydown', (e) => {
    if (!artEditModal.hidden && e.key === 'Escape') closeArtEditModal();
  });

  function artMenuItems(id) {
    const work = art.items.find((w) => w.id === id);
    if (!work) return [];
    const items = [
      { label: '編集', icon: 'edit', onClick: () => openArtEditModal(work) },
      { label: '名前を変更', icon: 'edit', onClick: () => renameArt(work) },
      {
        label: '共有用リンクをコピー', icon: 'link',
        onClick: async () => {
          const ok = await copyTextToClipboard(buildArtShareUrl(work.text));
          showToast(ok ? '共有用リンクをコピーしました' : 'リンクのコピーに失敗しました');
        },
      },
    ];
    for (const list of artLists.lists) {
      items.push({
        symbol: list.icon,
        label: list.name,
        checked: artLists.hasIn(list.id, id),
        onClick: () => {
          const wasPresent = artLists.hasIn(list.id, id);
          const before = [...list.items];
          artLists.toggleIn(list.id, id);
          if (wasPresent) {
            showToast(`${list.icon} ${list.name} から削除しました`, {
              label: '取り消し',
              onClick: () => artLists.setItems(list.id, before),
            });
          }
        },
      });
    }
    items.push({
      label: '削除', icon: 'trash', danger: true,
      onClick: () => {
        const index = art.items.findIndex((w) => w.id === id);
        const snapshot = { ...work };
        art.remove(id);
        showToast('作品を削除しました', { label: '取り消し', onClick: () => art.insert(snapshot, index) });
      },
    });
    return items;
  }

  const ART_ALL_VIEW = 'all';
  let artView = ART_ALL_VIEW;
  const artBoard = $('#art-board');
  const artChips = $('#art-view-chips');
  const artMylistAddBtn = $('#art-mylist-add');
  const artMylistMoreBtn = $('#art-mylist-more');

  function renderArtChips() {
    const scrollLeft = artChips.scrollLeft;
    artChips.innerHTML = '';
    const entries = [
      { id: ART_ALL_VIEW, label: '全て', iconName: 'art' },
      ...artLists.lists.map((list) => ({ id: list.id, label: list.name, symbol: list.icon, list })),
    ];
    for (const entry of entries) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.classList.toggle('active', entry.id === artView);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(entry.id === artView));
      b.innerHTML = (entry.iconName ? icon(entry.iconName) : `<span class="chip-symbol">${escapeHtml(entry.symbol)}</span>`) +
        `<span>${escapeHtml(entry.label)}</span>`;
      b.addEventListener('click', () => {
        artView = entry.id;
        if (entry.list) artLists.setActive(entry.id);
        renderArtChips();
        drawArtBoard();
      });
      artChips.appendChild(b);
    }
    artChips.scrollLeft = scrollLeft;
    const list = artView === ART_ALL_VIEW ? null : artLists.findList(artView);
    artMylistMoreBtn.disabled = !list || list.builtIn;
  }

  function drawArtBoard() {
    if (artView === ART_ALL_VIEW) {
      renderArtBoard(artBoard, art.items,
        '保存された作品はまだありません。<br>「保存」を押してください。');
      return;
    }
    const list = artLists.findList(artView);
    const items = list ? art.items.filter((w) => list.set.has(w.id)) : [];
    renderArtBoard(artBoard, items,
      `${list ? list.name : 'マイリスト'} はまだありません。<br>作品を長押し（または右クリック）して追加してください。`);
  }
  bindTileBoard(artBoard, '.art-tile[data-art-id]', 'artId', insertArt, artMenuItems);

  function doArtMylistAdd() {
    const suggested = nextMylistName(artLists.lists);
    const name = window.prompt('新しいマイリスト名を入力してください', suggested);
    if (!name) return;
    const list = artLists.createList(name);
    artView = list.id;
    renderArtChips();
    drawArtBoard();
  }

  function openArtMoreMenu(e) {
    const list = artView === ART_ALL_VIEW ? null : artLists.findList(artView);
    if (!list || list.builtIn) return;
    const r = e.currentTarget.getBoundingClientRect();
    openMenu(r.right, r.bottom + 6, [
      {
        label: '名前を変更', icon: 'edit',
        onClick: () => {
          const name = window.prompt('新しい名前を入力してください', list.name);
          if (name) artLists.renameList(list.id, name);
        },
      },
      {
        label: 'このリストを削除', icon: 'trash', danger: true,
        onClick: () => {
          const index = artLists.lists.findIndex((l) => l.id === list.id);
          const snapshot = { id: list.id, name: list.name, icon: list.icon, items: [...list.items], builtIn: list.builtIn };
          artLists.removeList(list.id);
          artView = ART_ALL_VIEW;
          renderArtChips();
          drawArtBoard();
          showToast(`「${list.name}」を削除しました`, {
            label: '取り消し',
            onClick: () => {
              artLists.restoreList(snapshot, index);
              artView = snapshot.id;
              renderArtChips();
              drawArtBoard();
            },
          });
        },
      },
    ], { align: 'right' });
  }

  artMylistAddBtn.addEventListener('click', doArtMylistAdd);
  artMylistMoreBtn.addEventListener('click', openArtMoreMenu);
  artLists.subscribe(() => { renderArtChips(); drawArtBoard(); });
  art.subscribe(drawArtBoard);
  renderArtChips();
  drawArtBoard();

  $('#save-art-btn').addEventListener('click', () => {
    const text = output.ta.value;
    if (!text) { showToast('出力部が空です'); return; }
    art.add(text);
    showToast('作品を保存しました');
  });

  // ---- パターン工房 ---------------------------------------------------------
  const artSubtabs = document.querySelectorAll('.art-subtab');
  const artSubviews = { works: $('#art-works-view'), patterns: $('#art-patterns-view') };
  const setArtSubview = (view) => {
    artSubtabs.forEach((b) => b.classList.toggle('active', b.dataset.artview === view));
    for (const key in artSubviews) artSubviews[key].hidden = key !== view;
  };
  artSubtabs.forEach((b) => b.addEventListener('click', () => setArtSubview(b.dataset.artview)));

  const PATTERN_MODE_LABELS = { whole: '全体', char: '1文字ごと', line: '行ごと' };
  const patternBoard = $('#pattern-board');
  const resolvePatternBody = (name) => artPatterns.bodyByName(name);
  const patternIsEffect = (pat) => PatternEngine.needsInput(pat.body, resolvePatternBody);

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
      patternBoard.innerHTML = '<p class="fav-empty">パターンはまだありません。<br>「作成」から定義してください。</p>';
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
      const gridEl = document.createElement('div');
      gridEl.className = 'pattern-grid';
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
        gridEl.appendChild(tile);
      }
      frag.appendChild(gridEl);
    };
    appendSection('パターン ─ タップで展開して挿入（毎回抽選）', generators, false);
    appendSection('技 ─ タップで出力部の文字列に適用', effects, true);
    patternBoard.replaceChildren(frag);
  }

  function applyPatternToOutput(pat, mode) {
    const ta = output.ta;
    const hasSel = ta.selectionStart !== ta.selectionEnd;
    const start = hasSel ? ta.selectionStart : 0;
    const target = hasSel ? ta.value.slice(ta.selectionStart, ta.selectionEnd) : ta.value;
    if (!target) { showToast('出力部が空です'); return; }
    const { text, truncated } = PatternEngine.applyToText(pat.body, resolvePatternBody, target, mode);
    if (!text) { showToast('適用結果が空です'); return; }
    if (!hasSel) ta.setSelectionRange(0, ta.value.length);
    output.insert(text);
    ta.setSelectionRange(start, start + text.length);
    output.updateFakeCaret();
    for (const cp of distinctCodepoints(text)) history.record(cp);
    showToast(truncated ? '長すぎるため途中で打ち切りました' : `技「${pat.name}」を適用しました`);
  }

  function activatePattern(id) {
    const pat = artPatterns.find(id);
    if (!pat) return;
    if (patternIsEffect(pat)) { applyPatternToOutput(pat, pat.mode); return; }
    const { text, truncated } = PatternEngine.expand(pat.body, resolvePatternBody);
    if (!text) { showToast('展開結果が空です'); return; }
    output.insert(text);
    for (const cp of distinctCodepoints(text)) history.record(cp);
    if (truncated) showToast('長すぎるため展開を途中で打ち切りました');
  }

  function patternMenuItems(id) {
    const pat = artPatterns.find(id);
    if (!pat) return [];
    const items = [
      { label: '編集', icon: 'edit', onClick: () => openPatternEditModal(pat) },
      { label: '複製', icon: 'copy', onClick: () => artPatterns.duplicate(id) },
    ];
    if (patternIsEffect(pat)) {
      for (const mode of ['whole', 'char', 'line']) {
        items.push({
          label: `技を適用（${PATTERN_MODE_LABELS[mode]}）`,
          icon: 'in',
          onClick: () => applyPatternToOutput(pat, mode),
        });
      }
    } else {
      items.push({
        label: '展開して作品に保存', icon: 'art',
        onClick: () => {
          const { text } = PatternEngine.expand(pat.body, resolvePatternBody);
          if (!text) { showToast('展開結果が空です'); return; }
          art.add(text, pat.name);
          showToast('作品として保存しました');
        },
      });
    }
    items.push({
      label: '削除', icon: 'trash', danger: true,
      onClick: () => {
        const index = artPatterns.items.findIndex((p) => p.id === id);
        const snapshot = { ...pat };
        artPatterns.remove(id);
        showToast(`パターン「${pat.name}」を削除しました`, {
          label: '取り消し',
          onClick: () => artPatterns.insert(snapshot, index),
        });
      },
    });
    return items;
  }

  bindTileBoard(patternBoard, '.pattern-tile[data-pattern-id]', 'patternId', activatePattern, patternMenuItems);
  artPatterns.subscribe(renderPatternBoard);
  renderPatternBoard();

  // ---- パターン編集モーダル --------------------------------------------------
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
    setPatternEditMode(pat ? pat.mode : 'whole');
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
    if (!name) { showToast('名前を入力してください'); return; }
    if (!body) { showToast('本文が空です'); return; }
    if (patternEditingId) artPatterns.update(patternEditingId, { name, body, mode: patternEditMode });
    else artPatterns.add({ name, body, mode: patternEditMode });
    closePatternEditModal();
    showToast('パターンを保存しました');
  });
  document.addEventListener('keydown', (e) => {
    if (!patternEditModal.hidden && e.key === 'Escape') closePatternEditModal();
  });

  // ---- font/theme/drawers ---------------------------------------------------
  setupFontToggle();
  setupThemeToggle();
  drawers = setupDrawers(sidebar);

  // Segmented controls get one sliding lens; its gentle spring is --spring in
  // css/styles.css.
  for (const el of document.querySelectorAll('.tab-bar, .theme-toggle, .font-toggle, .art-subtabs, .block-sidebar-tabs'))
    bindSlidingLens(el);

  // ---- mode toggle -----------------------------------------------------------
  const tabs = document.querySelectorAll('.mode-tab');
  const panels = { all: $('#panel-all'), lists: $('#panel-lists'), art: $('#panel-art') };
  const modeAliases = { current: 'lists', history: 'lists', fav: 'lists' };
  let currentMode = 'all';
  const normalizeMode = (mode) => modeAliases[mode] || mode;
  const setMode = (mode, updateUrl = true) => {
    mode = normalizeMode(mode);
    if (!panels[mode]) return;
    currentMode = mode;
    tabs.forEach((x) => x.classList.toggle('active', x.dataset.mode === mode));
    for (const key in panels) panels[key].hidden = mode !== key;
    if (mode === 'all') grid.refreshLayout(true);
    if (updateUrl) UrlState.set('mode', mode);
  };
  tabs.forEach((t) => t.addEventListener('click', () => setMode(t.dataset.mode)));

  window.addEventListener('hashchange', () => {
    const mode = normalizeMode(UrlState.get('mode'));
    if (mode && mode !== currentMode && panels[mode]) setMode(mode, false);
  });
  setMode(UrlState.get('mode') || 'all');

  // Shared Unicode Art link: load the shared text into the output area and
  // land on the Art tab, then strip the parameter so it is not inserted twice.
  const sharedArt = UrlState.get('art');
  if (sharedArt) {
    output.insert(sharedArt);
    for (const cp of distinctCodepoints(sharedArt)) history.record(cp);
    setMode('art');
    UrlState.set('art', null);
  }

  revealInAll = (cp, flash = true) => {
    setMode('all');
    modal.close();
    grid.scrollToCp(cp, flash);
  };

  // start names/descriptions prefetch in the background (non-blocking)
  D.ensureNames();
  D.ensureDescriptions();
  $('#loading').remove();

  window.__app = { output, mylists, history, grid, header, modal, insert, drawListBoard };
}

// Unique codepoints in a string, in order of first appearance.
function distinctCodepoints(str) {
  const seen = new Set();
  const list = [];
  for (const ch of str) {
    const cp = ch.codePointAt(0);
    if (!seen.has(cp)) { seen.add(cp); list.push(cp); }
  }
  return list;
}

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

// auto/light/dark theme. "auto" removes the explicit attribute so the OS
// media query takes over again (and removes the saved choice).
function setupThemeToggle() {
  const KEY = 'unicode-app:theme:v1';
  const THEMES = ['light', 'dark'];
  const opts = document.querySelectorAll('.theme-opt');
  const stored = () => {
    const v = window.App.Util.storage.get(KEY, null);
    return THEMES.includes(v) ? v : null;
  };
  const render = () => {
    const explicit = stored();
    opts.forEach((o) => o.classList.toggle('active',
      explicit ? o.dataset.themeOpt === explicit : o.dataset.themeOpt === 'auto'));
  };
  const apply = (theme) => {
    if (theme === 'auto') {
      delete document.documentElement.dataset.theme;
      window.App.Util.storage.set(KEY, '');
    } else {
      document.documentElement.dataset.theme = theme;
      window.App.Util.storage.set(KEY, theme);
    }
    render();
  };
  opts.forEach((o) => o.addEventListener('click', () => apply(o.dataset.themeOpt)));
  render();
}

// The two sidebars. Below the wide breakpoint they slide in from their own
// side: opened by the button on that side; closed by the backdrop, ×, Escape
// or a swipe back toward their edge (no edge swipe to open -- it would fight
// the browser's back gesture). At the wide breakpoint they stay docked.
function setupDrawers(sidebar) {
  const left = document.querySelector('.menu-left');
  const right = document.querySelector('.menu-right');
  const backdrop = document.querySelector('#drawer-backdrop');
  const docked = window.matchMedia('(min-width: 1100px)');
  const SWIPE_PX = 60;

  const close = () => {
    left.classList.remove('open');
    right.classList.remove('open');
    backdrop.classList.remove('open');
  };
  const open = (drawer) => {
    close();
    if (docked.matches) return;
    drawer.classList.add('open');
    backdrop.classList.add('open');
  };
  const openRight = (focusSearch = false) => {
    open(right);
    sidebar.scrollToCurrentBlock();
    // synchronously, inside the tap: iOS only raises the keyboard then
    if (focusSearch) sidebar.focusSearch();
  };

  document.querySelector('#menu-left-toggle').addEventListener('click', () => open(left));
  document.querySelector('#menu-right-toggle').addEventListener('click', () => openRight());
  backdrop.addEventListener('click', close);
  for (const btn of document.querySelectorAll('.drawer-close'))
    btn.addEventListener('click', close);
  document.addEventListener('keydown', (e) => {
    // an open menu takes Escape first
    if (e.key === 'Escape' && !e.defaultPrevented) close();
  });
  docked.addEventListener('change', close);

  for (const [drawer, direction] of [[left, -1], [right, 1]]) {
    let start = null;
    drawer.addEventListener('touchstart', (e) => {
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    drawer.addEventListener('touchend', (e) => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      if (dx * direction > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) close();
      start = null;
    }, { passive: true });
  }
  return { close, openRight };
}

// Lowest unused "マイリスト N" (N starting at 1), checked against actual
// existing names rather than list count.
function nextMylistName(lists) {
  const existing = new Set(lists.map((l) => l.name));
  let n = 1;
  while (existing.has(`マイリスト ${n}`)) n++;
  return `マイリスト ${n}`;
}

// Render a list of codepoints as a clickable keyboard. List marks always use
// the first containing list's symbol plus a count for multiple memberships;
// visibility itself is a body-class switch (show-marks), so the toggle does
// not require rebuilding every board.
function renderCharBoard(el, list, mylists, colorMode, emptyHtml) {
  if (!list.length) {
    el.innerHTML = `<p class="fav-empty">${emptyHtml}</p>`;
    return;
  }
  const mode = colorMode.get();
  const wrap = document.createElement('div');
  wrap.className = 'fav-grid';
  for (const cp of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cell';
    b.dataset.cp = cp;
    b.dataset.group = D.groupForMode(mode, cp) || '';
    const controlAbbr = D.controlAbbr(cp);
    if (controlAbbr) b.classList.add('control');
    else if (D.isBlankGlyph(cp)) b.classList.add('blank');
    b.innerHTML =
      `<span class="glyph">${controlAbbr || escapeHtml(D.glyphFor(cp))}</span>` +
      `<span class="cp">${D.hex(cp)}</span>` +
      markHtml(mylists, cp);
    wrap.appendChild(b);
  }
  el.replaceChildren(wrap);
}

const ART_MAX_LINES = 20;

function renderArtBoard(el, items, emptyHtml) {
  if (!items.length) {
    el.innerHTML = `<p class="fav-empty">${emptyHtml}</p>`;
    return;
  }
  const wrap = document.createElement('div');
  wrap.className = 'art-grid';
  for (const work of items) {
    const tile = document.createElement('div');
    tile.className = 'art-tile';
    tile.dataset.artId = work.id;
    const lines = work.text.split('\n');
    const displayText = lines.length > ART_MAX_LINES
      ? lines.slice(0, ART_MAX_LINES).join('\n') + '\n…'
      : work.text;
    tile.innerHTML =
      (work.title ? `<div class="art-tile-title">${escapeHtml(work.title)}</div>` : '') +
      `<div class="art-tile-text">${escapeHtml(displayText)}</div>`;
    wrap.appendChild(tile);
  }
  el.replaceChildren(wrap);

  const ART_MIN_SCALE = 0.5;
  for (const textEl of wrap.querySelectorAll('.art-tile-text')) {
    const available = textEl.clientWidth;
    const natural = textEl.scrollWidth;
    if (available > 0 && natural > available) {
      const fontSize = parseFloat(getComputedStyle(textEl).fontSize);
      const scale = Math.max(ART_MIN_SCALE, available / natural);
      textEl.style.fontSize = `${fontSize * scale}px`;
    }
  }
}

function bindTileBoard(root, selector, dataKey, activate, menuItems) {
  bindLongPressMenu(root, {
    resolve: (t) => { const el = t.closest(selector); return el ? el.dataset[dataKey] : null; },
    onTap: activate,
    onMenu: (id, x, y) => openMenu(x, y, menuItems(id, x, y)),
    suppressOnCancel: true,
  });
}

function buildArtShareUrl(text) {
  const params = new URLSearchParams();
  params.set('mode', 'art');
  params.set('art', text);
  return `${location.origin}${location.pathname}${location.search}#${params.toString()}`;
}

async function copyTextToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      return true;
    } catch {
      return false;
    }
  }
}

main().catch((err) => {
  console.error(err);
  document.body.innerHTML = `<p style="padding:2rem;color:#f88">読み込みに失敗しました: ${err.message}</p>`;
});

})();
