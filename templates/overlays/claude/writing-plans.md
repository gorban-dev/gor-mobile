### Verification commands on Claude Code

Claude Code plans in a writable session — plan mode is entered only at the
handoff below — so the "pending" allowance of read-only planning does not
apply here. Every verification command in the plan has been run once on the
clean tree of this repository before the handoff, or it is not in the plan:
a command written from memory of the toolchain, or copied from an older plan,
is not a verification step. The one exception is a session the user put into
plan mode from the start (end of the next section): list the commands as
pending and run them on the untouched baseline in step 0, before Task 1.

### Execution Handoff — the clear-context seam (MANDATORY)

The body's Execution Handoff points here. The plan→execute boundary is the
cleanest point to shed context — spec, plan, and checkpoint on disk are
complete ground truth; the planning transcript is dead weight — so **every**
plan exits through a handoff that offers clearing.

1. **Write the initial checkpoint** — unconditionally, first — to
   `.gor-mobile/state/<plan-basename>/progress.md` (a directory named after
   the plan file's basename; `mkdir -p` it — execution skills use the same
   directory for task briefs, reports, and review packages). Seed it with:
   - `Spec:` and `Plan:` — the two file paths.
   - A task table with every task `pending`.
   - `Next action:` — Task 1, plus the execution mode copied from the plan
     header's `**Execution mode:**` line.
   Execution fills in decisions/deviations/touched-files later. This must be
   on disk BEFORE the handoff: when the user picks the clear option, you do
   not get another turn.
2. **Hand off through plan mode** (primary path). Call `EnterPlanMode` (skip
   if already in plan mode), then `ExitPlanMode`. Its plan argument is the
   **handoff card**, not the full plan: goal (one line), `Spec:` / `Plan:` /
   `Checkpoint:` file paths, task count, execution mode. The approval dialog's
   first option — "Yes, clear context …" (enabled per-repo by `gor-mobile
   init` via `showClearContextOnPlanAccept`) — makes the harness clear the
   planning context exactly once and restart; the SessionStart hook (source
   `clear`, fresh checkpoint) rehydrates and execution starts with the
   sub-skill named in the plan header —
   `[[gor-mobile-subagent-driven-development]]` or
   `[[gor-mobile-executing-plans]]`. A plain
   "Yes" → same execution, this session, no clearing. "No, keep planning" →
   back to editing.
3. **Fallback — no plan-mode tools available** (tool absent or the call is
   refused): show the same choice as a two-option AskUserQuestion dialog —
   "Clear context & execute (recommended): you run `/clear`, the checkpoint
   rehydrates execution at Task 1" / "Execute without clearing". If clear is
   chosen, reply with exactly one line — "Checkpoint written — run `/clear`
   now; execution resumes at Task 1 after rehydration." — and END YOUR TURN
   (you cannot clear context yourself).

**If the whole session ran in user-initiated plan mode:** files are not
writable before approval — skip step 1, put the full plan text (not the card)
into `ExitPlanMode`, and make writing the plan file + checkpoint the plan's
step 0, executed first thing after the handoff lands (post-clear the seeded
plan text carries everything needed to do that).

Ending planning with prose, or skipping the handoff because the plan "looks
short", removes the user's choice: checkpoint first, then the plan-approval
dialog (or its fallback) on every plan — the user decides whether to clear,
not you.
