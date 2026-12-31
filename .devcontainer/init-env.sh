#!/bin/bash
# ホストで実行する。compose が必要とする .devcontainer/.env を作る。
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
# ホストに Node は無いので sed で読む。受け付ける書き方は「<メジャー>.x」だけ
node_version="$(sed -n '/"engines"/,/}/s/^.*"node": *"\([0-9][0-9]*\)\.x".*$/\1/p' "$root/web/package.json")"
if [[ ! "$node_version" =~ ^[0-9]+$ ]]; then
  echo 'init-env: web/package.json の engines.node から版を読めません。"<メジャー>.x" の形で書いてください' >&2
  exit 1
fi
printf 'LOCAL_WORKSPACE_FOLDER=%s\nDOCKER_GID=%s\nNODE_VERSION=%s\n' "$root" "$(stat -c %g /var/run/docker.sock)" "$node_version" > "$root/.devcontainer/.env"
# supabase start が bind mount する。無いと Docker が root 所有で作る。
mkdir -p "$root/supabase/snippets"
