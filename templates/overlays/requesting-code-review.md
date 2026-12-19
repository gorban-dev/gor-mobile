<!-- BEGIN gor-mobile overlay -->

## gor-mobile overlay (Android/Kotlin)

Use review depth and cross-review for every target. Apply the architecture
rules below to Android and Kotlin changes.

### Architecture rules
Load `core` + `architecture` sections from `$HOME/.gor-mobile/rules/` via
`manifest.json` before preparing the review context.

Then resolve the layers touched by the diff against
`$HOME/.gor-mobile/rules/examples/index.json` → `.layers` (the *current*
pack's declared layers — never a remembered default list) and include those
layers' example `.kt` files (1–3 per layer, prefer the closest analogue) in
the `<review-prompt>` built for the gor-mobile reviewer (see Review
depth below). A shape deviation from a canonical layer example is at
least an **Important** finding. If only some touched layers have matching
examples, include the ones that do and name the ones that don't. Layers the
plan grounded via the absence ladder travel here too: include the repo
files from `Conforms to (project precedent): ...` lines (a deviation from
that reference shape is likewise at least **Important**) and quote any
`Shape per user: ...` line. If the pack ships no examples, or none match
the diff, state that in the `<review-prompt>` in one line (e.g.
`Canonical examples: none for this diff`) — alongside the absence-ladder
references when the plan carries them — so the reviewer's examples
tripwire stays silent instead of hunting for missing context.

### Review depth

Use one isolated `gor-mobile-code-reviewer` in the active harness. Give
the harness the task complexity and risk, and let it choose the model.
For large changes (roughly 400 lines or more), security, auth, payments,
crypto, IPC, explicit deep reviews and final plan reviews, prepend this:

    Extra scrutiny. Trace callers and data flow across module boundaries.
    Check races, partial failures, session lifetime and compatibility.
    For a whole plan, also look for inconsistent assumptions across tasks,
    architecture drift, duplication and obsolete code.

### Independent cross-review

Only the top-level controller starts a second pass. Run it once per
complete review, including the final plan review. Never run it during a
per-task review, fix round or another reviewer's assignment. If
`GOR_MOBILE_CROSS_REVIEW` is set, review the supplied material directly
and return a single report.

1. Establish the same scope for both reviewers before changing any files.
   Include committed changes since the base, staged and unstaged changes,
   and relevant untracked files. Respect the user's scope and tool policy.
   Exclude secrets, credentials, unrelated work and local harness files.
2. Run the native review and the peer pass independently, in parallel when
   supported. Follow the client-specific instructions below. Never pass the
   first report, conversation history or credentials to the peer.
3. For the CLI helper, use an existing complete review package or prepare
   a private temporary patch with `git diff --no-ext-diff --no-textconv
   <BASE_REF> -- <reviewed-paths>`. Append each selected new untracked file
   with `git diff --no-index -- /dev/null <path>` (exit 1 means different).
   Check that the patch covers the selected changes. Remove temporary
   patches after use. Never stage files to prepare a review.
4. Wait for both results before reporting. If a client is missing, denied,
   unauthenticated, timed out or returns no usable report, say which pass
   was unavailable and why. Keep the primary results. Never count an error
   as approval or silently retry through another provider.
5. Label the source of each finding, merge duplicates, resolve disagreements
   with code or reproduction evidence and report remaining uncertainty.
   Address critical and important findings before completion.

### Context compaction — review outcome is a safe boundary

A completed review whose outcome is durable — findings applied and re-verified,
or recorded — is a safe point to compact: nothing is in flight. If a checkpoint
exists (`.gor-mobile/state/*/progress.md`, or legacy
`.gor-mobile/state/*.progress.md`), append the review outcome to it
before compacting. Do NOT compact while findings are still being triaged or
fixes are half-applied.

<!-- END gor-mobile overlay -->
