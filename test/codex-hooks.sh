#!/usr/bin/env bash
# Called from the installed fixture in codex-project.sh.
set -euo pipefail
hook() {
  local cmd
  cmd=$(jq -r --arg event "$1" '.hooks[$event][0].hooks[0].command' .codex/hooks.json)
  printf '%s' "$2" | bash -c "$cmd"
}
jq -e '.hooks.SessionStart[0].matcher | contains("fork")' .codex/hooks.json >/dev/null
mkdir -p .gor-mobile/state/other .gor-mobile/plans
touch .gor-mobile/state/other/progress.md .gor-mobile/state/.reminded-other .gor-mobile/plans/stale.md
touch -t 202001011200 .gor-mobile/plans/stale.md
plan='{"session_id":"plan-a","permission_mode":"plan","source":"compact"}'
hook SessionStart "$plan" | jq -e '.hookSpecificOutput.additionalContext |
  contains("Plan mode") and (contains("gor-mobile-resume") | not)' >/dev/null
hook UserPromptSubmit "$plan" | jq -e '.hookSpecificOutput.additionalContext | contains("gor-mobile-writing-plans")' >/dev/null
test ! -e .gor-mobile/state/.reminded-plan-a
test -e .gor-mobile/state/.reminded-other
test -e .gor-mobile/plans/stale.md
node "$GOR_MOBILE_ROOT/bin/gor-mobile.mjs" doctor --verbose >"$HOME/after-repair" 2>&1
if grep -q "hook differs" "$HOME/after-repair"; then exit 1; fi
test -e .gor-mobile/plans/stale.md
hook SessionStart '{"session_id":"plan-a","source":"startup"}' | jq -e '.hookSpecificOutput.additionalContext | contains("spawn_agent")' >/dev/null
test -e .gor-mobile/state/.reminded-other
hook UserPromptSubmit '{"session_id":"plan-a"}' | jq -e '.hookSpecificOutput.hookEventName == "UserPromptSubmit"' >/dev/null
hook UserPromptSubmit '{"session_id":"plan-a"}' | jq -e '. == {}' >/dev/null
hook UserPromptSubmit "$plan" | jq -e '.hookSpecificOutput.additionalContext | contains("Plan mode")' >/dev/null
# Codex reports shell commands as Bash. Its own index marker must suffice.
test ! -e .claude/rules/ast-index.md
printf '#!/bin/sh\nexit 0\n' > "$HOME/bin/ast-index"
chmod +x "$HOME/bin/ast-index"
touch .gor-mobile/ast-index.ready
payload=$(jq -nc --arg cwd "$PWD" '{cwd:$cwd,tool_name:"Bash",tool_input:{command:"rg TestName"}}')
status=0
hook PreToolUse "$payload" 2>"$HOME/guard.log" || status=$?
test "$status" = 2
grep -q 'ast-index usages' "$HOME/guard.log"
# A Claude clear after approval must still resume a fresh checkpoint.
claude=$(jq -r '.hooks.SessionStart[0].hooks[0].command' .claude/settings.local.json)
printf '{"source":"clear"}' | bash -c "$claude" | jq -e '.hookSpecificOutput.additionalContext |
  contains("plan→execution boundary") and contains("other/progress.md") and contains("gor-mobile-executing-plans")' >/dev/null
echo 'Codex planning, session isolation and Claude clear handoff passed'
