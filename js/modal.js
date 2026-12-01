// Character detail modal with prev/next navigation, insert, and mylist toggle.

(function () {

  const D = window.App.Data;
  const UrlState = window.App.UrlState;

  function cpFromHash() {
    const raw = UrlState.get('cp');
    if (!raw) return null;
    const cp = parseInt(raw, 16);
    return Number.isFinite(cp) ? cp : null;
  }

  function setHash(cp) {
    UrlState.set('cp', cp == null ? null : cp.toString(16).toUpperCase());
  }

  const BUNDLED_PUA_LABELS = {
    subset: 'Private Use Subset（同梱。<a href="https://catrinity-font.de" target="_blank" rel="noopener">Catrinity</a> 由来、SIL OFL 1.1）',
    ornaments: 'Private Use Ornaments（同梱。<a href="https://www.kreativekorp.com/software/fonts/ksquare/" target="_blank" rel="noopener">Kreative Square</a> 由来、SIL OFL 1.1）',
    fontawesome: '<a href="https://fontawesome.com" target="_blank" rel="noopener">Font Awesome Free</a>（同梱。アイコンは <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>）',
  };

  // Which font draws a Private Use Area glyph in the current font mode. Only
  // the bundled fonts are knowable; the browser does not reveal OS fallbacks.
  function puaSourceText(cp) {
    let source = '端末のフォント（同梱の私用領域フォントは「拡張」のみ）';
    if (document.documentElement.dataset.font === 'extended') {
      source = BUNDLED_PUA_LABELS[D.bundledPuaFontOf(cp)]
        || '同梱フォントに字形なし（表示される場合は端末のフォント）';
    }
    return `${source}<br><span class="legend-en">私用領域の字形はフォント依存です。他の端末やアプリでは、字形が違うか表示されないことがあります。</span>`;
  }

  class DetailModal {
    constructor(root, { onInsert, onReveal, onAddMenu, onCopyDone, mylists }) {
      this.root = root;
      this.onInsert = onInsert;
      this.onReveal = onReveal;
      this.onAddMenu = onAddMenu;
      this.onCopyDone = onCopyDone;
      this.fav = mylists;
      this.cp = null;

      const { icon } = window.App.Util;
      root.innerHTML = `
      <div class="modal-backdrop"></div>
      <div class="modal-box" role="dialog" aria-modal="true" aria-label="文字の詳細">
        <div class="modal-close-anchor">
          <button type="button" class="modal-close icon-btn sm filled" aria-label="閉じる">${icon('x')}</button>
        </div>
        <div class="modal-nav">
          <button type="button" class="icon-btn filled nav-prev" title="前の文字" aria-label="前の文字">${icon('left')}</button>
          <div class="modal-glyph"></div>
          <button type="button" class="icon-btn filled nav-next" title="次の文字" aria-label="次の文字">${icon('right')}</button>
        </div>
        <div class="modal-name"></div>
        <div class="modal-actions">
          <button type="button" class="icon-btn filled reveal-btn" title="符号表で表示" aria-label="符号表で表示">${icon('locate')}</button>
          <button type="button" class="icon-btn filled insert-btn primary" title="入力" aria-label="入力">${icon('in')}</button>
          <button type="button" class="icon-btn filled copy-btn" title="コピー" aria-label="コピー">${icon('copy')}</button>
          <button type="button" class="icon-btn filled fav-btn" title="マイリストに登録" aria-label="マイリストに登録">${icon('star')}</button>
        </div>
        <dl class="modal-info"></dl>
      </div>`;

      this.glyphEl = root.querySelector('.modal-glyph');
      this.nameEl = root.querySelector('.modal-name');
      this.infoEl = root.querySelector('.modal-info');
      this.copyBtn = root.querySelector('.copy-btn');
      this.revealBtn = root.querySelector('.reveal-btn');
      this.favBtn = root.querySelector('.fav-btn');

      root.querySelector('.modal-close').addEventListener('click', () => this.close());
      root.querySelector('.modal-backdrop').addEventListener('click', () => this.close());
      root.querySelector('.nav-prev').addEventListener('click', () => this.step(-1));
      root.querySelector('.nav-next').addEventListener('click', () => this.step(1));
      root.querySelector('.insert-btn').addEventListener('click', () => this.onInsert(this.cp));
      this.copyBtn.addEventListener('click', () => this.copy());
      this.revealBtn.addEventListener('click', () => { if (this.cp != null && this.onReveal) this.onReveal(this.cp); });
      // same check menu as everywhere else a character is added to lists
      this.favBtn.addEventListener('click', () => {
        if (this.cp != null && this.onAddMenu) this.onAddMenu(this.cp, this.favBtn.getBoundingClientRect());
      });

      document.addEventListener('keydown', (e) => {
        // an open menu takes Escape first
        if (this.root.hidden || e.defaultPrevented) return;
        if (e.key === 'Escape') this.close();
        else if (e.key === 'ArrowLeft') this.step(-1);
        else if (e.key === 'ArrowRight') this.step(1);
      });
      this.fav.subscribe(() => { if (!this.root.hidden) this.updateFav(); });

      window.addEventListener('hashchange', () => {
        const cp = cpFromHash();
        if (cp != null && D.inScope(cp) && cp !== this.cp) this.open(cp, false);
        else if (cp == null && !this.root.hidden) this.close(false);
      });
      const initial = cpFromHash();
      if (initial != null && D.inScope(initial)) this.open(initial, false);
    }

    async open(cp, updateUrl = true) {
      this.cp = cp;
      this.root.hidden = false;
      this.render();
      this.nameEl.textContent = '読み込み中…';
      if (updateUrl) setHash(cp);
      const name = await D.getName(cp);
      if (this.cp !== cp) return;
      this.nameEl.textContent = name || '(名称なし)';
      // descriptions.js is prefetched in the background at startup, so this is
      // usually already resolved; re-render only covers the rare case where the
      // modal is opened (e.g. via a #cp= link) before that prefetch finishes.
      if (!D.descriptionSync(cp)) {
        await D.ensureDescriptions();
        if (this.cp === cp) this.render();
      }
    }

    close(updateUrl = true) {
      this.root.hidden = true;
      if (updateUrl) setHash(null);
    }

    async copy() {
      if (this.cp == null) return;
      const text = String.fromCodePoint(this.cp);
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch { /* ignore */ }
        ta.remove();
      }
      if (this.onCopyDone) this.onCopyDone();
    }

    step(dir) {
      const n = D.neighborInsertable(this.cp, dir);
      if (n != null) this.open(n);
    }

    updateFav() {
      this.favBtn.classList.toggle('member', this.fav.listsWith(this.cp).length > 0);
    }

    render() {
      const cp = this.cp;
      const controlAbbr = D.controlAbbr(cp);
      this.glyphEl.textContent = controlAbbr || D.glyphFor(cp);
      this.glyphEl.classList.toggle('control', !!controlAbbr);
      const cat = D.categoryOf(cp);
      const block = D.blockOf(cp);
      const blockText = block
        ? (D.blockLabel(block.n).ja ? `${D.blockLabel(block.n).ja}（${block.n}）` : block.n)
        : '未割り当て（No Block）';
      const plane = D.planeOf(cp);
      const { ja: planeJa, en: planeEn } = D.planeInfo(plane);
      const planeText = `第${plane}面（Plane ${plane}）：${planeJa}（${planeEn}）`;

      const group = D.groupOf(cp);
      const { ja: groupJa, en: groupEn } = D.groupLabel(group);
      const groupText = `<span class="swatch" data-group="${group}"></span>${groupJa} <span class="legend-en">${groupEn}</span>`;

      const era = D.eraOf(cp);
      const age = D.ageOf(cp);
      const { ja: eraJa, en: eraEn } = D.eraLabel(era);
      const eraText = `<span class="swatch" data-group="${era}"></span>${eraJa} <span class="legend-en">${eraEn}${age ? ` ・ Unicode ${age}` : ''}</span>`;

      const desc = D.descriptionSync(cp);
      const jsHex = cp.toString(16).toUpperCase();

      const rows = [
        ['コードポイント', `U+${D.hex(cp)}`],
        ['10進', String(cp)],
        ['ブロック / 面', `${blockText}<br><span class="legend-en">${planeText}</span>`],
        ['分類', `${cat} — ${D.categoryDesc(cat)}`],
        ['文字の種類', groupText],
        ['追加時期', eraText],
        desc ? ['説明', desc] : null,
        D.isBmpPua(cp) ? ['字形の出所', puaSourceText(cp)] : null,
        D.isBmpPua(cp) ? ['環境別の表示', window.App.PuaEnv.tableHtml(cp)] : null,
        ['UTF-8', D.utf8Bytes(cp).join(' ')],
        ['UTF-16', D.utf16Units(cp).join(' ')],
        ['HTML', `&amp;#${cp}; &nbsp; &amp;#x${D.hex(cp)};`],
        ['JavaScript', `0x${jsHex} ・ '\\u{${jsHex}}'`],
      ].filter(Boolean);
      this.infoEl.innerHTML = rows
        .map(([k, v]) => `<div class="info-row"><dt>${k}</dt><dd>${v}</dd></div>`)
        .join('');
      this.updateFav();
    }
  }

  window.App.Modal = { DetailModal };

})();
