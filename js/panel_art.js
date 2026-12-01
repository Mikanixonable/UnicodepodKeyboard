(function () {

const Toast = window.App.Toast;
const Board = window.App.Board;
const ArtShare = window.App.ArtShare;
const { openMenu } = window.App.Menu;
const { escapeHtml, copyText, nextListName, icon } = window.App.Util;

// Unicode Art tiles: each is a saved whole-string snapshot of the output
// area (not per-codepoint like the other boards), so it gets its own
// render/bind rather than reusing Board.renderChars/Board.bindChars -- but the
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
        { label: '編集', icon: 'edit', onClick: () => artEditModal.open(work) },
        { label: '名前を変更', icon: 'edit', onClick: () => renameArt(work) },
        {
          label: '共有用リンクをコピー', icon: 'link',
          onClick: async () => {
            const ok = await copyText(ArtShare.buildUrl(work.text));
            Toast.show(ok ? '共有用リンクをコピーしました' : 'リンクのコピーに失敗しました');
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
              Toast.show(`${list.icon} ${list.name} から削除しました`,
                { onClick: () => artLists.setItems(list.id, before) });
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
          Toast.show('作品を削除しました', { onClick: () => art.insert(snapshot, index) });
        },
      });
      return items;
    };

    // One row of chips (全て + every artLists list, お気に入り included since
    // it's artLists' built-in first entry). Selecting a list also makes it
    // artLists.activeId; "…" acts on whatever is shown.
    const ART_ALL_VIEW = 'all';
    let artView = ART_ALL_VIEW;

    const artBoard = rootEl.querySelector('#art-board');
    const artChips = rootEl.querySelector('#art-view-chips');
    const artMoreBtn = rootEl.querySelector('#art-mylist-more');

    const renderArtChips = () => {
      const scrollLeft = artChips.scrollLeft;
      artChips.innerHTML = '';
      const entries = [
        { id: ART_ALL_VIEW, label: '全て', iconName: 'art' },
        ...artLists.lists.map((list) => ({ id: list.id, label: list.name, symbol: list.icon })),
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
          if (entry.id !== ART_ALL_VIEW) artLists.setActive(entry.id);
          renderArtChips();
          drawArtBoard();
        });
        artChips.appendChild(b);
      }
      artChips.scrollLeft = scrollLeft;
      const list = artView === ART_ALL_VIEW ? null : artLists.findList(artView);
      artMoreBtn.disabled = !list || list.builtIn; // 全て・お気に入り are fixed
    };

    const drawArtBoard = () => {
      if (artView === ART_ALL_VIEW) {
        renderArtBoard(artBoard, art.items,
          '保存された作品はまだありません。<br>「保存」を押してください。');
        return;
      }
      const list = artLists.findList(artView);
      const items = list ? art.items.filter((w) => list.set.has(w.id)) : [];
      renderArtBoard(artBoard, items,
        `${list ? list.name : 'マイリスト'} はまだありません。<br>作品を長押し（または右クリック）して追加してください。`);
    };
    Board.bindTiles(artBoard, '.art-tile[data-art-id]', 'artId', insertArt, artMenuItems);

    rootEl.querySelector('#art-mylist-add').addEventListener('click', () => {
      const name = window.prompt('新しいマイリスト名を入力してください', nextListName(artLists.lists));
      if (!name) return;
      artView = artLists.createList(name).id;
      renderArtChips();
      drawArtBoard();
    });

    const showView = (view) => {
      artView = view;
      renderArtChips();
      drawArtBoard();
    };
    artMoreBtn.addEventListener('click', () => {
      const list = artView === ART_ALL_VIEW ? null : artLists.findList(artView);
      if (!list || list.builtIn) return;
      const r = artMoreBtn.getBoundingClientRect();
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
            showView(ART_ALL_VIEW);
            Toast.show(`「${list.name}」を削除しました`, {
              onClick: () => { artLists.restoreList(snapshot, index); showView(snapshot.id); },
            });
          },
        },
      ], { align: 'right' });
    });

    artLists.subscribe(() => { renderArtChips(); drawArtBoard(); });
    art.subscribe(drawArtBoard);
    renderArtChips();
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
};

})();
