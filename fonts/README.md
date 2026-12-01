# Bundled fonts

Four kinds of files live here: the Noto fonts (most files), two Private Use
Area subsets, and Font Awesome. All of them are used by the "拡張" font
mode only.

## Noto

The Noto fonts listed in `tools/fetch_rare_fonts.py`:
~85 rare/historic scripts (Tangut, Hentaigana, and others), plus Symbols,
Symbols 2, Math, and Music for numeral systems, mathematical alphanumeric
symbols, and musical notation. Fetched from Google Fonts and subsetted to
just the relevant codepoints via each font's own `unicode-range`.
Not included: CJK Unified Ideograph Extensions B-H (planes 2-3) -- Noto
Sans/Serif CJK's cmap doesn't cover these at all (verified), so no Noto font
can bundle them; see dev.md. Their CSS family names are prefixed "Bundled "
so they never shadow locally installed Noto fonts. Regenerate with:

```
python3 tools/fetch_rare_fonts.py
```

Licensed under the SIL Open Font License 1.1 (see `OFL.txt`), same as
upstream Noto.

## Catrinity PUA (`catrinity-pua.woff2`)

Subset of Catrinity (Copyright (c) Alexander Lange,
http://catrinity-font.de), limited to U+E000–U+F8FF (2467 glyphs). Used as
the first Private Use Area font (`css/fonts-pua.css`).

Regenerate it, together with `data/pua_fonts.js` (the coverage table of all
PUA fonts, also needed after replacing the Font Awesome file), with:

```
npm install --prefix <tmpdir> subset-font@1.7.1
node tools/build_pua_font.mjs --modules <tmpdir>
```

The committed file was built from `Catrinity.otf` version 2.260, SHA-256
`a2d923b9f6caa6215674a7b92bc55ca32859126d1e7c67dcdcfd47a81ed4fb95`.
After changing any font file, bump `FONT_CACHE_VERSION` in `sw.js`.

- License: SIL Open Font License 1.1 (`LICENSE-Catrinity.txt`). The file is
  a modified (subset) version, so it does not use the Reserved Font Name
  "Catrinity": the internal name is "Private Use Subset" (name IDs 1, 3, 4,
  6 rewritten). The copyright notice (name ID 0) is kept in the file; the
  full license text is in `LICENSE-Catrinity.txt`.

## Kreative Square ornaments PUA (`kreative-ornaments-pua.woff2`)

Subset of Kreative Square (Copyright (c) Kreative Software), limited to
U+F802–U+F80D (12 glyphs). In this initial range the Kreative Software
Private Use-F8 assignments agree with Apple's Hoefler Ornaments; in particular,
U+F80A is the interwoven ornament and U+F80B is the narrow-leaf four-petal
florette. It is the second Private Use Area font, after Catrinity and before
Font Awesome, so Font Awesome's unrelated house icons do not shadow these
ornaments. After U+F80D the Kreative assignments diverge from Hoefler
Ornaments, so those later codepoints are intentionally not included.

The committed file was built from `KreativeSquare.ttf` at upstream commit
`3fd892de31bb7903e736ba53ee2b5c3e923b2882`, SHA-256
`7eebf2b2d739baaa68dfcaa9d482fdb89fa570bf0d553300572e90fe48ff89d6`.
Rebuild only this subset with:

```
npm install --prefix <tmpdir> subset-font@1.7.1
node tools/build_pua_font.mjs --modules <tmpdir> --only ornaments
```

- License: SIL Open Font License 1.1 (`LICENSE-KreativeSquare.txt`). The
  file is a modified (subset) version; its internal name is "Private Use
  Ornaments" (name IDs 1, 3, 4, 6 rewritten). The copyright notice is kept.

## Font Awesome (`fa-solid-900.woff2`)

Font Awesome Free 7 solid, used only as a Private Use Area fallback
(`css/fonts-pua.css`, U+E000–U+F8FF). Copied unmodified from the npm
package `@fortawesome/fontawesome-free` 7.3.1.

- Fonts: SIL Open Font License 1.1 (`LICENSE-FontAwesome.txt`). The
  reserved font name "Font Awesome" is not modified here.
- Icons: Creative Commons Attribution 4.0 (CC BY 4.0). Attribution: Font
  Awesome Free by Fonticons, Inc. (https://fontawesome.com).
