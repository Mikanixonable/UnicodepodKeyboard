// The right "移動と検索" sidebar: one search field and the block list.
// The block-list helpers live in js/blockheader.js.

(function () {

const D = window.App.Data;
const { escapeHtml, icon } = window.App.Util;
const { legendHtmlFor } = window.App.Legend;
const { buildBlockList, animateReorder, openBlockFavMenu, wirePlaneJump } = window.App.BlockHeader;

// "移動と検索" sidebar: the one place to get somewhere in the table. A single
// field takes a block name, a code point ("2192", "U+2192") or a character;
// below it are the block list (全て / お気に入り), plane shortcuts and, for the
// category / age color modes, a legend that filters the list.
class BlockSidebar {
  constructor(root, { onJump, colorMode, blockFavorites }) {
    this.root = root;
    this.onJump = onJump;
    this.colorMode = colorMode;
    this.blockFavorites = blockFavorites;
    this.tab = 'all';
    this.currentCp = null;
    this.currentStart = null;
    this.activeFilter = null;
    root.innerHTML = `
      <form class="block-search-form" role="search" autocomplete="off">
        ${icon('search')}
        <input type="text" class="block-search" placeholder="ブロック名・番号・文字" aria-label="ブロック名・番号・文字で移動" spellcheck="false">
        <button type="button" class="block-search-clear icon-btn sm" aria-label="検索内容を削除" hidden>${icon('x')}</button>
      </form>
      <div class="block-sidebar-tabs seg" role="tablist">
        <button type="button" class="block-sidebar-tab active" data-tab="all" role="tab">全て</button>
        <button type="button" class="block-sidebar-tab" data-tab="fav" role="tab">お気に入り</button>
      </div>
      <div class="block-scroll">
        <button type="button" class="jump-row" hidden></button>
        <div class="plane-jump" data-panel="all"></div>
        <div class="filter-chips" aria-label="分類で絞り込み"></div>
        <ul class="block-list" data-panel="all" role="listbox"></ul>
        <ul class="block-list" data-panel="fav" role="listbox" hidden></ul>
        <p class="block-sidebar-empty" data-empty hidden>該当するブロックがありません。</p>
      </div>`;
    this.form = root.querySelector('.block-search-form');
    this.search = root.querySelector('.block-search');
    this.searchClear = root.querySelector('.block-search-clear');
    this.scrollEl = root.querySelector('.block-scroll');
    this.jumpRow = root.querySelector('.jump-row');
    this.planeJumpEl = root.querySelector('.plane-jump');
    this.chipsEl = root.querySelector('.filter-chips');
    this.allListEl = root.querySelector('ul[data-panel="all"]');
    this.favListEl = root.querySelector('ul[data-panel="fav"]');
    this.emptyEl = root.querySelector('[data-empty]');

    this.buildAll();
    this.buildFav();
    this.renderChips();

    for (const t of root.querySelectorAll('.block-sidebar-tab')) {
      t.addEventListener('click', () => this.setTab(t.dataset.tab));
    }
    this.search.addEventListener('input', () => this.filter());
    this.searchClear.addEventListener('click', () => this.clearSearch());
    // Enter goes to the typed code point, or else to the first matching block.
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.jumpRow.hidden && !this.jumpRow.disabled) { this.jumpRow.click(); return; }
      const list = this.tab === 'all' ? this.allListEl : this.favListEl;
      const first = this.search.value.trim() && list.querySelector('.block-item:not([hidden])');
      if (first) this.go(Number(first.dataset.cp));
      else this.search.blur();
    });
    this.jumpRow.addEventListener('click', () => this.go(Number(this.jumpRow.dataset.cp)));
    this.chipsEl.addEventListener('click', (e) => {
      const item = e.target.closest('.legend-item');
      const swatch = item && item.querySelector('.swatch[data-group]');
      if (!swatch) return;
      const g = swatch.dataset.group;
      this.activeFilter = this.activeFilter === g ? null : g;
      this.filter();
    });
    this.colorMode.subscribe(() => {
      // group keys differ between color modes, so drop the filter
      this.activeFilter = null;
      this.buildAll();
      this.buildFav();
      this.renderChips();
    });
    this.blockFavorites.subscribe(() => { this.buildAll(); this.buildFav(); });
  }

  mode() { return this.colorMode.get(); }

  go(cp) {
    this.search.blur();
    this.clearSearch();
    this.onJump(cp);
  }

  clearSearch() {
    this.search.value = '';
    this.filter();
  }

  focusSearch() { this.search.focus({ preventScroll: true }); }

  // "2192" / "U+2192" / "0x2192", or any single non-ASCII character.
  parseTarget(query) {
    const hexMatch = query.match(/^(?:U\+|0X)?([0-9A-F]{1,6})$/i);
    if (hexMatch) return parseInt(hexMatch[1], 16);
    const chars = [...query];
    return chars.length === 1 && chars[0].codePointAt(0) > 127 ? chars[0].codePointAt(0) : null;
  }

  filter() {
    const query = this.search.value.trim();
    const needle = query.toLowerCase();
    this.searchClear.hidden = !query;

    const cp = this.parseTarget(query);
    this.jumpRow.hidden = cp == null;
    if (cp != null) {
      const ok = D.inScope(cp);
      this.jumpRow.disabled = !ok;
      this.jumpRow.dataset.cp = cp;
      this.jumpRow.innerHTML = ok
        ? `${icon('locate')}<span>U+${D.hex(cp)} へ移動</span><b>${escapeHtml(D.glyphFor(cp))}</b>`
        : '<span>収録範囲外のコードポイントです</span>';
    }

    for (const list of [this.allListEl, this.favListEl]) {
      let header = null;
      let headerVisible = false;
      for (const el of list.children) {
        if (el.classList.contains('plane-header')) {
          if (header) header.hidden = !headerVisible;
          header = el;
          headerVisible = false;
          continue;
        }
        if (!el.classList.contains('block-item')) continue;
        const visible = (!needle || el.textContent.toLowerCase().includes(needle)) &&
          (!this.activeFilter || el.dataset.group === this.activeFilter);
        el.hidden = !visible;
        if (visible) headerVisible = true;
      }
      if (header) header.hidden = !headerVisible;
    }
    this.planeJumpEl.hidden = this.tab !== 'all' || !!needle || !!this.activeFilter;
    const current = this.tab === 'all' ? this.allListEl : this.favListEl;
    const items = current.querySelectorAll('.block-item');
    this.emptyEl.hidden = cp != null || !items.length || [...items].some((el) => !el.hidden);

    for (const item of this.chipsEl.querySelectorAll('.legend-item')) {
      const sw = item.querySelector('.swatch[data-group]');
      item.classList.toggle('legend-active', !!sw && sw.dataset.group === this.activeFilter);
    }
  }

  // Only the category / age legends have a per-block value to filter by.
  renderChips() {
    const mode = this.mode();
    const filterable = mode === 'category' || mode === 'age';
    this.chipsEl.hidden = !filterable;
    this.chipsEl.innerHTML = filterable ? legendHtmlFor(mode) : '';
    this.filter();
  }

  setTab(tab) {
    this.tab = tab;
    for (const t of this.root.querySelectorAll('.block-sidebar-tab'))
      t.classList.toggle('active', t.dataset.tab === tab);
    this.allListEl.hidden = tab !== 'all';
    this.favListEl.hidden = tab !== 'fav';
    this.filter();
  }

  buildAll() {
    this.allListEl.replaceChildren();
    const { planeHeaders } = buildBlockList(this.allListEl, this.mode(), (b) => this.go(b.s), {
      blockFavorites: this.blockFavorites,
      onContextMenu: (b, x, y) => openBlockFavMenu(b, x, y, this.blockFavorites),
    });
    wirePlaneJump(this.planeJumpEl, planeHeaders, {
      scrollTo: (el) => this.scrollToElement(el),
      extraButtons: [
        { label: '現在地', title: '現在表示中のブロックへ', onClick: () => this.scrollToCurrentBlock() },
        { label: '絵文字', title: '絵文字ブロックへ', onClick: () => this.scrollToEmojiBlock() },
      ],
    });
    this.markCurrent();
    this.filter();
  }

  // Called from the main grid's onTopCpChange (see app.js): tracks which
  // block is scrolled into view in the 符号表 grid.
  setTopCp(cp) {
    this.currentCp = cp;
    const b = D.blockOf(cp);
    const start = b ? b.s : null;
    if (start === this.currentStart) return;
    this.currentStart = start;
    this.markCurrent();
  }

  markCurrent() {
    for (const li of this.root.querySelectorAll('.block-item'))
      li.classList.toggle('active', Number(li.dataset.cp) === this.currentStart);
  }

  // Scrolls only the sidebar's own list (scrollIntoView would also move
  // ancestors).
  scrollToElement(el) {
    this.scrollEl.scrollTop += el.getBoundingClientRect().top - this.scrollEl.getBoundingClientRect().top;
  }

  scrollToBlockStart(startCp) {
    const li = this.allListEl.querySelector(`.block-item[data-cp="${startCp}"]`);
    if (li) this.scrollToElement(li);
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
  // order), so no plane headers and drag-and-drop is enabled here only.
  buildFav() {
    animateReorder(this.favListEl, () => {
      this.favListEl.replaceChildren();
      const byStart = new Map(D.getBlocks().map((b) => [b.s, b]));
      const favBlocks = this.blockFavorites.list().map((cp) => byStart.get(cp)).filter(Boolean);
      if (!favBlocks.length) {
        const empty = document.createElement('li');
        empty.className = 'block-sidebar-empty';
        empty.role = 'presentation';
        empty.textContent = 'ブロックを長押し（または右クリック）してお気に入りに追加してください。';
        this.favListEl.appendChild(empty);
        return;
      }
      buildBlockList(this.favListEl, this.mode(), (b) => this.go(b.s), {
        blocks: favBlocks,
        blockFavorites: this.blockFavorites,
        noPlaneHeaders: true,
        draggable: true,
        onReorder: (draggedCp, droppedOnCp) => this.blockFavorites.moveBefore(draggedCp, droppedOnCp),
        onContextMenu: (b, x, y) => openBlockFavMenu(b, x, y, this.blockFavorites),
      });
    });
    this.markCurrent();
    this.filter();
  }
}

window.App = window.App || {};
window.App.BlockSidebar = { BlockSidebar };

})();
