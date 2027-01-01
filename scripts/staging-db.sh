#!/bin/bash
# 検証用の DB（Supabase の our-mahjong-history-staging）だけを操作する。流れは docs/development.md。
#   bash scripts/staging-db.sh status            反映済みの migration と権限を見る（読み取りだけ）
#   bash scripts/staging-db.sh rebuild [<ref>]   中身を消し、<ref>（既定は origin/main）の migration とテストデータを入れる
#   bash scripts/staging-db.sh push              手元の migration のうち、未反映のものを反映する
set -euo pipefail

staging_ref=jnpboozrkhzhyxbhrbfi
staging_name=our-mahjong-history-staging
production_ref=hmkyrdkqqjmomggekxbj

command="${1:-}"
source_ref="${2:-origin/main}"
case "$command:$#" in
  status:1 | push:1 | rebuild:1 | rebuild:2) ;;
  *)
    sed -n '3,5s/^# *//p' "$0" >&2
    exit 2
    ;;
esac

root="$(cd "$(dirname "$0")/.." && pwd)"
if [[ ! -x /usr/local/libexec/omh-supabase.sh ]]; then
  exec bash "$root/scripts/in-container.sh" "bash scripts/staging-db.sh $(printf '%q ' "$@")"
fi
cd "$root"

die() {
  echo "staging-db: $*" >&2
  exit 1
}

# リンク（本番）を持たない一時フォルダで動かす。接続先の指定が抜けても、本番にはつながらない
work="$(mktemp -d)"
trap 'rm -r "$work"' EXIT
staging() {
  "$root/web/node_modules/.bin/supabase" --workdir "$work" "$@" "--remote=$staging_ref"
}

# 本番を相手にしないための確認。ref の書き間違いは名前で、作り直しなどの取り違えは ref で見つける
linked_ref="$(cat supabase/.temp/project-ref 2>/dev/null || true)"
[[ "$staging_ref" != "$production_ref" ]] || die "接続先が本番になっています。中止します"
[[ "$staging_ref" != "$linked_ref" ]] || die "接続先が、リンクしているプロジェクトと同じです。中止します"
projects="$("$root/web/node_modules/.bin/supabase" --workdir "$work" --agent no projects list --output json)"
actual_name="$(REF="$staging_ref" node -e '
  const all = JSON.parse(require("fs").readFileSync(0, "utf8"));
  const list = Array.isArray(all) ? all : all.projects;
  const hit = list.find((p) => (p.ref ?? p.id) === process.env.REF);
  console.log(hit?.name ?? "");
' <<<"$projects")"
[[ "$actual_name" == "$staging_name" ]] ||
  die "接続先 $staging_ref の名前が $staging_name ではありません（${actual_name:-見つからない}）。中止します"
echo "staging-db: 接続先は $actual_name（$staging_ref）"

copy_worktree() {
  mkdir "$work/supabase"
  cp -r supabase/config.toml supabase/migrations supabase/templates "$work/supabase/"
}

case "$command" in
  status)
    copy_worktree
    staging migration list
    ;;

  push)
    copy_worktree
    staging db push --yes
    staging migration list
    ;;

  rebuild)
    git rev-parse --verify --quiet "$source_ref^{tree}" >/dev/null || die "$source_ref が見つかりません"

    # テスト用のアカウントは、自分に届くアドレスの「+」付きの別名にして、メールのコードで入る。
    # 実際のアドレスはリポジトリに置かず、手元のファイルから読む
    address="$(sed -n 's/^STAGING_TEST_EMAIL=//p' "$root/.env.staging.local" 2>/dev/null || true)"
    address="${address,,}"
    [[ "$address" =~ ^[a-z0-9._-]+@[a-z0-9.-]+$ ]] ||
      die ".env.staging.local に、自分のアドレスを STAGING_TEST_EMAIL=<名前>@<ドメイン> の形で 1 行書いてください（「+」は付けない）"

    echo "staging-db: $source_ref（$(git rev-parse --short "$source_ref")）の状態に作り直します"
    git archive "$source_ref" supabase | tar -x -C "$work"
    sed -E "s/(staging-[a-z0-9]+)@example\.com/${address%@*}+\1@${address#*@}/g" \
      "$work/supabase/tests/staging-seed.inc" >"$work/supabase/seed.sql"

    # 入口の関数の設定はロールに付くので、db reset では消えない。残ると、関数の無い <ref> に
    # 作り直したときに、データ API のすべての要求が失敗する。要る <ref> なら、migration が付け直す
    staging db query --yes "$(
      cat <<'SQL'
do $$ begin
  alter role authenticator reset pgrst.db_pre_request;
  notify pgrst, 'reload config';
end $$
SQL
    )"

    staging db reset --yes --sql-paths seed.sql
    echo "staging-db: テスト用のアカウントは、.env.staging.local のアドレスに +staging-1 などを付けたもの"
    ;;
esac

# 権限の一覧も、DB に入れた migration と同じ場所のものを使う
ci="$root/supabase/ci"
[[ "$command" != rebuild ]] || ci="$work/supabase/ci"
bash "$ci/check-grants.sh" "--remote=$staging_ref"
