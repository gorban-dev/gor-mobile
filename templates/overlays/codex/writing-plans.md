### Execution handoff in Codex

The user can start Plan mode from an idle Codex CLI chat with `/plan` or
`/plan <request>`. An assistant message, shell command or checklist cannot
switch the chat into Plan mode.

1. In Plan mode, use read-only exploration. Resolve uncertainties through
   the available question tool or chat. Keep the spec, plan and initial
   checkpoint in the conversation. Defer all writes, builds, index rebuilds
   and implementation until the user approves and the mode allows them.
2. Return the complete plan using the active client's plan format. Include
   the goal, design decisions, paths, ordered tasks, execution mode, risks,
   verification and the first action. The plan must stand alone in a new
   chat. Use the native approval flow. If offered, the user can choose
   **Yes, clear context and implement** to transfer the plan to a fresh chat.
   `/compact` summarizes a conversation and does not approve a plan.
3. Outside Plan mode, present the plan in chat and wait for approval unless
   execution is already authorized. If the user only requested a plan, stop.
4. After approval in a writable session, save any missing spec and plan under
   `.gor-mobile/specs/` and `.gor-mobile/plans/`. Initialize or resume
   `.gor-mobile/state/<plan-basename>/progress.md` with Spec, Plan, task
   status and Next action. Use the approved plan's execution mode. Never
   select another plan solely because its checkpoint is newer.
