## Codex tools

Read the matching `.agents/skills/gor-mobile-*/SKILL.md` before each step.
Resolve references and scripts relative to its directory. Use the available
plan tool or a checklist. For independent work use `spawn_agent` with a
fresh context (`fork_turns = "none"` when supported). Select the
`gor-mobile-code-reviewer` role if available. Otherwise pass the instructions
from `.codex/agents/gor-mobile-code-reviewer.toml` to an isolated reviewer.
Use `followup_task` to resume an implementer when available. Reserve
`fork_turns = "all"` for user-requested forks. Never fork a reviewer.

## Codex Plan mode

The user can enter `/plan` in an idle CLI chat. Never run slash commands in
a shell or claim to switch modes. While planning, inspect without changing
files, ask about unresolved choices, and use `gor-mobile-writing-plans`.
Keep drafts in chat. Only implement after approval in a writable mode.
