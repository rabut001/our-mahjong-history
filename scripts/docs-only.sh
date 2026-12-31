#!/bin/bash
# 2 つの commit の差が、アプリの動作に影響しないドキュメントだけなら true、それ以外は false を出す。
# CI の changes job が使う。差が空のときや比較できないときは false（検証を動かす側に倒す）。
#   bash scripts/docs-only.sh <base> <head>
set -uo pipefail

# web/ の .md は Prettier の対象なので、ドキュメントに含めない
docs='^((docs|chat-exports)/|\.(agents|claude|cursor)/.*\.md$|[^/]+\.md$)'

# --no-renames: コードを docs/ へ移したときに、元の場所の削除も見えるようにする
if ! files="$(git -c core.quotePath=false diff --name-only --no-renames "${1:-}" "${2:-}" --)"; then
  echo false
elif [[ -z "$files" ]] || grep -qvE "$docs" <<<"$files"; then
  echo false
else
  echo true
fi
