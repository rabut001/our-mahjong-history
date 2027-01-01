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
auth_l="a0000000-0000-4000-8000-000000000004"
profile_a="b0000000-0000-4000-8000-000000000001"
profile_b="b0000000-0000-4000-8000-000000000002"
profile_c="b0000000-0000-4000-8000-000000000003"
profile_l="b0000000-0000-4000-8000-000000000004"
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

# 標準フィクスチャ（グループ 1 に A と C、所属の無い L、招待コード ABCDEFGHJK）を入れてから、2 つの接続を重ねる。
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

remove_c="DELETE FROM public.community_memberships WHERE community_id = '$group' AND user_id = '$profile_c'"

overlap "$auth_a" "$remove_c" "$auth_c" "SELECT public.join_community('ABCDEFGHJK')"
[[ "$second_status" != 0 && "$second_out" == *招待コードが無効です* ]] || fail "X-03 参加は失敗するはずでした"
[[ "$(count "public.community_memberships WHERE community_id = '$group' AND user_id = '$profile_c'")" == 0 ]] \
  || fail "X-03 外した人が所属しています"

overlap "$auth_a" "$remove_c" "$auth_c" \
  "INSERT INTO public.community_invite_codes (community_id, code, expires_at, created_by) VALUES ('$group', 'ABCDEFGHJM', now() + interval '1 day', '$profile_c')" \
  "DELETE FROM public.community_invite_codes WHERE community_id = '$group';"
[[ "$second_status" != 0 ]] || fail "X-04 発行は失敗するはずでした"
[[ "$(count "public.community_invite_codes WHERE community_id = '$group'")" == 0 ]] || fail "X-04 コードが残っています"

issue="SELECT public.issue_invite_code('$group')"
overlap "$auth_a" "$remove_c" "$auth_c" "$issue"
[[ "$second_status" != 0 && "$second_out" == *所属メンバーだけです* ]] || fail "X-05 発行は失敗するはずでした"
[[ "$(count "public.community_invite_codes WHERE community_id = '$group'")" == 0 ]] || fail "X-05 コードが残っています"

overlap "$auth_a" "$issue" "$auth_c" "$issue"
[[ "$second_status" == 0 ]] || fail "X-06 後の発行も成功するはずでした"
[[ "$(count "public.community_invite_codes WHERE community_id = '$group' AND created_by = '$profile_c'")" == 1 ]] \
  || fail "X-06 後から発行したコードが残っていません"

remove_a="DELETE FROM public.community_memberships WHERE community_id = '$group' AND user_id = '$profile_a'"

overlap "$auth_a" "$remove_c" "$auth_c" "$remove_a"
[[ "$second_status" != 0 && "$second_out" == *所属メンバーだけです* ]] || fail "X-08 後の除名は失敗するはずでした"
[[ "$(count "public.community_memberships WHERE community_id = '$group' AND user_id = '$profile_a'")" == 1 ]] \
  || fail "X-08 先に除名した人が残っていません"
[[ "$(count "public.tournaments WHERE community_id = '$group'")" == 1 ]] || fail "X-08 大会が残っていません"

withdraw="SELECT public.withdraw_account()"
overlap "$auth_c" "$withdraw" "$auth_c" "$remove_a"
[[ "$second_status" != 0 && "$second_out" == *所属メンバーだけです* ]] || fail "X-09 除名は失敗するはずでした"
[[ "$(count "public.community_memberships WHERE community_id = '$group' AND user_id = '$profile_a'")" == 1 ]] \
  || fail "X-09 残る人が所属していません"

join="SELECT public.join_community('ABCDEFGHJK')"
overlap "$auth_l" "$withdraw" "$auth_l" "$join"
[[ "$second_status" != 0 && "$second_out" == *利用中プロフィールが必要です* ]] || fail "X-10 参加は失敗するはずでした"
[[ "$(count "public.community_memberships WHERE user_id = '$profile_l'")" == 0 ]] || fail "X-10 退会した人が所属しています"

overlap "$auth_l" "$withdraw" "$auth_l" "SELECT public.create_community('X-11')"
[[ "$second_status" != 0 && "$second_out" == *利用中プロフィールが必要です* ]] || fail "X-11 作成は失敗するはずでした"
[[ "$(count "public.community_memberships WHERE user_id = '$profile_l'")" == 0 ]] || fail "X-11 退会した人が所属しています"

overlap "$auth_l" "$join" "$auth_l" "$withdraw"
[[ "$second_status" == 0 ]] || fail "X-12 退会も成功するはずでした"
[[ "$(count "public.community_memberships WHERE user_id = '$profile_l'")" == 0 ]] || fail "X-12 退会した人が所属しています"

echo "membership-concurrency: X-01..X-06 / X-08..X-12 OK"
