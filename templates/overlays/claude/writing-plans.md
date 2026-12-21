### Verification commands on Claude Code

Claude Code plans in a writable session — plan mode, where the client still
has it, is entered only at the handoff below — so the "pending" allowance of
read-only planning does not apply here. Every verification command in the
plan has been run once on the clean tree of this repository before the
handoff, or it is not in the plan:
a command written from memory of the toolchain, or copied from an older plan,
is not a verification step. The one exception is a session the user put into
plan mode from the start (end of the next section): list the commands as
pending and run them on the untouched baseline in step 0, before Task 1.

### Execution Handoff — the clear-context seam (MANDATORY)

The body's Execution Handoff points here. The plan→execute boundary is the
cleanest point to shed context — spec, plan, and checkpoint on disk are
complete ground truth; the planning transcript is dead weight — so **every**
plan exits through a handoff that offers clearing. Step 1 always runs; then
take the first of steps 2–4 that the client supports, and only that one.

1. **Write the initial checkpoint** — unconditionally, first — to
   `.gor-mobile/state/<plan-basename>/progress.md` (a directory named after
   the plan file's basename; `mkdir -p` it — execution skills use the same
   directory for task briefs, reports, and review packages). Seed it with:
   - `Spec:` and `Plan:` — the two file paths.
   - A task table with every task `pending`.
   - `Next action:` — Task 1, plus the execution mode copied from the plan
     header's `**Execution mode:**` line.
   Execution fills in decisions/deviations/touched-files later. This must be
   on disk BEFORE the handoff: a clear — the dialog's option or the user's
   `/clear` — leaves you no turn to write it.
2. **Hand off through plan mode** (clients that have it). Call
   `EnterPlanMode` (skip if already in plan mode), then `ExitPlanMode`. Its
   plan argument is the **handoff card**, not the full plan: goal (one line),
   `Spec:` / `Plan:` / `Checkpoint:` file paths, task count, execution mode.
   The approval dialog's first option — "Yes, clear context …" (enabled
   per-repo by `gor-mobile init` via `showClearContextOnPlanAccept`) — makes
   the harness clear the planning context exactly once and restart; the
   SessionStart hook (source `clear`, fresh checkpoint) rehydrates and
   execution starts with the sub-skill named in the plan header —
   `[[gor-mobile-subagent-driven-development]]` or
   `[[gor-mobile-executing-plans]]`. A plain "Yes" → same execution, this
   session, no clearing. "No, keep planning" → back to editing.
3. **Side-panel plan review** — `EnterPlanMode` is absent or refused, and
   the client has given this session a plan-review file: a note with a path
   such as `~/.claude/plans/<session>-drafts/plan-for-review.md`, which it
   opens beside the chat for the user's comments. Write the **handoff card**
   to that path with the Write tool, plain Markdown without tables: a title,
   the goal (one line), `Spec:` / `Plan:` / `Checkpoint:` file paths, task
   count, execution mode, then the task titles, one line each. The panel is
   the approval. Reply with exactly one sentence, in the user's language,
   that carries the clearing choice — "Plan is in the side panel: say "start"
   to execute in this session, or run `/clear` to execute from a clean
   context; the checkpoint resumes at Task 1." — and END YOUR TURN.
   - No `AskUserQuestion` in this branch: the client asks for one sentence
     and nothing else, and a dialog after the panel asks the same thing twice.
   - The panel has no "Yes, clear context" button and
     `showClearContextOnPlanAccept` does nothing there. Clearing is the
     user's `/clear`; the SessionStart hook then rehydrates from the
     checkpoint.
   - The go-ahead ("start", "начинай", …) → execute in this session with the
     sub-skill named in the plan header. Comments from the panel → revise the
     plan file, the checkpoint and the card, then send the same one sentence.
   - The client's "change nothing else" is about the repository's code. The
     spec, plan and checkpoint under `.gor-mobile/` are the plan itself and
     stay on disk.
4. **Fallback — neither plan mode nor a plan-review file**: show the same
   choice as a two-option AskUserQuestion dialog — "Clear context & execute
   (recommended): you run `/clear`, the checkpoint rehydrates execution at
   Task 1" / "Execute without clearing". If clear is chosen, reply with
   exactly one line — "Checkpoint written — run `/clear` now; execution
   resumes at Task 1 after rehydration." — and END YOUR TURN (you cannot
   clear context yourself).

**If the whole session ran in user-initiated plan mode:** files are not
writable before approval — skip step 1, put the full plan text (not the card)
into `ExitPlanMode`, and make writing the plan file + checkpoint the plan's
step 0, executed first thing after the handoff lands (post-clear the seeded
plan text carries everything needed to do that).

Ending planning with prose, or skipping the handoff because the plan "looks
short", removes the user's choice: checkpoint first, then the handoff the
client supports — plan-approval dialog, side panel, or the two-option dialog
— on every plan. The user decides whether to clear, not you.
