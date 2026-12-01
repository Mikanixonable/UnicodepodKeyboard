// Current-position header over the table, and the move & search sidebar.

(function () {

const D = window.App.Data;
const { escapeHtml, bindLongPressMenu, icon } = window.App.Util;

function planeLabel(p) {
  const { ja, en } = D.planeInfo(p);
  return `第${p}面（Plane ${p}）: ${ja}（${en}）`;
}

// Legend content depends on the current color-coding mode, so the grid,
// boards, and block picker all read it from a single place.
function legendHtmlFor(mode) {
  if (mode === 'none') {
    return '<span class="legend-item legend-none">色分けなし（No coloring）</span>';
  }
  if (mode === 'ios') return window.App.PuaEnv.legendHtml();
  if (mode === 'age') {
    // Version name + year range are already combined into one string (e.g.
    // "v1.x(1991-1993)") -- a single label, not a ja/en pair, so it fits on
    // one line without duplicating the version number.
    return D.ERAS
      .map((e) => `<span class="legend-item"><span class="swatch" data-group="${e.key}"></span><span class="legend-label"><span class="legend-ja">${e.en}</span></span></span>`)
      .join('');
  }
  return Object.entries(D.GROUP_LABELS)
    .map(([g, [ja, en]]) =>
      `<span class="legend-item"><span class="swatch" data-group="${g}"></span><span class="legend-label"><span class="legend-ja">${ja}</span><span class="legend-en">${en}</span></span></span>`)
    .join('');
}

// Self-contained legend widget: the color-mode toggle (なし/種類/追加時期)
// plus the matching legend for whichever mode is active. Instantiate one per
// place the legend should appear (the shared bar above all four tabs, and
// the block picker popup) -- each re-renders itself on color-mode change.
class Legend {
  constructor(root, colorMode) {
    this.root = root;
    this.colorMode = colorMode;
    this.render();
    this.colorMode.subscribe(() => this.render());
  }

  render() {
    const mode = this.colorMode.get();
    this.root.innerHTML =
      `<div class="colormode-toggle" role="group" aria-label="色分け方式">
        <span class="colormode-label">色分け</span>
        <button type="button" class="colormode-opt" data-colormode="none">なし</button>
        <button type="button" class="colormode-opt" data-colormode="category">種類</button>
        <button type="button" class="colormode-opt" data-colormode="age">追加時期</button>
        <button type="button" class="colormode-opt" data-colormode="ios" title="私用領域が iOS の Discord / X で表示されるか">iOS表示</button>
      </div>
      <div class="legend-items">${legendHtmlFor(mode)}</div>`;
    for (const btn of this.root.querySelectorAll('.colormode-opt')) {
      btn.classList.toggle('active', btn.dataset.colormode === mode);
      btn.addEventListener('click', () => this.colorMode.set(btn.dataset.colormode));
    }
  }
}

// Builds the plane-header + block-item <li>s shared by the block-picker
// modal list and the persistent sidebar list. onItemClick(block) is called
// on click; the two callers differ only in what else that does (close the
// modal, or not). onContextMenu(block, x, y), if given, is wired to
// right-click (used for the favorite-block toggle). blocks defaults to every
// block, in codepoint order; pass a filtered/reordered list (e.g. the
// favorited ones, in the user's custom order) to render a subset instead.
// noPlaneHeaders skips the "第N面" group headers -- appropriate for a
// custom-ordered list, where blocks no longer run in ascending codepoint
// order and a header-per-plane-change would be meaningless. draggable +
// onReorder(draggedCp, droppedOnCp) wire up HTML5 drag-and-drop reordering.
function buildBlockList(listEl, mode, onItemClick, {
  blocks, blockFavorites, onContextMenu, noPlaneHeaders, draggable, onReorder,
} = {}) {
  const frag = document.createDocumentFragment();
  let lastPlane = null;
  const planeHeaders = [];
  for (const b of (blocks || D.getBlocks())) {
    const plane = b.s >>> 16;
    if (!noPlaneHeaders && plane !== lastPlane) {
      lastPlane = plane;
      const header = document.createElement('li');
      header.className = 'plane-header';
      header.role = 'presentation';
      header.textContent = planeLabel(plane);
      frag.appendChild(header);
      planeHeaders.push({ plane, el: header });
    }
    const { ja, en } = D.blockLabel(b.n);
    const group = D.blockGroupForMode(mode, b) || '';
    const samples = D.sampleGlyphs(b, 3);
    const isFav = blockFavorites ? blockFavorites.has(b.s) : false;
    const li = document.createElement('li');
    li.role = 'option';
    li.className = 'block-item';
    li.classList.toggle('is-fav', isFav);
    li.dataset.cp = b.s;
    li.dataset.group = group;
    const range = `U+${D.hex(b.s)}–U+${D.hex(b.e)}`;
    li.title = range;
    li.innerHTML =
      `<div class="block-item-head">` +
        `<span class="swatch" data-group="${group}"></span>` +
        `<span class="block-item-name">` +
          `<span class="name-ja">${escapeHtml(ja || en)}</span>` +
          (ja ? `<span class="name-en">${escapeHtml(en)}</span>` : '') +
          `<span class="block-item-range">${range}</span>` +
        `</span>` +
        `<span class="block-item-fav" aria-hidden="true">★</span>` +
      `</div>` +
      (samples.length
        ? `<div class="block-item-samples">${samples.map((cp) => `<span class="sample-glyph">${escapeHtml(D.glyphFor(cp))}</span>`).join('')}</div>`
        : '');
    if (onContextMenu) {
      // Without the long-press fallback there'd be no way to reach
      // "お気に入りブロックに追加" on mobile (see bindLongPressMenu).
      bindLongPressMenu(li, {
        resolve: () => b,
        onTap: onItemClick,
        onMenu: (block, x, y) => onContextMenu(block, x, y),
        suppressOnCancel: true,
        stopSuppressedClick: true,
      });
    } else {
      li.addEventListener('click', () => onItemClick(b));
    }
    if (draggable) {
      li.draggable = true;
      li.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', String(b.s));
        e.dataTransfer.effectAllowed = 'move';
        li.classList.add('dragging');
      });
      li.addEventListener('dragend', () => li.classList.remove('dragging'));
      li.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        li.classList.add('drag-over');
      });
      li.addEventListener('dragleave', () => li.classList.remove('drag-over'));
      li.addEventListener('drop', (e) => {
        e.preventDefault();
        li.classList.remove('drag-over');
        const draggedCp = Number(e.dataTransfer.getData('text/plain'));
        if (Number.isFinite(draggedCp) && draggedCp !== b.s && onReorder) onReorder(draggedCp, b.s);
      });
    }
    frag.appendChild(li);
  }
  listEl.appendChild(frag);
  return { items: [...listEl.querySelectorAll('.block-item')], planeHeaders };
}

// Right-click menu shared by the modal list and the sidebar list: toggle
// whether this block is in the favorite-blocks set (shown in the right menu
// zone's "お気に入り" tab).
// FLIP reorder animation: snapshot each item's position (keyed by its
// data-cp) before the DOM mutates, then after `rebuild()` runs, slide items
// from their old spot to the new one so drag-reordering doesn't just snap.
function animateReorder(listEl, rebuild) {
  const before = new Map();
  for (const li of listEl.querySelectorAll('.block-item'))
    before.set(li.dataset.cp, li.getBoundingClientRect());
  rebuild();
  for (const li of listEl.querySelectorAll('.block-item')) {
    const old = before.get(li.dataset.cp);
    if (!old) continue;
    const now = li.getBoundingClientRect();
    const dx = old.left - now.left;
    const dy = old.top - now.top;
    if (!dx && !dy) continue;
    li.style.transition = 'none';
    li.style.transform = `translate(${dx}px, ${dy}px)`;
    requestAnimationFrame(() => {
      li.style.transition = 'transform .2s ease';
      li.style.transform = '';
    });
  }
}

function openBlockFavMenu(b, x, y, blockFavorites) {
  const isFav = blockFavorites.has(b.s);
  window.App.Menu.openMenu(x, y, [{
    label: isFav ? 'お気に入りブロックから外す' : 'お気に入りブロックに追加',
    icon: 'star',
    onClick: () => blockFavorites.toggle(b.s),
  }]);
}

// Renders "第N面" shortcut buttons and wires them to scroll the list to that
// plane's header. `extraButtons` (an array of {label, title, onClick}) render
// before the plane buttons in the same row.
function wirePlaneJump(container, planeHeaders, { scrollTo, extraButtons = [] } = {}) {
  const extraHtml = extraButtons
    .map((b, i) => `<button type="button" class="plane-jump-btn" data-extra="${i}" title="${escapeHtml(b.title || b.label)}">${b.label}</button>`)
    .join('');
  const planeHtml = planeHeaders
    .map(({ plane }) => `<button type="button" class="plane-jump-btn" data-plane="${plane}" title="${escapeHtml(planeLabel(plane))}">第${plane}面</button>`)
    .join('');
  container.innerHTML = extraHtml + planeHtml;
  for (const btn of container.querySelectorAll('[data-extra]')) {
    const i = Number(btn.dataset.extra);
    btn.addEventListener('click', () => extraButtons[i].onClick());
  }
  for (const btn of container.querySelectorAll('[data-plane]')) {
    btn.addEventListener('click', () => {
      const plane = Number(btn.dataset.plane);
      const target = planeHeaders.find((h) => h.plane === plane);
      if (target) scrollTo(target.el);
    });
  }
}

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

// Current position over the table: one joined capsule. Both halves open the
// move sidebar; the code point half also focuses its search field.
class BlockHeader {
  constructor(root, { colorMode, onOpen }) {
    this.colorMode = colorMode;
    this.current = null;
    this.currentBlock = null;
    root.innerHTML = `
      <div class="here">
        <button type="button" class="here-name" title="ブロック一覧を開く">
          <span class="swatch"></span>
          <span class="name-ja">—</span>
          <span class="name-en"></span>
        </button>
        <button type="button" class="here-jump" title="番号・名前・文字で移動">U+0000</button>
      </div>`;
    this.swatchEl = root.querySelector('.swatch');
    this.nameJaEl = root.querySelector('.name-ja');
    this.nameEnEl = root.querySelector('.name-en');
    this.jumpEl = root.querySelector('.here-jump');
    root.querySelector('.here-name').addEventListener('click', () => onOpen(false));
    this.jumpEl.addEventListener('click', () => onOpen(true));
    this.colorMode.subscribe(() => this.applyColor());
  }

  applyColor() {
    const b = this.currentBlock;
    const group = b ? (D.blockGroupForMode(this.colorMode.get(), b) || '') : '';
    this.swatchEl.dataset.group = group;
    this.swatchEl.hidden = !group;
  }

  setTopCp(cp) {
    this.jumpEl.textContent = `U+${D.hex(cp)}`;
    const b = D.blockOf(cp);
    const name = b ? b.n : 'No Block';
    this.currentBlock = b;
    this.applyColor();
    if (name === this.current) return;
    this.current = name;
    const { ja, en } = b ? D.blockLabel(b.n) : { ja: '未割り当て', en: name };
    this.nameJaEl.textContent = ja || en;
    this.nameEnEl.textContent = ja ? en : '';
  }
}

window.App.Blocks = { BlockHeader, legendHtmlFor, Legend, BlockSidebar };

})();
