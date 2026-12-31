#!/usr/bin/env bash
# Security Advisors を JSON で取り、指摘があれば落とす。
# 0028 / 0029（anon / authenticated が DEFINER を呼べる）は check-grants.sh が見るので除く。
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=supabase-cli.sh
source "$root/supabase/ci/supabase-cli.sh"

tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT

set +e
supabase_cli db advisors --local --type security --level warn --fail-on none --output-format json >"$tmp" 2>"$tmp.err"
status=$?
set -e
if [[ "$status" -ne 0 ]]; then
  cat "$tmp.err" >&2
  cat "$tmp" >&2
  exit "$status"
fi
cat "$tmp.err" >&2

node --input-type=module - "$tmp" <<'EOF'
import fs from "node:fs";

const stdoutPath = process.argv[2];
const coveredByCheckGrants = new Set([
  "anon_security_definer_function_executable",
  "authenticated_security_definer_function_executable",
]);
const raw = fs.readFileSync(stdoutPath, "utf8");
const start = raw.lastIndexOf('{"results"');
if (start === -1) {
  console.error("advisors: JSON の results が見つかりません");
  console.error(raw);
  process.exit(2);
}
const payload = JSON.parse(raw.slice(start));
const results = Array.isArray(payload.results) ? payload.results : [];
const kept = results.filter((item) => !coveredByCheckGrants.has(item.name));

if (kept.length === 0) {
  console.log("advisors: security WARN/ERROR なし");
  process.exit(0);
}

console.error("advisors: 次の指摘で失敗します");
for (const item of kept) {
  const where = item.metadata?.name
    ? `${item.metadata.schema ?? "?"}.${item.metadata.name}`
    : item.cacheKey ?? item.name;
  console.error(`- [${item.level}] ${item.name} ${where}`);
  if (item.detail) console.error(`  ${item.detail}`);
}
process.exit(1);
EOF
