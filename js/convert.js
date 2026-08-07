window.App = window.App || {};

(function () {

  // 五十音順（ワ行はワ・ヰ・ヱ・ヲの順）。丸囲みカタカナ（U+32D0-32FE）は
  // この並びと1対1で対応しており、ン・濁音・半濁音・小書き文字には対応する
  // 丸囲み文字が存在しないため変換の対象外（該当文字はそのまま残す）。
  const KATAKANA_ORDER = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヰヱヲ';
  const CIRCLED_KATAKANA_START = 0x32D0;

  const CIRCLED_KATAKANA_MAP = new Map();
  for (let i = 0; i < KATAKANA_ORDER.length; i++) {
    CIRCLED_KATAKANA_MAP.set(KATAKANA_ORDER[i], String.fromCodePoint(CIRCLED_KATAKANA_START + i));
  }

  // 変換スタイル一覧。今後スタイルを増やす場合はここに { id, label, convert } を追加する。
  const STYLES = [
    {
      id: 'circled-katakana',
      label: '丸囲みカタカナ',
      convert: (text) => Array.from(text).map((ch) => CIRCLED_KATAKANA_MAP.get(ch) || ch).join(''),
    },
  ];

  window.App.Convert = { STYLES };

})();
