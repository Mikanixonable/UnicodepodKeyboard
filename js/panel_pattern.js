(function () {

const Toast = window.App.Toast;
const TileBoard = window.App.TileBoard;
const PatternEngine = window.App.ArtPatterns.Engine;

const PATTERN_MODE_LABELS = { whole: '全体', char: '1文字ごと', line: '行ごと' };

// パターン工房のボード: 生成パターン・技の一覧描画、プレビュー、展開挿入、
// 技の適用（全体/1文字ごと/行ごと）、タイルの長押しメニュー。
window.App.PatternPanel = class PatternPanel {
  constructor(el, deps) {
    this.deps = deps;
    const { artPatterns, art, patternEditModal, output, onRecordText } = deps;

    const patternBoard = el;
    const resolvePatternBody = (name) => artPatterns.bodyByName(name);
    const patternIsEffect = (pat) => PatternEngine.needsInput(pat.body, resolvePatternBody);

    // Tile previews re-expand on every render, so random patterns show a fresh
    // sample each time the board redraws. 技 previews show 「あ ⇒ 結果」.
    const patternPreviewFor = (pat, isFx) => {
      const r = isFx
        ? PatternEngine.applyToText(pat.body, resolvePatternBody, 'あ', pat.mode)
        : PatternEngine.expand(pat.body, resolvePatternBody);
      let text = r.text;
      const lines = text.split('\n');
      if (lines.length > 4) text = lines.slice(0, 4).join('\n') + '\n…';
      if (text.length > 300) text = text.slice(0, 300) + '…';
      return isFx ? `あ ⇒ ${text}` : text;
    };

    const renderPatternBoard = () => {
      if (!artPatterns.items.length) {
        patternBoard.innerHTML = '<p class="fav-empty">パターンはまだありません。<br>「＋ 作成」から定義してください。</p>';
        return;
      }
      const generators = [];
      const effects = [];
      for (const pat of artPatterns.items) (patternIsEffect(pat) ? effects : generators).push(pat);

      const frag = document.createDocumentFragment();
      const appendSection = (title, pats, isFx) => {
        if (!pats.length) return;
        const heading = document.createElement('div');
        heading.className = 'pattern-section-title';
        heading.textContent = title;
        frag.appendChild(heading);
        const grid = document.createElement('div');
        grid.className = 'pattern-grid';
        for (const pat of pats) {
          const tile = document.createElement('button');
          tile.type = 'button';
          tile.className = 'pattern-tile';
          tile.dataset.patternId = pat.id;
          const nameEl = document.createElement('span');
          nameEl.className = 'pattern-tile-name';
          nameEl.textContent = pat.name;
          if (isFx) {
            const badge = document.createElement('span');
            badge.className = 'pattern-tile-badge';
            badge.textContent = `技・${PATTERN_MODE_LABELS[pat.mode]}`;
            nameEl.appendChild(badge);
          }
          const previewEl = document.createElement('span');
          previewEl.className = 'pattern-tile-preview';
          previewEl.textContent = patternPreviewFor(pat, isFx);
          tile.append(nameEl, previewEl);
          grid.appendChild(tile);
        }
        frag.appendChild(grid);
      };
      appendSection('パターン ─ タップで展開して挿入（毎回抽選）', generators, false);
      appendSection('技 ─ タップで出力部の文字列に適用', effects, true);
      patternBoard.replaceChildren(frag);
    };
    this.render = renderPatternBoard;

    // 技: replace the output area's selection (or the whole text when nothing
    // is selected) with the applied result, then keep that range selected --
    // so tapping the same 技 again stacks it recursively.
    const applyPatternToOutput = (pat, mode) => {
      const ta = output.ta;
      const hasSel = ta.selectionStart !== ta.selectionEnd;
      const start = hasSel ? ta.selectionStart : 0;
      const target = hasSel ? ta.value.slice(ta.selectionStart, ta.selectionEnd) : ta.value;
      if (!target) { Toast.show('出力部が空です'); return; }
      const { text, truncated } = PatternEngine.applyToText(pat.body, resolvePatternBody, target, mode);
      if (!text) { Toast.show('適用結果が空です'); return; }
      if (!hasSel) ta.setSelectionRange(0, ta.value.length);
      output.insert(text);
      ta.setSelectionRange(start, start + text.length);
      output.updateFakeCaret();
      onRecordText(text);
      Toast.show(truncated ? '長すぎるため途中で打ち切りました' : `技「${pat.name}」を適用しました`);
    };

    const activatePattern = (id) => {
      const pat = artPatterns.find(id);
      if (!pat) return;
      if (patternIsEffect(pat)) { applyPatternToOutput(pat, pat.mode); return; }
      const { text, truncated } = PatternEngine.expand(pat.body, resolvePatternBody);
      if (!text) { Toast.show('展開結果が空です'); return; }
      output.insert(text);
      onRecordText(text);
      if (truncated) Toast.show('長すぎるため展開を途中で打ち切りました');
    };

    const patternMenuItems = (id) => {
      const pat = artPatterns.find(id);
      if (!pat) return [];
      const items = [
        { label: '📝 編集', onClick: () => patternEditModal.open(pat) },
        { label: '⧉ 複製', onClick: () => artPatterns.duplicate(id) },
      ];
      if (patternIsEffect(pat)) {
        for (const mode of ['whole', 'char', 'line']) {
          items.push({
            label: `技を適用（${PATTERN_MODE_LABELS[mode]}）`,
            onClick: () => applyPatternToOutput(pat, mode),
          });
        }
      } else {
        items.push({
          label: '🎨 展開して作品に保存',
          onClick: () => {
            const { text } = PatternEngine.expand(pat.body, resolvePatternBody);
            if (!text) { Toast.show('展開結果が空です'); return; }
            art.add(text, pat.name);
            Toast.show('作品として保存しました');
          },
        });
      }
      items.push({
        label: '削除',
        onClick: () => { if (window.confirm(`パターン「${pat.name}」を削除しますか？`)) artPatterns.remove(id); },
      });
      return items;
    };

    TileBoard.bind(patternBoard, '.pattern-tile[data-pattern-id]', 'patternId', activatePattern, patternMenuItems);
    artPatterns.subscribe(renderPatternBoard);
    renderPatternBoard();
  }
};

window.App.PatternPanel.MODE_LABELS = PATTERN_MODE_LABELS;

})();
