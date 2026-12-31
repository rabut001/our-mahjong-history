#!/bin/bash
# alias からここへ来る。CLI の本体は web/ の npm ci で入ったもの。
# Docker-from-Docker: bind 元をホスト実パスにするため --workdir を付ける。
set -euo pipefail

cli=/workspace/web/node_modules/.bin/supabase
if [[ ! -x "$cli" ]]; then
  echo "supabase: CLI が入っていません。bash scripts/in-container.sh 'cd web && npm ci' を実行してください" >&2
  exit 127
fi

host_ws="${LOCAL_WORKSPACE_FOLDER:-}"
if [[ -z "$host_ws" ]]; then
  host_ws="$(awk '$5=="/workspace"{print $4; exit}' /proc/self/mountinfo 2>/dev/null || true)"
fi

if [[ -n "$host_ws" && -d "$host_ws/supabase" ]]; then
  exec "$cli" --workdir "$host_ws" "$@"
fi
exec "$cli" "$@"
