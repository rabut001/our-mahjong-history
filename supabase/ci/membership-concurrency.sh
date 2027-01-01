#!/usr/bin/env bash
# メンバーの出入りが同時に起きたときの結果（docs/test-cases.md の X-*）。
# pgTAP は 1 つの接続で動くので、2 つの接続が要るものだけをここで見る。
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
project_id="$(sed -n 's/^project_id = "\(.*\)"/\1/p' "$root/supabase/config.toml" | head -1)"
container="supabase_db_${project_id}"
if ! docker inspect "$container" >/dev/null 2>&1; then
  echo "membership-concurrency: コンテナ $container がありません。先に supabase start してください" >&2
  exit 2
fi

auth_a="a0000000-0000-4000-8000-000000000001"
auth_b="a0000000-0000-4000-8000-000000000002"
auth_c="a0000000-0000-4000-8000-000000000003"
profile_b="b0000000-0000-4000-8000-000000000002"
profile_c="b0000000-0000-4000-8000-000000000003"
group="c0000000-0000-4000-8000-000000000001"
first_app="omh-concurrency-first"

db() {
  docker exec -i "$container" psql -U postgres -d postgres -qAt -v ON_ERROR_STOP=1 "$@"
}

cleanup() {
  db >/dev/null 2>&1 <<'SQL' || true
SELECT omh_test.cleanup_standard();
DROP SCHEMA IF EXISTS omh_test CASCADE;
SQL
}
trap cleanup EXIT

fail() {
  echo "membership-concurrency: $*" >&2
  echo "先の接続: ${first_out:-}" >&2
  echo "後の接続: ${second_out:-}" >&2
  exit 1
}

# authenticated として $2 の SQL を実行し、確定する。$3 があれば、確定の前に実行する
as_user() {
  cat <<SQL
BEGIN;
SET LOCAL lock_timeout = '10s';
SELECT omh_test.set_auth('$1');
SET LOCAL ROLE authenticated;
$2;
${3:-}
COMMIT;
SQL
}

# 標準フィクスチャ（グループ 1 に A と C、招待コード ABCDEFGHJK）を入れてから、2 つの接続を重ねる。
# 先の接続は、自分の SQL の後、後の接続がロックを待つか終わるまで確定しない。
overlap() {
  local first_user="$1" first_sql="$2" second_user="$3" second_sql="$4"
  {
    cat "$root/supabase/tests/helpers.inc"
    echo "SELECT omh_test.seed_standard();"
    echo "${5:-}"
  } | db >/dev/null 2>&1

  local first_log second_pid first_pid
  first_log="$(mktemp)"
  second_log="$(mktemp)"
  as_user "$first_user" "$first_sql" "SELECT pg_sleep(1.5);" \
    | docker exec -i -e PGAPPNAME="$first_app" "$container" \
      psql -U postgres -d postgres -qAt -v ON_ERROR_STOP=1 >"$first_log" 2>&1 &
  first_pid=$!

  local i sleeping=""
  for i in $(seq 1 50); do
    sleeping="$(db -c "SELECT 1 FROM pg_stat_activity WHERE application_name = '$first_app' AND wait_event = 'PgSleep'")"
    [[ -z "$sleeping" ]] || break
    sleep 0.1
  done

  as_user "$second_user" "$second_sql" | db >"$second_log" 2>&1 &
  second_pid=$!

  first_status=0
  second_status=0
  wait "$first_pid" || first_status=$?
  wait "$second_pid" || second_status=$?
  first_out="$(cat "$first_log")"
  second_out="$(cat "$second_log")"
  rm -f "$first_log" "$second_log"
  [[ -n "$sleeping" ]] || fail "先の接続が待つところまで進みませんでした"
  [[ "$first_status" == 0 ]] || fail "先の接続は成功するはずでした"
}

count() {
  db -c "SELECT count(*) FROM $1"
}

overlap \
  "$auth_a" "SELECT public.leave_community('$group')" \
  "$auth_c" "SELECT public.leave_community('$group')"
[[ "$second_status" == 0 ]] || fail "X-01 後から抜ける人も成功するはずでした"
[[ "$(count "public.communities WHERE id = '$group'")" == 0 ]] || fail "X-01 麻雀グループが残っています"

overlap \
  "$auth_b" "SELECT public.join_community('ABCDEFGHJK')" \
  "$auth_a" "SELECT public.leave_community('$group')" \
  "DELETE FROM public.community_memberships WHERE community_id = '$group' AND user_id = '$profile_c';"
[[ "$second_status" == 0 ]] || fail "X-02 抜ける人は成功するはずでした"
[[ "$(count "public.community_memberships WHERE community_id = '$group' AND user_id = '$profile_b'")" == 1 ]] \
  || fail "X-02 参加した人が残っていません"

echo "membership-concurrency: X-01..X-02 OK"
