// Current-position header over the table.
//
// Also holds the block-list helpers used by js/blocksidebar.js
// (buildBlockList, animateReorder, openBlockFavMenu, wirePlaneJump,
// planeLabel), which it reaches through window.App.BlockHeader.

(function () {

const D = window.App.Data;
const { escapeHtml, bindLongPressMenu, icon } = window.App.Util;

function planeLabel(p) {
  const { ja, en } = D.planeInfo(p);
  return `第${p}面（Plane ${p}）: ${ja}（${en}）`;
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

// Current position over the table: one joined capsule. The block-name half
// opens the move sidebar; the code point half expands a dedicated hex input.
class BlockHeader {
  constructor(root, { colorMode, onOpen, onJump }) {
    this.colorMode = colorMode;
    this.onJump = onJump;
    this.current = null;
    this.currentBlock = null;
    const keys = [...'0123456789ABCDEF']
      .map((digit) => `<button type="button" class="cp-key pad-key" data-digit="${digit}">${digit}</button>`)
      .join('');
    root.innerHTML = `
      <div class="here">
        <button type="button" class="here-name" title="ブロック一覧を開く">
          <span class="swatch"></span>
          <span class="name-ja">—</span>
          <span class="name-en"></span>
        </button>
        <button type="button" class="here-jump" title="コードポイントを入力して移動" aria-expanded="false" aria-controls="cp-jump-panel">U+0000</button>
      </div>
      <form class="cp-jump" id="cp-jump-panel" autocomplete="off" hidden>
        <div class="cp-input-row">
          <span class="cp-prefix">U+</span>
          <input type="text" class="cp-input" inputmode="none" maxlength="6" placeholder="0000" aria-label="移動先のコードポイント（16進数）" spellcheck="false">
          <button type="button" class="cp-backspace icon-btn sm" title="1字削除" aria-label="1字削除">${icon('del')}</button>
        </div>
        <div class="cp-keypad" role="group" aria-label="16進キーボード">${keys}</div>
        <p class="cp-error" aria-live="polite" hidden>収録範囲外のコードポイントです</p>
        <div class="cp-jump-actions">
          <button type="button" class="cp-clear capsule sm">クリア</button>
          <span class="spacer"></span>
          <button type="submit" class="cp-go capsule sm" disabled>移動</button>
        </div>
      </form>`;
    this.swatchEl = root.querySelector('.swatch');
    this.nameJaEl = root.querySelector('.name-ja');
    this.nameEnEl = root.querySelector('.name-en');
    this.jumpEl = root.querySelector('.here-jump');
    this.jumpPanel = root.querySelector('.cp-jump');
    this.input = root.querySelector('.cp-input');
    this.keypadEl = root.querySelector('.cp-keypad');
    this.errorEl = root.querySelector('.cp-error');
    this.goEl = root.querySelector('.cp-go');

    root.querySelector('.here-name').addEventListener('click', () => {
      this.closeJump();
      onOpen();
    });
    this.jumpEl.addEventListener('click', () => this.toggleJump());
    this.jumpPanel.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submitJump();
    });
    this.input.addEventListener('input', () => this.cleanInput());
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.closeJump();
      }
    });
    this.keypadEl.addEventListener('click', (e) => {
      const key = e.target.closest('[data-digit]');
      if (key) this.insertDigit(key.dataset.digit);
    });
    root.querySelector('.cp-backspace').addEventListener('click', () => this.backspace());
    root.querySelector('.cp-clear').addEventListener('click', () => {
      this.input.value = '';
      this.updateJumpState();
      this.input.focus({ preventScroll: true });
    });
    document.addEventListener('pointerdown', (e) => {
      if (!this.jumpPanel.hidden && !root.contains(e.target)) this.closeJump();
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.jumpPanel.hidden && !e.defaultPrevented) {
        e.preventDefault();
        this.closeJump();
      }
    });
    this.colorMode.subscribe(() => this.applyColor());
  }

  toggleJump() {
    if (this.jumpPanel.hidden) this.openJump();
    else this.closeJump();
  }

  openJump() {
    this.jumpPanel.hidden = false;
    this.jumpEl.setAttribute('aria-expanded', 'true');
    this.input.value = '';
    this.updateJumpState();
    requestAnimationFrame(() => {
      if (!this.jumpPanel.hidden) this.input.focus({ preventScroll: true });
    });
  }

  closeJump() {
    this.jumpPanel.hidden = true;
    this.jumpEl.setAttribute('aria-expanded', 'false');
    this.input.blur();
  }

  cleanInput() {
    const cleaned = this.input.value.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 6);
    if (this.input.value !== cleaned) this.input.value = cleaned;
    this.updateJumpState();
  }

  insertDigit(digit) {
    const input = this.input;
    input.focus({ preventScroll: true });
    const value = input.value;
    const start = Math.min(input.selectionStart ?? value.length, value.length);
    const end = Math.min(input.selectionEnd ?? value.length, value.length);
    input.value = (value.slice(0, start) + digit + value.slice(end)).slice(0, 6);
    const caret = Math.min(start + 1, input.value.length);
    input.setSelectionRange(caret, caret);
    this.updateJumpState();
  }

  backspace() {
    const input = this.input;
    input.focus({ preventScroll: true });
    const value = input.value;
    let start = Math.min(input.selectionStart ?? value.length, value.length);
    let end = Math.min(input.selectionEnd ?? value.length, value.length);
    if (start === end && start > 0) start -= 1;
    input.value = value.slice(0, start) + value.slice(end);
    input.setSelectionRange(start, start);
    this.updateJumpState();
  }

  updateJumpState() {
    const value = this.input.value;
    const cp = value ? parseInt(value, 16) : null;
    const valid = cp != null && D.inScope(cp);
    this.goEl.disabled = !valid;
    this.input.setAttribute('aria-invalid', String(!!value && !valid));
    this.errorEl.hidden = !value || valid;
  }

  submitJump() {
    if (this.goEl.disabled) return;
    const cp = parseInt(this.input.value, 16);
    this.closeJump();
    if (this.onJump) this.onJump(cp);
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

window.App = window.App || {};
window.App.BlockHeader = { BlockHeader, buildBlockList, animateReorder, openBlockFavMenu, wirePlaneJump, planeLabel };

})();
