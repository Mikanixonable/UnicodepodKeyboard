(function () {

const Toast = window.App.Toast;
const { sanitizeName: sanitizePatternName } = window.App.ArtPatterns;
const PatternEngine = window.App.ArtPatterns.Engine;

// ---- パターン編集モーダル ----------------------------------------------
window.App.PatternEditModal = class PatternEditModal {
  constructor(el, { artPatterns }) {
    this.el = el;
    this.artPatterns = artPatterns;
    this.heading = el.querySelector('#pattern-edit-heading');
    this.nameInput = el.querySelector('#pattern-name-input');
    this.bodyInput = el.querySelector('#pattern-body-input');
    this.modeRow = el.querySelector('#pattern-mode-row');
    this.modeOpts = this.modeRow.querySelectorAll('.pattern-mode-opt');
    this.previewSample = el.querySelector('#pattern-preview-sample');
    this.previewOut = el.querySelector('#pattern-preview-out');
    this.editingId = null;
    this.editMode = 'whole';

    this.modeOpts.forEach((o) => o.addEventListener('click', () => this.setMode(o.dataset.patternMode)));
    for (const input of [this.nameInput, this.bodyInput, this.previewSample])
      input.addEventListener('input', () => this.renderPreview());
    el.querySelector('#pattern-reroll-btn').addEventListener('click', () => this.renderPreview());
    // 「＋ 作成」ボタンはモーダル自身ではなく Art タブのパターン工房ボード
    // 側（js/panel_art.js が描画する #pattern-add-btn）にあるため、
    // モーダルの DOM 部分木に閉じた el.querySelector では見つからない。
    document.querySelector('#pattern-add-btn').addEventListener('click', () => this.open(null));
    el.querySelector('#pattern-edit-close').addEventListener('click', () => this.close());
    el.querySelector('.modal-backdrop').addEventListener('click', () => this.close());
    el.querySelector('#pattern-edit-save').addEventListener('click', () => {
      const name = sanitizePatternName(this.nameInput.value);
      const body = this.bodyInput.value;
      if (!name) { Toast.show('名前を入力してください'); return; }
      if (!body) { Toast.show('本文が空です'); return; }
      if (this.editingId) artPatterns.update(this.editingId, { name, body, mode: this.editMode });
      else artPatterns.add({ name, body, mode: this.editMode });
      this.close();
      Toast.show('パターンを保存しました');
    });
    document.addEventListener('keydown', (e) => {
      if (!this.el.hidden && e.key === 'Escape') this.close();
    });
  }

  // Resolves {自分の名前} against the *editing* body text (not the stored
  // one), so a self-recursive pattern previews its unsaved edits live.
  resolver() {
    const editingName = sanitizePatternName(this.nameInput.value);
    return (name) => (editingName && name === editingName
      ? this.bodyInput.value
      : this.artPatterns.bodyByName(name));
  }

  renderPreview() {
    const body = this.bodyInput.value;
    const resolve = this.resolver();
    const isFx = body ? PatternEngine.needsInput(body, resolve) : false;
    // 適用単位/サンプル入力は技にしか意味がないので、生成パターンでは薄く無効化
    this.modeRow.classList.toggle('disabled', !isFx);
    this.previewSample.hidden = !isFx;
    if (!body) { this.previewOut.textContent = ''; return; }
    const r = isFx
      ? PatternEngine.applyToText(body, resolve, this.previewSample.value || 'あ', this.editMode)
      : PatternEngine.expand(body, resolve);
    this.previewOut.textContent = r.text + (r.truncated ? ' …' : '');
  }

  setMode(mode) {
    this.editMode = mode;
    this.modeOpts.forEach((o) => o.classList.toggle('active', o.dataset.patternMode === mode));
    this.renderPreview();
  }

  open(pat) {
    this.editingId = pat ? pat.id : null;
    this.heading.textContent = pat ? 'パターンを編集' : '新しいパターン';
    this.nameInput.value = pat ? pat.name : '';
    this.bodyInput.value = pat ? pat.body : '';
    this.previewSample.value = 'あいう';
    this.setMode(pat ? pat.mode : 'whole'); // renders the preview too
    this.el.hidden = false;
    (pat ? this.bodyInput : this.nameInput).focus();
  }

  close() {
    this.el.hidden = true;
    this.editingId = null;
  }
};

})();
