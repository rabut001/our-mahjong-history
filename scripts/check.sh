#!/bin/bash
# 変更の検証。CI（.github/workflows/ci.yml）と同じ内容を手元で実行する。片方を変えたらもう片方も直す。
#   bash scripts/check.sh web   lint / 型 / 体裁 / Vitest / 据え置きの点検のテスト
#   bash scripts/check.sh db    DB の静的検査 / pgTAP / PostgREST / 同時の操作。先に supabase start
#   bash scripts/check.sh e2e   Playwright。先に supabase start。ローカル DB にテスト用の行が残る
#   bash scripts/check.sh all   上の 3 つ
set -euo pipefail

target="${1:-}"
case "$target" in
  web | db | e2e | all) ;;
  *)
    sed -n '3,6s/^# *//p' "$0" >&2
    exit 2
    ;;
esac

root="$(cd "$(dirname "$0")/.." && pwd)"
if [[ ! -x /usr/local/libexec/omh-supabase.sh ]]; then
  exec bash "$root/scripts/in-container.sh" "bash scripts/check.sh $target"
fi

# shellcheck source=../supabase/ci/supabase-cli.sh
source "$root/supabase/ci/supabase-cli.sh"
cd "$root"

step() { printf '\n== %s\n' "$*"; }

require_supabase() {
  if ! supabase_cli status >/dev/null 2>&1; then
    echo "check: ローカル Supabase が動いていません。先に supabase start してください" >&2
    exit 1
  fi
}

require_node_modules() {
  # npm は入れ終わると .package-lock.json を書く。無いか lockfile より古ければ入れ直す
  if [[ web/package-lock.json -nt web/node_modules/.package-lock.json ]]; then
    step "npm ci"
    (cd web && npm ci)
  fi
}

check_web() {
  require_node_modules
  local script
  for script in lint typecheck format:check test; do
    step "web: $script"
    (cd web && npm run --silent "$script")
  done
  step "据え置きの点検のテスト"
  node --test scripts/held-updates/held-updates.test.mjs
}

check_db() {
  require_node_modules
  require_supabase
  step "db: lint"
  supabase_cli db lint --schema public --fail-on warning
  step "db: security advisors"
  bash supabase/ci/run-security-advisors.sh
  step "db: 権限"
  bash supabase/ci/check-grants.sh
  step "db: DEFINER 関数の auth.uid"
  bash supabase/ci/check-definer-auth-uid.sh
  step "db: pgTAP"
  supabase_cli test db
  step "db: PostgREST"
  bash supabase/ci/postgrest-smoke.sh
  step "db: 同時の操作"
  bash supabase/ci/membership-concurrency.sh
}

check_e2e() {
  require_node_modules
  require_supabase
  step "e2e: Playwright"
  (cd web && npx playwright install chromium && npm run --silent test:e2e)
}

if [[ "$target" == all ]]; then
  check_web
  check_db
  check_e2e
else
  "check_$target"
fi

step "$target: OK"
