#!/usr/bin/env python3
# index.html の <script src> 一覧・sw.js の PRECACHE_URLS・js/ 配下の実ファイルの
# 三者突き合わせ、読み込み順の依存整合性、DOM セレクタの実在確認を行う静的検証。
# 使い方: python3 tools/check_wiring.py（リポジトリルートから実行、標準ライブラリのみ使用）

import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

errors = []


def read(path):
    with open(os.path.join(ROOT, path), "r", encoding="utf-8") as f:
        return f.read()


def rel_js_files():
    files = glob.glob(os.path.join(ROOT, "js", "*.js"))
    return sorted("js/" + os.path.basename(f) for f in files)


# ---------------------------------------------------------------------------
# 検証1: ファイル一覧の三者突き合わせ
# ---------------------------------------------------------------------------
def check1():
    print("=== 検証1: ファイル一覧の三者突き合わせ ===")
    local_errors = []

    actual_files = set(rel_js_files())

    html = read("index.html")
    html_files = set(re.findall(r'<script src="(js/[^"]+)"', html))

    sw = read("sw.js")
    sw_files = set(re.findall(r'js/[a-zA-Z_]+\.js', sw))

    def report(a_name, a_set, b_name, b_set):
        missing_in_b = sorted(a_set - b_set)
        for f in missing_in_b:
            local_errors.append(f"{a_name} にあるが {b_name} に無い: {f}")

    report("実ファイル", actual_files, "index.html", html_files)
    report("index.html", html_files, "実ファイル", actual_files)

    report("実ファイル", actual_files, "sw.js の PRECACHE_URLS", sw_files)
    report("sw.js の PRECACHE_URLS", sw_files, "実ファイル", actual_files)

    report("index.html", html_files, "sw.js の PRECACHE_URLS", sw_files)
    report("sw.js の PRECACHE_URLS", sw_files, "index.html", html_files)

    if local_errors:
        for e in local_errors:
            print("  NG: " + e)
    else:
        print("  OK: 実ファイル・index.html・sw.js の3者に過不足なし")

    errors.extend(local_errors)


# ---------------------------------------------------------------------------
# 検証2: 読み込み順の依存整合性
# ---------------------------------------------------------------------------
TOPLEVEL_REF_RE = re.compile(
    r'^(?:const|let|var)\s+.*?=\s*window\.App\.(\w+)'
)
EXPORT_RE = re.compile(r'^\s*window\.App\.(\w+)\s*=')


def check2():
    print("=== 検証2: 読み込み順の依存整合性 ===")
    local_errors = []

    html = read("index.html")
    order = re.findall(r'<script src="(js/[^"]+)"', html)

    # 各ファイルのトップレベル参照と公開名前空間を集める
    file_refs = {}  # file -> [(lineno, namespace)]
    file_exports = {}  # file -> set(namespace)

    for f in order:
        content = read(f)
        refs = []
        exports = set()
        for i, line in enumerate(content.splitlines(), start=1):
            m = TOPLEVEL_REF_RE.match(line)
            if m:
                refs.append((i, m.group(1)))
            m2 = EXPORT_RE.match(line)
            if m2:
                exports.add(m2.group(1))
        file_refs[f] = refs
        file_exports[f] = exports

    exported_so_far = set()
    for f in order:
        for lineno, ns in file_refs[f]:
            if ns not in exported_so_far:
                # 期待される定義元ファイルを探す(そのファイル自身を含む後続ファイル)
                defining_files = [g for g in order if ns in file_exports[g]]
                if defining_files:
                    expected = ", ".join(defining_files)
                    local_errors.append(
                        f"{f}:{lineno}: window.App.{ns} を参照しているが、"
                        f"読み込み順で先に公開されていない（公開元候補: {expected}）"
                    )
                else:
                    local_errors.append(
                        f"{f}:{lineno}: window.App.{ns} を参照しているが、"
                        f"どのファイルにも公開する代入が見つからない"
                    )
        exported_so_far |= file_exports[f]

    if local_errors:
        for e in local_errors:
            print("  NG: " + e)
    else:
        print("  OK: トップレベル参照はすべて読み込み順より前に公開されている")

    errors.extend(local_errors)


# ---------------------------------------------------------------------------
# 検証3: DOM セレクタの実在確認
# ---------------------------------------------------------------------------
QUERY_RE = re.compile(
    r'querySelector(?:All)?\(\s*[\'"`]([^\'"`]*)[\'"`]\s*\)'
)
TOKEN_RE = re.compile(r'([#.][A-Za-z_][\w-]*)')

ID_ATTR_RE = re.compile(r'\bid=[\'"]([^\'"]+)[\'"]')
CLASS_ATTR_RE = re.compile(r'\bclass=[\'"]([^\'"]+)[\'"]')
CLASSLIST_RE = re.compile(
    r"classList\.(?:add|toggle|remove)\(\s*([^)]*)\)"
)
CLASSNAME_RE = re.compile(r"className\s*=\s*[\'\"`]([^\'\"`]*)[\'\"`]")
STRING_LITERAL_RE = re.compile(r"""['"`]([^'"`]*)['"`]""")

# innerHTML テンプレートリテラル中の ${...} 展開を除いたリテラル部分だけを対象にする。
TEMPLATE_EXPR_RE = re.compile(r'\$\{[^}]*\}')


def strip_template_exprs(s):
    return TEMPLATE_EXPR_RE.sub(' ', s)


def extract_used_selectors(content):
    used = set()
    for m in QUERY_RE.finditer(content):
        literal = strip_template_exprs(m.group(1))
        for tok in TOKEN_RE.findall(literal):
            used.add(tok)
    return used


def extract_defined_tokens(content, is_js):
    defined = set()

    if is_js:
        content_for_class_attr = strip_template_exprs(content)
    else:
        content_for_class_attr = content

    for m in ID_ATTR_RE.finditer(content_for_class_attr):
        defined.add('#' + m.group(1))

    for m in CLASS_ATTR_RE.finditer(content_for_class_attr):
        for cls in m.group(1).split():
            defined.add('.' + cls)

    for m in CLASSLIST_RE.finditer(content):
        args = m.group(1)
        for sm in STRING_LITERAL_RE.finditer(args):
            cls = strip_template_exprs(sm.group(1)).strip()
            if cls:
                defined.add('.' + cls)

    for m in CLASSNAME_RE.finditer(content):
        for cls in strip_template_exprs(m.group(1)).split():
            defined.add('.' + cls)

    return defined


def check3():
    print("=== 検証3: DOM セレクタの実在確認 ===")
    local_errors = []

    used = {}  # token -> set(files)
    defined = set()

    html = read("index.html")
    for tok in extract_used_selectors(html):
        used.setdefault(tok, set()).add("index.html")
    defined |= extract_defined_tokens(html, is_js=False)

    for f in rel_js_files():
        content = read(f)
        for tok in extract_used_selectors(content):
            used.setdefault(tok, set()).add(f)
        defined |= extract_defined_tokens(content, is_js=True)

    for tok in sorted(used.keys()):
        if tok not in defined:
            files = ", ".join(sorted(used[tok]))
            local_errors.append(
                f"存在しないセレクタを参照している可能性: {tok}（参照元: {files}）"
            )

    if local_errors:
        for e in local_errors:
            print("  NG: " + e)
    else:
        print("  OK: querySelector(All) で使われている #id / .class は全て実在の定義が見つかった")

    errors.extend(local_errors)


def main():
    check1()
    check2()
    check3()

    print()
    if errors:
        print(f"❌ {len(errors)} 件の検証エラーが見つかりました")
        return 1
    else:
        print("✅ 全ての検証に合格しました")
        return 0


if __name__ == "__main__":
    sys.exit(main())
