// Per-environment display status of Private Use Area characters: drives the
// "iOS表示" color mode, its legend, and the table in the detail modal.
// Two kinds of evidence, never merged into one wording:
//  - data/pua_env.js : real-device reports (takes precedence)
//  - data/pua_ios.js : public data -- is there a glyph in iOS's bundled fonts?
//    That does not prove an app displays it.

(function () {

const D = window.App.Data;
const { escapeHtml } = window.App.Util;
const DATA = window.UNICODE_PUA_ENV || { environments: [], reports: [] };
const PUBLIC = window.UNICODE_PUA_IOS || null;
const LATEST = PUBLIC ? PUBLIC.versions[PUBLIC.versions.length - 1] : null;

// Parts of Apple's corporate zone that are not meant to be seen on their own:
// F700-F747 AppKit function keys, F850-F87F source / transcoding hints.
const CONTROL_RANGES = [[0xF700, 0xF747], [0xF850, 0xF87F]];

const RESULT_LABELS = { shown: '表示される', hidden: '表示されない' };
const RESULT_KEYS = { shown: 'ios-ok', hidden: 'ios-ng' };
const PUBLIC_KEYS = { font: 'ios-font', nofont: 'ios-nofont', control: 'ios-control' };
const PUBLIC_LABELS = { font: '字形あり', nofont: '字形なし', control: '字形の登録あり（制御用の範囲。見えない可能性）' };

// [group key, state, evidence] -- two short lines fit the narrow left dock.
const LEGEND = [
  ['ios-ok', '表示される', '実機の報告'],
  ['ios-ng', '表示されない', '実機の報告'],
  ['ios-font', '字形あり', '公開情報'],
  ['ios-nofont', '字形なし', '公開情報'],
  ['ios-control', '制御用の範囲', '公開情報'],
  ['ios-mixed', '食い違いあり', 'Conflicting'],
];

const inRanges = (ranges, cp) => (ranges || []).some(([a, b]) => cp >= a && cp <= b);

// Latest real-device report for one environment, or null.
function reportOf(envId, cp) {
  for (let i = DATA.reports.length - 1; i >= 0; i--) {
    const report = DATA.reports[i];
    if (report.env !== envId) continue;
    if (inRanges(report.shown, cp)) return { result: 'shown', report };
    if (inRanges(report.hidden, cp)) return { result: 'hidden', report };
  }
  return null;
}

// 'font' | 'nofont' | 'control' from the public font data, or null without it.
function publicOf(cp, entry = LATEST) {
  if (!entry) return null;
  if (!inRanges(entry.ranges, cp)) return 'nofont';
  return inRanges(CONTROL_RANGES, cp) ? 'control' : 'font';
}

// Color-group key for a cell; empty outside the BMP Private Use Area.
//  1. every app reported and they agree -> that result
//  2. reports disagree, or a partial report contradicts the fonts -> mixed
//  3. otherwise the public font data
function summaryOf(cp) {
  if (!D.isBmpPua(cp)) return '';
  const found = DATA.environments.map((e) => reportOf(e.id, cp)).filter(Boolean);
  const results = new Set(found.map((f) => f.result));
  if (results.size > 1) return 'ios-mixed';
  if (found.length && found.length === DATA.environments.length) return RESULT_KEYS[found[0].result];
  const pub = publicOf(cp);
  if (!pub) return 'ios-unknown';
  if ((results.has('shown') && pub === 'nofont') || (results.has('hidden') && pub === 'font')) return 'ios-mixed';
  return PUBLIC_KEYS[pub];
}

function legendHtml() {
  const items = LEGEND.map(([key, state, evidence]) =>
    `<span class="legend-item legend-static"><span class="swatch" data-group="${key}"></span><span class="legend-label"><span class="legend-ja">${state}</span><span class="legend-en">${evidence}</span></span></span>`);
  const version = LATEST ? `公開情報は iOS ${escapeHtml(LATEST.version)} の同梱フォント` : '公開情報なし';
  return `${items.join('')}<span class="legend-item legend-none">私用領域のみ。実機は iOS 版 Discord / X の報告。${version}</span>`;
}

function conditionText(report) {
  const versions = [report.os, report.app].filter(Boolean).join(' / ') || 'OS・アプリの版は未記録';
  return `${report.date} 報告・${versions}`;
}

const note = (html) => `<span class="legend-en">${html}</span>`;
const link = (href, text) => `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${text}</a>`;
const row = (key, text, detail) =>
  `<li><span class="swatch" data-group="${key}"></span>${text}${detail ? `<br>${note(detail)}` : ''}</li>`;

// Detail-modal block: one row per environment, then the public font data.
function tableHtml(cp) {
  const rows = DATA.environments.map((env) => {
    const found = reportOf(env.id, cp);
    return found
      ? row(RESULT_KEYS[found.result], `${escapeHtml(env.label)}: ${RESULT_LABELS[found.result]}（実機）`, escapeHtml(conditionText(found.report)))
      : row('ios-unknown', `${escapeHtml(env.label)}: 実機の報告なし`);
  });
  let source = '';
  const pub = publicOf(cp);
  if (pub) {
    const history = PUBLIC.versions
      .map((v) => `${escapeHtml(v.version)}: ${publicOf(cp, v) === 'nofont' ? 'なし' : 'あり'}`)
      .join(' ／ ');
    rows.push(row(PUBLIC_KEYS[pub], `iOS ${escapeHtml(LATEST.version)} の同梱フォント: ${PUBLIC_LABELS[pub]}`, `版ごとの字形: ${history}`));
    source = note(`公開情報は、iOS シミュレータに同梱されたフォントの収録範囲です（出典: ${link(PUBLIC.source.url, escapeHtml(PUBLIC.source.name))}、${escapeHtml(PUBLIC.source.license)}）。字形があってもアプリで表示されるとは限りません。`) + '<br>';
  }
  // Apple's corporate-zone registry covers part of U+F700-F8FF. Link only:
  // the file is (c) Apple, so its names are not bundled.
  const registry = cp >= 0xF700 && cp <= 0xF8FF
    ? '<br>' + note(`${link('https://www.unicode.org/Public/MAPPINGS/VENDORS/APPLE/CORPCHAR.TXT', 'Apple の私用領域の一覧')}（載っていても表示されるとは限りません）`)
    : '';
  return `<ul class="env-list">${rows.join('')}</ul>${source}` +
    note('このアプリで見える字形は、iOS の字形を示すものではありません。') +
    registry;
}

window.App = window.App || {};
window.App.PuaEnv = { reportOf, publicOf, summaryOf, legendHtml, tableHtml };

})();
