#!/bin/bash
# ホストで実行する。compose が必要とする .devcontainer/.env を作る。
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
printf 'LOCAL_WORKSPACE_FOLDER=%s\nDOCKER_GID=%s\n' "$root" "$(stat -c %g /var/run/docker.sock)" > "$root/.devcontainer/.env"
# supabase start が bind mount する。無いと Docker が root 所有で作る。
mkdir -p "$root/supabase/snippets"
