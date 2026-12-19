#!/usr/bin/env bash
# Exercise the packaged CLI against a disposable Codex profile and two repos.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export HOME="$tmp" CODEX_HOME="$tmp/custom-codex" GOR_MOBILE_HOME="$tmp/.gor-mobile"
export XDG_CONFIG_HOME="$tmp/.config" GOR_MOBILE_ROOT="$root"
unset CLAUDE_CONFIG_DIR GOR_MOBILE_CROSS_REVIEW GORM_DIAGNOSTIC GORM_CODEX GORM_SKILLS_DIR
mkdir -p "$tmp/bin" "$tmp/plain" "$tmp/app/.codex" "$CODEX_HOME/skills/gor-mobile-ast-index" "$GOR_MOBILE_HOME/rules"
for cmd in node jq; do ln -s "$(command -v "$cmd")" "$tmp/bin/$cmd"; done
export PATH="$tmp/bin:/usr/bin:/bin"
cli="$root/bin/gor-mobile.mjs"
printf '{}\n' > "$GOR_MOBILE_HOME/rules/manifest.json"
printf 'mine\n<!-- BEGIN gor-mobile managed section -->\nold\n<!-- END gor-mobile managed section -->\n' > "$CODEX_HOME/AGENTS.md"
printf '[plugins."superpowers@openai-curated"]\nenabled = true\n' > "$CODEX_HOME/config.toml"
printf '{"hooks":{"SessionStart":[{"_managed_by":"gor-mobile","hooks":[]},{"hooks":[{"type":"command","command":"echo mine"}]}]}}' > "$CODEX_HOME/hooks.json"
cd "$tmp/plain"
node "$cli" repair --skip-android-update >/dev/null
test ! -e .codex
test ! -e .agents
test ! -e "$CODEX_HOME/skills/gor-mobile-ast-index"
test "$(cat "$CODEX_HOME/AGENTS.md")" = mine
jq -e '.hooks.SessionStart | length == 1 and .[0].hooks[0].command == "echo mine"' "$CODEX_HOME/hooks.json" >/dev/null
cd "$tmp/app"
touch settings.gradle.kts
printf '[plugins."mine@local"]\nenabled = true\n[plugins."superpowers@openai-curated"]\nenabled = true # custom\n' > .codex/config.toml
cp .codex/config.toml "$tmp/original"
node "$cli" init --yes --dry-run >/dev/null
cmp "$tmp/original" .codex/config.toml
node "$cli" init --yes >/dev/null
node "$root/test/assert-routing.mjs"
cp .codex/config.toml "$tmp/installed"
node "$cli" init --yes >/dev/null
jq '.hooks.SessionStart[0].matcher = "startup" |
    .hooks.UserPromptSubmit[0].hooks[0].command = "touch should-not-run"' .codex/hooks.json > "$tmp/drift"
cp "$tmp/drift" .codex/hooks.json
printf '%s\n' '---' 'name: gor-mobile-writing-plans' '---' > .agents/skills/gor-mobile-writing-plans/SKILL.md
node "$cli" doctor --verbose >"$tmp/diagnosis" 2>&1
grep -q 'SessionStart hook differs' "$tmp/diagnosis"
grep -q 'UserPromptSubmit hook differs' "$tmp/diagnosis"
grep -q 'gor-mobile-writing-plans/SKILL.md needs matching name and description' "$tmp/diagnosis"
test ! -e should-not-run
node "$cli" repair --skip-android-update >/dev/null
cmp "$tmp/installed" .codex/config.toml
node "$root/test/assert-routing.mjs"
bash "$root/test/cross-review.sh"
bash "$root/test/codex-hooks.sh"
test -f .agents/skills/gor-mobile-using-superpowers/SKILL.md
test -f .codex/agents/gor-mobile-code-reviewer.toml
grep -Fq '[plugins."superpowers@openai-curated"]' .codex/config.toml
grep -Fq 'enabled = false # gor-mobile: was true # custom' .codex/config.toml
grep -Fq 'enabled = true' "$CODEX_HOME/config.toml"
jq -e '.hooks | length == 3 and all(.[]; length == 1)' .codex/hooks.json >/dev/null
for event in SessionStart UserPromptSubmit; do
  peer_hook=$(jq -r --arg event "$event" '.hooks[$event][0].hooks[0].command' .codex/hooks.json)
  printf '{}' | GOR_MOBILE_CROSS_REVIEW=1 bash -c "$peer_hook" | jq -e '. == {}' >/dev/null
done
hook=$(jq -r '.hooks.SessionStart[0].hooks[0].command' .codex/hooks.json)
printf '{}' | bash -c "$hook" | jq -e '.hookSpecificOutput.additionalContext | contains("NEVER invoke codex-companion")' >/dev/null
(cd "$tmp/plain"; printf '{}' | bash -c "$hook" | jq -e '. == {}' >/dev/null)
node "$cli" uninstall --project --yes >/dev/null
cmp "$tmp/original" .codex/config.toml
test ! -e .gor-mobile/ast-index.ready
test -e .gor-mobile/state/other/progress.md
test ! -e .codex/hooks.json
test ! -e .agents/skills/gor-mobile-using-superpowers
test ! -e .codex/agents/gor-mobile-code-reviewer.toml
echo 'Codex project isolation, migration and uninstall passed'
