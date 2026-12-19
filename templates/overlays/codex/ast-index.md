### Codex initialization

Use an existing project index read-only in Plan mode. If the project has
neither `.gor-mobile/ast-index.ready` nor `.claude/rules/ast-index.md`,
initialize it once from the project root when writes are allowed:

```sh
ast-index rebuild && touch .gor-mobile/ast-index.ready
```

If initialization fails, use file reads and text search and disclose the
limitation. The marker enables incremental updates and the search guard.
