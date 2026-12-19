### Codex host

Codex owns the primary review. Use `spawn_agent` with a fresh context and
the project reviewer role when available. Never invoke codex-companion
from Codex. The independent reviewer is Claude Code. If `claude` is on PATH,
run from the project root with the selected patch on stdin:

```sh
node .agents/skills/gor-mobile-requesting-code-review/scripts/cross-review.mjs codex < "$PATCH_FILE"
```

The helper calls Claude in print mode with tools and project customization
disabled. If unavailable, report the Codex review alone.
