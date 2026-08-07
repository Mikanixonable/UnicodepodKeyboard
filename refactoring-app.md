# app.js 解体リファクタリング計画

対象リポジトリ: Unicodepod Keyboard（`/Users/pandeaconica/lab/unicode-app`）。
基準コミット: `d287479 add: 他の変換機能`（この計画中の行番号はすべてこのコミット時点の `js/app.js` を指す）。
このドキュメントは単体で読めるように書いてある。既存の `refactoring.md`（`js/util.js` 新設までを扱った先行計画、実施済み）とは別物で、こちらは `js/app.js` の解体のみを扱う。

## 0. 目的と原則

- 原則: **1ファイル = 1責務**。
- `js/app.js`（現在 1108 行）に、アプリ全体の統御と無関係な実装（各タブのパネル実装、モーダル、描画ヘルパ、トースト、テーマ/フォント切替、モバイルドロワー等）が同居している。これを責務ごとの別ファイルへ移し、`js/app.js` は「起動 → ストア生成 → 各機能モジュールの生成と結線 → 初期表示」だけを行う 120 行程度のエントリーポイントにする。
- 進め方は利用者の指定どおり **2 段階**:
  - **第1段階（フェーズ A〜D）**: `js/app.js` から機械的に切り出せるものをすべて切り出す。この段階では「切り出し粒度が細かすぎる」「似た責務が2ファイルに分かれている」ことを許容する。
  - **第2段階（フェーズ E）**: 切り出した結果を俯瞰し、1ファイル1責務になるよう統合・改名する。
- **挙動は一切変えない**。全ステップで「振る舞い同一」が前提。UI 文言・DOM 構造・localStorage のキーと形式・イベント発火順序を変えない。
- 1ステップ = 1コミット。各コミット後に「4. 検証手順」を通す。
- ビルド・バンドラ・モジュールシステムは導入しない。クラシックな `<script src defer>` と `window.App.*` 名前空間を維持する（`file://` で `index.html` を直接開いて動作する必要があるため）。
- `data/*.js` は `tools/gen_data.py` の生成物なので対象外。`dev.md` は人間専用のため書き込まない。

## 1. 現状の構造把握

### 1.1 読み込み順（`index.html` 303〜329 行）

`js/util.js` → `data/*.js`（segments, blocks, categories, age, block_names_ja）→ `js/data.js` → `js/menu.js` → `js/colormode.js` → `js/favhighlight.js` → `js/blockfavorites.js` → `js/urlstate.js` → `js/output.js` → `js/favorites.js` → `js/history.js` → `js/art.js` → `js/artlists.js` → `js/artpatterns.js` → `js/convert.js` → `js/grid.js` → `js/blocks.js` → `js/modal.js` → `js/app.js`。

`js/app.js` は最後に読み込まれ、`main()` を自ら呼ぶ唯一のファイル。他ファイルはすべて IIFE で `window.App.<Name>` を生やすだけの副作用なしモジュールになっている。新規ファイルもこの規約に従い、`js/app.js` の直前までに挿入する。

### 1.2 現在の `js/app.js` の中身（責務ごとの実測マップ）

| 行 | 内容 | 責務 |
| --- | --- | --- |
| 3〜20 | 依存モジュールの取り出し | 統御 |
| 22, 29〜37 | `TOAST_MS`・`showToast` | トースト表示 |
| 39〜53 | 各ストアの生成、`currentBoard`、遅延束縛の `revealInAll` / `closeMobileDrawers` | 統御 |
| 55〜58 | `drawCurrent`（入力内容タブの描画） | 入力内容パネル |
| 60〜69 | `OutputArea` 生成と `insert`（挿入＋履歴記録） | 統御 / 入力ファサード |
| 71〜80 | 出力バーのボタン結線（コピー・貼付・カーソル移動・削除・全消去・undo/redo） | 出力バー |
| 82〜121 | `openOutputMyListMenu`、`#output-add-mylist-btn`・`#output-remove-mylist-btn`・`#mobile-mylist-btn` | 出力バー（一括マイリスト操作） |
| 123〜134 | `#mobile-undo-redo-btn` | 出力バー（モバイル代替 UI） |
| 136〜177 | `Legend` / `DetailModal` / `BlockHeader` / `BlockSidebar` / `Grid` の生成と結線 | 統御 |
| 187〜200 | `colorMode` / `favHighlight` の購読、`setupFavHighlightToggle` 呼び出し | 統御 |
| 202〜276 | `#panel-fav` の HTML 文字列生成、マイリスト操作 UI（作成/名前変更/削除）、`drawFav`、`drawHist`、購読 | マイリストパネル / 履歴パネル |
| 278〜299 | 3 ボードのタップ・長押しメニュー結線、`#clear-history` | 各パネル |
| 301〜313 | `insertArt` / `renameArt` | Unicode Art パネル |
| 315〜341 | 作品編集モーダル（`#art-edit-modal`） | Art 編集モーダル |
| 343〜477 | `artMenuItems`、`artView` 状態、`renderArtViewSelect`、`drawArtBoard`、Art マイリスト CRUD、`#art-mylist-menu-btn`、`#save-art-btn` | Unicode Art パネル |
| 479〜488 | 作品/パターン工房のサブタブ切替 | Art タブ内タブ |
| 490〜617 | パターン工房のボード描画・プレビュー・技適用・メニュー | パターン工房パネル |
| 619〜695 | パターン編集モーダル（`#pattern-edit-modal`） | パターン編集モーダル |
| 697〜769 | 文字変換タブ（入出力・スタイル選択モーダル・変換/コピー/挿入） | 文字変換パネル |
| 771〜784 | `setupFontToggle` / `setupThemeToggle` / `setupMobileDrawers` / `setupResponsiveCount` の呼び出しと `#menu-right-toggle` 追加処理 | 統御 |
| 786〜808 | メインタブ（`.mode-tab`）切替と `hashchange` 連動 | タブ統御 |
| 810〜827 | 共有 Art リンクの取り込み、`revealInAll` の実体定義 | Art 共有 / 統御 |
| 829〜838 | `openMyListMenu` | マイリストメニュー |
| 840〜846 | 名称/説明のプリフェッチ、`#loading` 除去、`window.__app` | 統御 |
| 849〜858 | `distinctCodepoints` | 汎用ユーティリティ |
| 860〜897 | `setupFontToggle` / `setupThemeToggle` | 表示設定 |
| 899〜911 | `setupFavHighlightToggle` | 表示設定 |
| 913〜953 | `setupMobileDrawers` / `setupResponsiveCount` | モバイルレイアウト |
| 955〜965 | `nextMylistName` | 汎用ユーティリティ |
| 967〜996 | `renderCharBoard` | 文字ボード描画 |
| 998〜1046 | `ART_MAX_LINES` / `renderArtBoard` | Art ボード描画 |
| 1048〜1057 | `bindTileBoard` | タイルボード結線 |
| 1059〜1068 | `buildArtShareUrl` | Art 共有 |
| 1070〜1092 | `copyTextToClipboard` | 汎用ユーティリティ |
| 1094〜1101 | `bindCharBoard` | 文字ボード結線 |
| 1103〜1106 | `main()` 起動とエラーハンドラ | 統御 |

### 1.3 責務のカスケード（依存の向き）

```
エントリ      js/app.js
                ├─ 起動: D.loadCore() → ストア生成 → 各機能の生成 → 初期描画 → #loading 除去
                │
横断サービス   トースト / 文字挿入ファサード（output+history） / 共有コンテキストメニュー
                │
状態           MyLists・History・UnicodeArt・ArtLists・ArtPatterns・ColorMode・
                FavHighlight・BlockFavorites・OutputArea・UrlState
                │
機能パネル     符号表(Grid+BlockHeader+BlockSidebar) / 入力内容 / 入力履歴 /
                マイリスト / Unicode Art(作品・パターン工房) / 文字変換
                │
共有ビュー部品 文字ボード描画・結線 / タイルボード結線 / 各種モーダル / 凡例
                │
データ         js/data.js ← data/*.js
```

現在 `js/app.js` は「エントリ」「横断サービス」「機能パネル」「共有ビュー部品」の 4 層をすべて抱えている。切り出しは下の層から順に行い、上位（統御）を最後に痩せさせる。

### 1.4 切り出しを難しくしている結合

- **`revealInAll` の循環**: `Grid` / `DetailModal` / `BlockSidebar` / 各文字ボードが「符号表タブへ切り替えてスクロール」を必要とし、その実体はタブ切替（786〜808 行）に依存するため、`js/app.js` 52 行で `let revealInAll = null` と宣言して 823 行で後から代入している。切り出し後もこの遅延束縛は残す（`js/app.js` が最終的に注入する）。
- **`closeMobileDrawers` の循環**: 同様に 53 行で宣言、776 行で代入。
- **`showToast` の遍在**: Art・パターン・変換・出力バーのすべてが呼ぶ。トーストを独立モジュール化し、各機能へは関数を注入するのではなく `window.App.Toast.show()` を直接呼ばせる（`openMenu` と同じ扱い＝横断サービス）。
- **`insert`（69 行）と各所の `output.insert(text)` + `history.record(cp)`**: 306・568・579・767・818 行に同じ組み合わせが散在する。これを「入力ファサード」として 1 か所に集約する。
- **`#panel-fav` の DOM を JS 文字列で生成している**（204〜218 行）: 他のパネルはすべて `index.html` に静的マークアップがある。これは `index.html` へ移して他パネルと揃える（描画対象の `#fav-board` は静的、中身だけ JS が描く形にする）。

## 2. 到達点（第2段階まで完了した後の姿）

### 2.1 ファイル構成（新規 15 ファイル）

| ファイル | 公開名 | 責務 |
| --- | --- | --- |
| `js/toast.js` | `App.Toast` | 画面下トーストの表示（`show(msg)`）。1.8 秒で消える。 |
| `js/inserter.js` | `App.Inserter` | 「出力部へ入れる＝履歴に残る」というアプリ規約の唯一の実装。`insertCp(cp)` / `insertText(text)` / `replaceRange` 系。 |
| `js/charboard.js` | `App.CharBoard` | コードポイント配列を押せるキーボードとして描画し、タップ挿入と長押しメニューを結線する共有部品。現 `renderCharBoard` + `bindCharBoard`。 |
| `js/tileboard.js` | `App.TileBoard` | 任意の `data-*` キーで引けるタイル群にタップ＋長押しメニューを結線する共有部品。現 `bindTileBoard`。 |
| `js/mylistmenu.js` | `App.MyListMenu` | 「どのマイリストに追加/削除するか」を尋ねるコンテキストメニュー生成。現 `openMyListMenu` と `openOutputMyListMenu` の共通化先。 |
| `js/outputbar.js` | `App.OutputBar` | 出力部まわりのボタン群（コピー/貼付/カーソル移動/削除/全消去/undo/redo/一括マイリスト操作）と、そのモバイル代替ボタン。 |
| `js/panel_current.js` | `App.CurrentPanel` | 「入力内容」タブ。 |
| `js/panel_history.js` | `App.HistoryPanel` | 「入力履歴」タブ（履歴消去ボタンを含む）。 |
| `js/panel_mylist.js` | `App.MyListPanel` | 「マイリスト」タブ（リスト選択・作成・名前変更・削除・ボード描画）。 |
| `js/panel_art.js` | `App.ArtPanel` | 「Unicode Art」タブの作品ビュー（Art ボード描画・タイルメニュー・Art マイリスト CRUD・作品保存・サブタブ切替）。現 `renderArtBoard` を含む。 |
| `js/modal_art.js` | `App.ArtEditModal` | 作品本文の書き換えモーダル。 |
| `js/panel_pattern.js` | `App.PatternPanel` | パターン工房のボード（描画・プレビュー・展開挿入・技の適用）。 |
| `js/modal_pattern.js` | `App.PatternEditModal` | パターン定義の編集モーダル（ライブプレビュー含む）。 |
| `js/panel_convert.js` | `App.ConvertPanel` | 「文字変換」タブ（入出力・スタイル選択モーダル・変換/コピー/挿入）。 |
| `js/artshare.js` | `App.ArtShare` | 作品の共有 URL 生成（`#mode=art&art=<text>`）と、起動時の共有 URL 取り込み。 |
| `js/tabs.js` | `App.Tabs` | メインタブ（符号表/入力内容/入力履歴/マイリスト/Unicode Art/文字変換）の切替と `#mode=` URL 同期。 |
| `js/displaysettings.js` | `App.DisplaySettings` | 左メニューゾーンの表示設定 3 種（フォントモード・テーマ・お気に入り強調）。 |
| `js/mobilelayout.js` | `App.MobileLayout` | 狭幅時のドロワー開閉と `#count` の配置移動。 |

`js/util.js` へ追加する汎用関数: `distinctCodepoints(str)`、`copyText(text)`（現 `copyTextToClipboard`）、`nextListName(lists, prefix)`（現 `nextMylistName`。マイリストと Art マイリストの両方が使う）。

### 2.2 リファクタリング後の `js/app.js`

以下だけを行う（目安 120 行以内）:

1. `D.loadCore()` を待つ。
2. 全ストア（`MyLists` / `History` / `ColorMode` / `FavHighlight` / `BlockFavorites` / `UnicodeArt` / `ArtLists` / `ArtPatterns` / `OutputArea`）を生成する。
3. 横断サービス（`Toast` の初期化、`Inserter` の生成）。
4. 表示部品（`Legend` / `DetailModal` / `BlockHeader` / `BlockSidebar` / `Grid`）と各パネル/モーダルモジュールを生成し、コールバックで相互に結線する。
5. `revealInAll`（符号表タブへ切替＋モーダルを閉じる＋該当コードポイントへスクロール）と `closeMobileDrawers` を定義して各所へ注入する。
6. `colorMode` / `favHighlight` / `mylists` / `history` の購読を各パネルの再描画へつなぐ（購読の登録そのものは各パネル内に置き、`js/app.js` には残さない方針。残るのは「複数パネルにまたがる再描画」だけ）。
7. 共有 Art URL の取り込み、名称/説明のプリフェッチ、`#loading` の除去、`window.__app` デバッグハンドルの公開、`main().catch(...)` のエラー表示。

`js/app.js` に **描画コード・HTML 文字列・`addEventListener` の直接記述・localStorage アクセスを残さない**（`main().catch` のエラー表示 HTML のみ例外）。

### 2.3 各モジュールの規約

- 形式は既存モジュールと同じ IIFE + `window.App.X = { ... }`。
- パネル/モーダルは **クラス**とし、コンストラクタで `(rootEl, deps)` を受け取る。`deps` には必要なストアとコールバックのみを渡し、`window.App` からの直接参照は横断サービス（`Toast`・`Menu`・`Util`・`Data`）に限る。
- DOM の取得・生成・イベント結線は各クラス内部に閉じる。`js/app.js` は id セレクタを渡すだけにする。
- 公開メソッドの命名は README §6 の規約に従う（描画は `render*`、状態更新は `set*`/`update*`/`toggle*`/`move*`）。パネルの再描画エントリは全モジュールで `render()` に統一する。

## 3. 実施ステップ

各ステップは 1 コミット。番号順に実施する。フェーズ A〜D が第1段階（切り出し）、フェーズ E が第2段階（統合）。

### フェーズ A: 純粋関数・横断サービスの切り出し（依存なし・低リスク）

**A-1. `js/util.js` に汎用関数を移す**
`js/app.js` 849〜858 行 `distinctCodepoints`、1070〜1092 行 `copyTextToClipboard`（`copyText` に改名）、955〜965 行 `nextMylistName`（`nextListName(lists, prefix = 'マイリスト')` に一般化）を `js/util.js` へ移動。`js/app.js` 冒頭の分割代入に追加。`index.html` の変更は不要（`js/util.js` は既に最上流）。

**A-2. `js/toast.js` を新設**
`js/app.js` 22 行 `TOAST_MS` と 29〜37 行 `showToast` を移す。`App.Toast = { init(el), show(msg) }`。`init` は `js/app.js` が `#toast` を渡して 1 回だけ呼ぶ。`js/app.js` 内の `showToast(...)` 呼び出しは全て `Toast.show(...)` に置換（対象行: 63, 64, 94, 334, 337, 357, 474, 476, 561, 563, 569, 577, 580, 604, 611, 686, 687, 691, 755, 761, 765, 768）。`index.html` の `js/util.js` の直後に `<script src="js/toast.js" defer>` を追加。

**A-3. `js/charboard.js` を新設**
967〜996 行 `renderCharBoard` と 1094〜1101 行 `bindCharBoard` を移す。`App.CharBoard = { render(el, list, opts), bind(root, onTap, menuItems) }`。`opts` は `{ mylists, colorMode, emptyHtml, highlight }`。`index.html` の `js/blocks.js` の後、`js/app.js` の前に追加（`App.Data` と `App.Menu` に依存するため）。

**A-4. `js/tileboard.js` を新設**
1048〜1057 行 `bindTileBoard` を移す。`App.TileBoard = { bind(root, selector, dataKey, onTap, menuItems) }`。

**A-5. `js/artshare.js` を新設**
1059〜1068 行 `buildArtShareUrl` と、810〜821 行の共有 URL 取り込み処理を移す。`App.ArtShare = { buildUrl(text), consume({ onReceive }) }`。`consume` は `UrlState` から `art` を読み、あれば `onReceive(text)` を呼んでから `UrlState.set('art', null)` する（タブ切替は呼び出し側の責務として `onReceive` 側で行う）。

**A-6. `js/mylistmenu.js` を新設**
829〜838 行 `openMyListMenu`（単一コードポイント用）と 84〜98 行 `openOutputMyListMenu`（複数コードポイントの一括追加/削除用）を移す。`App.MyListMenu = { openForCp(mylists, cp, x, y), openForBulk(mylists, cps, x, y, mode, align) }`。トースト文言（94 行）はそのまま維持。

### フェーズ B: 表示設定・レイアウトの切り出し

**B-1. `js/displaysettings.js` を新設**
860〜873 行 `setupFontToggle`、875〜897 行 `setupThemeToggle`、899〜911 行 `setupFavHighlightToggle` を移す。localStorage キー `unicode-app:font:v1` と `unicode-app:theme:v1` はそのまま。`App.DisplaySettings = { init({ favHighlight }) }`。

**B-2. `js/mobilelayout.js` を新設**
913〜940 行 `setupMobileDrawers`、942〜953 行 `setupResponsiveCount`、および 782〜784 行の `#menu-right-toggle` 追加ハンドラ（右ドロワーを開いたらブロック一覧を現在地へスクロール）を移す。`App.MobileLayout = { init({ onOpenRight }) }` が `{ close }` を返す。`js/app.js` はこの `close` を `closeMobileDrawers` として `BlockSidebar` へ渡す。

**B-3. `js/tabs.js` を新設**
786〜808 行のメインタブ切替と `hashchange` 連動を移す。`App.Tabs = class { constructor({ onChange }) }` で `setMode(mode, updateUrl)` / `current` を公開。`mode === 'all'` のときの `grid.refreshLayout(true)` はタブ側に残さず、`onChange(mode)` を受けた `js/app.js` 側で行う（`Grid` への依存をタブモジュールに持ち込まないため）。

### フェーズ C: パネルの切り出し

**C-1. `#panel-fav` のマークアップを `index.html` へ移す**
`js/app.js` 204〜218 行の HTML 文字列を `index.html` の `<div id="panel-fav" class="panel" hidden>`（149 行付近）内に静的マークアップとして書き、JS 側は要素取得だけにする。DOM 構造・class・id を 1 文字も変えないこと（CSS が依存している）。

**C-2. `js/panel_current.js` を新設**
55〜58 行 `drawCurrent` と 278〜282 行の `#current-board` 結線を移す。`App.CurrentPanel = class { constructor(el, { mylists, colorMode, favHighlight, inserter, onDetail, onReveal }) render(text) }`。

**C-3. `js/panel_history.js` を新設**
248〜249 行 `drawHist`、290〜299 行の結線と `#clear-history`、253 行の `history.subscribe` を移す。

**C-4. `js/panel_mylist.js` を新設**
202〜276 行のうちマイリストタブに属するもの（`renderMyListControls`・`drawFav`・作成/名前変更/削除・`mylistSelect` の変更）と 283〜289 行の結線を移す。252 行の `mylists.subscribe` は「マイリストの変更が 3 ボード全部に波及する」ため、購読の登録は `js/app.js` に残し、各パネルの `render()` を呼ぶ形にする。

**C-5. `js/modal_art.js` を新設**
315〜341 行の作品編集モーダルを移す。`App.ArtEditModal = class { constructor(el, { art }) open(work) close() }`。Escape キーのハンドラもこのクラス内に閉じる。

**C-6. `js/panel_art.js` を新設**
301〜313 行（`insertArt` / `renameArt`）、343〜477 行（タイルメニュー・`artView`・ビュー選択・ボード描画・Art マイリスト CRUD・`#art-mylist-menu-btn`・`#save-art-btn`）、479〜488 行（作品/パターン工房サブタブ）、998〜1046 行（`renderArtBoard` と `ART_MAX_LINES` / `ART_MIN_SCALE` のフォント縮小ロジック）を移す。

**C-7. `js/modal_pattern.js` を新設**
619〜695 行のパターン編集モーダルを移す。`App.PatternEditModal = class { constructor(el, { artPatterns }) open(pat | null) close() }`。

**C-8. `js/panel_pattern.js` を新設**
490〜617 行（`PATTERN_MODE_LABELS`・プレビュー生成・ボード描画・`applyPatternToOutput`・`activatePattern`・タイルメニュー）を移す。編集モーダルは C-7 のインスタンスをコンストラクタ経由で受け取る。

**C-9. `js/panel_convert.js` を新設**
697〜769 行（文字変換タブとスタイル選択モーダル）を移す。`App.Convert` の `STYLES` を参照する。

**C-10. `js/outputbar.js` を新設**
71〜80 行のボタン結線、82〜121 行の一括マイリスト操作（メニュー生成自体は A-6 の `MyListMenu` に委譲）、123〜134 行のモバイル undo/redo を移す。

### フェーズ D: 入力ファサードと `js/app.js` の整理

**D-1. `js/inserter.js` を新設**
69 行 `insert`（コードポイント挿入＋履歴記録）と、306・568・579・767・818 行に散在する「文字列を挿入して各コードポイントを履歴に記録する」処理を 1 か所へ集約する。`App.Inserter = class { constructor({ output, history }) insertCp(cp) insertText(text) }`。フェーズ C で切り出した各パネルは `output` / `history` を直接持たず `inserter` だけを受け取るよう書き換える。ただしパターン工房の「選択範囲を置換して選択状態を保つ」処理（556〜570 行、`output.ta` を直接触る）は `Inserter.replaceSelection(text)` として `js/output.js` 側の API に寄せ、`ta` の直接操作を `js/panel_pattern.js` から無くす。

**D-2. `js/app.js` の最終整理**
残った統御コードを「2.2 リファクタリング後の `js/app.js`」の 1〜7 の順に並べ替え、セクションコメントを整える。`js/app.js` に `addEventListener` / `innerHTML` / `document.querySelector` の直接記述が残っていないことを確認する（`#loading` の除去と `main().catch` のエラー表示のみ例外）。

### フェーズ E: 統合（第2段階）

切り出し完了後、以下の観点で「1ファイル1責務」に整える。統合の判断は実際に切り出した結果を見てから確定するが、現時点の想定は次のとおり。

**E-1. 共有ボード部品の統合を検討**
`js/charboard.js` と `js/tileboard.js` は「ボードにタップ＋長押しメニューを結線する」という同一責務の可能性が高い。結線部分が実質同型なら `js/board.js`（`App.Board = { renderChars, bindChars, bindTiles }`）へ統合する。描画（文字ボード）と結線（汎用）が別責務と判断できる場合は、`js/charboard.js`（描画）と `js/util.js` の `bindLongPressMenu`（結線）へ寄せ、`js/tileboard.js` を廃止する。

**E-2. パネルとそのモーダルの統合を検討**
`js/panel_art.js` / `js/modal_art.js` と `js/panel_pattern.js` / `js/modal_pattern.js` は、モーダルがそのパネル専用であるため統合候補。ただし C-6 の時点で `js/panel_art.js` が 300 行を超えるようなら、モーダルは分離したままにする。判断基準は「モーダルがパネル以外から開かれないこと」かつ「統合後 250 行以内であること」。

**E-3. 既存ファイルの名前と責務のずれを解消**
- `js/favorites.js` → `js/mylists.js` に改名（中身は `MyLists`/`MyList` であり、README にも名前と実体の乖離が注記されている）。互換のため残っている `window.App.MyList = { MyList: MyLists }`（`js/favorites.js` 233 行）の参照箇所を調べ、未使用なら削除する。
- `js/art.js` → `js/artworks.js` に改名（`js/artlists.js` / `js/artpatterns.js` と並べたとき、どれが作品本体か分からないため）。
- `js/blocks.js`（579 行）は `BlockHeader` / `Legend` / `BlockSidebar` の 3 責務を持つ。`js/blockheader.js` / `js/legend.js` / `js/blocksidebar.js` へ分割する。`legendHtmlFor` は `js/legend.js` に置き、`js/blockheader.js` から参照する。
- `js/convert.js`（320 行）は変換スタイル定義（データ）と変換関数（ロジック）を持つが、スタイル定義と変換関数は 1 対 1 で結びついているため分割しない。

**E-4. ドキュメント更新**
- `README.md` の「WebUIの構造メモ」（§1〜4 の層マッピング）に新規ファイルをすべて追記し、`js/app.js` の説明を「結線のみ」に更新する。
- `CLAUDE.md` のアーキテクチャ節（状態層・表示層・接続層のファイル列挙）を同様に更新する。
- `SPEC.md` §11「実装対応」の対応表を新ファイル構成に合わせて更新する。UI 名称・仕様は変えないので §1〜10 は変更しない。
- `refactoring.md`（先行計画）は残し、このファイルの完了時に「app.js 解体は `refactoring-app.md` で完了」と 1 行追記する。

**E-5. `index.html` の読み込み順の最終確認**
新規ファイルを含めた `<script src>` の並びを、依存の向き（util → toast → data → 横断サービス → ストア → 共有ビュー部品 → パネル/モーダル → app）に沿って並べ替え、順序の意図をコメント 1 行で示す。`js/app.js` が最後であることを維持する。

## 4. 検証手順（各ステップ後に実施）

ビルド・lint・テストの仕組みは無いため、`file://` で `index.html` を直接開いた手動確認のみ。最低限これを通す:

1. 符号表タブ: スクロール（仮想スクロールが破綻せず 16 列が維持される）、ブロックヘッダーの追従、文字クリックで出力部へ挿入、右クリック/長押しメニュー、文字詳細モーダルの前後移動。
2. 出力部: コピー・貼付・カーソル移動・削除・全消去・undo/redo・文字数表示。
3. 入力内容 / 入力履歴 / マイリストの各タブ: 描画、タップ挿入、長押しメニュー、マイリストの作成・名前変更・削除、履歴消去。
4. Unicode Art: 作品保存、タイル長押しメニュー（編集・名前変更・共有リンクコピー・リスト追加・削除）、作品編集モーダル、共有リンクを開き直しての取り込み。
5. パターン工房: パターン作成・編集（ライブプレビュー）・複製・削除、生成パターンの展開挿入、技の適用（全体/1文字ごと/行ごと）、連続適用でスタックすること。
6. 文字変換: スタイル選択モーダル、変換・コピー・出力部へ挿入。
7. 表示設定: ライト/ダーク切替、フォントモード 3 種切替、お気に入り強調 ON/OFF、属性色分け 3 種切替。
8. 狭幅（768px 以下）: 左右ドロワーの開閉、モバイル ★ / ↺ ボタン、`#count` の位置移動。
9. リロード後の永続化: マイリスト・Art 作品・パターン・出力部テキスト・スクロール位置が復元されること。
10. `#mode=` を含む URL での直接起動、タブ切替時の URL 更新、ブラウザの戻る操作。
11. コンソールにエラーが出ていないこと。

自動確認を併用する場合は Playwright で上記のスクリーンショット比較を行う。

## 5. やらないこと

- 機能追加・UI 変更・文言変更。
- 16 列固定グリッドと仮想スクロールの実装方針の変更。
- `data/segments.js` を単一の真実とする範囲判定の分散化。
- `data/*.js` の再生成、`tools/*.py` の変更。
- CSS の分割（`css/styles.css` は 3223 行あり分割余地があるが、この計画の対象外。別途扱う）。
- ES Modules / バンドラ / パッケージマネージャの導入。
- `dev.md` への書き込み。
