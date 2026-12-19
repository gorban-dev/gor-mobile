### Claude Code host

Claude owns the primary review. Use Agent with the project reviewer role.
Codex provides one independent pass. Choose one route before starting it.

- When the official Codex plugin is installed and its scope matches the
  entire requested change, use the companion. Use the CLI helper if the
  companion script is missing. Resolve its path with
  `CODEX_COMPANION="$(ls -t "$HOME"/.claude/plugins/cache/openai-codex/codex/*/scripts/codex-companion.mjs 2>/dev/null | head -1)"`.
  For uncommitted changes only, run
  `GOR_MOBILE_CROSS_REVIEW=1 node "$CODEX_COMPANION" review "--wait"`.
  For a clean branch with commits ahead, use `"--base <BASE_REF> --wait"`.
  For large, sensitive or explicitly deep reviews use `adversarial-review`
  and append a brief risk focus after `--wait`.
- For mixed committed and uncommitted changes, a restricted scope or no
  companion, use the Codex CLI when available. From the project root run:

```sh
node .claude/skills/gor-mobile-requesting-code-review/scripts/cross-review.mjs claude < "$PATCH_FILE"
```

The helper runs Codex in a read-only sandbox. If unavailable, report the
Claude review alone. Never launch both routes for the same review.
