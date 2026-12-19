<!-- BEGIN gor-mobile overlay -->

## gor-mobile overlay (Android/Kotlin)

The skill body above runs verbatim. The following ADD to it when the target
is an Android/Kotlin codebase.

### Task-loop (delta — classify before executing)

For every task in the plan, in order:

1. Mark the task `in_progress`.
2. **Classify the task:**
    - **Self-contained** — a pure code change on an enumerated set of files
      (create / modify known paths, wiring) with ≤ 6 files total, AND the
      prompt can carry everything the task depends on: the brief, the
      interfaces earlier tasks settled, the reference files. Delegate through the active
      harness with allowed paths, references, complexity and verification.

      The file count alone does not qualify a task. A task that needs a
      decision the session made but never wrote down (a shape settled while
      implementing the previous task, a resolved ambiguity) is not
      self-contained: write the decision into the checkpoint first and
      delegate, or do it yourself.
    - **Dependent** — cross-module refactor, scope > 6 files, the plan marks
      the task "design decision" / "human review required", or the task
      reshapes what the previous task just built → do it yourself.
    - **Fork (user opt-in only, experimental)** — only use the native
      context-sharing fork if requested and supported. Give it the scope
      and report path. Otherwise keep the work local. Never pick fork yourself,
      and never fork a reviewer — a reviewer must not inherit the author's
      history. The child returns status, a one-line summary and the
      decisions it made; write those into the checkpoint before the next
      task.
3. Run the task's verification step yourself (Gradle, compile check). A
   subagent "DONE" without a passing verification is not done.
4. **Review before dependents build on it.** If the task is layer-touching
   (carries a `Conforms to:` line) and a later task builds on its shape,
   dispatch the combined review (Review routing below) now, before
   advancing — the next task must not build on an unreviewed shape.
5. Mark the task `completed`, advance.

**Skip baked-in test steps unless the user asked for tests.** If a task
prescribes writing a failing test (a plan written before the TDD removal, or
by a planner outside gor-mobile), do NOT execute it — implement the change and run the task's
verification step instead. The only exception is an explicit user request for
tests; if the user asked, write the test the task describes. Never write a test
merely because the plan listed one, and never fabricate a new seam to test.

### Execution gates (delta)

- **Baseline pass, before Task 1.** Run every distinct verification command
  the plan names once on the still-untouched tree. One that already fails
  cannot judge a diff: drop it as a gate for this run, note
  `Baseline: "<command>" fails on the clean tree — dropped as a gate` in the
  checkpoint, list it under `Unverified:` in the final report. Skip only when
  the user says so.
- **A gate that stays red after two honest fix attempts is adjudicated.**
  Re-run the command on the pre-task tree: `scripts/sdd-isolate BASE_SHA`
  (BASE_SHA from `scripts/sdd-snapshot` taken before the task) prints a temp
  dir holding exactly that tree — no checkout, stash or clone. Fails the same
  way → the command is unusable: the task's code stands, the command goes to
  `Unverified:`, the final report says `Needs manual verification: yes`.
  Passes on the clean tree → the code is broken: stop, report, do not move
  to the next task.
- **Tooling contract** for every task you implement or delegate: the
  `## Tooling contract` section of the
  `gor-mobile-subagent-driven-development` skill's `implementer-prompt.md`
  (docs-first for external APIs, `ast-index` over grep, deploy via `android
  run`, gestures via `android input` selectors, Compose previews via `android
  preview render`, foreground-package check after a deploy, `debroid` for
  runtime evidence before rewriting on a hypothesis, `BUILD SUCCESSFUL` in
  the log, no composite build commands, isolation run via `sdd-isolate`).
  Paste it into each delegation prompt with the script path and
  BASE_SHA filled in.
- **Final report** lists `Unverified:`, `Skipped:` (what you deliberately
  left out, `<what> — add when <trigger>`) and `Needs manual verification:
  yes|no`; when yes, tell the user which commands to run themselves.

### What NOT to delegate
- Build config (`gradle`, CI, release machinery).
- Tasks the plan flags "design decision" or "human review required".
- Anything where the allowed-paths list would balloon past ~6 files —
  the orchestrator handles those itself.
- A task whose prompt would need a session decision that is in neither the
  brief nor the checkpoint — record the decision first, or do the task
  yourself.

### Rules-pack usage
Read section paths from `$HOME/.gor-mobile/rules/manifest.json → .sections`
and layer examples from `examples/index.json → .layers`. Never hardcode
filenames — the user may have swapped the pack via
`gor-mobile rules use <url>`.

For every layer-touching task, the task prompt MUST carry the reference
files named by the task's artifact lines (one per touched layer): a
`Conforms to:` pack path (verbatim from `index.json`) resolves relative to
the pack root
`$HOME/.gor-mobile/rules/`; a `Conforms to (project precedent): ...` line
names repo files directly. A layer whose line reads `Shape per user: <...>`
contributes no reference file — quote that line in the prompt instead.
Dispatching a layer-touching prompt without its reference files is a
**dispatch defect**. Executing a layer-touching task yourself
obeys the same
contract: read the referenced files before writing code. A layer-touching
task with no artifact line is a plan defect — stop and fix the plan (run
its examples-first gate), do not improvise references.

A skipped reference file still surfaces downstream — the reviewer checks
diff shape against the canonical examples on its own — but as a fix round
instead of a correct first pass; attach and read the files up front.

### Review routing

At each required checkpoint use one isolated `gor-mobile-code-reviewer`.
Ask for separate sections on spec compliance (including exact modifier
chains and arguments) and code quality. Attach the task's `Conforms to:`
references. For wiring or resource-only edits focus on allowed paths,
compilation and shape. For high-risk changes include the extra-scrutiny
paragraph from `gor-mobile-requesting-code-review`.

After the last verified task, run `gor-mobile-requesting-code-review` once
on the complete change. Check consistency across tasks, architecture drift,
duplication and dead code. Cross-review belongs only to this final step.

### Android CLI — phase command mapping

For Android/Kotlin targets, the `android` CLI is the primary tool for
this phase. Invoke `[[gor-mobile-using-android-cli]]` to get the
phase→command map. That bridge skill is authoritative for Android
device ops, replacing direct `adb` / `./gradlew` invocations.

### Entry-point lookup — ast-index first

Before editing code for a task, locate the entry points via
`[[gor-mobile-ast-index]]`:

- `ast-index symbol "<Name>"` — exact class/function lookup.
- `ast-index class "<Name>"` — class definition + supertype chain.
- `ast-index usages "<Symbol>" --limit 1000` — every caller, for impact
  analysis (the default `--limit 50` clips the headline count).
- `ast-index implementations "<Interface>"` — concrete classes for an
  interface (useful before adding a new variant).

Run this BEFORE `Grep`. The structured output narrows the file set you
need to read.

### Context compaction — checkpoint every verified task boundary

Long plans grow the orchestrator's context (accumulated diffs, test output,
subagent results). Keep the session rehydratable:

- **On start**, if `.gor-mobile/state/<plan-basename>/progress.md` exists,
  read it FIRST and resume from its `Next action` — the plan may have been
  partly executed before a compaction. (Legacy installs wrote a flat
  `.gor-mobile/state/<plan-basename>.progress.md` — if only that exists,
  read it and continue at the new path.)
- **After each task's verification passes** (task-loop step 3 above), rewrite the
  checkpoint before advancing, preserving its `Spec:`/`Plan:` links: task status
  (done + one line of what changed + any
  deviation from the plan + touched file paths), cross-cutting decisions with
  their reason, open questions, the last green verification command, and
  `Next action` = the next pending task.
- **Compaction gate:** this post-verification boundary is a safe point to
  compact — nothing is in flight and the checkpoint is fresh. When the session
  has grown heavy (the planning-seam compaction is far behind, several tasks
  closed, or a task pulled large content into context), tell the user in one line
  that `/compact` is safe now. NEVER suggest it mid-task.

Because the checkpoint is refreshed at every safe boundary, an uncontrolled
Claude Code auto-compact is also recoverable: worst case you re-do the one task
that was in flight (its verification had not passed, so no completed work is
lost). Never treat the post-compact summary as authoritative for task state —
the checkpoint and the plan are.

<!-- END gor-mobile overlay -->
