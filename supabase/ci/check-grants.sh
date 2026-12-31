#!/usr/bin/env bash
# public / private の権限が、check-grants.sql の許可の一覧と一致するか。
#   bash supabase/ci/check-grants.sh            ローカルの DB
#   bash supabase/ci/check-grants.sh --linked   本番の DB（読み取りだけ）
set -euo pipefail

target="${1:---local}"
case "$target" in
  --local | --linked) ;;
  *)
    sed -n '3,4s/^# *//p' "$0" >&2
    exit 2
    ;;
esac

root="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=supabase-cli.sh
source "$root/supabase/ci/supabase-cli.sh"

# --agent no: AI から実行したときも、同じ形の JSON にする
rows="$(supabase_cli db query "$target" --agent no --output json --file "$root/supabase/ci/check-grants.sql")"

ROWS="$rows" TARGET="${target#--}" node --input-type=module - <<'EOF'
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
