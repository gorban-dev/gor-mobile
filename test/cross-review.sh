#!/usr/bin/env bash
# Run only disposable stand-ins, even if the developer is signed in to both CLIs.
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
node="$(command -v node)"
export PATH="$tmp:/usr/bin:/bin" HOME="$tmp" CODEX_HOME="$tmp/cx" PROBE="$tmp"
unset GOR_MOBILE_CROSS_REVIEW
for client in claude codex; do
  cat > "$tmp/$client" <<'STUB'
#!/bin/sh
echo "${0##*/}" >> "$PROBE/calls"
printf '%s\n' "$@" > "$PROBE/args"
cat > "$PROBE/prompt"
test "$GOR_MOBILE_CROSS_REVIEW" = 1 || exit 4
case "${FAIL:-}" in
  auth) echo "not authenticated" >&2; exit 1 ;;
  empty) exit 0 ;;
esac
echo "Review of change"
STUB
  chmod +x "$tmp/$client"
done
printf 'diff --git a/Foo.kt b/Foo.kt\n+val changed = 1\n' > "$tmp/patch"
for host in claude codex; do
  if [[ $host = codex ]]; then
    reviewer=claude
    script=.agents/skills/gor-mobile-requesting-code-review/scripts/cross-review.mjs
  else
    reviewer=codex
    script=.claude/skills/gor-mobile-requesting-code-review/scripts/cross-review.mjs
  fi
  run_review() { "$node" "$script" "$host" < "$tmp/patch"; }
  run_review > "$tmp/report"
  grep -qx 'Review of change' "$tmp/report"
  test "$(tail -1 "$tmp/calls")" = "$reviewer"
  grep -q 'val changed' "$tmp/prompt"
  grep -qi 'never delegate' "$tmp/prompt"
  if grep -Eq '^(-m|--model|--effort)$' "$tmp/args"; then exit 1; fi
  if [[ $reviewer = claude ]]; then
    grep -qx -- '--safe-mode' "$tmp/args"
    grep -qx -- '--tools' "$tmp/args"
    grep -qx '' "$tmp/args"
  else
    grep -qx 'read-only' "$tmp/args"
    grep -qx -- '--no-subagents' "$tmp/args"
  fi
  if GOR_MOBILE_CROSS_REVIEW=1 run_review 2>/dev/null; then exit 1; fi
  if "$node" "$script" "$host" </dev/null 2>/dev/null; then exit 1; fi
  if FAIL=auth run_review 2>/dev/null; then exit 1; fi
  if FAIL=empty run_review 2>/dev/null; then exit 1; fi
  if PATH="$tmp/empty" run_review 2>/dev/null; then exit 1; fi
done
test "$(wc -l < "$tmp/calls")" -eq 6
echo 'Cross-review routing and failure handling passed'
