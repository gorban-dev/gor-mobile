# Changelog

## 0.6.1 — 2026-12-21

The Claude Code plan handoff works on a client that reviews plans in a side
panel instead of the plan-approval dialog. Run `gor-mobile repair` in each
initialized repository: the `writing-plans` overlay changed.

- New handoff branch in `gor-mobile-writing-plans` for Claude Code: when
  `EnterPlanMode` is absent or refused and the client has given the session a
  plan-review file (`~/.claude/plans/<session>-drafts/plan-for-review.md`),
  the skill writes the handoff card there — goal, `Spec:` / `Plan:` /
  `Checkpoint:` paths, task count, execution mode, task titles — and replies
  with one sentence: "start" executes in the session, `/clear` executes from
  a clean context.
- No `AskUserQuestion` after the panel. In 0.6.0 such a client got the panel
  and then the two-option dialog asking the same thing.
- The panel has no "Yes, clear context" button and
  `showClearContextOnPlanAccept` does nothing there, so clearing in this
  branch is a manual `/clear`. The SessionStart hook already rehydrates
  execution from a checkpoint younger than 60 minutes; its logic is unchanged.
- Clients where plan mode works keep the 0.6.0 path: `EnterPlanMode` →
  `ExitPlanMode` with the handoff card and the clear-context option. The
  two-option dialog remains for a client with neither plan mode nor a
  plan-review file.

The Claude Code changelog up to 2.1.353 has no entry for the side-panel plan
review; the client announces it per prompt through a `prompt.submit` note.

## 0.6.0 — 2026-12-19

Codex now installs Gor Mobile per project. Run `gor-mobile setup` once for
global Superpowers, then `gor-mobile init` in each selected mobile repository.
The project disables Superpowers locally. Removing the project install
restores the global default. Existing global Gor Mobile hooks, the managed
AGENTS.md section, reviewer and skills are removed on setup, init or repair.

Run `gor-mobile repair` in each initialized repository to refresh both clients.

- Each client selects its own models and reasoning settings. The controller
  describes task complexity and risk. Final and standalone reviews request
  one independent pass from the other available client.
- In Claude Code the controller is the selector: the Claude overlay of
  `using-superpowers` tells it to set the Agent tool's per-dispatch model from
  the complexity in the brief (smallest tier for an isolated edit, middle for
  integration and routine reviews, the session model for design, high-risk
  and final reviews). No model is named, and a dispatch without the parameter
  still runs on the session model.
- The Codex pass of the final review runs unprompted again. Claude Code
  matches an allow rule against the whole command line, so the
  `GOR_MOBILE_CROSS_REVIEW=1 node <companion>` call no longer matched the
  0.5.x `Bash(node <companion>:*)` entry (measured on Claude Code 2.1.353).
  `init` / `repair` write the prefixed entry plus one for the
  `cross-review.mjs` helper and remove the old one.
- Claude Code retains its plan approval and clear-context checkpoint flow.
  In Codex CLI, enter `/plan` in an idle chat. File writes and baseline builds
  wait for implementation approval in Plan mode.
- Setup requires `jq`. In Codex inspect new or changed commands with `/hooks`,
  start a fresh chat and check `/skills`. The project search guard supports
  a Codex index initialized without the Claude plugin.

The `using-android-cli` skill, three overlays
(`executing-plans`, `systematic-debugging`, `verification-before-completion`)
and the implementer prompt changed. `gor-mobile setup` upgrades an android CLI
older than 1.1.

Follows android CLI 1.1.17205650. Every command below was run against a
Compose app with product flavors before it went into the skill.

- **Gestures go through `android input`.** `tap`, `text`, `scroll`, `swipe`
  take a selector over the nodes `android layout` prints, `key` takes a key
  name; each waits for the target and returns JSON with a `status`. The skill
  used to say the CLI performs no gesture and routed every tap through
  `android screen resolve` → `adb shell input`. That path stays only for a
  node with no text and no content description. The skill records two things
  the help text does not: a Compose button is a text node inside a text-less
  clickable parent, so `text=Save,clickable=true` returns `no_matches`; and
  string values match as substrings unless written as `/regex/`.
- **Compose previews render without Studio.** `android preview list` /
  `android preview render <ref> --fqn <fqn>` replace `android studio
  render-compose-preview`, which Google deprecated in 1.1.17123800. The new
  command needs no running IDE and renders every variant of a multi-preview
  (5 PNG in 36 s on the test app, against one before).
- **`android run` can build.** `android run :app@<variant>` builds, installs
  and launches; the Gradle output is in the file printed as `Build log:`, and
  `verification-before-completion` now names that file as the place to look
  for `BUILD SUCCESSFUL`. The `./gradlew` → `android describe` → `android run
  --apks` path stays for builds that need Gradle flags. The skill notes that a
  reference without `@<variant>` means `debug`, which a module with product
  flavors does not have.
- **New routing for performance, memory and artifacts.** `android profiler`
  (`systemtrace`, `heapdump`, `leakcanary`), `android analyze` (size, R8,
  permissions of an APK / AAB) and `android signals crashes` (Crashlytics).
  `signals` needs `android auth login`, which the skill leaves to the user.
- **The rest of the 1.1 command list has a route.** No device connected →
  `android emulator list` / `start` / `stop`; a new project → `android
  create`; the current version of an artifact → `android studio
  version-lookup`; `android signals context` and `heaps` next to `crashes`,
  with `android auth status` before asking for a sign-in; `android profiler
  session terminate` for a trace left open; `android device remote` and
  `device hub` named as the user's tools. A task that fits no route starts
  with `android help`, not with adb or a script. `create`, `version-lookup`,
  `emulator list`, `auth status` and `profiler session list` were run;
  `signals` and `device remote` were only taken as far as their sign-in
  error.
- **Contract.** `ANDROID_CLI_FLOOR` is `1.1.0`. `build`, `install`, `input`,
  `preview`, `emulator stop` and `help` are required commands; `profiler`,
  `analyze`, `signals`, `auth`, `create` and `device` are conditional;
  `studio render-compose-preview` is removed. The
  permission allowlist is unchanged: `Bash(android:*)` already covers the new
  commands, and `adb shell input` stays for the coordinate fallback.

## 0.5.3 — 2026-10-01

Run `gor-mobile repair` — the `brainstorming` skill description, three
`writing-skills` files, the `writing-plans` body, four overlays
(`writing-plans`, `systematic-debugging`, `subagent-driven-development`,
`executing-plans`), the implementer and per-task review prompts and the
reviewer agent changed.

- **`writing-skills` no longer teaches pressure wording.**
  `persuasion-principles.md` recommended "YOU MUST", "No exceptions" and
  urgency framing, citing a study about persuading models to comply with
  objectionable requests. It now describes instruction strength for current
  models: a reason per rule, one place per rule, gates in structure where
  possible, and stronger wording only where a measured skip justifies it,
  scoped to the harness that skipped. The two references to it in
  `SKILL.md` and `testing-skills-with-subagents.md` follow suit. File name
  unchanged, so no uninstall migration.
- **`brainstorming` description drops "You MUST".** It reads "Use before
  creative work - …". Anthropic's guidance for Claude 5 models is that
  "CRITICAL / MUST" in triggers causes over-triggering.
- **Build-less ladder in plans.** Before a task adds a code unit it does not
  have yet, `writing-plans` climbs six rungs — not needed, already in the repo,
  stdlib/kotlinx, the platform, an installed dependency, the minimum code —
  and records the rung as `Ladder: <rung> — <evidence>`; Self-Review checks
  it. Rules-pack shape (repository interface, UseCase per action) is exempt.
  Rung-1 cuts go to a new `**Not built:**` plan header line. Idea from
  ponytail (github.com/dietrichgebert/ponytail), wording ours.
- **Over-engineering tags in review.** The reviewer tags `delete:` /
  `reuse:` / `stdlib:` / `native:` / `yagni:` / `shrink:` findings,
  Suggestion by default (Minor in the per-task review, so no fix round),
  Important for a new dependency the stack already covers or a confirmed
  `reuse:`. Codex TOML carries the same text. Before judging reuse the
  reviewer runs `ast-index search` on each new function or class name and on
  one word for what it does: on the eval case with a duplicated time
  formatter it found the existing helper in 2 of 3 runs, against 1 of 3
  without the search step and 0 of 3 before this release.
- **Docs-first in plans asks for a precedent or a source per call.** A call
  the repo or the pack examples already use cites that file (`as in
  ProfileView.kt:31`); a call new to the project — including everyday
  Compose / Material3 / Koin ones like `Row`, `Modifier.weight`,
  `koinViewModel()` — carries its verified signature and source. Before, the
  rule asked for a source on every SDK call in every step and plans ignored
  it: 15 of 17 eval plans left calls with neither. Self-Review now has an
  explicit check for it.
- **Debugging fixes the shared function.** `systematic-debugging` lists a
  function's callers before editing it and fixes the path all siblings route
  through, not only the one the ticket names.
- **`Skipped:` lines.** Implementers report what they deliberately left out
  as `<what> — add when <trigger>`; the final report of both execution modes
  collects them.

## 0.5.2 — 2026-09-14

Run `gor-mobile repair` — every phase skill body, six overlays, both hook
scripts, both status lines, the implementer and reviewer prompt templates and
the reviewer agent changed; `gor-mobile-code-reviewer-deep` is removed.

- **One reviewer agent, tiered at dispatch.** `gor-mobile-code-reviewer-deep`
  differed from `gor-mobile-code-reviewer` by one paragraph and a `model`
  line, and its 1 KB `<example>` dialogue rode in every session's context.
  Claude Code resolves a per-invocation `model` above the agent's frontmatter
  and Codex takes `reasoning_effort` per `spawn_agent`, so the flows now pass
  `model="sonnet"` (routine), `"haiku"` (non-behavioral) or nothing (session
  model, deep) to the one agent, which declares `model: inherit`; the
  extra-scrutiny paragraph opens the deep `<review-prompt>` (its text lives
  in the `requesting-code-review` overlay). Both agent descriptions are
  rewritten as contracts without fake dialogue. `repair` / `init` delete the
  stale `-deep.md` / `-deep.toml`.
- **Skill-routing reminder once per session, at normal volume.** The
  UserPromptSubmit hook injected ~360 tokens on every prompt, and the copies
  stayed in the transcript (Claude Code issue #40216). It now writes a flag
  keyed by `session_id` under `.gor-mobile/state/` and stays silent on later
  prompts; every SessionStart (startup, compact, clear, resume) clears the
  flags, so a fresh context gets the reminder once more. The text keeps the
  routing table and the no-git line, and drops "CRITICAL … overrides default
  behavior" / "ALWAYS runs". Outside a gor-mobile repo (Codex user-level
  without a marker) the behavior is unchanged.
- **`using-superpowers` speaks plainly.** "1% chance… ABSOLUTELY MUST… not
  negotiable… cannot rationalize" is replaced by one paragraph with the
  reason (the skills carry what the code does not show), and the 12-row
  rationalization table by four rows that name where Android-session routing
  actually slips. The SessionStart envelope is `<gor-mobile-skill-discipline>`
  instead of `<EXTREMELY_IMPORTANT>`. Basis: Anthropic's audit guidance —
  emphasis written for under-triggering models over-triggers on current ones.
- **Red Flag — STOP blocks folded into their rules.** Sixteen blockquotes
  across the overlays and `using-android-cli` (seven in `writing-plans`
  alone) each became one sentence attached to the rule it guarded; the
  incident narratives inside them are gone. The one upstream "Red Flags"
  section per skill body stays. The gates themselves (docs-first,
  examples-first, baseline pass, handoff seam, catalog lookup) are unchanged.
- **Status lines show the prompt-cache hit ratio.** Both `statusline-command.sh`
  and `statusline-cat.sh` read `prompt_cache.hit_ratio` (Claude Code ≥
  2.1.251) and append `cache NN%` to the context line, colored inversely
  (a low ratio is the warning). Older Claude Code: the segment is absent.

- **Contradictions between a skill body and its overlay are gone.** Audit
  against Anthropic's "Reducing cost and improving performance with Claude
  Platform" (2026-09): seven `Override` blocks told the model the opposite
  of what the body above had just said (commit steps, "commit the design
  document", a spec-approval gate removed on Claude, a SHA-range review, a
  Phase 4 failing-test step the body no longer even contained). The rule now
  lives in the body once and the override text is deleted: `writing-plans`
  ends every task with its verification step and has no git steps;
  `brainstorming` leaves the spec uncommitted and runs the User Review Gate
  on Codex only; `executing-plans` and `subagent-driven-development` state
  the no-git rule themselves; `requesting-code-review` resolves `<BASE_REF>`
  and reviews the working tree in its own body and template; the
  `systematic-debugging` overlay stops overriding a step that does not exist.
  References to the removed `using-git-worktrees` /
  `finishing-a-development-branch` skills and to "never start on main/master"
  are gone from the bodies, and the install-time rewrites that patched them
  out are removed with them.
- **One combined per-task review, everywhere.** The `subagent-driven-development`
  body described two reviewers (spec, then quality) while its overlay
  dispatched one; `code-quality-reviewer-prompt.md` demanded a Codex pass per
  task while the overlay forbade it. `spec-reviewer-prompt.md` and
  `code-quality-reviewer-prompt.md` are replaced by `combined-review-prompt.md`
  (two report sections, process notes, no Codex — Codex runs once, at the
  final review). Process graph, example, red flags and cost notes follow.
- **Implementer prompt: no impossible contracts.** "Commit your work" sat in
  the same prompt as "never run git commit"; "ask questions now" and "it's
  always OK to pause" assumed a channel a subagent does not have. The prompt
  now says what is true: return `NEEDS_CONTEXT` before editing when the
  brief is ambiguous, `BLOCKED` when the task exceeds it; step 4 runs the
  brief's verification command. The self-review is five checks against the
  brief instead of "is this my best work?".
- **Reviewer agents (Claude `.md` + Codex `.toml`):** the upstream
  "file headers, function documentation and inline comments are present"
  checklist contradicted the rules pack (comments only where the why is
  non-obvious) and produced documentation findings; "ask the coding agent to
  confirm" and "always acknowledge what was done well" assumed a
  back-channel and spent tokens on praise. Replaced by a conventions check,
  a deviation-as-finding rule and "findings first, process notes after".

## 0.5.1 — 2026-09-09

Run `gor-mobile repair` — the `writing-plans`, `subagent-driven-development`
and `executing-plans` skills and the `executing-plans` /
`subagent-driven-development` overlays changed.

- **Execution mode is a qualitative choice, recorded in the plan; the
  default is `executing-plans`.** The plan header gains an
  `**Execution mode:**` line with the reason plus task count, files touched
  and whether a dependency chain exists (observed parameters, not
  triggers). `writing-plans` fills it after the self-review: the user's
  explicit choice wins; a dependency chain or a sequential single-module
  refactor → `executing-plans`; every task self-contained (inputs, result,
  verification stated, later needs expressible in a brief) →
  `subagent-driven-development`; anything else → `executing-plans`. No file
  count, task count or `Conforms to:` line selects a mode. Basis:
  `docs/research/2026-09-09-execution-mode.md` (38 sources) — no measurement
  shows a fresh implementer writing more correct code, while the
  independent reviewer both modes already run is supported (Cross-Context
  Review, F1 28,6 % vs 24,6 %); Anthropic's 10+ files threshold is about
  files *explored*, not changed.
- **No silent mode switch.** `executing-plans` no longer tells the session
  to jump to `subagent-driven-development` whenever subagents exist
  (upstream issue #992); both executors run what the header names and
  report a suspected mis-classification to the user instead.
- **`executing-plans` delegates only self-contained tasks.** The ≤ 6 files
  rule now also requires that the prompt can carry every decision the task
  depends on; a task that needs an unrecorded session decision is done in
  the session, or the decision is written to the checkpoint first. A
  layer-touching task that the next task builds on gets its combined
  review before the executor advances.
- **`fork` inside `executing-plans`, user opt-in only (experimental).**
  `Agent(subagent_type = "fork")` runs a dependent task with the full
  session context inherited and its output isolated; the session model is
  inherited (no override) and the actual model is recorded in the
  checkpoint. Codex 0.153.4+: `spawn_agent` with `fork_turns = "all"`.
  Never for reviewers. The executor never picks fork on its own.
- **Codex facts corrected in the `subagent-driven-development` overlay:**
  `spawn_agent` takes `model` / `reasoning_effort` per dispatch (verified in
  `codex-rs` at `rust-v0.153.4`), and fix-loop rounds 1-3 resume the child
  via follow-up instead of a fresh dispatch.

## 0.5.0 — 2026-09-08

Run `gor-mobile repair` in each repo — required: it removes the 0.4.x
workflows (`.claude/workflows/gor-execute.js`, `gor-review.js`), the
`gor-mobile-runner` agent and `workflowSizeGuideline`, and installs the six
orchestration skills Claude projects have been missing since 0.4.0.

Workflows are gone. Five releases of field runs (0.4.0–0.4.5) never showed a
quality difference against the skill chain, and the cost was structural: a
4-task run took 36 agents and 1h06m; 81,3% of the tokens in the measured run
were first-request baselines of agents that existed only to run one shell
command (`docs/research/2026-08-27-gor-execute-workflow-token-overhead.md`).
Merging agents in 0.4.2 did not change the shape. The Claude project target
now runs the chain Codex has run all along: skills + overlays + hooks, with
the session as the controller and new contexts only for the implementer and
the reviewer.

- **Removed:** `/gor-execute`, `/gor-review`, `templates/workflows/`, the
  `gor-mobile-runner` agent, `workflowSizeGuideline`, the Claude Code version
  floors in `doctor`, `WORKFLOW_SUPERSEDED_SKILLS` (Claude projects get all
  14 skills again).
- **Kept:** the permission allowlist (subagents dispatched by the skills hit
  the same prompts), the SDD scripts under `~/.gor-mobile/scripts`, and
  every non-workflow feature from 0.4.x — debroid, the android/adb tool
  contract in `doctor`, `Conforms to:` citing every matching example, the
  android skill catalog in SessionStart, findings vs process notes in the
  reviewers, `Spec:` + Global Constraints in the plan header, log-marker
  build verification.
- **Ported into the `subagent-driven-development` overlay (short form in
  `executing-plans`):** the baseline pass over the plan's verification
  commands; the unusable-gate breaker (`Unverified:` + `Needs manual
  verification: yes` in the final report); process notes never gate the fix
  loop and `unfixable` from an implementer becomes a process note; a fix
  round with an unchanged tree SHA goes straight to the breaker; the tooling
  contract (docs-first, ast-index, android CLI deploy/gestures, foreground
  check, debroid, log-marker builds) now lives in `implementer-prompt.md`
  and rides on every implementer and fix dispatch. New SDD script
  `sdd-isolate TREE_SHA` (installed with the others by `setup`/`repair`)
  materializes the pre-task snapshot tree in a temp dir via `git archive`, so
  the isolation run needs no checkout, stash, worktree or clone.
- **Migration:** `init` and `repair` remove what 0.4.x wrote, guided by the
  marker (`managed_workflows`, `managed_settings`); user-authored files in
  `.claude/workflows/` are left alone. `doctor` warns about leftovers until
  repair has run. `uninstall --project` still cleans a 0.4.x install that
  never ran repair.
- Hooks route "review this" to `gor-mobile-requesting-code-review` and "run
  the plan" to the sub-skill named in the plan header, on both targets.

## 0.4.5 — 2026-09-02

Run `gor-mobile repair` in each repo — required: it refreshes the
`writing-plans` and `subagent-driven-development` overlays, the
`writing-plans` plan-reviewer prompt, and all four reviewer agents.

Closes the source of the defect 0.4.4 made survivable. The examples-first gate
told planners to cite one example file per touched layer, while a layer ships
one example per kind of declaration it holds — state, ViewModel, view, action
and event types. A task creating a sealed action type got `ExampleViewState.kt`
and nothing else, and neither the implementer nor the reviewer ever saw the
shape the task actually produced.

- **`Conforms to:` names every example the task's declarations answer to.**
  Still one line per touched layer, now carrying each file in that layer whose
  kind of declaration the task creates or modifies. The plan parser and the
  implementer/reviewer reference blocks already took a list; only the
  authoring rule was narrow.
- **The plan Self-Review gate checks completeness, not just resolvability.**
  An incomplete line is the quieter defect: every path on it resolves and it
  still sends the implementer to the wrong shape. The plan-document reviewer
  prompt flags it too.
- **The reviewers' canonical-examples tripwire says what "matching" means.** An
  example matches when the diff carries a declaration of the kind it
  demonstrates — a layer's remaining files are not owed to a diff that
  declares nothing of their kind. Without this the tripwire would fire on
  every correctly-scoped plan.
- **Google's Android skill catalog is reachable from a session.** A user asked
  to run the `r8-analyzer` skill and was told it does not exist — it was in
  `android skills find r8` the whole time. Nothing in the flow said the
  catalog exists: `[[gor-mobile-using-android-cli]]` pointed at
  `gor-mobile android-skills`, an interactive picker that installs nothing
  outside a TTY, and the always-on Android block never mentioned skills at
  all. Google's own `android-cli` skill was installed in that session with
  "discover and install official Android skills" in its description, and was
  not invoked — an installed, well-described skill is not a routing
  guarantee. The rule therefore lives in the SessionStart injection, which
  fires whatever skill the agent picks: search the catalog before reporting a
  skill absent. Command surface stays Google's (`[[android-cli]]`,
  `android skills --help`) rather than being copied into our skill, where it
  would drift; `[[gor-mobile-using-android-cli]]` keeps only the routing rule
  and the two behaviours their help does not state — `android skills find`
  exits 0 on a miss, and `--project <path>` installs into `<path>/skills/`,
  so a Claude project needs the `.claude` directory passed as the project.

## 0.4.4 — 2026-09-01

Run `gor-mobile repair` in each repo — required: it refreshes the
`/gor-execute` and `/gor-review` templates and all four reviewer agents
(Claude `.md` and Codex `.toml`).

Field report from a real 4-task run (01.09): 36 agents, 1h06m. Task 1 alone
took 19 agents and 993k tokens — 628k of them across four fix rounds that
changed not one byte of the tree. The finding that held it was
`Review-context defect: canonical sealed-type examples were omitted`,
classified Important: an accurate complaint about the plan's `Conforms to:`
line, which no implementer can act on because the plan sits outside every
task's allowed paths. Every fixer from round 1 on said so in its own report.
The re-reviewer has only ADDRESSED / NOT_ADDRESSED, so it stayed
NOT_ADDRESSED until the cap.

Origin: 0.2.9 told reviewers to classify a review-context defect as
**Important** and list it first, when a review was prose a human read. The
first `/gor-execute` (stage-2 workflows) then made `severity !== 'minor'`
mean "an implementer closes this, up to 5 rounds, then a breaker" — nobody
re-read what reviewers had been told to mark Important against the new
meaning. 0.4.3 fixed the same shape from the other side (a verification gate
that can never go green) without generalizing it to findings.

- **Reviewers separate findings from process notes.** A finding is now
  defined as something an implementer can close by editing files under the
  task's allowed paths; a defect in the plan, the brief or the review
  context goes to a new `processNotes` channel that never gates a fix loop,
  at any severity. The canonical-examples tripwire keeps its teeth: the
  self-repair still runs, and a deviation from the canonical shape it
  uncovers is still at least Important — only the omission itself moves.
  `processNotes` runs through `/gor-review`'s merge and surfaces in the
  `/gor-execute` result.
- **Implementers can decline a finding.** New `unfixable` field on the
  implementer result: n, verbatim title, and why. The loop drops those
  findings and records them as process notes instead of re-dispatching a
  re-reviewer on them. A red verification gate is never droppable this way —
  the breaker still adjudicates that one.
- **A fix round that changes nothing goes to the breaker.** The tree SHA
  before and after each fix is already known; when they match, the fix
  closed nothing and the re-review can only spend a full reviewer seat to
  say so. Straight to the breaker instead of burning the rounds that remain.
  Same for a gate that stayed red across a byte-identical round.
- **The final fix wave honours `unfixable` too.** A plan defect surviving the
  wave used to end the run `blocked` on something no wave could touch.

Replayed against the run above: 19 agents for task 1 become 5 when the fixer
declines the finding, 8 when it stays silent and the no-op guard catches it.
A task whose rounds genuinely edit code still gets all five.

## 0.4.3 — 2026-08-29

Run `gor-mobile repair` in each repo — required this release: it refreshes the
`/gor-execute` template, the `gor-mobile-runner` agent, the ast-index guard
hook, four skills/overlays, and the workflow permission allowlist (nine new
entries; without them every gesture, `dumpsys` read, `debroid` command and iOS
build stalls the run on a permission prompt).

Field report from a real 8-task run (ARU-9666, 28.08): the workflow finished
3 tasks and stopped, after 15 agents and 783k tokens spent mostly repairing a
defect that was never in the code — the plan's iOS verification command could
not pass on any tree. Everything below comes from that run.

- **Verification that cannot pass no longer stops the run** (regression
  introduced by 0.4.1's compact path). A gate still red after its fix rounds
  now goes to a breaker, which either rules the command *unusable* — the
  task's code stands, the gate is dropped, the run continues, and the
  command lands in the new `unverified` result field, and the run's result
  carries `needsManualVerification` so the session cannot report the code as
  checked — or confirms the code is broken and stops. Applies to the compact, batch, and full paths; before
  this, a compact task's red gate was a hard `blocked` with no adjudication,
  which is how 5 of 8 tasks never ran.
- **An implementer that escalates is now heard.** `fix.status === 'BLOCKED' |
  'NEEDS_CONTEXT'` was read on the first implementer dispatch and ignored on
  every fix round: an implementer that proved with an isolation run that the
  gate had been broken for three weeks was sent back into the same loop. An
  escalation now short-circuits the remaining rounds straight to the breaker,
  and the fix prompt tells implementers to run the isolation test FIRST on an
  unexpected failure, not after three rounds of repairing correct code.
- **Baseline pass over the plan's verification commands.** Before the first
  task, each distinct command runs once on the still-clean tree; the ones
  that fail are dropped as gates and reported. `--no-baseline` skips it.
- **Builds are judged by the log marker, not the exit code.** Every
  verification prompt now forbids composite commands (`;`, `&&`, pipes,
  background jobs — a composite reports its LAST element's status), and a
  gradle/xcodebuild/swift-build command reports `passed=true` only when the
  output carries `BUILD SUCCESSFUL` / `BUILD SUCCEEDED`. Field case: three
  iOS builds reported exit 0 without ever compiling — the destination failed
  to resolve, which prints neither marker. Same contract in the
  `gor-mobile-runner` agent template.
- **The checkpoint is written on every exit** (regression introduced by
  0.4.1's single Final-phase progress writer). A run that stopped during
  Tasks wrote no `progress.md` at all — the file rehydration depends on. Each
  non-normal exit now flushes what it has before returning.
- **Runners stop expanding `~` into arguments.** `sdd-snapshot` was handed
  `$HOME/.gor-mobile/plans/<plan>.md` for a repo-relative
  `.gor-mobile/plans/<plan>.md`, so no checkpoint could be written. The
  expansion instruction now names the script path as its only target, in both
  the workflow prompts and the runner agent template.
- **The workflow now knows which tools the repo has.** No `/gor-execute`
  prompt named the android CLI, `adb`, `debroid` or the docs-first ladder, so
  implementers improvised device work and wrote API signatures from memory —
  while `using-android-cli` claimed the workflow "gates on it per phase".
  Every implementer and fix dispatch now carries a tooling contract: docs-first
  for external APIs, `ast-index` for symbol counts, gradle → `android describe`
  → `android run --apks` for deploy, `android screen resolve` → `adb shell
  input` for gestures, the foreground-package check after a deploy, and
  `debroid` for runtime evidence before rewriting code on a hypothesis.
- **Device and debugging tools are pre-authorized for workflow agents.** The
  allowlist held `android` and `./gradlew` only, so every gesture, `dumpsys`
  read, `debroid` command and iOS build stalled the run on a permission
  prompt. Added, one subcommand at a time (a blanket `adb shell` entry is a
  shell on the device): `adb devices|shell input|shell dumpsys|shell am
  start|shell pm list|logcat`, plus `debroid`, `xcodebuild` and `xcrun simctl`
  for the iOS half of a KMM plan. `repair` refreshes the list; `doctor`
  reports drift.
- **Gestures are documented as a first-class path** in `using-android-cli`:
  `android screen` has only `capture` and `resolve`, so the pipeline ends in
  `adb shell input $(android screen resolve --screenshot … --string "tap #N")`
  — the same one Google's stock skill documents (whose example writes
  `--screen`; the real option is `--screenshot`). The "never fall back to adb"
  rule now names its two standing exceptions: gestures and device-state reads.
- **On-device verification proves it deployed.** New checks in the
  verification overlay and `using-android-cli`: artifact newer than the build,
  and `adb shell dumpsys activity activities | grep -m1 topResumedActivity`
  matching the variant's `applicationId`. A debug and a release package can
  both be installed, both logged in, and identical on screen — half an hour of
  the field run's verification went into untouched production code.
- **Isolation-first is written into systematic-debugging**, with `debroid`
  (github.com/PatilShreyas/debroid) named as the runtime-evidence step inside
  a `/gor-execute` run: re-run the failing command on an unmodified tree
  before hypothesizing about your own diff, then trap the live process rather
  than guessing across rebuild cycles.
- **`Compose rules:` paths resolve again.** The plan writes them relative to
  the `gor-mobile-compose-internals` skill; the parser resolved only
  `Conforms to:` lines, so implementers looked for `references/side-effects.md`
  under the rules pack and reported REQUIRED reading as missing. The setup
  parser now resolves them against the installed skill directory and hands
  absolute paths to the implementer.
- **The ast-index guard stops blocking single-file greps.** `grep -c Foo
  Bar.kt` asks how many times a string occurs in ONE named file — a question
  `ast-index usages` (repo-wide by design) does not answer. An explicit
  existing file among the arguments now allows the call; directories, globs
  and bare patterns are refused exactly as before.
- **writing-plans Self-Review is a real gate, not a phantom reviewer.** The
  overlay cited a "plan-document reviewer" three times; no such agent or step
  existed. Self-Review now has three added steps — run every verification
  command on the clean tree, resolve every cited path, anchor every claim
  about current behavior with `file:line` — plus an Android/KMM section
  naming the commands that cannot work (`generic/platform=iOS Simulator`
  against an arm64-only KMM framework, `name=iPhone NN` without `OS=`,
  `android run --variant` — the flag does not exist — and a bare-identifier
  grep in an ast-index repo) and requiring `Manual (user):` on steps no agent
  can execute.

## 0.4.2 — 2026-08-27

Run `gor-mobile repair` in each repo to pick up the reworked `/gor-execute`
template, the new `gor-mobile-runner` agent, and the updated reviewer agents.

- **`/gor-execute` agent diet, round two.** 0.4.1 cut runner output costs
  (Haiku), but every remaining agent still paid its ~25–40k-token session
  baseline — measured at 81% of a real run's context
  (docs/research/2026-08-27-gor-execute-workflow-token-overhead.md). Round
  two removes runner agents instead of discounting them:
  - The setup parser snapshots the base tree itself; implementers generate
    and read their own task brief on the full path too. The `setup:snapshot`
    and per-task `prep` agents are gone.
  - Verify runners snapshot the tree they verified and measure the diff
    (`git diff --shortstat`), so reviewers and re-reviewers run
    `review-package` themselves on orchestrator-validated SHAs — the
    per-task `package` agent is gone. Full-path happy path: 5 agents → 3;
    fix round: 4 → 3.
  - Consecutive non-behavioral compact tasks with the same verification
    command batch into ONE implementer dispatch (upstream superpowers
    6.3.0 #2078): K micro-tasks cost 2 agents instead of 2K, and a
    deterministic `git diff --name-only` gate refuses a batch where any
    task's listed files never got touched.
  - All mechanical runners use one new `gor-mobile-runner` agent type
    (Haiku, `Bash, Read, Write` only, one shared schema): identical shape
    lets sequential runners share a prompt-cache prefix instead of each
    paying its own cache write.
  - Final phase: the fix-wave base reuses the last verified snapshot; one
    post-wave runner combines whole-project verification with the head
    snapshot; the post-wave re-reviewer packages its own diff
    (`final:snapshot`/`final:package`/`final:verifyAll2` are gone — a fix
    wave now costs 3 agents instead of 5).
  - No-silent-downgrade backstop: file paths matching sensitive surfaces
    (auth/payment/crypto/keystore/binder/…) force `security` routing in
    plain JS even when the plan parser missed the flag.
- **Reviewers never dispatch subagents** (upstream superpowers 6.3.0
  #2059). All four reviewer agent templates (Claude `.md` + Codex `.toml`)
  now carry the contract: a reviewer-spawned reviewer duplicates a review
  seat at full baseline cost and its verdict counts for nothing.
- **Plan header carries `Spec:` and `Global Constraints`** (upstream
  superpowers 6.3.0 #2086). The gor-execute setup parser has extracted both
  since 0.4.0, but the writing-plans template never required them — plans
  built from the template came through with an empty spec pointer and empty
  constraints.

## 0.4.1 — 2026-08-26

Run `gor-mobile repair` in each repo to pick up the reworked
`/gor-execute` template.

- **`/gor-execute` token diet.** A dogfood run spent 2.3M tokens / 40 agents
  on a ±39-line diff — nearly all of it the ~50k-token session baseline every
  agent pays. Three cuts:
  - Compact path for small tasks (non-security, non-design, ≤ 6 files): one
    implementer that reads its own task brief, plus an independent
    verification run with a fix loop (cap 3). Per-task snapshot, packaging,
    review, and checkpoint are skipped — the nested final `/gor-review` gate
    still covers the whole accumulated diff. Security, design, and wide
    tasks keep the full per-task pipeline.
  - The per-task `checkpoint` agent (a whole ~35k-token agent to append one
    progress.md line) is replaced by a single progress writer in Final.
  - Script-runner agents (prep, verify, package, snapshot) are pinned to
    Haiku — they run a command and relay output; the session model was paying
    Fable prices for it.

## 0.4.0 — 2026-08-26

Run `gor-mobile repair` in each repo and `gor-mobile setup` on the machine —
existing installs will not have the workflows, the permission allowlist,
`workflowSizeGuideline`, or the SDD scripts until both run.

- **`/gor-review` workflow**: a two-pass code review (gor-mobile reviewer +
  Codex, in parallel) installed by `init` into `<repo>/.claude/workflows/`.
  Routing (deep vs standard, adversarial vs plain) is plain JS on scope
  metrics — LOC alone never buys the most expensive Codex mode. `init` also
  writes `workflowSizeGuideline=large` and a workflow permission allowlist
  (git/status/diff/log/symbolic-ref, `ls`, plus an exact-path `node` rule for
  the installed Codex companion script when present) to
  `settings.local.json`, so workflow agents never stall on a permission
  prompt. `doctor` checks the Claude Code version floor (≥ 2.1.154), the
  workflow files, and the allowlist; `uninstall --project` removes exactly
  what it installed.

- **`/gor-execute <plan>` workflow**: the deterministic plan executor —
  per-task implement → verify → combined review → fix-loop (cap 5) →
  breaker, with a nested `/gor-review` run as the final gate. Installed
  alongside `/gor-review` in `<repo>/.claude/workflows/`.
- **SDD scripts** (`sdd-workspace`, `sdd-snapshot`, `task-brief`,
  `review-package`) are now installed to `~/.gor-mobile/scripts` by `setup`,
  so `/gor-execute` can call them by absolute path from any repo.
- The workflow permission allowlist gains `./gradlew`, `android` (device
  control), and an exact-path rule for the `~/.gor-mobile/scripts` directory,
  alongside the existing git/ls/codex-companion entries.
- **Claude project installs no longer ship the six orchestration skills**
  (`subagent-driven-development`, `executing-plans`, `requesting-code-review`,
  `receiving-code-review`, `verification-before-completion`,
  `dispatching-parallel-agents`) — superseded by `/gor-execute` and
  `/gor-review`. Codex installs keep the full set. The brainstorm → spec →
  plan chain loses its spec-approval pause on Claude (single human stop =
  plan approval); the prompt-submit reminder routes review/execute requests
  to the workflows instead of the removed skills. `gor-mobile repair` removes
  the six from existing Claude installs.

- **`debroid` integration** (optional runtime Android debugger —
  https://github.com/PatilShreyas/debroid): `doctor` detects the binary and
  checks its command contract (`launch`, `attach`, `break`,
  `catch-exception`, `pause-state`, `inspect`, `set-var`, `resume`) the same
  way it validates the android CLI — a capability contract, not a version
  pin. `setup` gains a consent-gated install step (off by default, `--yes`
  never installs unattended) that offers the official install script when
  the binary is missing. `init`/`repair` copy debroid's own
  `~/.debroid/skills/debroid-cli` skill into the project's skills dir when
  present. The `systematic-debugging` skill gains a runtime-evidence phase:
  when a bug reproduces on a device/emulator and debroid is installed, gather
  breakpoint/exception-trap/variable-mutation evidence before falling back to
  the static-reading path.

## 0.3.6 — 2026-08-04

Run `gor-mobile repair` in each repo — it moves the MCP registration out of the
working tree.

- **The Developer Knowledge MCP server left the repo.** It is now registered in
  Claude Code's *local* scope — `~/.claude.json`,
  `projects["<repo>"].mcpServers` — instead of `<repo>/.mcp.json`. Nothing
  gor-mobile provisions lands in the working tree anymore: the project half is
  `.claude/` plus `.gor-mobile/`, both already local-ignored. Local scope also
  drops the approval dance — no `enabledMcpjsonServers` entry, no "pending
  approval" until the repo is trusted. `${GOOGLE_DEVELOPER_KNOWLEDGE_API_KEY}`
  still expands from `~/.claude/settings.json` `env` (measured on Claude Code
  2.1.221: the header reaches the server resolved), so the key keeps living in
  the harness config and only there.

- **Migration is automatic.** `init`, `repair` and `mcp` take the server out of
  a pre-0.3.6 `<repo>/.mcp.json`, delete the file when nothing else is in it,
  drop its `.git/info/exclude` line and clear the `enabledMcpjsonServers`
  leftover. A server in that file that gor-mobile did not write (not in
  `marker.json` `managed_mcp`) keeps the file alive and stays in it. `doctor`
  reports a repo that still has the old file. `uninstall --project` cleans both
  places.

- The project key in `~/.claude.json` is the symlink-resolved repo path, which
  is what Claude Code reads back; `CLAUDE_CONFIG_DIR` moves the file out of
  `$HOME` and is honored.

## 0.3.5 — 2026-08-03

Requires `gor-mobile repair` — templates changed.

- **The project marker moved into the workspace folder:**
  `<repo>/.gor-mobile.json` → `<repo>/.gor-mobile/marker.json`. Everything
  gor-mobile writes per repo now lives in two directories instead of leaking a
  dotfile into the project root. `init` and `repair` migrate an existing repo
  in place — the old file is read, rewritten to the new path, deleted, and its
  now-redundant `.git/info/exclude` line removed (`.gor-mobile/` covers it).
  `doctor` reports a not-yet-migrated repo and points at `repair`. Both hooks
  still recognize the root marker during the walk-up, so a repo keeps working
  until it is repaired. `uninstall --project` removes the marker and the
  `.gor-mobile/` directory only when nothing else is left in it — plans, specs
  and workspaces are the user's files.

- **Second documentation source: Google's Developer Knowledge MCP server.**
  `setup` and `init` register `google-developer-knowledge`
  (`https://developerknowledge.googleapis.com/mcp`) — Firebase, Google Cloud,
  Maps and Play Services docs, the corpora `android docs` does not cover.
  `setup` owns the machine half (a masked key prompt plus the
  `~/.codex/config.toml` table); `init` owns the project half
  (`<repo>/.mcp.json` with a `${GOOGLE_DEVELOPER_KNOWLEDGE_API_KEY}` header and
  an `enabledMcpjsonServers` approval in `settings.local.json`, both excluded
  from git). The new `gor-mobile mcp` command re-runs the wizard step, prints
  Google's three-step guide and opens the Cloud Console pages on confirmation,
  and rotates the key.

- **The API key never touches a shell profile.** It is stored in each harness's
  own config — `~/.claude/settings.json` `env` for Claude, `http_headers` in
  `~/.codex/config.toml` for Codex — so an agent launched from the Dock sees it
  too. Project-scoped `settings.local.json` `env` does not feed `${VAR}`
  expansion in `.mcp.json`; user scope does. The key is never echoed, never
  logged, and cannot be passed as a CLI flag. `uninstall` clears both copies.

- **Rung 1 of the ground-truth ladder splits by domain.** `android docs` stays
  the entry point for Android SDK / Jetpack; the MCP server covers the rest of
  Google; non-Google libraries still go to their own release notes for the
  pinned version. `gor-mobile-using-android-cli` and the
  `systematic-debugging` overlay changed — run `gor-mobile repair`.

- **Nothing you wrote by hand gets overwritten.** A `.mcp.json` that does not
  parse is left byte-for-byte alone by `init`, `repair`, `mcp` and
  `uninstall`, each of which now says so and points at the file instead of
  writing a fresh config over the team's servers. A key pasted into the managed
  `~/.codex/config.toml` table is the third place the CLI looks for it, after
  `$GOOGLE_DEVELOPER_KNOWLEDGE_API_KEY` and `~/.claude/settings.json` — so
  `repair` keeps it instead of reverting the table to the variable shape. A
  value that is not key-shaped (`[A-Za-z0-9_-]+`) is refused at the prompt
  rather than written into TOML that would break the rest of the file.
  `repair` and `mcp` now add `.mcp.json` to the repo's local git exclude, which
  only `init` did; `mcp` no longer stamps the marker version, so `doctor` keeps
  telling you when the repo's assets are older than the CLI.

## 0.3.4 — 2026-07-27

Requires `gor-mobile repair` — templates changed.

- **Plan artifacts get a lifecycle: checkpoint migration + retention TTL.**
  `repair`/`init` migrate legacy flat checkpoints
  (`.gor-mobile/state/<plan>.progress.md` → `state/<plan>/progress.md`,
  never overwriting a live workspace checkpoint) and stamp
  `artifact_ttl_days: 30` into `.gor-mobile.json`. The SessionStart hook
  now runs a retention sweep before injecting the checkpoint pointer:
  plans, specs, and workspaces untouched for `artifact_ttl_days` (0 = off)
  are deleted, so finished plans stop accumulating as dead weight.
  Freshness is linked per plan slug — a fresh plan file keeps its
  workspace, a fresh workspace keeps its plan, and specs referenced by a
  fresh checkpoint survive even though specs are read, not rewritten. The
  sweep reports itself in the injected context; `doctor` prints the
  artifact inventory (counts, oldest age, TTL in effect) and warns about
  unmigrated flat checkpoints.

- **SDD reviewer dispatches: no pre-judging, no filler directives, no
  redundant test runs.** Three upstream dispatch rules land in the skill
  body's Reviewing a Task and, pointedly, in the overlay's hand-assembled
  combined-review prompt: never instruct a reviewer to ignore or downgrade
  a specific issue ("do not flag", "don't treat X as a defect", "at most
  Minor", "the plan chose" in a draft prompt = pre-judging to dodge a
  review loop — suspected false positives get raised and adjudicated in
  the loop instead); no open-ended directives ("check all uses") without a
  concrete task-specific reason; and no asking the reviewer to re-run the
  Gradle verification the orchestrator already ran green.

- **SDD artifacts travel as files: task briefs, report files, review
  packages.** Ported the upstream superpowers file-passing design and
  adapted it to the no-commit model. Four scripts land in the SDD skill:
  `scripts/sdd-workspace` (per-plan artifact dir
  `.gor-mobile/state/<plan-basename>/`, self-ignoring `.gitignore` at
  `state/`), `scripts/task-brief` (extracts one task's text from the plan
  into a file — fence-safe awk), `scripts/sdd-snapshot` (snapshots the
  working tree as a git tree object via a scratch index — no commit, no
  ref change, real index untouched), `scripts/review-package` (stat +
  `-U10` diff between two tree-ish into one file). Dispatches carry paths,
  not content: the implementer reads a brief and writes a full report
  file, returning one status line; reviewers and fix-round re-reviews get
  the brief, the report, and a review package whose range is
  snapshot..snapshot — a task touching a file an earlier task also touched
  still gets an exact diff of its own changes, even though all diffs
  accumulate uncommitted. The checkpoint moves into the plan workspace:
  `.gor-mobile/state/<plan>/progress.md` (was flat `<plan>.progress.md`;
  the SessionStart hook and the skills read both, new writes use the new
  path). The skill body now states the principle driving all of this:
  everything pasted into a dispatch prompt — and everything a subagent
  prints back — stays resident in the controller's context for the rest
  of the session.

- **SDD fix loop gets a breaker: 5 rounds max, scoped re-review.** The
  skill body's fix cycle was unbounded — "repeat until approved", no
  counter, no exit when reviewer and implementer disagree. Ported from
  upstream superpowers v6.2.0 (ebdd4ec): rounds 1-3 resume the same
  implementer (context intact), rounds 4-5 dispatch a fresh one a tier up
  with "a prior implementer attempted this N times" framing; every round
  ends with a scoped re-review (new `re-review-prompt.md` — per-finding
  ADDRESSED/NOT ADDRESSED verdicts, "attempted is not addressed",
  out-of-scope observations deferred instead of extending the loop); at
  round 5 the controller adjudicates each open finding — parked with a
  recorded ruling or BLOCKED to the human. The overlay maps it to
  gor-mobile: re-review = `gor-mobile-code-reviewer` (haiku for
  non-behavioral fixes, Codex `low`/`medium`), escalation follows the
  review-tier ladder (haiku → sonnet → session model; Codex effort
  low → medium → high), bookkeeping lands in the
  `.gor-mobile/state/<plan>/progress.md` checkpoint, and scoping is by
  the fix-range review package, not commit ranges (no-commit override
  stands). Every
  re-review dispatch carries the task's `Conforms to:` reference files —
  the reviewer's examples tripwire is dispatch-proof and would otherwise
  flag a spurious review-context defect each round. The template's test
  demands are replaced by the orchestrator-run Gradle verification, which
  must be green before the re-review dispatches.

- **`find-polluter.sh` actually finds tests now.** The old script fed the
  documented pattern (`src/**/*.test.ts`) straight to `find . -path`, which
  emits `./`-prefixed paths — nothing matched, `echo "" | wc -l` reported
  "Found 1", and the bisection walked an empty set. Synced with upstream
  superpowers HEAD, which fixes all three at once: strips a leading `./` from
  the pattern, adds an `-o` branch with `**/` collapsed (so `src/top.test.ts`
  at zero depth matches too), and computes `TOTAL=0` for an empty list.

- **Hook commands survive paths with spaces; Windows gets `shell: "bash"`.**
  All four command builders (`SessionStart`, `UserPromptSubmit`, `PreToolUse`
  in `settings-merge.ts`, plus the statusLine one in
  `settings-statusline.ts`) now quote the script path and the Codex
  `GORM_SKILLS_DIR` value — a `$HOME` like `/Users/Sergey Gorban` used to
  split the command. Claude hook entries additionally carry `shell: "bash"`
  (documented hook-schema field): on Windows Claude Code resolves the command
  in Git Bash instead of PowerShell/cmd.exe, which both mangle the quoting;
  older Claude Code versions ignore the key. Run `repair` to rewrite the
  installed entries.

- **`using-superpowers` synced with upstream superpowers 6.2.0.** The skill
  body picks up the upstream rewrite: the dot-digraph, "Skill Types",
  "Instruction Priority" ladder and per-platform "How to Access Skills"
  sections are gone; "before entering plan mode → brainstorm first" is now
  stated in prose. Kept gor-mobile edits: "skip this skill" for subagents,
  "This is not optional", and a Platform Adaptation section naming both
  install targets (Claude Code + Codex CLI) instead of the upstream
  `references/*.md` pointers (those reference skills gor-mobile does not
  ship). Fixes the stale "gor-mobile targets Claude Code only" claim.

- **Reviewer agents no longer demand test coverage.** The unconditional
  "Assess test coverage and quality of test implementations" bullet — a TDD
  leftover the 0.3.3 scrub missed — becomes "if the change includes tests
  (written only on explicit user request in this workflow), assess their
  quality; do not flag missing test coverage". Applied to all four carriers:
  `templates/agents/gor-mobile-code-reviewer{,-deep}.md` and their Codex TOML
  mirrors.

- **`writing-plans` body is test-free, not overlay-overridden.** The upstream
  TDD scaffolding is removed from the body itself: "DRY. YAGNI. TDD." loses
  TDD (twice), the 5-step failing-test granularity example and the Task
  Structure template collapse to Implement → Verify → Commit (no `Test:` file
  line). The overlay's "No test steps by default" section drops the now-false
  "the body hardcodes Step 1: Write the failing test — overrides this"
  framing; the explicit-user-request exception and the Red Flag stay. The
  `executing-plans` overlay guard now attributes stray failing-test steps to
  pre-TDD-removal or external plans instead of "the upstream body's template".

### Added
- `gor-mobile-compose-internals` skill content: distilled digest (`SKILL.md`), 7 references (recomposition, stability, snapshot state, side effects, modifiers/phases, layout/semantics, state hoisting), 6 Kotlin example files — installed into both targets. The source book is not shipped: `book/` is gitignored and nothing from it is redistributed verbatim.
- Compose anchors across the flow: session-start addendum, `Compose rules:` plan gate in the writing-plans overlay, implementer/quality-reviewer mandates, Compose checklist in both reviewer agents (`.md` + Codex `.toml`).

## 0.3.3 — 2026-07-24

Requires `gor-mobile repair` — templates changed: the TDD skill is removed,
both hook scripts and the ast-index overlays are updated.

- **TDD removed — no tests unless the user asks.** Delete the
  `test-driven-development` skill and its applicability gate. The
  `writing-plans` / `executing-plans` / `systematic-debugging` /
  `subagent-driven-development` overlays flip from "route through the TDD gate"
  to "no test steps by default, only on explicit user request", and
  `requesting-code-review` drops the gate reference. The RED-GREEN-REFACTOR
  metaphor is scrubbed from the upstream bodies that named the deleted skill
  (`writing-skills`, `testing-skills-with-subagents`, `using-superpowers`,
  `systematic-debugging` Phase 4, `verification-before-completion`, the
  implementer prompt) → BASELINE→WRITE→HARDEN. Review-tiering is preserved but
  decoupled from the gate: the haiku downgrade now keys off the inline
  "non-behavioral (wiring/DI/resources/UI-flag)" category. README skill
  registry updated (5 → 4 phase overlays).
- SessionStart refreshes a stale ast-index before the session's first request
  and reports it to context only when there was something to fix, with counts
  of changed and deleted files. The parse reads the indexer's own stdout
  (`Updated: <total> files (<changed> changed, <deleted> deleted)`), not the
  stderr line the block discards — an earlier draft grepped that discarded line,
  so the note could never fire against the real binary while every stub passed.
- `update` and `doctor` refresh the index too and report its freshness. The
  freshness helper bounds the indexer at 10s so a wedged indexer can't hang
  either command.
- guard: bare-identifier alternation (`a|b|c`) no longer passes as a "regex".
  It was a documented bypass, and the most structural form available — an
  aggregate count over it was easy to pin on a single branch. Now denied
  (dialect-aware), with a substitute one-request-per-symbol command.
- ast-index overlay: `usages` and `callers` default to a 50-result limit and
  print the clipped number as the total — use `--limit 1000` for the real
  count. Plus the DB-vs-grep subcommand split corrected against ast-index 3.38.0
  (only `usages` tags its Time line indexed/grep; the other seven never do) and
  two blind spots: an empty `symbol` means "not a project symbol", and `usages`
  misses occurrences inside the defining file.
- `init` no longer installs silently into any folder: a foreign ecosystem
  (`package.json`, `Cargo.toml`, …) is refused, an empty folder asks for
  confirmation. Override with an explicit `--platform`.

## 0.3.2 — 2026-07-17

Review pipeline: fewer dispatches, no pinned Opus.

- Per-task review is now ONE combined dispatch — spec compliance + code
  quality as two sections of a single `gor-mobile-code-reviewer` pass, the
  task's `Conforms to:` reference files attached once. The separate
  spec-reviewer subagent is gone. On a 5-task plan: 12 review runs → 7.
- The final full-implementation review dispatches the **deep** reviewer with
  a cross-task focus (consistency between tasks, architecture drift,
  duplication) instead of re-reviewing the whole diff a second time at
  per-task altitude. Codex still runs exactly once per plan, at this gate.
- `gor-mobile-code-reviewer-deep` runs on the session's main model
  (`model: inherit`) instead of pinned `opus` — complex stages follow
  whatever model the user set as their default. Prose "(Opus)" orchestrator
  references across overlays replaced with "(session model)".
- New surface tier: tasks whose TDD gate returned "not warranted" get a
  `haiku` review (Codex: effort `low`) with a reduced checklist
  (allowed-paths, compiles, diff shape).
- Codex parity documented in the overlays: haiku → `low`, sonnet →
  `medium`, session model → `high`; the standard reviewer TOML now pins
  `model_reasoning_effort = "medium"` explicitly.
- fix: the `/compact` offer at the plan→execution seam never surfaced — it was
  a conditional one-liner appended after the body's Execution Handoff, so the
  model reproduced the stock two-option handoff and skipped it (same
  optional-step leak as v0.2.5). Replaced with a hybrid clear-context handoff:
  - `init`/`repair` enable `showClearContextOnPlanAccept` in the repo's
    `settings.local.json` (tracked in `.gor-mobile.json` `managed_settings`,
    removed on `uninstall --project` unless the user already had it on).
  - The writing-plans overlay replaces the Execution Handoff: checkpoint
    written unconditionally, then `EnterPlanMode`/`ExitPlanMode` with a
    handoff card — Claude Code's plan-approval dialog offers "Yes, clear
    context" first and the harness clears exactly once, zero manual steps.
  - Fallback when plan-mode tools are unavailable: a two-option
    AskUserQuestion dialog ("Clear context & execute" / "Execute without
    clearing") ending the turn with a one-line "run `/clear` now". Codex: the
    same two options as a plain-text question, clear analogue `/compact`.
  - The SessionStart hook gained a strict `clear` branch: a checkpoint
    fresher than 60 min rehydrates execution from Task 1 (stale checkpoints
    on unrelated `/clear` stay a soft pointer), and the marker walk-up now
    also runs in Codex mode so the checkpoint block works after a Codex
    compaction.

Templates changed — run `gor-mobile repair` (and re-run `gor-mobile init`
in each initialized repo) to pick up the new skills/agents.

## 0.3.1 — 2026-07-14

- fix: `gor-mobile init --dry-run` no longer requires `gor-mobile setup` first.
  Dry-run describes the planned actions and only warns when the machine is not
  set up (previously it hard-exited). Fixes the CI smoke that broke on the
  removed `--skip-sanity` flag; the smoke now covers `setup --dry-run` +
  `init --dry-run`.

## 0.3.0 — 2026-07-14

Breaking: the Claude workflow installs **per-project**, not into `~/.claude`.
The old global install loaded 14 skills + 2 agents + 3 hooks into *every*
Claude session (mobile or not); measurements drove the split. Two levels now:

- **`gor-mobile setup`** — once per machine. Everything machine-wide: android
  CLI (hard-mandatory), ast-index soft-check, rules pack + hook scripts →
  `~/.gor-mobile/`, optional Claude status line, and the Codex user-level
  install (unchanged — Codex has no project scope).
- **`gor-mobile init`** — once per repo, from its root. Writes
  `.claude/skills/`, `.claude/agents/`, `.claude/settings.local.json` (hooks +
  `superpowers@claude-plugins-official: false`), and a `.gor-mobile.json`
  marker; adds `.claude/`, `.gor-mobile/`, `.gor-mobile.json` to
  `.git/info/exclude` so the
  install never shows up in `git status`. Idempotent (re-run = refresh).
  Works in an empty folder (offers `git init`, asks the platform).
  `--platform android|ios`, `--plugins figma,swagger-android,…`.

Other changes:

- **`gor-mobile migrate`** — removes a v0.1.x–v0.2.x global install (skills,
  agents, managed hooks, `CLAUDE.md`/`AGENTS.md` sections, managed MCP) from
  both `~/.claude` and `~/.codex`. Keeps `~/.gor-mobile` (rules pack) and asks
  before removing a status line. Idempotent.
- **Legacy guard**: every command detects a leftover v0.2.x global install and
  prints a migration banner; `init`/`doctor`/`repair`/`update` refuse to run on
  top of it until `gor-mobile migrate` clears it.
- **`doctor`/`repair`/`uninstall` are two-mode**: machine (`~/.gor-mobile`,
  Codex) + project (the repo in the current directory). `uninstall --project`
  clears one repo; `uninstall --machine` clears user homes + `~/.gor-mobile`.
- No CLAUDE.md managed section in project mode — the former workflow pointers
  are injected by the SessionStart hook. The `detect-mobile-context.sh`
  heuristic detector is gone: an explicit `init` marker replaces context
  guessing. `repair` no longer prunes MCP.
- The `enable` command is removed (`init` writes the marker now).
- **Context compaction discipline.** Process skills write a ground-truth
  checkpoint to `.gor-mobile/state/<plan>.progress.md` at every safe boundary
  (plan written, each verified task, review outcome); the SessionStart hook
  reads `source` and, on `compact`/`resume`, injects a re-hydration block
  pointing at the checkpoint. Any compaction — yours or Claude Code's blind
  auto-compact — becomes lossless: no completed verified work is lost.
  Requires `gor-mobile repair` (refreshes the hook + skill overlays).
- **Codex review runs once, at the end.** Per-task / per-checkpoint code-quality
  reviews in `subagent-driven-development` and `executing-plans` now dispatch the
  gor-mobile reviewer directly (no Codex); the Codex second opinion fires exactly
  once, at the final full-implementation review on the finished diff. Removes the
  per-task Codex passes that drove large token/time overrun. `executing-plans`
  gains an explicit final-review gate so Codex still runs once there. Requires
  `gor-mobile repair`.

**Migrating from 0.2.x**: `brew upgrade gor-mobile` → `gor-mobile migrate` →
`gor-mobile setup` → `gor-mobile init` in each mobile repo. Existing installs
must run `gor-mobile setup` to refresh `~/.gor-mobile/templates`.

## 0.2.9 — 2026-07-08

- feat: **Examples-first is now a throughline, not a habit.** Field failure
  (mirror of the 0.2.7 docs-first saga, but for *internal* conventions): a
  plan session read `core.md`/`architecture.md` but only the *index* of the
  canonical examples — never `ExampleDataSource.kt` itself — and designed a
  datasource around a backend retry-protocol instruction instead of the
  pack's one-line datasource shape. The review loop could not catch it:
  reviewers verified against the plan, and the existing
  `subagent-driven-development` mandate to pass layer examples to
  implementers was skipped silently (mandate with no verifiable artifact and
  no receiving-side check). This release threads an **examples-first
  ground-truth contract** — the internal twin of docs-first (docs-first owns
  external API signatures; examples-first owns internal placement and shape)
  — through the whole pipeline:
  - `brainstorming` and `writing-plans` overlays gain MANDATORY
    examples-first gates: read the example `.kt` files themselves (not the
    index) for every touched layer; every layer-touching plan task carries a
    verifiable artifact line per touched layer, its path taken verbatim
    from the pack's `index.json` (`Conforms to:
    examples/<layer>/<File>.kt` in the default pack).
  - **Precedence rule** everywhere: external requirements (backend contract,
    ticket, vendor doc) define *behavior*; pack conventions define
    *placement and shape*. Retry logic ships — in the UseCase; the
    datasource stays canonical. Genuine incompatibility → STOP and ask the
    user, never a silent layer redesign.
  - **Absence ladder** (packs are user-replaceable; examples are optional):
    no matching pack example → ground in project precedent
    (`Conforms to (project precedent): <repo paths>` via ast-index) → no
    precedent either → ask the user (`Shape per user: <summary>`). Never
    fabricate a canonical shape from memory of the default pack.
  - `subagent-driven-development`: reference files become a REQUIRED block
    of layer-touching implementer prompts (resolved from the artifact lines
    against the pack root); the spec-compliance reviewer gets the same files
    and checks canonical shape, not just plan fidelity.
  - `requesting-code-review`: layer examples matching the diff (1–3 per
    layer) are loaded into the gor-mobile reviewer's `<review-prompt>`; the
    Codex pass documents its real channel — example paths fold into the
    `adversarial-review` focus phrase, and plain `review` relies on union
    coverage with the gor-mobile pass (its CLI accepts no custom prompt).
    Absence-ladder references (project-precedent files, `Shape per user:`
    lines) travel into the review context too.
  - Reviewer agents (`gor-mobile-code-reviewer{,-deep}` + Codex TOML
    mirrors) gain a **canonical-examples tripwire**: the reviewer runs its
    own `examples/index.json` check; matching examples missing from the
    review context → review-context defect (Important), flagged first among
    the Important findings, then self-repaired by reading the examples
    directly — and a
    false `Canonical examples: none for this diff` claim is part of the
    defect, not a waiver. Absence-ladder references
    (project precedent / `Shape per user:`) get the same receiving-side
    check. A skipped orchestrator mandate is now visible and
    self-correcting.
  - `executing-plans`: the sibling dispatch flow carries the same
    reference-files contract as `subagent-driven-development` — and the
    `test-driven-development` GREEN dispatch resolves its reference files
    from the same artifact lines: all three execution routes are armed.
  - Spec- and plan-document reviewer prompts gain an **Examples grounding**
    checklist row (mirroring 0.2.7's Docs grounding), so a missing artifact
    line is caught at the producing stage, not first at dispatch.
- feat: **ast-index guard — the grep-bypass leak is closed mechanically.**
  Field failure: usages of extension functions were counted with `grep`
  "по инерции" despite six preference-framed ast-index mandates — grep
  found 14 usages where `ast-index usages` finds 24, and `.toPriceFormat()`
  was missed entirely; an undercount carries no marker of wrongness, so no
  prose reviewer can catch it. Unlike previous leaks this one is
  mechanically interceptable, so the fix is a hook, not a seventh mandate:
  a new managed **PreToolUse** hook (`ast-index-guard-hook.sh`; matcher
  `Grep|Bash` on Claude, `Bash` on Codex — Codex ships stable PreToolUse
  with the same exit-2 deny contract but has no Grep tool and intercepts
  only simple shell commands, so the prose contour stays as its backstop)
  **denies** bare-identifier greps in
  ast-index-initialized repos (`.claude/rules/ast-index.md` marker) and
  prints the substitute `ast-index usages/symbol/implementations` command.
  Strictly fail-open where denying would be wrong: literals and resource
  searches (`R\.string\.foo`, globs into `res/`), quoted phrases,
  pattern-less modes (`rg --files`), repos whose ast-index binary is
  missing, and compound commands whose leading segment isn't itself a
  bare-identifier grep — while a structural grep piped to `head`/`wc -l`
  still denies; any parse issue passes. Prose contour hardened to MANDATORY
  (ast-index overlay, CLAUDE.md snippet) and
  `verification-before-completion` gains the counting anchor: "N usages"
  claims are valid only from ast-index. Covered by
  `test/ast-index-guard.test.sh` (deny/allow/fail-open fixtures) in
  `npm test`.
- fix: **Codex reviewer sessions no longer deadlock on — or recurse into —
  the managed `AGENTS.md` section.** Two field failures from one root: the
  section body installed into `~/.codex/AGENTS.md` was a verbatim copy of
  the Claude one, addressed to every Codex session without distinction.
  (1) `adversarial-review` read "Use the `Skill` tool for all workflow
  steps", found no Skill tool in the Codex harness, and refused to review
  at all (`[high] Review blocked by unavailable required workflow tool`,
  zero diff lines read) — exactly on the deep/security passes that escalate
  to adversarial. (2) Plain `review` obeyed the two-pass mandate it found in
  the installed `requesting-code-review` skill and attempted to launch
  codex-companion *from inside* the Codex reviewer session — a recursion
  vector stopped only by an accidental sandbox exit 1, not by design. The
  Codex target now gets its own section body
  (`templates/agents-md-snippet-codex.md`, selected via
  `TargetSpec.instructionsSnippet`): the Skill-tool imperative becomes
  "follow the skills; no skill tool → read the `SKILL.md` directly", and a
  subordinate-session carve-out tells dispatched reviewer/executor sessions
  to do the dispatched job directly and NEVER invoke codex-companion from
  inside a Codex session. Section markers are unchanged — `repair`/
  `uninstall` still locate old installations.

Existing users: run `gor-mobile repair` to refresh the skill overlays,
reviewer agents, the Codex `AGENTS.md` managed section, and install the new
PreToolUse guard hook.

## 0.2.8 — 2026-07-02

- fix: **Greenfield "new app" sessions no longer let a co-installed plugin
  hijack the workflow.** When a user starts a brand-new project in an empty
  directory and describes the app without naming a platform (e.g. "начинаю
  делать приложение для изучения слов… составь план"), `detect-mobile-context`
  returned *not-mobile* (no gradle/xcode markers yet, no `android`/`kotlin`
  keyword in the prompt), so both gor-mobile hooks stayed silent. With the
  upstream `superpowers` plugin also installed, its ungated SessionStart
  injection was then the only skill-steering present and the model invoked
  `superpowers:brainstorming` — bypassing the entire gor-mobile overlay layer
  (docs-first gate, android-cli mapping, no-auto-commit, `.gor-mobile/specs`).
  The detector now has a **third verdict** for exactly this case: build intent
  in a greenfield dir with **no** platform word of any kind (neither mobile nor
  clearly non-mobile) → *ambiguous* (exit 2). The `UserPromptSubmit` hook then
  injects a **platform-check directive** instead of staying silent: it tells the
  model to ASK the user which platform, then route Android/iOS/mobile →
  gor-mobile-\* skills (and drop a `.gor-mobile.json` marker so later turns are
  deterministic), anything else → the user's general workflow (e.g. superpowers).
  Detection is also broadened with safe mobile keywords the old regex missed —
  Cyrillic `андроид`/`котлин`/`свифт`, plus `apk`, `flutter`, `xcode`, `мобильн`,
  `play store` / `app store`. Non-mobile and established projects stay silent as
  before (guarded by an `is_greenfield` check). New `detect-mobile-context`
  tests cover the flashcards scenario and the guards.
- feat: **Debug workflow is docs-first too.** Extends the 0.2.7 docs-first
  throughline into `systematic-debugging`: before forming a hypothesis or
  proposing a fix for anything touching a framework/library/vendor component,
  the overlay now requires reading how it is *supposed* to behave from
  authoritative sources (official docs via `android docs` → resolved artifact →
  source for behavior, per the ground-truth contract in `using-android-cli`) —
  not from training memory. The Phase 3 hypothesis becomes "the docs say X must
  be Y; the code does Z" instead of a remembered guess, with a Red Flag against
  fixing a library symptom from memory.

Existing users: run `gor-mobile repair` to refresh the hooks and skill overlays.

## 0.2.7 — 2026-07-01

Acts on field recommendations from an ARU-8929 session (media3 Compose video
block). Two structural fixes plus three smaller ones — all additive overlay /
prompt prose, no mechanism change.

- feat: **Docs-first is now a throughline, not a habit.** The recurring failure
  was designing/planning/coding against an SDK API from training memory —
  a knowledge-cutoff library (media3 1.10.1) drifts ahead of memory, so the
  first design proposed an XML `PlayerView` and missed a ready-made
  `media3-ui-compose` composable already on the classpath. There was no gate
  forcing real documentation before describing *how* to build a feature. This
  release threads a single **Docs-first ground-truth contract** through the
  whole pipeline:
  - `using-android-cli` gains the contract as the **single source of truth** —
    a ground-truth ladder (official SDK/vendor docs → resolved-artifact
    signatures via `~/.gradle/caches` + `javap -p` when docs lag the pinned
    version → source/decompiled read for *behavior*, since prose like "handles
    aspect ratio" ≠ runtime behavior) plus a Red-Flag table. `android docs` is
    promoted from a Research option to a mandatory precondition.
  - The `brainstorming` (spec) and `writing-plans` (plan) overlays gate on that
    contract per phase: the spec must **cite the source** for every external API
    it commits to; every plan step coding against an SDK API must carry the
    verified signature *and* its source. Designing/planning from memory is
    forbidden.
  - The `subagent-driven-development` overlay propagates the doc-verified
    signatures into the implementer prompt, so the subagent codes against cited
    shapes rather than re-deriving them from memory.
  - Enforcement is anchored deterministically at the review gates: the
    **spec-** and **plan-document reviewer** prompts now check "Docs grounding"
    and flag any external API used without a cited source — so the principle
    can't quietly evaporate as prose between phases.
- fix: **Complete the Codex second-opinion wiring across every review entry
  point.** 0.2.5 made the Codex pass fire reliably — but only for reviews driven
  *through* `requesting-code-review`, where the Codex mandate overlay lives. The
  per-task review in `subagent-driven-development` dispatches
  `Agent(gor-mobile-code-reviewer)` straight from `code-quality-reviewer-prompt.md`,
  never touching that overlay, so the Codex pass was silently skipped whenever
  review was driven from the subagent-driven / executing-plans flow (exactly
  what the 06-25 session hit, post-0.2.5). Now: the `requesting-code-review`
  overlay is marked the single source of truth for Codex and states the
  two-pass Definition of Done applies to **every** entry point; the
  `subagent-driven-development` and `executing-plans` overlays route their
  code-quality review **through** `Skill(gor-mobile-requesting-code-review)`
  instead of a bare Agent dispatch; and `code-quality-reviewer-prompt.md` carries
  a point-of-use MANDATORY header telling the model to detect `$CODEX_COMPANION`
  first and run the pass in the same step. (A deterministic Stop-hook backstop
  is deliberately deferred — it needs its own design.)
- fix: **Plan decomposition respects compile-coupling.** Adding a variant to a
  `sealed`/`enum` read by an exhaustive `when` breaks compilation of every such
  `when` immediately, so the type producer and its mandatory branches are
  compile-coupled and must live in one task (or be sequenced so each task still
  compiles). The `writing-plans` overlay states the rule; the plan reviewer
  watches for the split. Closes the case where an executor was forced outside
  its allowed-paths to keep the build green.
- fix: **Implementer fidelity.** The `subagent-driven-development` overlay now
  instructs the implementer prompt to reproduce calls exactly — matching
  signatures and **not** simplifying modifier chains or dropping parameters
  (e.g. keeping `.padding(horizontal = 16.dp)`), and the spec reviewer compares
  modifier chains / argument lists against the plan verbatim.
- fix: **Figma reads stay narrow.** The `brainstorming` overlay notes to request
  a specific screen/block **node-id** rather than a root node — `get_metadata`
  on a root can overflow context and a root screenshot returns dozens of mockups
  with little signal.

Existing users: run `gor-mobile repair` to refresh the skill overlays and
prompt templates.

## 0.2.6 — 2026-06-22

- fix: **Make the TDD applicability gate actually govern every entry point.**
  The gate that decides whether a change needs a test (UI-flag / wiring →
  *not warranted*) lived only inside the `test-driven-development` overlay, so
  it ran **only if** an agent voluntarily invoked that skill. Meanwhile
  `systematic-debugging` Phase 4 ("Create Failing Test Case — MUST have before
  fixing") and `writing-plans` ("Step 1: Write the failing test") mandate a
  test **unconditionally**. Asymmetry → leak: under load an agent reads the
  hard "MUST", writes a failing test inline, and never opens the door where the
  gate would have said *skip it* — even reshaping a pure-UI bug into a new
  shared seam just to have something unit-testable. This closes the leak at
  every entry point: `systematic-debugging` Phase 4 now makes running the gate
  **MANDATORY before any failing test** (with a Red Flag against the
  "the skill said MUST" bypass and against fabricating a seam); a new
  `writing-plans` overlay bakes the gate's *verdict* into each task instead of a
  blanket test step (and drops baked-in `git commit` steps, per the
  no-automatic-git policy); `executing-plans` and `subagent-driven-development`
  now treat a plan's hardcoded test step as subordinate to the gate; and the
  `test-driven-development` overlay is marked the single source of truth those
  skills route through, with an explicit "gate the minimal fix, not a reshaped
  one" clause. No mechanism changed — the gate already existed; this is a
  prominence/routing fix so it fires without a user nudge. Existing users: run
  `gor-mobile repair` to refresh the skill overlays.

## 0.2.5 — 2026-06-17

- fix: **Make the Codex second-opinion pass actually fire.** The Codex
  review step added in 0.2.4 was worded as an optional, parenthetically
  conditional appendix buried at the end of the `requesting-code-review`
  overlay, so under load an agent would dispatch the gor-mobile reviewer,
  *announce* it would "also check Codex," and then drift off without running
  it. The overlay now: states up front that a complete review is **two
  passes** (gor-mobile reviewer **and**, when the `codex` plugin is present,
  an independent Codex pass — both, every time); reframes the Codex section
  header and opening as **MANDATORY when `$CODEX_COMPANION` resolves** (the
  only opt-out is the plugin being absent); makes companion detection the
  **first** action of the review rather than a deferred "in parallel later"
  side-quest; and adds a Codex-pass Red Flags block forbidding
  announce-then-skip and reporting findings before the Codex pass returns.
  No mechanism changed — detection and dispatch already worked; this is a
  framing/prominence fix so the step fires without a user nudge. Existing
  users: run `gor-mobile repair` to refresh the skill overlays.

## 0.2.4 — 2026-06-16

- add: **Codex second opinion in code review.** When the OpenAI Codex
  *plugin* (`codex@openai-codex`, distinct from the Codex CLI target) is
  installed, the `requesting-code-review` overlay now runs a second,
  independent review pass through it **in addition to** the gor-mobile
  reviewer — normal changes via `codex review`, deep / security-sensitive
  changes via `codex adversarial-review`, mirroring the Sonnet → Opus
  escalation. It detects the plugin's `codex-companion.mjs` (the `review`
  slash commands are `disable-model-invocation: true`, so the script is
  called directly), picks the working-tree vs branch scope to match
  gor-mobile's no-commit-between-tasks model, merges both reports under the
  existing severity policy, and silently no-ops when the plugin is absent or
  the `codex` CLI is not ready. The Codex pass never replaces the gor-mobile
  reviewer. Existing users: run `gor-mobile repair` to refresh the skill
  overlays.

## 0.2.3 — 2026-06-14

- add: **OpenAI Codex CLI support.** gor-mobile now installs the same
  Android workflow into `~/.codex/` (honoring `$CODEX_HOME`) in addition to
  Claude Code's `~/.claude/`. A new **target** abstraction (`claude` | `codex`)
  threads through `init` / `repair` / `uninstall` / `doctor`. Per target the
  installer writes: hooks into the agent's hook file (`settings.json` for
  Claude, a dedicated `hooks.json` for Codex — identical JSON schema), the
  shared `gor-mobile-*` skills into its `skills/` folder, the two reviewer
  agents in the agent-native format (`agents/*.md` for Claude,
  `agents-codex/*.toml` for Codex), and the managed instructions section into
  `CLAUDE.md` / `AGENTS.md`. MCP-prune is a no-op for Codex (no managed
  servers). The shared hook scripts are target-neutral; only
  `session-start-hook.sh` reads the skills folder, now via a new
  `GORM_SKILLS_DIR` env (full backward compatibility for existing Claude
  installs). Existing users: run `gor-mobile repair` to refresh the hook
  scripts and managed sections.
- add: `--target <claude,codex>` flag on `init`, `doctor`, `repair`, and
  `uninstall`. Without it, `init` auto-detects installed agent homes (interactive
  runs show a multiselect pre-checking the detected ones; `--yes` / non-interactive
  defaults to the detected set, or `claude` when none are found). `repair` /
  `doctor` default to targets carrying a gor-mobile footprint, `uninstall` to all
  detected homes. The wizard is now structured as global steps (deps, Android
  CLI, ast-index, rules) followed by one integration section per target.
- add: **Codex status line.** The wizard now offers a recommended Codex TUI
  status line, written into `~/.codex/config.toml` as
  `[tui].status_line = ["model-with-reasoning", "context-used",
  "five-hour-limit", "weekly-limit", "task-progress"]` plus
  `status_line_use_colors = true`. The two lines are merged surgically (the rest
  of `config.toml` is preserved) and tagged `# gor-mobile`, so `repair`
  refreshes them, `uninstall` removes only ours, and `doctor` reports them; a
  status_line you configured yourself is never overwritten without confirmation.
  Offered interactively, skipped under `--yes` (mirrors the Claude status-line
  step).
- note: `android init` is run bare (it provisions the stock `android-cli`
  skill for **all** detected agents — `--agent` is only valid on
  `android skills install`, not `init`), so Codex picks up the stock skill
  automatically when its home exists.

- change: the `gor-mobile-test-driven-development` gate now classifies
  **on-device-only UI-interaction wiring** as non-behavioral (Q1 = NO → *TDD
  not warranted*): swapping / tuning a pre-built Compose `Modifier` (e.g.
  `debounceClickable` ⇄ `clickable`, ripple, click plumbing, padding,
  arrangement), theming, and `@Composable` layout assembly with no logic of
  its own. A difference you can see only by tapping the running app is not a
  JVM input→output, so a unit test is the wrong tool — these route to
  on-device verification instead of a deferred test-debt note. A boundary
  clause keeps real logic inside a handler (computation, branching,
  validation, a state reducer) behavioral (Q1 = YES). Existing users: run
  `gor-mobile repair` to copy the updated overlay into `~/.claude/`.

## 0.2.2 — 2026-06-03

- change: gor-mobile now proactively keeps the Android CLI current. `init` and
  `repair` run an install-method-aware upgrade (`brew upgrade android-cli` for
  brew casks, `android update` for standalone `~/.local/bin` installs), then
  re-validate the capability contract. Best-effort and non-fatal: skipped on
  `--dry-run`, when offline, or via `--skip-android-update` /
  `GOR_MOBILE_SKIP_ANDROID_UPDATE=1`. `doctor`'s below-floor hint now points at
  `gor-mobile repair`. Existing users: `brew upgrade gor-mobile`, then
  `gor-mobile repair`.

## 0.2.1 — 2026-06-03

- change: hooks now inject into the system prompt **only** in a mobile
  (Android/iOS) context, when an opt-in `.gor-mobile.json` marker is present at
  the repo root, or on explicit request (a prompt mentioning `gor-mobile`, or a
  mobile platform word plus a create/build verb). Non-mobile sessions stay clean
  — the `SessionStart` block and the `UserPromptSubmit` turn-reminder are
  suppressed (the hook emits `{}`). Activation is **sticky** for the rest of a
  session once triggered (per-`session_id` flag under `$TMPDIR`). Gating lives
  in a new shared detector `templates/detect-mobile-context.sh` that both hooks
  call; if it is absent (an old install not yet repaired) the hooks fall through
  and inject as before. Skill/agent visibility is unchanged. Existing users: run
  `gor-mobile repair` to copy the detector and the gated hook scripts into
  `~/.gor-mobile/templates/`.

- add: `gor-mobile enable` — writes an opt-in `.gor-mobile.json` marker at the
  current repo root so gor-mobile activates there deterministically (commit it
  to share with the team). `doctor` now also verifies the detector is installed,
  and `doctor --verbose` forces the detector on so it still dumps the hook
  payload.

- change: the `gor-mobile-test-driven-development` skill now applies a **TDD
  applicability gate** before the RED-GREEN-REFACTOR cycle. TDD engages only
  when the change carries behavioral logic **and** the target module has a test
  harness; otherwise it defers (no harness → surface test-debt instead of
  fabricating one) or skips (non-behavioral wiring / config / resources →
  one-line reason), then still routes to `verification-before-completion`. The
  gate keys on the *category* of change, never its size. Lives in the overlay
  (`templates/overlays/test-driven-development.md`); the upstream SKILL.md body
  is untouched. Existing users: run `gor-mobile repair` to pick it up.

## 0.2.0 — 2026-06-01

- fix: hook deduplication no longer leaves duplicate `SessionStart` /
  `UserPromptSubmit` entries. Identity of a managed hook entry was keyed
  solely on the `_managed_by` tag, so any entry written without it (the
  old bash CLI, a manual edit, a format migration, or a broken merge)
  was never collapsed — `init`/`repair` stacked a fresh tagged entry on
  top of the untagged ones, and every extra entry re-injected the full
  hook payload into context on each event. `upsertHook` (and `removeHook`)
  now recognize an entry as managed when it is tagged **or** its command
  points at our `templates/<hook>.sh` (path-independent match), so the
  duplicates self-heal to a single entry on the next `repair`. `doctor`
  stops giving false "NOT registered" advice for untagged hooks and now
  also warns when it finds `N` duplicate managed entries; `repair` logs
  `collapsed N → 1` when it folds duplicates. Existing users: run
  `gor-mobile repair` once to normalize an already-polluted
  `~/.claude/settings.json`. Covered by a new regression test
  (`npm test` → `test/hooks-idempotency.sh`).

- add: optional **Status line** step in `gor-mobile init` (step 9 of 10).
  Offers two Claude Code status lines with inline previews — `Classic`
  (3-line colored bars) and `Cat` (ASCII cat that reacts to context usage) —
  or `Skip`. The chosen variant is written as a managed `statusLine` in
  `~/.claude/settings.json`; both scripts ship in `~/.gor-mobile/templates/`.
  Non-interactive / `--yes` runs skip it, and an existing non-gor-mobile
  `statusLine` is never overwritten without confirmation. `jq` is required to
  render (a missing `jq` warns but does not block). `doctor` reports the
  status line, `repair` re-points a managed one, `uninstall` removes it.
  Existing users: run `gor-mobile repair` after upgrade to copy the new
  template scripts, then re-run `gor-mobile init` to pick a status line.

- add: `ast-index` integration. `gor-mobile init` gains a new step 3 of 10
  (soft check: `which ast-index`) — a missing CLI prints a `warn` and
  the install hint, init continues. A bundled skill
  `gor-mobile-ast-index` ships at
  `~/.claude/skills/gor-mobile-ast-index/SKILL.md` (verbatim upstream
  body v3.29.1 + Android-scoped tail overlay; `references/` carries
  only `android-commands.md` and `module-commands.md`). The three
  process overlays `brainstorming`, `executing-plans`, and
  `systematic-debugging` now instruct Claude to reach for `ast-index`
  before `Grep`/`Read`. Project-level setup (`.claude/rules/ast-index.md`,
  initial `ast-index rebuild`) stays the upstream plugin's job —
  `gor-mobile` does NOT write into any project's `.claude/`. Install the
  CLI separately: `brew tap defendend/ast-index && brew install ast-index`
  (see https://github.com/defendend/Claude-ast-index-search). Existing
  users: run `gor-mobile repair` after upgrade to pick up the new skill
  and refreshed overlays.
- add: `doctor` now reports `ast-index` CLI presence (in Environment,
  status `optional`) and `gor-mobile-ast-index` skill presence (in
  Claude Code integration); both fall back to `warn` with the standard
  `run 'gor-mobile repair'` / brew-tap hint when missing.
- add: the global `~/.claude/CLAUDE.md` managed snippet gains a new
  "Code search (managed by gor-mobile)" rule pointing at
  `[[gor-mobile-ast-index]]` and the `ast-index` CLI. The block is
  inside the existing managed-section markers and is removed cleanly
  by `gor-mobile uninstall`.

- change: Google Android CLI install is now **hard-mandatory** in
  `gor-mobile init` step 2. Declining the install, an install failure,
  or running on an unsupported platform (anything outside
  `darwin/arm64`, `darwin/x64`, `linux/x64`, `win32/x64`) now fails the
  wizard with a clear error. Auto-install now covers Mac Intel and
  Windows in addition to Mac ARM and Linux x64. `doctor` reports a
  missing `android` binary as `(required)` (was `optional`). Existing
  users: run `gor-mobile init` (or `gor-mobile repair`) after upgrade.
- add: new bridge skill `gor-mobile-using-android-cli` ships at
  `~/.claude/skills/gor-mobile-using-android-cli/SKILL.md`. It maps
  workflow phases (brainstorm/plan/execute/debug/verify) to specific
  `android` CLI commands (`docs search`, `describe`, `run`,
  `screen capture --annotate`, `layout --diff`, journeys, etc.) and is
  authoritative for Android device ops — replacing direct `adb` /
  `./gradlew` invocations for Android targets.
  The 5 phase overlays (`brainstorming`, `executing-plans`,
  `systematic-debugging`, `test-driven-development`,
  `verification-before-completion`) point at it. The SessionStart
  addendum and `~/.claude/CLAUDE.md` managed snippet also reference it.
  Existing users: run `gor-mobile repair` to install the bridge skill
  and refresh the overlays.
- add: new `gor-mobile android-skills` command — interactive
  multi-select that lists Google's upstream catalog
  (`android skills list`) and installs/removes entries via
  `android skills add --agent=claude-code --skill=<name>` /
  `android skills remove …`. Initial selection reflects currently
  installed skills (detected via `~/.claude/skills/<name>/SKILL.md`).
  The wizard now prints a hint at this command after `android init`
  completes.
- add: `doctor` now checks for the
  `gor-mobile-using-android-cli` bridge skill at
  `~/.claude/skills/gor-mobile-using-android-cli/SKILL.md`; reports
  `[warn] gor-mobile-using-android-cli skill missing — run 'gor-mobile repair'`
  if absent.
- add: the global `~/.claude/CLAUDE.md` managed snippet now carries an
  "Android device ops (managed by gor-mobile)" rule pinning Android
  device ops to the `android` CLI / bridge skill. The block is wrapped
  by the existing managed-section markers and is removed cleanly by
  `gor-mobile uninstall`.

- change: Android CLI integration redesigned around a **capability contract** (command
  names + `>= 1.0.0` floor) instead of version pinning — Google ships android CLI
  as always-latest, so a pin is neither possible nor aligned with their model.
- change: Install now uses the official Homebrew tap (`brew tap android/tap`) on macOS.
- change: Bridge skill `using-android-cli` rewritten as a thin orchestrator: no
  duplicated flags, no hardcoded skill catalog, no deep-links into the stock skill.
- change: `doctor` now validates the contract (floor + command existence + skill↔contract lint).

**Requires `gor-mobile repair`** to pick up the rewritten bridge skill.

## 0.1.1 — 2026-05-18

- fix: UserPromptSubmit hook template no longer breaks on an embedded
  apostrophe in `user's`. Bash was closing the single-quoted reminder
  string mid-content, which surfaced as `behalf.: command not found`
  warnings on every prompt submission (non-blocking, but noisy). The
  phrasing is now `on behalf of the user`, which carries the same
  meaning without the quoting hazard. Existing users: run
  `gor-mobile repair` to pick up the fix.
- fix: `scripts/release.sh` now bumps `package.json`, `src/constants.ts`,
  and `README.md` and rebuilds `dist/` before tagging. The previous
  script referenced a non-existent `lib/constants.sh` path left over from
  the original bash prototype, and silently failed (`sed: lib/...: No
  such file or directory`) without bumping anything.

## 0.1.0 — 2026-05-14

First tagged release.

- change: code-reviewer dispatch now compares the working tree against
  the base branch (`git diff <BASE_REF>`) instead of the upstream
  `BASE_SHA..HEAD_SHA` commit range. Since gor-mobile cycles never
  auto-commit, the SHA range was usually empty; the working-tree diff
  shows every change the user has accumulated (committed on the branch
  + uncommitted). The overlay also skips dispatch entirely when the
  diff is empty, so reviewer subagents aren't burned on no-op tasks.
  The reviewer agents themselves are unchanged. Existing users: run
  `gor-mobile repair`.
- remove: all automatic git operations (`commit`, `branch`, `checkout`,
  `worktree add`) from skill overlays and the UserPromptSubmit reminder.
  Spec, plan, tests, and implementation code now accumulate as
  uncommitted modifications in the working tree across the full
  `brainstorming → writing-plans → executing-plans → TDD →
  finishing-a-development-branch` cycle. The user reviews `git diff`
  and commits at their own discretion, on whichever branch they want.
  The `gor-mobile-using-git-worktrees` and
  `gor-mobile-finishing-a-development-branch` skills remain installed
  and can be invoked explicitly when the user wants them. Existing
  users: run `gor-mobile repair` to refresh the overlays and the
  UserPromptSubmit hook.
- add: wizard step 2 and `gor-mobile repair` now run `android init` when
  the `android` binary is on `PATH`. This drops the official Google
  `android-cli` skill into `~/.claude/skills/android-cli/SKILL.md`, so
  Claude gets the full command reference in-session instead of only the
  binary being detected. `gor-mobile doctor` now surfaces a warning when
  the skill is missing but the CLI is installed. Existing users: run
  `gor-mobile repair`.
- add: when the `android` binary is absent, wizard step 2 now offers to
  run Google's official installer
  (`curl -fsSL https://dl.google.com/android/cli/latest/darwin_arm64/install.sh | bash`)
  instead of just opening the install page in a browser. The installer
  drops a ~5 MB launcher into `/usr/local/bin/android` (may prompt for
  sudo) and the launcher lazily fetches the full CLI on first run. Under
  `--yes` install proceeds without prompt; under `--dry-run` the command
  is printed but not executed. Auto-install is supported on ARM macOS and
  x86_64 Linux; other platforms get a manual-install note pointing to
  https://developer.android.com/tools/agents. The "Android CLI missing"
  note now includes a `Learn more:` link so users know what they're
  installing before they accept.
- add: `gor-mobile update` now also runs `android update` when the CLI
  is on `PATH`, so a single `gor-mobile update` keeps the rules pack, the
  Android CLI launcher, and gor-mobile's managed files (skills, agents,
  hooks, CLAUDE.md section) in sync.
- add: `gor-mobile uninstall` now prompts at the end whether to also
  remove the Android CLI. If confirmed, it removes the launcher
  (`/usr/local/bin/android`, sudo-escalates if needed), the cached full
  CLI (`~/.android/bin/android-cli`), the CLI cache
  (`~/.android/cli/`), and the `android-cli` skill
  (`~/.claude/skills/android-cli/`). Shared Android SDK state in
  `~/.android/` (avd, adbkey, cache, …) is intentionally left untouched.
  Under `--yes` the Android CLI is **not** removed (no implicit sudo).
- remove: google-dev-knowledge MCP registration step from the wizard. Docs
  lookup now relies on the `android` CLI + `gor-mobile docs`. Existing
  users: run `gor-mobile repair` — it will prune the managed entry from
  `~/.claude/mcp.json`.
