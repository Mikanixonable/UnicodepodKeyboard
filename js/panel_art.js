(function () {

const Toast = window.App.Toast;
const TileBoard = window.App.TileBoard;
const ArtShare = window.App.ArtShare;
const { openMenu } = window.App.Menu;
const { escapeHtml, distinctCodepoints, copyText, nextListName } = window.App.Util;

// Unicode Art tiles: each is a saved whole-string snapshot of the output
// area (not per-codepoint like the other boards), so it gets its own
// render/bind rather than reusing CharBoard.render/CharBoard.bind -- but the
// *interaction* (tap to insert, long-press/right-click for a menu of
// secondary actions) matches every other board in the app for consistency,
// rather than a scattering of small corner buttons.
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

  // Shrink each tile's font-size just enough that its widest line fits
  // without wrapping -- word-wrapping an Art piece would shift later
  // characters onto a new line and visibly wreck its alignment, so
  // scaling the whole tile down is the lesser evil. Needs the tiles to
  // already be in the (now-attached) DOM to measure real layout widths.
  // Never shrinks past half-size though -- an extreme one-line piece would
  // otherwise scale down to an illegibly tiny font; overflow:hidden clips
  // whatever's still too wide beyond that floor instead.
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

// 「Unicode Art」タブの作品ビュー: ボード描画・タイルメニュー・Art マイリスト
// CRUD・作品保存・作品/パターン工房のサブタブ切替。
window.App.ArtPanel = class ArtPanel {
  constructor(rootEl, deps) {
    this.rootEl = rootEl;
    this.deps = deps;
    const { art, artLists, artEditModal, inserter, getOutputText } = deps;

    // ---- Unicode Art (saved output-area snapshots, shown as tiles) --------
    const insertArt = (id) => {
      const work = art.items.find((w) => w.id === id);
      if (!work) return;
      inserter.insertText(work.text);
    };

    const renameArt = (work) => {
      const name = window.prompt('題名を入力してください（空欄で無題）', work.title || '');
      if (name === null) return;
      art.rename(work.id, name.trim());
    };

    // Shared by every Unicode Art tile across all three sub-tabs (全て/お気に
    // 入り/マイリスト): rename, share, per-list add/remove (uses artLists --
    // a separate store from the character mylists, since these are different
    // features with different record types), and delete.
    const artMenuItems = (id) => {
      const work = art.items.find((w) => w.id === id);
      if (!work) return [];
      const items = [
        { label: '📝 編集', onClick: () => artEditModal.open(work) },
        { label: '✎ 名前を変更', onClick: () => renameArt(work) },
        {
          label: '🔗 共有用リンクをコピー',
          onClick: async () => {
            const ok = await copyText(ArtShare.buildUrl(work.text));
            Toast.show(ok ? '共有用リンクをコピーしました' : 'リンクのコピーに失敗しました');
          },
        },
      ];
      for (const list of artLists.lists) {
        const has = artLists.hasIn(list.id, id);
        items.push({
          label: `${list.icon} ${list.name}${has ? 'から外す' : 'に追加'}`,
          onClick: () => artLists.toggleIn(list.id, id),
        });
      }
      items.push({ label: '削除', onClick: () => art.remove(id) });
      return items;
    };

    // Single dropdown (全て + every artLists list, お気に入り included since
    // it's just artLists' built-in first entry) replaces separate sub-tabs --
    // selecting a list also makes it artLists.activeId, so create/rename/
    // delete always act on whatever's currently shown.
    const ART_ALL_VIEW = 'all';
    let artView = ART_ALL_VIEW;

    const artBoard = rootEl.querySelector('#art-board');
    const artViewSelect = rootEl.querySelector('#art-view-select');
    const artMylistAddBtn = rootEl.querySelector('#art-mylist-add');
    const artMylistRenameBtn = rootEl.querySelector('#art-mylist-rename');
    const artMylistDeleteBtn = rootEl.querySelector('#art-mylist-delete');

    const renderArtViewSelect = () => {
      const options = [`<option value="${ART_ALL_VIEW}">全て</option>`].concat(
        artLists.lists.map((list) => `<option value="${list.id}">${escapeHtml(`${list.icon} ${list.name}`)}</option>`)
      );
      artViewSelect.innerHTML = options.join('');
      artViewSelect.value = artView;
      const list = artView === ART_ALL_VIEW ? null : artLists.findList(artView);
      const locked = !list || list.builtIn; // 全て・お気に入り (built-in) can't be renamed/deleted
      artMylistRenameBtn.disabled = locked;
      artMylistRenameBtn.title = locked ? '名前を変更できません' : `${list.name} の名前を変更`;
      artMylistDeleteBtn.disabled = locked;
      artMylistDeleteBtn.title = locked ? '削除できません' : `${list.name} を削除`;
    };

    const drawArtBoard = () => {
      if (artView === ART_ALL_VIEW) {
        renderArtBoard(artBoard, art.items,
          '保存された作品はまだありません。<br>「＋ 現在の出力部を保存」を押してください。');
        return;
      }
      const list = artLists.findList(artView);
      const items = list ? art.items.filter((w) => list.set.has(w.id)) : [];
      renderArtBoard(artBoard, items,
        `${list ? list.name : 'マイリスト'} はまだありません。<br>作品を長押し（または右クリック）して追加してください。`);
    };
    TileBoard.bind(artBoard, '.art-tile[data-art-id]', 'artId', insertArt, artMenuItems);

    // Named so both the desktop buttons and the mobile "マイリスト操作" combined
    // menu (see #art-mylist-menu-btn below) can share the same logic.
    const doArtMylistAdd = () => {
      const suggested = nextListName(artLists.lists);
      const name = window.prompt('新しいマイリスト名を入力してください', suggested);
      if (!name) return;
      const list = artLists.createList(name);
      artView = list.id;
      renderArtViewSelect();
      drawArtBoard();
    };
    const doArtMylistRename = () => {
      const list = artView === ART_ALL_VIEW ? null : artLists.findList(artView);
      if (!list || list.builtIn) return;
      const name = window.prompt('新しい名前を入力してください', list.name);
      if (!name) return;
      artLists.renameList(list.id, name);
    };
    const doArtMylistDelete = () => {
      const list = artView === ART_ALL_VIEW ? null : artLists.findList(artView);
      if (!list || list.builtIn) return;
      if (!window.confirm(`「${list.name}」を削除しますか？`)) return;
      artLists.removeList(list.id);
      artView = ART_ALL_VIEW;
      renderArtViewSelect();
      drawArtBoard();
    };

    artViewSelect.addEventListener('change', () => {
      artView = artViewSelect.value;
      if (artView !== ART_ALL_VIEW) artLists.setActive(artView);
      renderArtViewSelect();
      drawArtBoard();
    });
    artMylistAddBtn.addEventListener('click', doArtMylistAdd);
    artMylistRenameBtn.addEventListener('click', doArtMylistRename);
    artMylistDeleteBtn.addEventListener('click', doArtMylistDelete);

    // Mobile: the three buttons above are hidden (see .board-bar .mylist-actions
    // in the max-width:768px media query) in favor of one combined "マイリスト
    //操作" button, offering the three choices first -- same ★/↺ pattern as
    // elsewhere in the top bar.
    rootEl.querySelector('#art-mylist-menu-btn').addEventListener('click', (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      const list = artView === ART_ALL_VIEW ? null : artLists.findList(artView);
      const locked = !list || list.builtIn;
      openMenu(r.left, r.bottom + 6, [
        { label: '＋ 作成', onClick: doArtMylistAdd },
        ...(locked ? [] : [
          { label: '名前変更', onClick: doArtMylistRename },
          { label: '削除', onClick: doArtMylistDelete },
        ]),
      ]);
    });

    artLists.subscribe(() => { renderArtViewSelect(); drawArtBoard(); });
    art.subscribe(drawArtBoard);
    renderArtViewSelect();
    drawArtBoard();

    rootEl.querySelector('#save-art-btn').addEventListener('click', () => {
      const text = getOutputText();
      if (!text) { Toast.show('出力部が空です'); return; }
      art.add(text);
      Toast.show('作品を保存しました');
    });

    // ---- 作品/パターン工房 sub-view toggle inside the Unicode Art tab. Like
    // the main tabs, the choice is deliberately session-only (SPEC §9).
    const artSubtabs = document.querySelectorAll('.art-subtab');
    const artSubviews = { works: rootEl.querySelector('#art-works-view'), patterns: rootEl.querySelector('#art-patterns-view') };
    const setArtSubview = (view) => {
      artSubtabs.forEach((b) => b.classList.toggle('active', b.dataset.artview === view));
      for (const key in artSubviews) artSubviews[key].hidden = key !== view;
    };
    artSubtabs.forEach((b) => b.addEventListener('click', () => setArtSubview(b.dataset.artview)));
  }

  render() {}
};

})();
