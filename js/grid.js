// Virtualized 16-column Unicode grid with tap-to-insert and long-press / right-click menu.

(function () {

const D = window.App.Data;
const { escapeHtml, bindLongPressMenu } = window.App.Util;

// List mark for a cell: the first list's shape, plus the number of lists when
// there are several.
function markHtml(mylists, cp) {
  const lists = mylists.listsWith(cp);
  if (!lists.length) return '';
  const count = lists.length > 1 ? `<em>${lists.length}</em>` : '';
  return `<span class="mk" title="${escapeHtml(lists.map((l) => l.name).join('、'))}">${escapeHtml(lists[0].icon)}${count}</span>`;
}

const BUFFER = 6; // extra rows above/below viewport
const SCROLL_KEY = 'unicode-app:scroll-cp:v1';
const FLASH_MS = 1300;

class Grid {
  constructor(root, { onInsert, onCharMenu, mylists, colorMode, favHighlight, onTopCpChange }) {
    this.root = root;
    this.onInsert = onInsert;
    this.onCharMenu = onCharMenu;
    this.fav = mylists;
    this.colorMode = colorMode;
    this.favHighlight = favHighlight;
    this.onTopCpChange = onTopCpChange;
    this.rowH = D.ROW_H;

    root.innerHTML = `
      <div class="grid-scroll" tabindex="0">
        <div class="grid-sizer"></div>
        <div class="grid-rows"></div>
      </div>`;

    this.scroll = root.querySelector('.grid-scroll');
    this.rowsEl = root.querySelector('.grid-rows');
    this.sizerEl = root.querySelector('.grid-sizer');
    this.setSizerHeight();
    this.lastStart = -1;
    this.lastTopCp = -1;

    this.scroll.addEventListener('scroll', () => this.onScroll());
    this.bindPointer();
    this.fav.subscribe(() => this.rerender());
    this.colorMode.subscribe(() => this.rerender());
    window.addEventListener('resize', () => this.refreshLayout(true));
    this.refreshLayout(true);

    // restore scroll position (by codepoint, not raw pixels -- rowH depends
    // on viewport width, which may differ from the session that saved it)
    const saved = window.App.Util.storage.get(SCROLL_KEY, null);
    if (saved != null) {
      const cp = Number(saved);
      if (Number.isFinite(cp) && D.inScope(cp)) this.scrollToCp(cp);
    }
  }

  // Debounced so rapid scroll events don't hammer localStorage.
  saveScrollPos(cp) {
    clearTimeout(this.scrollSaveTimer);
    this.scrollSaveTimer = setTimeout(() => {
      window.App.Util.storage.set(SCROLL_KEY, String(cp));
    }, 250);
  }

  onScroll() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); });
  }

  visibleRowCount() {
    return Math.ceil(this.scroll.clientHeight / this.rowH);
  }

  // The block header and (on narrow screens) the tab dock float over the
  // table, so the scroll area is padded by their heights (CSS variables).
  // The padding sits outside the row model: scrollTop = row * rowH still puts
  // that row directly below the header.
  setSizerHeight() {
    this.sizerEl.style.height =
      `calc(${D.totalRows * this.rowH}px + var(--grid-pad-top) + var(--grid-pad-bottom))`;
  }

  refreshLayout(forceRender = false) {
    const currentWidth = this.scroll.clientWidth;
    if (currentWidth <= 0) return;

    // 16 columns; narrow screens show 8 codepoints per row. Switching rebuilds
    // the whole row model (D.setCols), so keep the current top codepoint
    // across the change instead of the same pixel scrollTop.
    const nextCols = window.matchMedia('(max-width: 768px)').matches ? 8 : 16;
    if (nextCols !== D.COLS) {
      const topCp = this.lastTopCp >= 0 ? this.lastTopCp : null;
      D.setCols(nextCols);
      this.setSizerHeight();
      if (topCp != null) this.scrollToCp(topCp, false);
    }

    // keeps the floating header clear of the scrollbar
    this.root.parentElement.style.setProperty(
      '--scrollbar-w', `${this.scroll.offsetWidth - this.scroll.clientWidth}px`);

    // cells fill the full width, edge to edge, and stay square
    const nextRowH = Math.max(1, currentWidth / D.COLS);
    const prevRowH = this.rowH;
    if (nextRowH !== prevRowH) {
      this.rowH = nextRowH;
      this.root.style.setProperty('--cell-size', `${nextRowH}px`);
      this.setSizerHeight();
    }
    this.render(forceRender || nextRowH !== prevRowH);
  }

  render(force) {
    // +1px tolerance (in scrollTop space, before dividing by rowH): scrollToCp()
    // sets scrollTop = row * rowH, but the browser snaps that to a whole
    // device pixel, which can land a hair under the exact boundary --
    // otherwise floors down to row-1 here. A row-space epsilon would need to
    // scale with rowH (and with row count, since float error grows with the
    // magnitude of row * rowH), so add the tolerance in pixel space instead.
    const scrolledRow = (this.scroll.scrollTop + 1) / this.rowH;
    const start = Math.max(0, Math.floor(scrolledRow) - BUFFER);
    const end = Math.min(D.totalRows, start + this.visibleRowCount() + BUFFER * 2);

    // notify block header of the top-most fully-scoped codepoint
    const topRow = Math.floor(scrolledRow);
    const topCp = D.rowToBaseCp(Math.min(topRow, D.totalRows - 1));
    if (topCp !== this.lastTopCp) {
      this.lastTopCp = topCp;
      if (this.onTopCpChange) this.onTopCpChange(topCp);
      this.saveScrollPos(topCp);
    }

    if (!force && start === this.lastStart) return;
    this.lastStart = start;

    const frag = document.createDocumentFragment();
    for (let row = start; row < end; row++) frag.appendChild(this.buildRow(row));
    this.rowsEl.replaceChildren(frag);
    this.rowsEl.style.transform = `translateY(${start * this.rowH}px)`;
  }

  rerender() { this.render(true); }

  buildRow(row) {
    const base = D.rowToBaseCp(row);
    const el = document.createElement('div');
    el.className = 'grid-row';
    for (let col = 0; col < D.COLS; col++) {
      const cp = base + col;
      el.appendChild(this.buildCell(cp));
    }
    return el;
  }

  buildCell(cp) {
    if (!D.inScope(cp)) {
      const d = document.createElement('div');
      d.className = 'cell empty';
      return d;
    }
    const mode = this.colorMode.get();
    if (D.isEmptyCell(cp)) {
      const d = document.createElement('div');
      d.className = 'cell empty';
      d.dataset.group = D.groupForMode(mode, cp) || ''; // unassigned / surrogate / control
      return d;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cell';
    const controlAbbr = D.controlAbbr(cp);
    if (controlAbbr) b.classList.add('control');
    else if (D.isBlankGlyph(cp)) b.classList.add('blank');
    b.dataset.cp = cp;
    b.dataset.group = D.groupForMode(mode, cp) || '';
    const glyph = controlAbbr || escapeHtml(D.glyphFor(cp));
    b.setAttribute('aria-label', `U+${D.hex(cp)}`);
    b.innerHTML =
      `<span class="glyph">${glyph}</span>` +
      `<span class="cp">${D.hex(cp)}</span>` +
      markHtml(this.fav, cp);
    return b;
  }

  cellCp(target) {
    const btn = target.closest('.cell[data-cp]');
    return btn ? Number(btn.dataset.cp) : null;
  }

  bindPointer() {
    // No pressed highlight on touch: touch browsers track :active by screen
    // position while the virtualized rows are rebuilt during scrolling, which
    // would leave the wrong cell highlighted (mouse feedback is in CSS).
    bindLongPressMenu(this.rowsEl, {
      resolve: (t) => this.cellCp(t),
      onTap: (cp) => this.onInsert(cp),
      onMenu: (cp, x, y) => this.onCharMenu(cp, x, y, this.rowsEl.querySelector(`.cell[data-cp="${cp}"]`)),
      suppressOnCancel: true,
    });
  }

  scrollToCp(cp, flash) {
    const row = D.cpToRow(cp);
    if (row == null) return;
    // put the target row at the top so the block header reflects it
    this.scroll.scrollTop = row * this.rowH;
    this.render(true);
    if (flash) this.flashCp(cp);
  }

  flashCp(cp) {
    const el = this.rowsEl.querySelector(`.cell[data-cp="${cp}"]`);
    if (!el) return;
    el.classList.remove('flash');
    void el.offsetWidth; // restart the animation
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), FLASH_MS);
  }
}

window.App.Grid = { Grid, markHtml };

})();
