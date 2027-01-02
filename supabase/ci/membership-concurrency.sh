#!/usr/bin/env bash
# 2 つの操作が同時に起きたときの結果（docs/test-cases.md の X-*）。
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
match="12000000-0000-4000-8000-000000000001"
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

issue="SELECT public.issue_invite_code('$group')"
overlap "$auth_a" "$remove_c" "$auth_c" "$issue"
[[ "$second_status" != 0 && "$second_out" == *所属メンバーだけです* ]] || fail "X-05 発行は失敗するはずでした"
[[ "$(count "public.community_invite_codes WHERE community_id = '$group'")" == 0 ]] || fail "X-05 コードが残っています"

overlap "$auth_a" "$issue" "$auth_c" "$issue"
[[ "$second_status" == 0 ]] || fail "X-06 後の発行も成功するはずでした"
[[ "$(count "public.community_invite_codes WHERE community_id = '$group' AND created_by = '$profile_c'")" == 1 ]] \
  || fail "X-06 後から発行したコードが残っていません"

# 点数を 40000 / 30000 / 20000 / 10000 にしてから、3 位と 4 位を別々に変える
set_score() {
  echo "UPDATE public.match_results SET score = $2 WHERE match_id = '$match' AND seat = '$1'"
}
overlap \
  "$auth_a" "$(set_score west 12000); SET CONSTRAINTS ALL IMMEDIATE" \
  "$auth_c" "$(set_score north 15000)" \
  "UPDATE public.match_results r SET score = v.score, rank = v.rank
   FROM (VALUES ('east', 40000, 1), ('south', 30000, 2), ('west', 20000, 3), ('north', 10000, 4)) AS v (seat, score, rank)
   WHERE r.match_id = '$match' AND r.seat::text = v.seat;"
[[ "$second_status" != 0 && "$second_out" == *順位は、点数の高い順であること* ]] || fail "X-07 後の変更は失敗するはずでした"
[[ "$(db -c "SELECT string_agg(score::text, ' ' ORDER BY seat) FROM public.match_results WHERE match_id = '$match'")" == "40000 30000 12000 10000" ]] \
  || fail "X-07 先の変更だけが残るはずでした"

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

overlap "$auth_l" "$withdraw" "$auth_l" "$withdraw"
[[ "$second_status" == 0 ]] || fail "X-15 後の退会も成功するはずでした"
[[ "$(count "public.profiles WHERE id = '$profile_l' AND withdrawn_at IS NOT NULL")" == 1 ]] || fail "X-15 墓石になっていません"
[[ "$(count "auth.users WHERE id = '$auth_l'")" == 0 ]] || fail "X-15 Auth が残っています"

# 未使用のルールのレートを変えるのと、そのルールでレート 1 の試合を足すのを重ねる
rule="f0000000-0000-4000-8000-000000000002"
set_rate="UPDATE public.tournament_rules SET rate = 2 WHERE id = '$rule'"
save_match="SELECT public.save_match(
  'e0000000-0000-4000-8000-000000000001', '$rule',
  (SELECT jsonb_agg(jsonb_build_object(
     'tournament_participant_id', r.tournament_participant_id, 'seat', r.seat, 'score', r.score, 'rank', r.rank,
     'base_points', 10, 'uma_points', 0, 'tobi_points', 0, 'yakitori_points', 0,
     'other_points_1', 0, 'other_points_2', 0, 'other_points_3', 0, 'other_points_4', 0, 'other_points_5', 0,
     'manual_points_1', 0, 'manual_points_2', 0, 'manual_points_3', 0, 'points', 10))
   FROM public.match_results r WHERE r.match_id = '$match'))"
overlap "$auth_a" "$set_rate" "$auth_c" "$save_match"
[[ "$second_status" != 0 && "$second_out" == *内訳の合計にレートを掛けた値であること* ]] || fail "X-13 試合の保存は失敗するはずでした"
[[ "$(count "public.matches WHERE tournament_rule_id = '$rule'")" == 0 ]] || fail "X-13 試合が残っています"

overlap "$auth_a" "$save_match; SET CONSTRAINTS ALL IMMEDIATE" "$auth_c" "$set_rate"
[[ "$second_status" != 0 && "$second_out" == *使用中の大会ルールは修正できない* ]] || fail "X-14 ルールの変更は失敗するはずでした"
[[ "$(db -c "SELECT rate FROM public.tournament_rules WHERE id = '$rule'")" == 1 ]] || fail "X-14 ルールが変わっています"

# 上限まで残り 1 件のところへ、同時に 1 件ずつ足す
add_tournament="INSERT INTO public.tournaments (community_id, held_on, name) VALUES ('$group', DATE '2026-08-01', 'X-16')"
overlap "$auth_a" "$add_tournament" "$auth_c" "$add_tournament" \
  "INSERT INTO public.tournaments (community_id, held_on, name)
   SELECT '$group', DATE '2026-08-01', '大会' FROM generate_series(1, 998);"
[[ "$second_status" != 0 && "$second_out" == *1,000件までです* ]] || fail "X-16 後の大会は失敗するはずでした"
[[ "$(count "public.tournaments WHERE community_id = '$group'")" == 1000 ]] || fail "X-16 大会が 1,000 件ではありません"

overlap "$auth_l" "SELECT public.create_community('X-17')" "$auth_l" "$join" \
  "WITH added AS (
     INSERT INTO public.communities (name) SELECT 'X-17' FROM generate_series(1, 99) RETURNING id
   )
   INSERT INTO public.community_memberships (community_id, user_id) SELECT id, '$profile_l' FROM added;"
[[ "$second_status" != 0 && "$second_out" == *100までです* ]] || fail "X-17 後の参加は失敗するはずでした"
[[ "$(count "public.community_memberships WHERE user_id = '$profile_l'")" == 100 ]] || fail "X-17 所属が 100 ではありません"

overlap "$auth_a" "$save_match" "$auth_c" "$save_match"
[[ "$second_status" == 0 ]] || fail "X-18 後の試合も保存できるはずでした"
[[ "$(count "public.matches WHERE tournament_rule_id = '$rule'")" == 2 ]] || fail "X-18 試合が 2 件増えていません"

overlap "$auth_a" "$save_match" "$auth_c" "SELECT public.delete_tournament('e0000000-0000-4000-8000-000000000001')"
[[ "$second_status" == 0 ]] || fail "X-19 大会の削除も成功するはずでした"
[[ "$(count "public.tournaments WHERE community_id = '$group'")" == 0 ]] || fail "X-19 大会が残っています"

echo "membership-concurrency: X-01..X-03 / X-05..X-19 OK"
