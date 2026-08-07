// 文字変換タブの変換スタイル定義。すべて文字単位の置換で、対応する変換先が
// 無い文字はそのまま残す（辞書・文脈依存の変換は行わない）。永続化はしない。

window.App = window.App || {};

(function () {

  // ---- 汎用ヘルパー -------------------------------------------------------

  // `order`（対象文字を順番に並べた文字列）の i 番目を `start + i` へ写す
  // 1対1変換。歴史的仮名遣い等、範囲の単純なオフセットでは表せない対応表に使う。
  function buildSequentialMap(order, start) {
    const map = new Map();
    for (let i = 0; i < order.length; i++) map.set(order[i], String.fromCodePoint(start + i));
    return map;
  }

  function convertByMap(map) {
    return (text) => Array.from(text).map((ch) => map.get(ch) || ch).join('');
  }

  // 単純なコードポイントのオフセット移動（例: ひらがな→カタカナ）。
  // 範囲外の文字はそのまま残す。
  function convertByOffset(rangeStart, rangeEndInclusive, offset) {
    return (text) => Array.from(text).map((ch) => {
      const cp = ch.codePointAt(0);
      if (cp >= rangeStart && cp <= rangeEndInclusive) return String.fromCodePoint(cp + offset);
      return ch;
    }).join('');
  }

  // Mathematical Alphanumeric Symbols 系（太字・イタリック体・フラクトゥール等）。
  // A-Z/a-z は開始コードポイントからの連番だが、一部の文字だけ古くからある
  // 互換文字（例: ℂ, ℝ）に化けている（"holes"）ため、例外表で個別に上書きする。
  // 参考: Unicode "Mathematical Alphanumeric Symbols" ブロック（U+1D400-1D7FF）。
  function alphanumericStyle({ upperStart, lowerStart, digitStart, exceptions }) {
    const upperEx = (exceptions && exceptions.upper) || {};
    const lowerEx = (exceptions && exceptions.lower) || {};
    return (text) => Array.from(text).map((ch) => {
      if (ch >= 'A' && ch <= 'Z') {
        if (upperEx[ch]) return String.fromCodePoint(upperEx[ch]);
        if (upperStart != null) return String.fromCodePoint(upperStart + (ch.charCodeAt(0) - 65));
      } else if (ch >= 'a' && ch <= 'z') {
        if (lowerEx[ch]) return String.fromCodePoint(lowerEx[ch]);
        if (lowerStart != null) return String.fromCodePoint(lowerStart + (ch.charCodeAt(0) - 97));
      } else if (ch >= '0' && ch <= '9' && digitStart != null) {
        return String.fromCodePoint(digitStart + (ch.charCodeAt(0) - 48));
      }
      return ch;
    }).join('');
  }

  // 上付き/下付き文字など、対応する文字が一部しか存在しないスタイル用。
  // table に無い文字はそのまま残す。
  function convertByTable(table) {
    return (text) => Array.from(text).map((ch) => (table[ch] !== undefined ? table[ch] : ch)).join('');
  }

  // ---- 丸囲みカタカナ（既存） ---------------------------------------------
  const KATAKANA_ORDER = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヰヱヲ';
  const CIRCLED_KATAKANA_MAP = buildSequentialMap(KATAKANA_ORDER, 0x32D0);

  // ---- 丸囲み英数字 ---------------------------------------------------------
  // 丸数字: 0→U+24EA、1-9→U+2460+(n-1)、10-20→U+2469-2473、21-35→U+3251-325F、36-50→U+32B1-32BF。
  // 数字は1文字ずつの変換なので、複数桁の丸数字（21以上）はここでは作れない
  // （常に1桁ずつ変換するため。それより大きい数はそのまま残す）。
  function circledDigit(d) { return String.fromCodePoint(d === 0 ? 0x24EA : 0x2460 + (d - 1)); }
  const CIRCLED_ALNUM = convertByTable(Object.assign(
    {},
    ...Array.from({ length: 26 }, (_, i) => ({ [String.fromCharCode(65 + i)]: String.fromCodePoint(0x24B6 + i) })),
    ...Array.from({ length: 26 }, (_, i) => ({ [String.fromCharCode(97 + i)]: String.fromCodePoint(0x24D0 + i) })),
    ...Array.from({ length: 10 }, (_, i) => ({ [String(i)]: circledDigit(i) })),
  ));

  // 角囲み（■背景に白抜き）英字。小文字は同じ大文字用グリフに寄せる
  // （Unicode に角囲み小文字は無いため）。数字用のグリフは存在しない。
  const SQUARED_ALNUM = convertByTable(Object.assign(
    {},
    ...Array.from({ length: 26 }, (_, i) => ({ [String.fromCharCode(65 + i)]: String.fromCodePoint(0x1F170 + i) })),
    ...Array.from({ length: 26 }, (_, i) => ({ [String.fromCharCode(97 + i)]: String.fromCodePoint(0x1F170 + i) })),
  ));

  // 括弧付き英数字。大文字の括弧付きは Unicode に存在しないため小文字グリフへ寄せる。
  const PAREN_ALNUM = convertByTable(Object.assign(
    {},
    ...Array.from({ length: 26 }, (_, i) => ({ [String.fromCharCode(97 + i)]: String.fromCodePoint(0x249C + i) })),
    ...Array.from({ length: 26 }, (_, i) => ({ [String.fromCharCode(65 + i)]: String.fromCodePoint(0x249C + i) })),
    ...Array.from({ length: 9 }, (_, i) => ({ [String(i + 1)]: String.fromCodePoint(0x2474 + i) })),
  ));

  // ---- Mathematical Alphanumeric Symbols 系スタイル -------------------------
  const MATH_STYLES = [
    { id: 'math-bold', label: '太字（Bold）', upperStart: 0x1D400, lowerStart: 0x1D41A, digitStart: 0x1D7CE },
    {
      id: 'math-italic', label: 'イタリック体（Italic）', upperStart: 0x1D434, lowerStart: 0x1D44E,
      exceptions: { lower: { h: 0x210E } },
    },
    { id: 'math-bold-italic', label: '太字イタリック体（Bold Italic）', upperStart: 0x1D468, lowerStart: 0x1D482 },
    {
      id: 'math-script', label: '筆記体（Script）', upperStart: 0x1D49C, lowerStart: 0x1D4B6,
      exceptions: {
        upper: { B: 0x212C, E: 0x2130, F: 0x2131, H: 0x210B, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211B },
        lower: { e: 0x212F, g: 0x210A, o: 0x2134 },
      },
    },
    { id: 'math-bold-script', label: '太字筆記体（Bold Script）', upperStart: 0x1D4D0, lowerStart: 0x1D4EA },
    {
      id: 'math-fraktur', label: 'フラクトゥール（Fraktur）', upperStart: 0x1D504, lowerStart: 0x1D51E,
      exceptions: { upper: { C: 0x212D, H: 0x210C, I: 0x2111, R: 0x211C, Z: 0x2128 } },
    },
    { id: 'math-bold-fraktur', label: '太字フラクトゥール（Bold Fraktur）', upperStart: 0x1D56C, lowerStart: 0x1D586 },
    {
      id: 'math-double-struck', label: '黒板太字（Double-struck）', upperStart: 0x1D538, lowerStart: 0x1D552, digitStart: 0x1D7D8,
      exceptions: { upper: { C: 0x2102, H: 0x210D, N: 0x2115, P: 0x2119, Q: 0x211A, R: 0x211D, Z: 0x2124 } },
    },
    { id: 'math-sans', label: 'サンセリフ（Sans-serif）', upperStart: 0x1D5A0, lowerStart: 0x1D5BA, digitStart: 0x1D7E2 },
    { id: 'math-sans-bold', label: 'サンセリフ太字（Sans-serif Bold）', upperStart: 0x1D5D4, lowerStart: 0x1D5EE, digitStart: 0x1D7EC },
    { id: 'math-sans-italic', label: 'サンセリフイタリック（Sans-serif Italic）', upperStart: 0x1D608, lowerStart: 0x1D622 },
    { id: 'math-sans-bold-italic', label: 'サンセリフ太字イタリック（Sans-serif Bold Italic）', upperStart: 0x1D63C, lowerStart: 0x1D656 },
    { id: 'math-monospace', label: '等幅（Monospace）', upperStart: 0x1D670, lowerStart: 0x1D68A, digitStart: 0x1D7F6 },
  ].map((s) => ({
    id: s.id, label: s.label, category: '装飾英数字', previewChars: ['A', 'B', 'C'],
    convert: alphanumericStyle(s),
  }));

  // ---- 上付き文字・下付き文字 ------------------------------------------------
  // 対応する文字が Unicode 全体でも一部しか存在しないため、無いものはそのまま残す。
  const SUPERSCRIPT_TABLE = {
    0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹',
    '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
    A: 'ᴬ', B: 'ᴮ', D: 'ᴰ', E: 'ᴱ', G: 'ᴳ', H: 'ᴴ', I: 'ᴵ', J: 'ᴶ', K: 'ᴷ', L: 'ᴸ', M: 'ᴹ',
    N: 'ᴺ', O: 'ᴼ', P: 'ᴾ', R: 'ᴿ', T: 'ᵀ', U: 'ᵁ', W: 'ᵂ',
    a: 'ᵃ', b: 'ᵇ', d: 'ᵈ', e: 'ᵉ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ', j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ',
    n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ',
  };
  const SUBSCRIPT_TABLE = {
    0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉',
    '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
    a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ',
    r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ',
  };

  // ---- 全角⇔半角（英数記号） -------------------------------------------------
  const FULLWIDTH_ASCII = convertByOffset(0x21, 0x7E, 0xFEE0);
  const HALFWIDTH_ASCII = convertByOffset(0xFF01, 0xFF5E, -0xFEE0);
  const FULL_HALF_SPACE = { ' ': '　', '　': ' ' };

  // ---- 半角カタカナ⇔全角カタカナ ---------------------------------------------
  // 濁音・半濁音は全角側は1文字、半角側は「基本音+濁点/半濁点」の2文字になる。
  const HALF_TO_FULL_BASE = {
    'ｦ': 'ヲ', 'ｧ': 'ァ', 'ｨ': 'ィ', 'ｩ': 'ゥ', 'ｪ': 'ェ', 'ｫ': 'ォ', 'ｬ': 'ャ', 'ｭ': 'ュ', 'ｮ': 'ョ', 'ｯ': 'ッ',
    'ｰ': 'ー', 'ｱ': 'ア', 'ｲ': 'イ', 'ｳ': 'ウ', 'ｴ': 'エ', 'ｵ': 'オ',
    'ｶ': 'カ', 'ｷ': 'キ', 'ｸ': 'ク', 'ｹ': 'ケ', 'ｺ': 'コ',
    'ｻ': 'サ', 'ｼ': 'シ', 'ｽ': 'ス', 'ｾ': 'セ', 'ｿ': 'ソ',
    'ﾀ': 'タ', 'ﾁ': 'チ', 'ﾂ': 'ツ', 'ﾃ': 'テ', 'ﾄ': 'ト',
    'ﾅ': 'ナ', 'ﾆ': 'ニ', 'ﾇ': 'ヌ', 'ﾈ': 'ネ', 'ﾉ': 'ノ',
    'ﾊ': 'ハ', 'ﾋ': 'ヒ', 'ﾌ': 'フ', 'ﾍ': 'ヘ', 'ﾎ': 'ホ',
    'ﾏ': 'マ', 'ﾐ': 'ミ', 'ﾑ': 'ム', 'ﾒ': 'メ', 'ﾓ': 'モ',
    'ﾔ': 'ヤ', 'ﾕ': 'ユ', 'ﾖ': 'ヨ',
    'ﾗ': 'ラ', 'ﾘ': 'リ', 'ﾙ': 'ル', 'ﾚ': 'レ', 'ﾛ': 'ロ',
    'ﾜ': 'ワ', 'ﾝ': 'ン',
  };
  const VOICED_BASE_TO_FULL = {
    'ｶ': 'ガ', 'ｷ': 'ギ', 'ｸ': 'グ', 'ｹ': 'ゲ', 'ｺ': 'ゴ',
    'ｻ': 'ザ', 'ｼ': 'ジ', 'ｽ': 'ズ', 'ｾ': 'ゼ', 'ｿ': 'ゾ',
    'ﾀ': 'ダ', 'ﾁ': 'ヂ', 'ﾂ': 'ヅ', 'ﾃ': 'デ', 'ﾄ': 'ド',
    'ﾊ': 'バ', 'ﾋ': 'ビ', 'ﾌ': 'ブ', 'ﾍ': 'ベ', 'ﾎ': 'ボ',
    'ｳ': 'ヴ',
  };
  const SEMI_VOICED_BASE_TO_FULL = { 'ﾊ': 'パ', 'ﾋ': 'ピ', 'ﾌ': 'プ', 'ﾍ': 'ペ', 'ﾎ': 'ポ' };
  const FULL_TO_HALF_BASE = Object.fromEntries(Object.entries(HALF_TO_FULL_BASE).map(([h, f]) => [f, h]));
  const FULL_VOICED_TO_HALF = Object.fromEntries(Object.entries(VOICED_BASE_TO_FULL).map(([h, f]) => [f, h + 'ﾞ']));
  const FULL_SEMI_VOICED_TO_HALF = Object.fromEntries(Object.entries(SEMI_VOICED_BASE_TO_FULL).map(([h, f]) => [f, h + 'ﾟ']));

  function halfToFullKatakana(text) {
    const chars = Array.from(text);
    let out = '';
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const next = chars[i + 1];
      if (next === 'ﾞ' && VOICED_BASE_TO_FULL[ch]) { out += VOICED_BASE_TO_FULL[ch]; i++; continue; }
      if (next === 'ﾟ' && SEMI_VOICED_BASE_TO_FULL[ch]) { out += SEMI_VOICED_BASE_TO_FULL[ch]; i++; continue; }
      out += HALF_TO_FULL_BASE[ch] || ch;
    }
    return out;
  }
  function fullToHalfKatakana(text) {
    return Array.from(text).map((ch) =>
      FULL_VOICED_TO_HALF[ch] || FULL_SEMI_VOICED_TO_HALF[ch] || FULL_TO_HALF_BASE[ch] || ch
    ).join('');
  }

  // ---- ひらがな⇔カタカナ -----------------------------------------------------
  const HIRAGANA_TO_KATAKANA = convertByOffset(0x3041, 0x3096, 0x60);
  const KATAKANA_TO_HIRAGANA = convertByOffset(0x30A1, 0x30F6, -0x60);

  // ---- ローマ数字 -------------------------------------------------------------
  const ROMAN_UNICODE_UPPER = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ', 'Ⅺ', 'Ⅻ'];
  const ROMAN_ASCII_TABLE = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  // 1-12 は専用のローマ数字文字（Ⅰ〜Ⅻ）、13以上は ASCII の I/V/X/L/C/D/M を組み合わせる
  // （4000以上・0以下は表記できないためそのまま残す）。
  function arabicToRoman(n) {
    if (n >= 1 && n <= 12) return ROMAN_UNICODE_UPPER[n];
    if (n < 1 || n > 3999) return String(n);
    let rest = n, out = '';
    for (const [v, s] of ROMAN_ASCII_TABLE) { while (rest >= v) { out += s; rest -= v; } }
    return out;
  }
  function convertArabicToRoman(text) {
    return text.replace(/\d+/g, (m) => arabicToRoman(parseInt(m, 10)));
  }
  const ROMAN_CHAR_VALUES = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  function romanToArabic(token) {
    let total = 0, prev = 0;
    for (let i = token.length - 1; i >= 0; i--) {
      const v = ROMAN_CHAR_VALUES[token[i]];
      if (v === undefined) return null;
      total += v < prev ? -v : v;
      prev = v;
    }
    return total || null;
  }
  const ROMAN_UNICODE_TO_ARABIC = {
    Ⅰ: 1, Ⅱ: 2, Ⅲ: 3, Ⅳ: 4, Ⅴ: 5, Ⅵ: 6, Ⅶ: 7, Ⅷ: 8, Ⅸ: 9, Ⅹ: 10, Ⅺ: 11, Ⅻ: 12,
    ⅰ: 1, ⅱ: 2, ⅲ: 3, ⅳ: 4, ⅴ: 5, ⅵ: 6, ⅶ: 7, ⅷ: 8, ⅸ: 9, ⅹ: 10, ⅺ: 11, ⅻ: 12,
  };
  function convertRomanToArabic(text) {
    return text
      .replace(/[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫⅰⅱⅲⅳⅴⅵⅶⅷⅸⅹⅺⅻ]/g, (m) => String(ROMAN_UNICODE_TO_ARABIC[m]))
      .replace(/\b[IVXLCDM]+\b/g, (m) => { const v = romanToArabic(m); return v === null ? m : String(v); });
  }

  // ---- 点字（英数字→ブライユ点字、1方向）--------------------------------------
  // 標準的な1級英語ブライユ（グレード1）のアルファベット・数字。数字は
  // 本来「数符」を前置するが、ここでは単純化して a〜j と同じパターンを使う。
  const BRAILLE_TABLE = {
    a: '⠁', b: '⠃', c: '⠉', d: '⠙', e: '⠑', f: '⠋', g: '⠛', h: '⠓', i: '⠊', j: '⠚',
    k: '⠅', l: '⠇', m: '⠍', n: '⠝', o: '⠕', p: '⠏', q: '⠟', r: '⠗', s: '⠎', t: '⠞',
    u: '⠥', v: '⠧', w: '⠺', x: '⠭', y: '⠽', z: '⠵',
    1: '⠼⠁', 2: '⠼⠃', 3: '⠼⠉', 4: '⠼⠙', 5: '⠼⠑', 6: '⠼⠋', 7: '⠼⠛', 8: '⠼⠓', 9: '⠼⠊', 0: '⠼⠚',
    ' ': ' ',
  };
  function convertToBraille(text) {
    return Array.from(text.toLowerCase()).map((ch) => BRAILLE_TABLE[ch] !== undefined ? BRAILLE_TABLE[ch] : ch).join('');
  }

  // ---- モールス信号（英数字→モールス、1方向）----------------------------------
  const MORSE_TABLE = {
    a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....',
    i: '..', j: '.---', k: '-.-', l: '.-..', m: '--', n: '-.', o: '---', p: '.--.',
    q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-',
    y: '-.--', z: '--..',
    0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-',
    5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
  };
  function convertToMorse(text) {
    return text.toLowerCase().split(/(\s+)/).map((word) => {
      if (/^\s+$/.test(word)) return '/';
      return Array.from(word).map((ch) => (MORSE_TABLE[ch] !== undefined ? MORSE_TABLE[ch] : ch)).join(' ');
    }).join(' ').replace(/\s+/g, ' ').trim();
  }

  // ---- さかさま文字（Upside-down） --------------------------------------------
  // コミュニティで広く使われる「アルファベットを上下反転した見た目の文字」への
  // 対応表（Unicode に正式な「反転」の等価関係があるわけではない、視覚的な近似）。
  // 見た目を反転させる意味も込めて文字列全体の順序も逆にする。
  const UPSIDE_DOWN_TABLE = {
    a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ı', j: 'ɾ',
    k: 'ʞ', l: 'l', m: 'ɯ', n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ',
    u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z',
    '.': '˙', ',': "'", "'": ',', '"': ',,', '!': '¡', '?': '¿', '(': ')', ')': '(',
    '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '_': '‾',
  };
  function convertUpsideDown(text) {
    const converted = Array.from(text).map((ch) => {
      const lower = ch.toLowerCase();
      const mapped = UPSIDE_DOWN_TABLE[lower];
      return mapped !== undefined ? mapped : ch;
    });
    converted.reverse();
    return converted.join('');
  }

  // ---- 変換スタイル一覧 -------------------------------------------------------
  // 今後スタイルを増やす場合はここに { id, label, category, previewChars, convert }
  // を追加する。category はタイル選択モーダルの見出しに、previewChars（3文字）は
  // タイルに表示する変換例に使う。
  const STYLES = [
    { id: 'circled-katakana', label: '丸囲みカタカナ', category: '囲み文字', previewChars: ['ア', 'イ', 'ウ'], convert: convertByMap(CIRCLED_KATAKANA_MAP) },
    { id: 'circled-alnum', label: '丸囲み英数字', category: '囲み文字', previewChars: ['A', 'B', 'C'], convert: CIRCLED_ALNUM },
    { id: 'squared-alnum', label: '角囲みアルファベット', category: '囲み文字', previewChars: ['A', 'B', 'C'], convert: SQUARED_ALNUM },
    { id: 'paren-alnum', label: '括弧付き英数字', category: '囲み文字', previewChars: ['A', 'B', 'C'], convert: PAREN_ALNUM },
    ...MATH_STYLES,
    { id: 'superscript', label: '上付き文字', category: '上付き・下付き', previewChars: ['1', '2', '3'], convert: convertByTable(SUPERSCRIPT_TABLE) },
    { id: 'subscript', label: '下付き文字', category: '上付き・下付き', previewChars: ['1', '2', '3'], convert: convertByTable(SUBSCRIPT_TABLE) },
    {
      id: 'fullwidth-ascii', label: '全角化（英数記号）', category: '全角・半角', previewChars: ['A', 'B', 'C'],
      convert: (t) => FULLWIDTH_ASCII(convertByTable(FULL_HALF_SPACE)(t)),
    },
    {
      id: 'halfwidth-ascii', label: '半角化（英数記号）', category: '全角・半角', previewChars: ['Ａ', 'Ｂ', 'Ｃ'],
      convert: (t) => HALFWIDTH_ASCII(convertByTable(FULL_HALF_SPACE)(t)),
    },
    { id: 'fullwidth-katakana', label: '半角カタカナ→全角カタカナ', category: '全角・半角', previewChars: ['ｱ', 'ｲ', 'ｳ'], convert: halfToFullKatakana },
    { id: 'halfwidth-katakana', label: '全角カタカナ→半角カタカナ', category: '全角・半角', previewChars: ['ア', 'イ', 'ウ'], convert: fullToHalfKatakana },
    { id: 'hiragana-to-katakana', label: 'ひらがな→カタカナ', category: 'かな変換', previewChars: ['あ', 'い', 'う'], convert: HIRAGANA_TO_KATAKANA },
    { id: 'katakana-to-hiragana', label: 'カタカナ→ひらがな', category: 'かな変換', previewChars: ['ア', 'イ', 'ウ'], convert: KATAKANA_TO_HIRAGANA },
    { id: 'arabic-to-roman', label: 'アラビア数字→ローマ数字', category: '数値・記号', previewChars: ['1', '2', '3'], convert: convertArabicToRoman },
    { id: 'roman-to-arabic', label: 'ローマ数字→アラビア数字', category: '数値・記号', previewChars: ['I', 'II', 'III'], convert: convertRomanToArabic },
    { id: 'braille', label: '点字（英数字）', category: '数値・記号', previewChars: ['a', 'b', 'c'], convert: convertToBraille },
    { id: 'morse', label: 'モールス信号（英数字）', category: '数値・記号', previewChars: ['a', 'b', 'c'], convert: convertToMorse },
    { id: 'upside-down', label: 'さかさま文字', category: '数値・記号', previewChars: ['a', 'b', 'c'], convert: convertUpsideDown },
  ].map((s) => ({ ...s, preview: s.previewChars.map((c) => s.convert(c)).join(' ') }));

  window.App.Convert = { STYLES };

})();
