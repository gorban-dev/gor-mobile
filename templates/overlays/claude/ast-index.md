### Before searching: ensure the project is initialized

If the current working directory looks like an Android repo
(`build.gradle.kts`, `settings.gradle.kts`, or `build.gradle` is
present) and `.claude/rules/ast-index.md` does NOT exist in that repo,
invoke the upstream slash command `/ast-index:initialize-android`
BEFORE running any `ast-index` queries. That command writes the
project-local `.claude/` files and runs the initial `ast-index rebuild`.
