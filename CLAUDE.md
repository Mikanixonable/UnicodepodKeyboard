# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## これは何か

Unicode 文字をコードチャートのように閲覧し、クリックして文字列を組み立ててコピーできる、ビルド不要の静的 Web アプリ（「Unicodepod Keyboard」）。フレームワークなし、バンドラなし、バックエンドなし。`index.html` を直接開く（`open index.html`）か `file://` で開ける必要があり、常にその状態で動作しなければならない。

## 最初に読むべきドキュメント

- `README.md` — 入口の説明と、各 `js/*.js` ファイルを層・役割にマッピングした「WebUIの構造メモ」がある。
- `SPEC.md` — 正本の仕様書。UI 構成、見た目と操作の決まり（§2.1・§2.2）、用語（出力部/入力部/符号表/文字リスト/マイリスト等）、各タブの挙動、コンテキストメニューの挙動、永続化ルールをまとめている。機能を追加するときは SPEC.md のどのセクションに属するかを先に決め、UI 名称を変えるときは SPEC.md の用語も更新すること。
- `dev.md` — 人間専用の開発メモ・チケット一覧。**このファイルには絶対に書き込まないこと** — 「このノートは人間のみが入力する。AIが書き加えてはならない。」と明記されている。

## コマンド

`package.json` は無く、ビルド/lint/テストの仕組みはない。検証はブラウザで `index.html` を開いて機能を実際に操作する手動確認が基本。ファイルの追加・削除や読み込み順を変えたら `python3 tools/check_wiring.py` で `index.html`・`sw.js`・`js/` の整合を確かめる（Windows では `PYTHONUTF8=1` を付ける）。

データ再生成（Unicode データ自体を更新する場合のみ必要）:
```sh
python3 tools/gen_data.py           # UCD ソースから data/*.js を再生成（要ネットワーク）
python3 tools/fetch_rare_fonts.py   # 希少スクリプト用 woff2 フォントを fonts/ に(再)取得
node tools/build_pua_font.mjs       # 私用領域用サブセットフォントと data/pua_fonts.js を生成
node tools/gen_pua_ios.mjs          # data/pua_ios.js を生成
```

## アーキテクチャ

`index.html` 内のクラシックな `<script src>` タグ群（依存順に並んでいる — モジュールもバンドラもない）で構成され、各ファイルは共有の `window.App.*` 名前空間にぶら下がる。`index.html` の読み込み順は重要で、`window.App.Data` を参照するものより先に `js/data.js`（および `data/*.js` のグローバル）が読み込まれる必要がある。

5 つの概念的な層がある（正本は README.md の「WebUIの構造メモ」。旧来は4層だったが、js/app.js（旧1108行）の分解でストアともビューとも言えない「横断サービス」が独立ファイル化したため、5層目として追加した）:

1. **データ層** — `js/util.js`（他の `App.*` に依存しない基盤ユーティリティ。読み込み順の先頭）、`js/data.js`（`window.App.Data`）: コードポイントの範囲・分類判定、グリッド行計算、名称解決、属性による色分けを担当。`data/` 配下の生成済み静的データに支えられている: `segments.js`（収録している面・範囲の単一の真実）、`blocks.js`、`categories.js`、`age.js`、`names.js`（大きいため遅延読込）、`descriptions.js`、`block_names_ja.js`、私用領域用の `pua_fonts.js` / `pua_env.js` / `pua_ios.js`（集計と表示は `js/puaenv.js`）。これらは fetch する JSON ではなく素の `window.UNICODE_*` グローバル変数であり、これにより `file://` でもアプリが動作する。`js/convert.js`（文字変換タブの変換スタイル定義）もこの層。
2. **状態層（ストア）** — `js/output.js`（`OutputArea`: 挿入/削除/undo/redo/コピー/貼り付け/文字数カウント）、`js/mylists.js`（旧 favorites.js から改名。`MyLists` — お気に入り1つではなく、ユーザーが管理する複数のリストを実装している）、`js/history.js`（`History`）、`js/artlists.js` / `js/artworks.js`（旧 art.js から改名。`ArtLists` / `UnicodeArt`。Unicode Art の作品とそのマイリスト）、`js/artpatterns.js`（`ArtPatterns`: パターン工房のパターン定義ストア＋純粋な展開エンジン。記法は SPEC.md §4.4）、`js/colormode.js`（色分けモード）、`js/favhighlight.js`（リスト印の表示状態）、`js/blockfavorites.js`、`js/urlstate.js`。永続化は `localStorage` のみ。保存する内容とキーは SPEC.md §9 の表が正本。
3. **横断サービス層** — `js/inserter.js`（`Inserter`: 「出力部へ入れたものは履歴に残る」というアプリ規約の唯一の実装）、`js/toast.js`（トースト通知）、`js/mylistmenu.js`（マイリスト追加/削除の右クリック/長押しメニュー構築）、`js/artshare.js`（Unicode Art の共有 URL 生成/受信）。ストアの更新とビューの操作の両方にまたがる小さな規約をここに集約し、パネル側の重複実装を避けている。
4. **表示層** — `js/board.js`（旧 charboard.js + tileboard.js を統合。`Board`: `renderChars`/`bindChars`/`bindTiles`）、`js/legend.js`（`Legend`: 色分け凡例）、`js/blockheader.js`（`BlockHeader`）、`js/blocksidebar.js`（`BlockSidebar`。旧 `js/blocks.js` をこの2つと legend.js に3分割）、`js/grid.js`（`Grid`: 仮想スクロールする16列コードポイントグリッド、セル描画、長押し/右クリックメニュー）、`js/modal.js`（`DetailModal`: 文字詳細、UTF-8/16、前後移動）、`js/modal_art.js` / `js/modal_pattern.js`（Unicode Art 作品編集・パターン編集モーダル）、`js/panel_lists.js` / `js/panel_art.js` / `js/panel_pattern.js` / `js/panel_convert.js`（各タブのパネル。再描画エントリは `render()` に統一）、`js/outputbar.js`、`js/tabs.js`、`js/displaysettings.js`、`js/mobilelayout.js`、`js/menu.js`（共有コンテキストメニュー）。見た目は `css/` の区分ごとのファイル（変数と共通部品は `base.css`）。
5. **接続層** — `js/app.js`: 各ストア・各コンポーネントの生成と結線のみを行うエントリーポイント。旧 app.js（1108行）にあった描画処理やイベント配線は上記の各ファイルへ移し、DOM 生成と副作用は各コンポーネント内に閉じる方針が実現された。

### 命名規則（詳細は README.md §6 参照）
- 表示関数: `render*`。状態更新: `set*`/`update*`/`toggle*`/`move*`。
- `cp` = 単一コードポイント、`list` = コードポイント配列、`block` = Unicode ブロック、`group` = 面のグループ。
- `current` = 現在表示中/アクティブ、`top` = 上端のスクロール位置、`modal` = 詳細表示。

### 守るべき重要な制約
- **グリッドは16列が基本** — 例外は幅 768px 以下の 8 列だけ（`D.setCols`）。それ以外で列数を変えず、可変にするのはセルサイズのみ。
- **UI の決まりは SPEC.md §2.1・§2.2** — 枠線で区切らない。色は意味がある所だけ（白黒の反転=選択中、青=ON、赤=次の 1 回で削除、薄い染色=分類）。符号表と文字タイルは角丸なしで間隔を空けない。削除は確認ダイアログではなく 2 回押し（`armPress`）。符号表のセルにはぼかしを使わない。
- グリッドは**仮想スクロール必須**（BMP だけで4096行ある）— 全行を DOM に描画してはならない。
- 未割り当て・表示不能なコードポイントは省略せず空セルとして描画し、グリッド上の位置とコードポイントの 1:1 対応を保つ。
- `data/segments.js` は収録している面・範囲の単一の真実であり、範囲判定ロジックを他所で二重に持たないこと — 算出・出力するのは `tools/gen_data.py`。
- CJK 統合漢字・CJK 互換漢字・ハングル音節は名称をアルゴリズムで導出できる（`js/data.js` の `algorithmicName()`）ため、約9万件の冗長な名称を配信しないよう `names.js` から意図的に除外している。
- 希少・歴史的スクリプト用フォントは `fonts/*.woff2`（合計約7MB、`tools/fetch_rare_fonts.py` で取得）にあり、「拡張」フォントモード（`css/fonts-extended.css`）でオプトインする。CJK 統合漢字と絵文字は意図的に同梱フォントを使わずローカルにインストール済みの Noto フォントに依存している（理由は SPEC.md §4 と却下した代替案を参照）。
