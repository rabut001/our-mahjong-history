#!/usr/bin/env bash
# public / private の権限が、check-grants.sql の許可の一覧と一致するか。
#   bash supabase/ci/check-grants.sh            ローカルの DB
#   bash supabase/ci/check-grants.sh --remote   本番の DB（読み取りだけ）
#   bash supabase/ci/check-grants.sh --remote=<ref>   ほかのプロジェクト（読み取りだけ。検証用は scripts/staging-db.sh から呼ぶ）
set -euo pipefail

# 接続先を省くとローカルになる
case "${1:-}" in
  "")
    label=local
    target=()
    ;;
  --remote)
    label=remote
    target=(--remote)
    ;;
  --remote=?*)
    label="${1#--remote=}"
    target=("$1")
    ;;
  *)
    sed -n '3,5s/^# *//p' "$0" >&2
    exit 2
    ;;
esac

root="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=supabase-cli.sh
source "$root/supabase/ci/supabase-cli.sh"

# --agent no: AI から実行したときも、同じ形の JSON にする
# --read-only: 読み取り専用で実行する。付けないと、本番では確認を求められて失敗する
rows="$(supabase_cli db query --read-only --agent no --output json --file "$root/supabase/ci/check-grants.sql" "${target[@]}")"

ROWS="$rows" TARGET="$label" node --input-type=module - <<'EOF'
const { ROWS, TARGET } = process.env;
const rows = JSON.parse(ROWS);
if (rows.length === 1 && rows[0].result === "OK") {
  console.log(`check-grants (${TARGET}): ${rows[0].object}`);
  process.exit(0);
}
console.error(
  `check-grants (${TARGET}): 権限が許可の一覧（supabase/ci/check-grants.sql）と違います`,
);
for (const r of rows) {
  console.error(`- ${r.result}: ${r.grantee} の ${r.privileges}（${r.kind} ${r.object}）`);
}
if (rows.length === 0) console.error("- 結果が空です");
process.exit(1);
EOF
