(function () {

const Toast = window.App.Toast;
const { escapeHtml, copyText } = window.App.Util;
const { STYLES: CONVERT_STYLES } = window.App.Convert;

// 「文字変換」タブ: 入出力・スタイル選択モーダル・変換/コピー/挿入。
// スタイル数が多いため、プルダウンではなく属性（category）ごとにグループ化した
// タイル選択モーダルで選ばせる（各タイルに変換例を3文字添えてイメージしやすくする）。
window.App.ConvertPanel = class ConvertPanel {
  constructor(deps) {
    const { inserter } = deps;
    const $ = (s) => document.querySelector(s);

    const convertInput = $('#convert-input');
    const convertOutput = $('#convert-output');
    const convertStyleBtn = $('#convert-style-btn');
    const convertStyleModal = $('#convert-style-modal');
    const convertStyleGroups = $('#convert-style-groups');
    let convertStyleId = CONVERT_STYLES[0].id;

    function currentConvertStyle() {
      return CONVERT_STYLES.find((s) => s.id === convertStyleId) || CONVERT_STYLES[0];
    }
    function renderConvertStyleBtn() {
      const style = currentConvertStyle();
      convertStyleBtn.innerHTML = `<span class="convert-style-btn-label">${escapeHtml(style.label)}</span><span class="convert-style-btn-preview">${escapeHtml(style.preview)}</span>`;
    }
    function renderConvertStyleGroups() {
      const groups = [];
      const byCategory = new Map();
      for (const style of CONVERT_STYLES) {
        if (!byCategory.has(style.category)) { byCategory.set(style.category, []); groups.push(style.category); }
        byCategory.get(style.category).push(style);
      }
      convertStyleGroups.innerHTML = groups.map((category) => `
        <div class="pattern-section-title">${escapeHtml(category)}</div>
        <div class="pattern-grid">
          ${byCategory.get(category).map((s) => `
            <button type="button" class="pattern-tile convert-style-tile${s.id === convertStyleId ? ' active' : ''}" data-convert-style-id="${s.id}">
              <span class="pattern-tile-name">${escapeHtml(s.label)}</span>
              <span class="pattern-tile-preview">${escapeHtml(s.preview)}</span>
            </button>
          `).join('')}
        </div>
      `).join('');
    }
    function openConvertStyleModal() {
      renderConvertStyleGroups();
      convertStyleModal.hidden = false;
    }
    function closeConvertStyleModal() { convertStyleModal.hidden = true; }
    convertStyleBtn.addEventListener('click', openConvertStyleModal);
    $('#convert-style-modal-close').addEventListener('click', closeConvertStyleModal);
    convertStyleModal.querySelector('.modal-backdrop').addEventListener('click', closeConvertStyleModal);
    document.addEventListener('keydown', (e) => {
      if (!convertStyleModal.hidden && e.key === 'Escape') closeConvertStyleModal();
    });
    convertStyleGroups.addEventListener('click', (e) => {
      const tile = e.target.closest('.convert-style-tile');
      if (!tile) return;
      convertStyleId = tile.dataset.convertStyleId;
      renderConvertStyleBtn();
      closeConvertStyleModal();
    });
    renderConvertStyleBtn();

    $('#convert-run-btn').addEventListener('click', () => {
      const text = convertInput.value;
      if (!text) { Toast.show('変換前の文字列が空です'); return; }
      convertOutput.value = currentConvertStyle().convert(text);
    });
    $('#convert-copy-btn').addEventListener('click', async () => {
      if (!convertOutput.value) { Toast.show('変換後の文字列が空です'); return; }
      const ok = await copyText(convertOutput.value);
      Toast.show(ok ? 'コピーしました' : 'コピーに失敗しました');
    });
    $('#convert-insert-btn').addEventListener('click', () => {
      const text = convertOutput.value;
      if (!text) { Toast.show('変換後の文字列が空です'); return; }
      inserter.insertText(text);
      Toast.show('出力部へ挿入しました');
    });
  }
};

})();
