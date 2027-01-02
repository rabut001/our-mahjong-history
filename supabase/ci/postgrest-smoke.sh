#!/usr/bin/env bash
# PostgREST 通し（JWT + データ API の入口 + GRANT + RPC）。画面テストにはしない。
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=supabase-cli.sh
source "$root/supabase/ci/supabase-cli.sh"

project_id="$(sed -n 's/^project_id = "\(.*\)"/\1/p' "$root/supabase/config.toml" | head -1)"
container="supabase_db_${project_id}"
if ! docker inspect "$container" >/dev/null 2>&1; then
  echo "postgrest-smoke: コンテナ $container がありません。先に supabase start してください" >&2
  exit 2
fi

eval "$(supabase_cli status -o env)"
: "${ANON_KEY:?}"
: "${SERVICE_ROLE_KEY:?}"
: "${API_URL:?}"
: "${JWT_SECRET:?}"
: "${REST_URL:?}"
: "${MAILPIT_URL:?}"

auth_a="a0000000-0000-4000-8000-000000000001"
auth_b="a0000000-0000-4000-8000-000000000002"
auth_w="a0000000-0000-4000-8000-00000000000a"
# 続いているセッション。auth.users を消すと一緒に消える
session_a="5e000000-0000-4000-8000-000000000001"
session_b="5e000000-0000-4000-8000-000000000002"
session_w="5e000000-0000-4000-8000-00000000000a"
# Auth でログインする人（P-24〜P-26）
login_email="smoke-login@example.com"

db() {
  docker exec -i "$container" psql -U postgres -d postgres -qAt -v ON_ERROR_STOP=1 "$@"
}

{
  cat "$root/supabase/tests/helpers.inc"
  cat <<'SQL'
SELECT omh_test.seed_standard();
DELETE FROM public.profiles WHERE id = 'b0000000-0000-4000-8000-00000000000a';
DELETE FROM auth.users WHERE id = 'a0000000-0000-4000-8000-00000000000a';
SELECT omh_test.insert_auth_user('a0000000-0000-4000-8000-00000000000a', 'w@example.com');
SELECT omh_test.insert_active_profile(
  'b0000000-0000-4000-8000-00000000000a',
  'a0000000-0000-4000-8000-00000000000a',
  'W'
);
INSERT INTO auth.sessions (id, user_id, created_at, updated_at, aal) VALUES
  ('5e000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', now(), now(), 'aal1'),
  ('5e000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', now(), now(), 'aal1'),
  ('5e000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-00000000000a', now(), now(), 'aal1');
DELETE FROM public.profiles p USING auth.users u WHERE u.id = p.auth_user_id AND u.email LIKE 'smoke-%@example.com';
DELETE FROM auth.users WHERE email LIKE 'smoke-%@example.com';
SQL
} | db >/dev/null

# $1 の人の、$2 のセッションのトークン。$3 があれば、その JavaScript の式で中身を直す（c が本体）
jwt_for() {
  JWT_SECRET="$JWT_SECRET" SUB="$1" SESSION_ID="$2" EDIT="${3:-}" node --input-type=module <<'EOF'
import crypto from "node:crypto";
const secret = process.env.JWT_SECRET;
const sub = process.env.SUB;
const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const claims = {
  iss: "supabase-demo",
  role: "authenticated",
  aud: "authenticated",
  sub,
  session_id: process.env.SESSION_ID,
  iat: now,
  exp: now + 3600,
};
new Function("c", process.env.EDIT)(claims);
const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
const sig = crypto.createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
process.stdout.write(`${header}.${payload}.${sig}`);
EOF
}

token_a="$(jwt_for "$auth_a" "$session_a")"
token_b="$(jwt_for "$auth_b" "$session_b")"
token_w="$(jwt_for "$auth_w" "$session_w")"

req() {
  local method="$1"
  local path="$2"
  local token="${3:-}"
  local body="${4:-}"
  local args=(-sS -o /tmp/omh-pgrst-body -w "%{http_code}" -X "$method" "${REST_URL}${path}"
    -H "apikey: ${ANON_KEY}"
    -H "Content-Type: application/json")
  if [[ -n "$token" ]]; then
    args+=(-H "Authorization: Bearer ${token}")
  fi
  if [[ -n "$body" ]]; then
    args+=(-d "$body")
  fi
  curl "${args[@]}"
}

fail() {
  echo "postgrest-smoke: $*" >&2
  echo "body: $(cat /tmp/omh-pgrst-body 2>/dev/null || true)" >&2
  exit 1
}

code="$(req GET "/communities?select=id" "$token_a")"
[[ "$code" == "200" ]] || fail "P-06 expected 200 got $code"
node --input-type=module - <<'EOF' || fail "P-06 group 1 only"
import fs from "node:fs";
const rows = JSON.parse(fs.readFileSync("/tmp/omh-pgrst-body", "utf8"));
const ids = new Set(rows.map((r) => r.id));
if (!ids.has("c0000000-0000-4000-8000-000000000001")) process.exit(1);
if (ids.has("c0000000-0000-4000-8000-000000000002")) process.exit(2);
EOF

code="$(req GET "/community_invite_codes?select=code" "$token_b")"
[[ "$code" == "200" ]] || fail "P-07 expected 200 got $code"
node --input-type=module - <<'EOF' || fail "P-07 group 1 code hidden"
import fs from "node:fs";
const rows = JSON.parse(fs.readFileSync("/tmp/omh-pgrst-body", "utf8"));
if (rows.some((r) => r.code === "ABCDEFGHJK")) process.exit(1);
EOF

code="$(req GET /activity_logs "$token_a")"
[[ "$code" != "200" ]] || fail "P-08 activity_logs should fail"

code="$(req POST /community_memberships "$token_b" '{"community_id":"c0000000-0000-4000-8000-000000000001","user_id":"b0000000-0000-4000-8000-000000000002"}')"
[[ "$code" != "201" && "$code" != "200" ]] || fail "P-09 direct membership insert should fail"

code="$(req POST /activity_logs "$token_a" '{"entity_type":"community","entity_id":"c0000000-0000-4000-8000-000000000001","action":"insert","actor_user_id":"b0000000-0000-4000-8000-000000000001"}')"
[[ "$code" != "201" && "$code" != "200" ]] || fail "P-10 activity_logs insert should fail"

code="$(req POST /rpc/create_community "" '{"name":"anon"}')"
[[ "$code" != "200" && "$code" != "201" ]] || fail "P-05 anon create should fail"

code="$(req POST /rpc/join_community "" '{"code":"ABCDEFGHJK"}')"
[[ "$code" != "200" && "$code" != "201" ]] || fail "P-05 anon join should fail"

code="$(req POST /rpc/leave_community "" '{"community_id":"c0000000-0000-4000-8000-000000000001"}')"
[[ "$code" != "200" && "$code" != "201" && "$code" != "204" ]] || fail "P-05 anon leave should fail"

code="$(req POST /rpc/withdraw_account "" '{}')"
[[ "$code" != "200" && "$code" != "201" && "$code" != "204" ]] || fail "P-05 anon withdraw should fail"

code="$(req POST /rpc/is_community_member "$token_a" '{"community_id":"c0000000-0000-4000-8000-000000000001"}')"
[[ "$code" == "404" || "$code" == "400" || "$code" == "405" ]] || fail "F-helper-04 expected hidden RPC got $code"

code="$(req POST /rpc/get_own_profile "" '{}')"
[[ "$code" != "200" ]] || fail "P-05 anon get_own_profile should fail"

code="$(req POST /rpc/decide_display_name "" '{"display_name":"anon"}')"
[[ "$code" != "200" && "$code" != "201" && "$code" != "204" ]] || fail "P-05 anon decide_display_name should fail"

code="$(req POST /rpc/issue_invite_code "" '{"community_id":"c0000000-0000-4000-8000-000000000001"}')"
[[ "$code" != "200" && "$code" != "201" && "$code" != "204" ]] || fail "P-05 anon issue_invite_code should fail"

code="$(req POST /rpc/get_own_profile "$token_a" '{}')"
[[ "$code" == "200" ]] || fail "P-14 expected 200 got $code"
[[ "$(cat /tmp/omh-pgrst-body)" == '[{"id":"b0000000-0000-4000-8000-000000000001","display_name":"A","comment":null,"avatar_url":null,"display_name_decided_at":null}]' ]] \
  || fail "P-14 A の 1 行だけのはずでした"

code="$(req POST /rpc/decide_display_name "$token_w" '{"display_name":"決めた名前"}')"
[[ "$code" == "204" ]] || fail "P-34 expected 204 got $code"
code="$(req GET "/profiles?select=display_name" "$token_w")"
[[ "$code" == "200" && "$(cat /tmp/omh-pgrst-body)" == '[{"display_name":"決めた名前"}]' ]] || fail "P-34 表示名が違います"

save_match_body="$(node --input-type=module <<'EOF'
const zeros = Object.fromEntries(
  [
    "base_points", "uma_points", "tobi_points", "yakitori_points",
    "other_points_1", "other_points_2", "other_points_3", "other_points_4", "other_points_5",
    "manual_points_1", "manual_points_2", "manual_points_3", "points",
  ].map((key) => [key, 0]),
);
const seats = { east: "01", south: "03", west: "04", north: "05" };
process.stdout.write(
  JSON.stringify({
    tournament_id: "e0000000-0000-4000-8000-000000000001",
    tournament_rule_id: "f0000000-0000-4000-8000-000000000001",
    results: Object.entries(seats).map(([seat, id]) => ({
      ...zeros,
      tournament_participant_id: `11000000-0000-4000-8000-0000000000${id}`,
      seat,
      score: 25000,
      rank: 1,
    })),
  }),
);
EOF
)"

code="$(req POST /rpc/save_match "" "$save_match_body")"
[[ "$code" != "200" && "$code" != "201" ]] || fail "P-05 anon save_match should fail"

code="$(req POST /rpc/save_match "$token_a" "$save_match_body")"
[[ "$code" == "200" ]] || fail "P-11 expected 200 got $code"
grep -qE '[0-9a-f-]{36}' /tmp/omh-pgrst-body || fail "P-11 uuid"
saved_match="$(tr -d '"' </tmp/omh-pgrst-body)"

# 試合と結果の中身。失敗する操作の前後で比べる
matches_now() {
  local code
  code="$(req GET "/matches?select=id,updated_at,match_results(id,score,rank)&order=id&match_results.order=id" "$token_a")"
  [[ "$code" == "200" ]] || fail "試合を読めません（$code）"
  cat /tmp/omh-pgrst-body
}
# $1 の JSON を、JavaScript の式 $2 で直す（b が本体）
edit_body() {
  BODY="$1" node --input-type=module -e "const b = JSON.parse(process.env.BODY); $2; process.stdout.write(JSON.stringify(b));"
}
matches_before="$(matches_now)"

code="$(req POST /rpc/save_match "$token_a" "$(edit_body "$save_match_body" 'b.results.pop()')")"
[[ "$code" == "400" ]] || fail "P-16 結果が 3 件: expected 400 got $code"
code="$(req POST /rpc/save_match "$token_a" \
  "$(edit_body "$save_match_body" "b.match_id = '$saved_match'; b.results[0].rank = 2")")"
[[ "$code" == "400" ]] || fail "P-16 順位: expected 400 got $code"
code="$(req POST /matches "$token_a" \
  '{"tournament_id":"e0000000-0000-4000-8000-000000000001","tournament_rule_id":"f0000000-0000-4000-8000-000000000001"}')"
[[ "$code" == "400" ]] || fail "P-17 expected 400 got $code"
[[ "$(matches_now)" == "$matches_before" ]] || fail "P-16 / P-17 試合が変わっています"

for name in "" "$(printf 'あ%.0s' {1..51})"; do
  code="$(req PATCH "/communities?id=eq.c0000000-0000-4000-8000-000000000001" "$token_a" "{\"name\":\"$name\"}")"
  [[ "$code" == "400" ]] && grep -q '"code":"23514"' /tmp/omh-pgrst-body || fail "P-29 expected 400 got $code"
done

guest_body='{"tournament_id":"e0000000-0000-4000-8000-000000000001","guest_display_name":"P-30"}'
db -c "INSERT INTO public.tournament_participants (tournament_id, guest_display_name)
  SELECT 'e0000000-0000-4000-8000-000000000001', 'P-30 ' || i FROM generate_series(1, 195) AS i" >/dev/null
code="$(req POST /tournament_participants "$token_a" "$guest_body")"
[[ "$code" == "400" ]] || fail "P-30 expected 400 got $code"
grep -q '"code":"OM001"' /tmp/omh-pgrst-body || fail "P-30 code が OM001 ではありません"
grep -q '"message":"参加者は、ゲストと合わせて200人までです。"' /tmp/omh-pgrst-body || fail "P-30 文が違います"
db -c "DELETE FROM public.tournament_participants WHERE guest_display_name LIKE 'P-30 %'" >/dev/null

save_point_adjustments_body='{"tournament_id":"e0000000-0000-4000-8000-000000000001","adjustment_points_1_title":"席順","adjustments":[{"tournament_participant_id":"11000000-0000-4000-8000-000000000001","adjustment_points_1":1.5,"adjustment_points_2":0,"adjustment_points_3":0,"adjustment_points_4":0,"adjustment_points_5":0}]}'
delete_tournament_body='{"tournament_id":"e0000000-0000-4000-8000-000000000001"}'

code="$(req POST /rpc/save_point_adjustments "" "$save_point_adjustments_body")"
[[ "$code" != "200" && "$code" != "201" && "$code" != "204" ]] || fail "P-05 anon save_point_adjustments should fail"

code="$(req POST /rpc/save_point_adjustments "$token_a" "$save_point_adjustments_body")"
[[ "$code" == "204" || "$code" == "200" ]] || fail "P-12 expected 200/204 got $code"

code="$(req POST /rpc/delete_tournament "" "$delete_tournament_body")"
[[ "$code" != "200" && "$code" != "201" && "$code" != "204" ]] || fail "P-05 anon delete_tournament should fail"

code="$(req POST /rpc/delete_tournament "$token_a" "$delete_tournament_body")"
[[ "$code" == "204" || "$code" == "200" ]] || fail "P-13 expected 200/204 got $code"

code="$(req POST /rpc/create_community "$token_a" '{"name":"APIグループ"}')"
[[ "$code" == "200" ]] || fail "P-01 expected 200 got $code"
grep -qE '[0-9a-f-]{36}' /tmp/omh-pgrst-body || fail "P-01 uuid"

code="$(req POST /rpc/join_community "$token_b" '{"code":"ABCDEFGHJK"}')"
[[ "$code" == "200" ]] || fail "P-02 expected 200 got $code"

code="$(req POST /rpc/issue_invite_code "$token_a" '{"community_id":"c0000000-0000-4000-8000-000000000001"}')"
[[ "$code" == "204" || "$code" == "200" ]] || fail "P-15 expected 200/204 got $code"
code="$(req GET "/community_invite_codes?select=code" "$token_a")"
[[ "$code" == "200" ]] || fail "P-15 expected 200 got $code"
grep -qE '^\[\{"code":"[0-9A-HJKMNP-TV-Z]{10}"\}\]$' /tmp/omh-pgrst-body || fail "P-15 コードが 1 つのはずでした"
! grep -q ABCDEFGHJK /tmp/omh-pgrst-body || fail "P-15 前のコードが残っています"

code="$(req POST /rpc/leave_community "$token_a" '{"community_id":"c0000000-0000-4000-8000-000000000001"}')"
[[ "$code" == "204" || "$code" == "200" ]] || fail "P-03 expected 200/204 got $code"

code="$(req POST /rpc/withdraw_account "$token_w" '{}')"
[[ "$code" == "204" || "$code" == "200" ]] || fail "P-04 expected 200/204 got $code"

# ---- 要求を受け付けるトークン ----

# B の表示名を変える要求。断られたら変わらない
rename_b() {
  req PATCH "/profiles?id=eq.b0000000-0000-4000-8000-000000000002" "$1" '{"display_name":"変えた名前"}'
}

accepted() {
  local label="$1" token="$2" code
  code="$(req GET "/communities?select=id" "$token")"
  [[ "$code" == "200" ]] || fail "$label GET: expected 200 got $code"
  code="$(req POST /rpc/get_own_profile "$token" '{}')"
  [[ "$code" == "200" ]] || fail "$label RPC: expected 200 got $code"
  code="$(req PATCH "/communities?id=is.null" "$token" '{"comment":null}')"
  [[ "$code" == "204" ]] || fail "$label PATCH: expected 204 got $code"
}

is_session_invalid() {
  local label="$1" code="$2"
  [[ "$code" == "401" ]] || fail "$label: expected 401 got $code"
  grep -q '"code":"session_invalid"' /tmp/omh-pgrst-body || fail "$label: session_invalid のはずでした"
}

rejected() {
  local label="$1" token="$2"
  is_session_invalid "$label GET" "$(req GET "/communities?select=id" "$token")"
  is_session_invalid "$label RPC" "$(req POST /rpc/get_own_profile "$token" '{}')"
  is_session_invalid "$label PATCH" "$(rename_b "$token")"
  [[ "$(db -c "SELECT display_name FROM public.profiles WHERE id = 'b0000000-0000-4000-8000-000000000002'")" == "B" ]] \
    || fail "$label: 断った要求で表示名が変わっています"
}

b_with() {
  jwt_for "$auth_b" "$session_b" "$1"
}

accepted "P-18 続いているセッション" "$token_b"
accepted "P-18 aud が配列" "$(b_with 'c.aud = ["other", "authenticated"]')"

rejected "P-19 セッションが無い" "$(jwt_for "$auth_b" "5e000000-0000-4000-8000-0000000000ff")"
rejected "P-19 session_id が無い" "$(b_with 'delete c.session_id')"
rejected "P-19 session_id が null" "$(b_with 'c.session_id = null')"
rejected "P-19 session_id が UUID でない" "$(b_with 'c.session_id = "x"')"
rejected "P-19 ほかの人のセッション" "$(jwt_for "$auth_b" "$session_a")"

rejected "P-20 aud が違う" "$(b_with 'c.aud = "other"')"
rejected "P-20 aud が無い" "$(b_with 'delete c.aud')"
rejected "P-20 aud が null" "$(b_with 'c.aud = null')"
rejected "P-20 aud が空の配列" "$(b_with 'c.aud = []')"

db -c "UPDATE auth.sessions SET not_after = now() + interval '1 hour' WHERE id = '$session_b'"
accepted "P-21 セッションの期限の前" "$token_b"
db -c "UPDATE auth.sessions SET not_after = now() - interval '1 second' WHERE id = '$session_b'"
rejected "P-21 セッションの期限の後" "$token_b"
db -c "UPDATE auth.sessions SET not_after = NULL WHERE id = '$session_b'"
db -c "UPDATE auth.users SET banned_until = now() + interval '1 hour' WHERE id = '$auth_b'"
rejected "P-21 停止中" "$token_b"
db -c "UPDATE auth.users SET banned_until = now() - interval '1 second' WHERE id = '$auth_b'"
accepted "P-21 停止が明けた後" "$token_b"

# PostgREST は時計のずれを 30 秒まで許す
expired="$(b_with 'c.iat -= 7200; c.exp = c.iat + 3600')"
for path in "GET /communities?select=id" "POST /rpc/get_own_profile"; do
  code="$(req "${path%% *}" "${path#* }" "$expired")"
  [[ "$code" == "401" ]] || fail "P-22 $path: expected 401 got $code"
  grep -q '"code":"PGRST303"' /tmp/omh-pgrst-body || fail "P-22 $path: PGRST303 のはずでした"
done

# anon と service_role は入口を通り、表と関数の権限が無くて失敗する
for token in "" "$ANON_KEY"; do
  for path in "GET /communities?select=id" "POST /rpc/get_own_profile"; do
    code="$(req "${path%% *}" "${path#* }" "$token")"
    [[ "$code" == "401" ]] || fail "P-23 anon $path: expected 401 got $code"
    grep -q '"code":"42501"' /tmp/omh-pgrst-body || fail "P-23 anon $path: 42501 のはずでした"
  done
done
for path in "GET /communities?select=id" "GET /activity_logs?select=id" "PATCH /communities?id=is.null" "POST /rpc/get_own_profile"; do
  body=""
  [[ "$path" != PATCH* ]] || body='{"comment":null}'
  code="$(req "${path%% *}" "${path#* }" "$SERVICE_ROLE_KEY" "$body")"
  [[ "$code" == "403" ]] || fail "P-23 service_role $path: expected 403 got $code"
  grep -q '"code":"42501"' /tmp/omh-pgrst-body || fail "P-23 service_role $path: 42501 のはずでした"
done

# Auth に頼み、応答を返す。$1 は状態コード、$2 はパス、$3 はトークン、$4 は本文、$5 は方法（既定は POST）
auth() {
  local code
  code="$(curl -sS -o /tmp/omh-auth-body -w "%{http_code}" -X "${5:-POST}" "${API_URL}/auth/v1$2" \
    -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer $3" -H "Content-Type: application/json" -d "$4")"
  if [[ "$code" != "$1" ]]; then
    echo "postgrest-smoke: Auth $2: expected $1 got $code" >&2
    cat /tmp/omh-auth-body >&2
    exit 1
  fi
  cat /tmp/omh-auth-body
}
field() {
  node -p "JSON.parse(require('fs').readFileSync(0, 'utf8')).$1"
}
# メールを送らずに、メールのログインと同じ形のセッションを作る。$1 はメールアドレス
login() {
  local hash email="${1:-$login_email}"
  hash="$(auth 200 /admin/generate_link "$SERVICE_ROLE_KEY" "{\"type\":\"magiclink\",\"email\":\"$email\"}" | field hashed_token)"
  auth 200 /verify "$ANON_KEY" "{\"type\":\"email\",\"token_hash\":\"$hash\"}"
}
auth 200 /admin/users "$SERVICE_ROLE_KEY" "{\"email\":\"$login_email\",\"email_confirm\":true}" >/dev/null

phone="$(login)"
phone_first="$(field access_token <<<"$phone")"
phone_token="$(auth 200 "/token?grant_type=refresh_token" "$ANON_KEY" \
  "{\"refresh_token\":\"$(field refresh_token <<<"$phone")\"}" | field access_token)"
pc_token="$(login | field access_token)"
[[ "$phone_first" != "$phone_token" ]] || fail "P-24 トークンが更新されていません"
accepted "P-24 ログイン" "$pc_token"
accepted "P-24 更新して受け取ったもの" "$phone_token"
accepted "P-24 更新の前のもの" "$phone_first"

auth 204 "/logout?scope=local" "$phone_token" '{}'
rejected "P-25 この端末" "$phone_token"
rejected "P-25 この端末の、更新の前のもの" "$phone_first"
accepted "P-25 別の端末" "$pc_token"

phone_token="$(login | field access_token)"
accepted "P-26 ログインし直し" "$phone_token"
auth 204 "/logout?scope=global" "$phone_token" '{}'
rejected "P-26 ログアウトした端末" "$phone_token"
rejected "P-26 別の端末" "$pc_token"

rejected "P-27 退会の後" "$token_w"

code="$(req POST /rpc/check_api_request "$token_b" '{}')"
[[ "$code" == "404" ]] || fail "P-28 expected 404 got $code"

# ---- 登録のときに届く情報の大きさ ----

# 本文が大きいので、ファイルで渡す。$1 は期待する状態コード、$2 は方法、$3 はパス、$4 はトークン、$5 は data の x のバイト数
auth_big() {
  local code
  METHOD="$2" EMAIL="$big_email" SIZE="$5" node --input-type=module >/tmp/omh-auth-big <<'JS'
const { METHOD, EMAIL, SIZE } = process.env;
const body = { data: { x: "a".repeat(Number(SIZE)) } };
if (METHOD === "POST") Object.assign(body, { email: EMAIL, password: "big-pass-1" });
process.stdout.write(JSON.stringify(body));
JS
  code="$(curl -sS -o /tmp/omh-pgrst-body -w "%{http_code}" -X "$2" "${API_URL}/auth/v1$3" \
    -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer $4" -H "Content-Type: application/json" \
    --data-binary @/tmp/omh-auth-big)"
  [[ "$code" == "$1" ]] || fail "$3 $5 バイト: expected $1 got $code"
}
big_email="smoke-big@example.com"
profiles_before="$(db -c "SELECT count(*) FROM public.profiles")"
for path in /signup /otp; do
  for size in 10000 900000; do
    auth_big 413 POST "$path" "$ANON_KEY" "$size"
    [[ "$(db -c "SELECT (SELECT count(*) FROM auth.users WHERE email = '$big_email')
      + (SELECT count(*) FROM auth.identities WHERE email = '$big_email')
      + (SELECT count(*) FROM public.profiles)")" == "$profiles_before" ]] \
      || fail "P-31 $path: 行が残っています"
  done
done

signup_email="smoke-signup@example.com"
auth 200 /signup "$ANON_KEY" \
  "{\"email\":\"$signup_email\",\"password\":\"first-pass-1\",\"data\":{\"display_name\":\"通しの人\"}}" >/dev/null
signup_profile() {
  db -c "SELECT p.display_name || ' ' || (u.raw_user_meta_data->>'display_name') || ' ' || (u.raw_user_meta_data ? 'x')
    FROM auth.users u JOIN public.profiles p ON p.auth_user_id = u.id WHERE u.email = '$signup_email'"
}
[[ "$(signup_profile)" == "名前未設定 通しの人 false" ]] || fail "P-32 表示名が違います: $(signup_profile)"
signup_token="$(login "$signup_email" | field access_token)"
auth 200 /user "$signup_token" '{"password":"second-pass-2","data":{"display_name":"変えた人"}}' PUT >/dev/null
signup_token="$(login "$signup_email" | field access_token)"
[[ "$(signup_profile)" == "名前未設定 変えた人 false" ]] || fail "P-32 変更が入っていません: $(signup_profile)"
accepted "P-32 ログイン" "$signup_token"
for size in 20000 900000; do
  auth_big 413 PUT /user "$signup_token" "$size"
  [[ "$(signup_profile)" == "名前未設定 変えた人 false" ]] || fail "P-33 変わっています: $(signup_profile)"
done
rm -f /tmp/omh-auth-big

# ---- パスワード ----

# $1 のメールアドレスの人が、$2 のパスワードを持たず、それではログインできない
without_password() {
  [[ "$(db -c "SELECT encrypted_password IS NULL FROM auth.users WHERE email = '$1'")" == "t" ]] \
    || fail "P-35 $1: パスワードがあります"
  auth 400 "/token?grant_type=password" "$ANON_KEY" "{\"email\":\"$1\",\"password\":\"$2\"}" \
    | grep -q '"error_code":"invalid_credentials"' || fail "P-35 $1: invalid_credentials のはずでした"
}
without_password "$signup_email" second-pass-2
auth 200 /user "$signup_token" '{"password":"third-pass-3"}' PUT >/dev/null
without_password "$signup_email" third-pass-3
admin_email="smoke-admin@example.com"
auth 200 /admin/users "$SERVICE_ROLE_KEY" \
  "{\"email\":\"$admin_email\",\"password\":\"first-pass-1\",\"email_confirm\":true}" >/dev/null
without_password "$admin_email" first-pass-1

# ---- メールアドレス ----

changed_email="smoke-changed@example.com"
same_email() {
  [[ "$(db -c "SELECT count(*) FILTER (WHERE email = '$signup_email') || ' ' || count(*) FILTER (WHERE email = '$changed_email')
    FROM (SELECT email FROM auth.users UNION ALL SELECT email FROM auth.identities) AS e")" == "2 0" ]] \
    || fail "P-36 メールアドレスが変わっています"
}
auth 200 /user "$signup_token" "{\"email\":\"$changed_email\"}" PUT >/dev/null
# 今のアドレスと新しいアドレスの、確かめるための値。メールを読まずに作る
for side in current:200 new:403; do
  hash="$(auth 200 /admin/generate_link "$SERVICE_ROLE_KEY" \
    "{\"type\":\"email_change_${side%:*}\",\"email\":\"$signup_email\",\"new_email\":\"$changed_email\"}" | field hashed_token)"
  auth "${side#*:}" /verify "$ANON_KEY" "{\"type\":\"email_change\",\"token_hash\":\"$hash\"}" >/dev/null
  same_email
done
signup_id="$(db -c "SELECT id FROM auth.users WHERE email = '$signup_email'")"
auth 403 "/admin/users/$signup_id" "$SERVICE_ROLE_KEY" "{\"email\":\"$changed_email\"}" PUT >/dev/null
same_email
accepted "P-36 ログイン" "$(login "$signup_email" | field access_token)"

# ---- メール ----

mailpit() {
  curl -sS -f "$@"
}
mailpit -X DELETE -G "${MAILPIT_URL}/api/v1/search" --data-urlencode 'query=to:"@example.com" subject:"俺たちの雀歴"' >/dev/null
# $1 あてに届いた 1 通を読み、消す。件名が $2、本文が supabase/templates/$3 のとおりであることを見て、コードを返す
mail() {
  local list="" id
  for _ in {1..50}; do
    list="$(mailpit -G "${MAILPIT_URL}/api/v1/search" --data-urlencode "query=to:\"$1\"")"
    [[ "$(field messages.length <<<"$list")" == "0" ]] || break
    sleep 0.1
  done
  [[ "$(field messages.length <<<"$list")" == "1" ]] || fail "$1 あてのメールが 1 通ではありません"
  id="$(field 'messages[0].ID' <<<"$list")"
  mailpit "${MAILPIT_URL}/api/v1/message/$id" | SUBJECT="$2" TEMPLATE="$root/supabase/templates/$3" node -e '
    const fs = require("fs");
    const { Subject, HTML } = JSON.parse(fs.readFileSync(0, "utf8"));
    const lines = (text) => text.replaceAll("\r\n", "\n").trim();
    const [before, after, ...rest] = lines(fs.readFileSync(process.env.TEMPLATE, "utf8")).split("{{ .Token }}");
    const html = lines(HTML);
    const code = after === undefined ? "" : html.slice(before.length, html.length - after.length);
    const ok =
      Subject === process.env.SUBJECT &&
      rest.length === 0 &&
      html === before + code + (after ?? "") &&
      (after === undefined || /^\d{8}$/.test(code)) &&
      !/https?:|href|\{\{/i.test(html);
    if (!ok) {
      console.error(Subject, html);
      process.exit(1);
    }
    process.stdout.write(code);
  ' || fail "$1 あてのメールの文面が違います"
  mailpit -X DELETE -G "${MAILPIT_URL}/api/v1/search" --data-urlencode "query=to:\"$1\"" >/dev/null
}
code_mail() {
  mail "$1" "「俺たちの雀歴」ログイン用のコード" login-code.html
}
not_used_mail() {
  mail "$1" "「俺たちの雀歴」からのお知らせ" not-used.html >/dev/null
}
# $1 は状態コード、$2 はメールアドレス、$3 はコード
verify_code() {
  auth "$1" /verify "$ANON_KEY" "{\"type\":\"email\",\"email\":\"$2\",\"token\":\"$3\"}"
}
refused_code() {
  verify_code 403 "$2" "$3" | grep -q '"error_code":"otp_expired"' || fail "P-38 $1: otp_expired のはずでした"
}
# 送信の間隔（手元は 1 秒）は、前に送った日時から数える
send_code() {
  sleep 1.1
  auth 200 /otp "$ANON_KEY" "{\"email\":\"$1\",\"data\":{\"display_name\":\"届いた名前\"}}" >/dev/null
}

code_email="smoke-code@example.com"
send_code "$code_email"
first_code="$(code_mail "$code_email")"
code_token="$(verify_code 200 "$code_email" "$first_code" | field access_token)"
accepted "P-37 ログイン" "$code_token"
[[ "$(db -c "SELECT p.display_name || ' ' || (p.display_name_decided_at IS NULL)
  FROM public.profiles p JOIN auth.users u ON u.id = p.auth_user_id WHERE u.email = '$code_email'")" == "名前未設定 true" ]] \
  || fail "P-37 表示名が違います"

refused_code "使ったコード" "$code_email" "$first_code"
send_code "$code_email"
old_code="$(code_mail "$code_email")"
send_code "$code_email"
new_code="$(code_mail "$code_email")"
refused_code "送り直す前のコード" "$code_email" "$old_code"
refused_code "違うコード" "$code_email" "$(printf '%08d' $(((10#$new_code + 1) % 100000000)))"
db -c "UPDATE auth.users SET recovery_sent_at = recovery_sent_at - interval '10 minutes' WHERE email = '$code_email'"
refused_code "10 分を過ぎたコード" "$code_email" "$new_code"
db -c "UPDATE auth.users SET recovery_sent_at = recovery_sent_at + interval '9 minutes' WHERE email = '$code_email'"
code_token="$(verify_code 200 "$code_email" "$new_code" | field access_token)"
accepted "P-38 ログイン" "$code_token"

sleep 1.1
auth 200 /recover "$ANON_KEY" "{\"email\":\"$code_email\"}" >/dev/null
not_used_mail "$code_email"
auth 200 /reauthenticate "$code_token" "" GET >/dev/null
not_used_mail "$code_email"
auth 200 /user "$code_token" '{"email":"smoke-code-new@example.com"}' PUT >/dev/null
not_used_mail "$code_email"
not_used_mail "smoke-code-new@example.com"
auth 200 /invite "$SERVICE_ROLE_KEY" '{"email":"smoke-invite@example.com"}' >/dev/null
not_used_mail "smoke-invite@example.com"

echo "postgrest-smoke: P-01..P-39 / F-helper-04 OK"

db >/dev/null <<'SQL'
DELETE FROM public.profiles p USING auth.users u WHERE u.id = p.auth_user_id AND u.email LIKE 'smoke-%@example.com';
DELETE FROM auth.users WHERE email LIKE 'smoke-%@example.com';
SELECT omh_test.cleanup_standard();
-- 以前の通しでメンバーだけ消えた空グループが残ることがある
DELETE FROM public.communities WHERE name = 'APIグループ';
DROP SCHEMA IF EXISTS omh_test CASCADE;
SQL
