// Persistent scrollable block list shown in the right menu zone: same look
// as the modal's list (colors, samples), clicking jumps the main grid
// without opening/closing anything. Has two tabs -- 全て (every block) and
// お気に入り (just the ones favorited via right-click, here or in the modal).
//
// Reuses the block-list-building helpers from js/blockheader.js
// (buildBlockList, animateReorder, openBlockFavMenu, wirePlaneJump) since
// both widgets render the same kind of block <li> and share the favorite
// toggle menu -- see the note at the top of js/blockheader.js.

(function () {

const D = window.App.Data;
const { buildBlockList, animateReorder, openBlockFavMenu, wirePlaneJump } = window.App.BlockHeader;

class BlockSidebar {
  constructor(root, { onJump, colorMode, blockFavorites }) {
    this.root = root;
    this.onJump = onJump;
    this.colorMode = colorMode;
    this.blockFavorites = blockFavorites;
    this.tab = 'all';
    this.currentCp = null;
    root.innerHTML = `
      <div class="block-sidebar-tabs" role="tablist">
        <button type="button" class="block-sidebar-tab active" data-tab="all" role="tab">全て</button>
        <button type="button" class="block-sidebar-tab" data-tab="fav" role="tab">★ お気に入り</button>
      </div>
      <div class="plane-jump" data-panel="all"></div>
      <ul class="block-list" data-panel="all" role="listbox"></ul>
      <ul class="block-list" data-panel="fav" role="listbox" hidden></ul>`;
    this.planeJumpEl = root.querySelector('.plane-jump');
    this.allListEl = root.querySelector('ul[data-panel="all"]');
    this.favListEl = root.querySelector('ul[data-panel="fav"]');

    this.buildAll();
    this.buildFav();

    for (const t of root.querySelectorAll('.block-sidebar-tab')) {
      t.addEventListener('click', () => this.setTab(t.dataset.tab));
    }
    this.colorMode.subscribe(() => { this.buildAll(); this.buildFav(); });
    this.blockFavorites.subscribe(() => { this.buildAll(); this.buildFav(); });
  }

  mode() { return this.colorMode.get(); }

  setTab(tab) {
    this.tab = tab;
    for (const t of this.root.querySelectorAll('.block-sidebar-tab'))
      t.classList.toggle('active', t.dataset.tab === tab);
    this.planeJumpEl.hidden = tab !== 'all';
    this.allListEl.hidden = tab !== 'all';
    this.favListEl.hidden = tab !== 'fav';
  }

  buildAll() {
    this.allListEl.replaceChildren();
    const { items, planeHeaders } = buildBlockList(this.allListEl, this.mode(), (b) => this.onJump(b.s), {
      blockFavorites: this.blockFavorites,
      onContextMenu: (b, x, y) => openBlockFavMenu(b, x, y, this.blockFavorites),
    });
    this.allItems = items;
    wirePlaneJump(this.planeJumpEl, planeHeaders, {
      extraButtons: [
        { label: '現在地', title: '現在表示中のブロックへ', onClick: () => this.scrollToCurrentBlock() },
        { label: '😀 絵文字', title: '絵文字ブロックへ', onClick: () => this.scrollToEmojiBlock() },
      ],
    });
  }

  // Called from the main grid's onTopCpChange (see app.js), same as
  // BlockHeader.setTopCp -- tracks which block is currently scrolled into
  // view in the 符号表 grid, for the 現在地 shortcut button below.
  setTopCp(cp) {
    this.currentCp = cp;
  }

  scrollToBlockStart(startCp) {
    const li = this.allListEl.querySelector(`.block-item[data-cp="${startCp}"]`);
    if (li) li.scrollIntoView({ block: 'start' });
  }

  scrollToCurrentBlock() {
    if (this.currentCp == null) return;
    const b = D.blockOf(this.currentCp);
    if (b) this.scrollToBlockStart(b.s);
  }

  scrollToEmojiBlock() {
    const b = D.getBlocks().find((blk) => D.blockGroup(blk) === 'emoji');
    if (b) this.scrollToBlockStart(b.s);
  }

  // Favorites keep the user's own drag-to-reorder order (not codepoint
  // order), so no plane headers (a plane-change header would be meaningless
  // once entries are reshuffled) and drag-and-drop is enabled here only.
  buildFav() {
    animateReorder(this.favListEl, () => {
      this.favListEl.replaceChildren();
      const byStart = new Map(D.getBlocks().map((b) => [b.s, b]));
      const favBlocks = this.blockFavorites.list().map((cp) => byStart.get(cp)).filter(Boolean);
      if (!favBlocks.length) {
        const empty = document.createElement('li');
        empty.className = 'block-sidebar-empty';
        empty.role = 'presentation';
        empty.textContent = 'ブロックを右クリックして「お気に入りブロックに追加」してください。';
        this.favListEl.appendChild(empty);
        return;
      }
      buildBlockList(this.favListEl, this.mode(), (b) => this.onJump(b.s), {
        blocks: favBlocks,
        blockFavorites: this.blockFavorites,
        noPlaneHeaders: true,
        draggable: true,
        onReorder: (draggedCp, droppedOnCp) => this.blockFavorites.moveBefore(draggedCp, droppedOnCp),
        onContextMenu: (b, x, y) => openBlockFavMenu(b, x, y, this.blockFavorites),
      });
    });
  }
}

window.App = window.App || {};
window.App.BlockSidebar = { BlockSidebar };

})();
