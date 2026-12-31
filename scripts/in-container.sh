#!/bin/bash
# コマンドを開発コンテナの中で実行する。コンテナが止まっていれば起動する。
# コンテナの中から呼んだときは、そのまま実行する。
#   bash scripts/in-container.sh 'cd web && npm run lint'
#   bash scripts/in-container.sh 'supabase status'
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "使い方: bash scripts/in-container.sh '<コマンド>'（全体を 1 つの引数で渡す）" >&2
  exit 2
fi

root="$(cd "$(dirname "$0")/.." && pwd)"

# supabase は BASH_ENV の alias でラッパーを通る（.devcontainer/supabase-alias.sh）
if [[ -x /usr/local/libexec/omh-supabase.sh ]]; then
  cd "$root"
  exec bash -c "$1"
fi

env_file="$root/.devcontainer/.env"
for key in LOCAL_WORKSPACE_FOLDER DOCKER_GID NODE_VERSION; do
  if ! grep -qs "^$key=." "$env_file"; then
    bash "$root/.devcontainer/init-env.sh"
    break
  fi
done

compose=(docker compose -f "$root/.devcontainer/docker-compose.yml")
# --no-recreate: Dev Container が作ったコンテナを作り直さない
"${compose[@]}" up -d --no-recreate app >&2

tty=()
[[ -t 0 && -t 1 ]] || tty=(-T)
exec "${compose[@]}" exec "${tty[@]}" app bash -c "$1"
