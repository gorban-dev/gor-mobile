<p align="center">
  <img src=".github/assets/banner.png" alt="gor-mobile" width="100%">
</p>

<h1 align="center">gor-mobile</h1>

<p align="center">
  <b>Turn Claude Code &amp; Codex into a mobile engineer.</b><br>
  Mobile-dev workflow overlay for Claude Code and OpenAI Codex CLI — Android/Kotlin-aware today.<br>
  Install &amp; run as <code>gor-mobile</code>.
</p>

<p align="center">
  <a href="https://github.com/gorban-dev/gor-mobile/releases"><img src="https://img.shields.io/github/v/release/gorban-dev/gor-mobile?label=release&color=blue" alt="release"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/gorban-dev/gor-mobile" alt="license"></a>
  <a href="https://github.com/gorban-dev/homebrew-gor-mobile"><img src="https://img.shields.io/badge/homebrew-gorban--dev%2Fgor--mobile-orange" alt="homebrew"></a>
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Linux-lightgrey" alt="platform">
</p>

A Node/TypeScript CLI that installs an Android/Kotlin workflow for Claude Code and OpenAI Codex CLI. Both clients use the same skills, rules pack and reviewer instructions. Each client handles its own model selection and can request an independent review from the other client.

Run `gor-mobile setup` once per machine. Run `gor-mobile init` in each mobile repository where you want the workflow. Both Claude Code and Codex load Gor Mobile from the project. See [Targets](#targets-claude--codex).

> Status: `v0.6.1` — pre-release scaffolding, under active development on `main`. See `CHANGELOG.md`.

## Requirements

- Node.js 20+ (`brew install node` on macOS)
- `git`, `curl` on `PATH`
- Supported platforms: `darwin/arm64`, `darwin/x64`, `linux/x64`,
  `win32/x64`. The Google Android CLI is hard-mandatory and Google
  ships installers only for these four.

## Install

Homebrew (recommended on macOS):

```sh
brew install gorban-dev/gor-mobile/gor-mobile
```

npm (global or one-shot):

```sh
npm install -g gor-mobile
# or without installing
npx gor-mobile init
```

Or curl:

```sh
curl -fsSL https://raw.githubusercontent.com/gorban-dev/gor-mobile/main/install.sh | bash
```

Then set the machine up once, and initialize each mobile repo:

```sh
gor-mobile setup            # once per machine
cd ~/code/my-android-app
gor-mobile init             # once per repo
```

## Two levels: `setup` (machine) and `init` (repo)

Superpowers is the global default. Only repositories explicitly initialized with
`gor-mobile init` get Gor Mobile. In Codex, trust the project, review its hooks
and start a new session to load its local configuration. Untrusted projects
ignore local Codex configuration. A standalone copy in
`~/.agents/skills/superpowers/` stays discoverable independently of the
plugin switch. SessionStart tells Codex to skip that copy in a mobile repo.
For complete isolation use only the Superpowers plugin.

### `gor-mobile setup` — once per machine

Machine-wide prerequisites, nothing per-repo:

1. **Base dependencies.** Setup checks for `git`, `curl`, `node` and `jq` on PATH. The hooks require `jq`.
2. **Google Android CLI** (https://developer.android.com/tools/agents) — **hard-mandatory**. Detects the `android` binary; if absent, installs it (macOS: `brew tap android/tap && brew install android-cli`; other platforms: Google's curl installer). Unsupported platforms fail with a clear error. Once present, validates a **capability contract** (required command names + a `>= 1.1.0` floor) against whatever version is installed — Google ships android CLI as always-latest, so no version is pinned.
3. **ast-index CLI** — **soft check**. Detects `ast-index` on `PATH`; if missing, prints the install hint (`brew tap defendend/ast-index && brew install ast-index`) and continues. `setup` never fails on it.
4. **Rules pack + hook scripts.** Clones the default pack (or `--rules <url>`) into `~/.gor-mobile/rules/` (`git pull --ff-only` if already cloned), records the source in `~/.config/gor-mobile/config.json`, and copies the shared hook scripts + the workflow-pointers snippet into `~/.gor-mobile/templates/`.
5. **Claude status line (optional).** Classic (colored usage bars) or Cat (ASCII cat) — both show the prompt-cache hit ratio on Claude Code ≥ 2.1.251 — or skip — a managed `statusLine` in `~/.claude/settings.json`. Never overwrites an existing one without asking.
6. **Codex integration.** If Codex is present (or selected with `--target codex`), setup installs the official Superpowers plugin through the CLI, keeps existing plugin settings, removes the old global Gor Mobile workflow and offers the status line. If your app manages plugins through your account, connect Superpowers there too.

Flags: `--dry-run`, `--yes`/`-y`, `--no-tui`, `--advanced` (per-step confirm + editable rules URL), `--rules <url>`, `--skip-android-update`, `--target codex`.

### `gor-mobile init` — once per repo, from its root

Installs gor-mobile into the current repository, locally (nothing committed):

```
<repo>/
  .claude/skills/gor-mobile-*/     # 14 skills (superpowers fork + gor-mobile additions, overlays applied)
  .claude/skills/android-cli/      # stock Google skill (from `android init`)
  .claude/agents/gor-mobile-code-reviewer.md
  .claude/settings.local.json      # SessionStart + UserPromptSubmit + PreToolUse hooks
                                   # + enabledPlugins: superpowers disabled for this repo
                                   # + showClearContextOnPlanAccept: plan-approval clear-context option
                                   # + permission allowlist for skill subagents
  .agents/skills/gor-mobile-*/     # Codex project skills
  .codex/agents/gor-mobile-code-reviewer.toml
  .codex/hooks.json                # Codex lifecycle hooks
  .codex/config.toml               # project-only Superpowers override
  .gor-mobile/marker.json          # marker: platform, version, install date
  .gor-mobile/plans|specs|state/   # plan artifacts (created by the skills, TTL-swept)
```

- Hooks reference `~/.gor-mobile/templates/*.sh` by absolute path; `settings.local.json` is never committed by Claude Code, so no foreign-path problem. The **PreToolUse ast-index guard** denies bare-identifier `grep`/`rg` in ast-indexed repos (`.claude/rules/ast-index.md` or `.gor-mobile/ast-index.ready` present) and fails open otherwise.
- No `CLAUDE.md` managed section: the former CLAUDE.md pointers are injected by the SessionStart hook, keyed on the `.gor-mobile/marker.json` marker (walk up from cwd). A repo with no marker injects nothing.
- `superpowers@claude-plugins-official` is disabled in `settings.local.json` so the bundled upstream skills don't duplicate the `gor-mobile-*` copies. `--plugins figma,swagger-android,…` additionally enables named plugins for the repo.
- `showClearContextOnPlanAccept` is enabled in `settings.local.json`: the writing-plans handoff exits through the plan-approval dialog, whose first option ("Yes, clear context") clears the planning context exactly once; the SessionStart hook then rehydrates execution from the `.gor-mobile/state/<plan>/progress.md` checkpoint (legacy flat `*.progress.md` files are still picked up). Tracked in `.gor-mobile/marker.json` `managed_settings`, removed on `uninstall --project` unless it was already on. A client that refuses plan mode and reviews plans in a side panel gets the handoff card in its plan-review file and one sentence in chat: "start" executes in the session, a manual `/clear` executes from a clean context. The panel has no clear-context button and the setting does nothing there. With neither plan mode nor a plan-review file the skill falls back to a two-option dialog + manual `/clear`.
- **Execution and review run through the skills** (same chain as Codex): `writing-plans` picks the execution mode qualitatively and records it in the plan header (a dependency chain or no clear delegation boundary → `executing-plans`, the default; every task self-contained → `subagent-driven-development`: fresh implementer per task, one combined review per task, 5-round fix loop with a breaker; no file or task count picks a mode); the executor never switches modes on its own; `fork` (session context inherited, output isolated) is available inside `executing-plans` on the user's request only; the final gate is `requesting-code-review` with independent cross-review when available. Before Task 1 the executor runs each distinct verification command once on the clean tree and drops the ones that already fail (reported under `Unverified:`); a gate that stays red is adjudicated as *command unusable* (code stands, `Needs manual verification: yes`) or *code broken* (stop). `init` writes a permission allowlist (`git diff/status/rev-parse/symbolic-ref/log`, `ls`, `./gradlew`, `android`, the `adb` subcommands the android CLI has no equivalent for — `devices`, `shell input`, `shell dumpsys`, `shell am start`, `shell pm list`, `logcat` — plus `debroid`, `xcodebuild`, `xcrun simctl`, the SDD scripts dir, and an exact-path `node` rule for the installed Codex companion script) to `settings.local.json` so subagents never stall on a permission prompt. Upgrading from 0.4.x: `gor-mobile repair` removes the old `.claude/workflows/gor-*.js`, the runner agent and `workflowSizeGuideline`.
- `.claude/` and `.gor-mobile/` are added to `.git/info/exclude` (local ignore — no repo diff). If the folder is not a git repo, `init` offers `git init`; declining falls back to a committed `.gitignore` with a warning.
- Plan artifacts (`.gor-mobile/plans|specs|state`) have a retention TTL: the SessionStart hook deletes anything untouched for `artifact_ttl_days` (`.gor-mobile/marker.json`, default 30; `0` disables). Freshness is linked per plan — an active plan keeps its spec and workspace alive. `doctor` shows the inventory and the TTL in effect.
- **Greenfield**: in an empty folder with no build markers, `init` asks the platform (Android / iOS) instead of guessing, then points you at `claude` to scaffold the project.
- Idempotent: re-running refreshes copies and bumps the marker version.
- **Documentation sources**: `setup`/`init` register Google's `google-developer-knowledge` MCP server (Firebase, Cloud, Maps, Play — `android docs` still covers Android). On the Claude side it goes into Claude Code's **local scope** — `~/.claude.json`, `projects["<repo>"].mcpServers` — so the repo working tree stays untouched and no approval step is needed. The API key lives in `~/.claude/settings.json` `env` and `~/.codex/config.toml`, never in a shell profile and never in a repo file. `gor-mobile mcp` re-runs the setup and rotates the key.

Flags: `--dry-run`, `--yes`/`-y`, `--no-tui`, `--platform android|ios`, `--plugins <list>`.

## Commands

Setup & maintenance:

```
gor-mobile setup             # machine setup (once): android CLI, rules, hooks, Codex
gor-mobile init              # install gor-mobile into the current repo (--platform, --plugins)
gor-mobile doctor            # check machine + this project + Codex (--verbose: hook payload)
gor-mobile repair            # refresh machine hook scripts, this project, and Codex
gor-mobile mcp               # connect Google's Developer Knowledge docs MCP + rotate its key
gor-mobile migrate           # remove a legacy v0.2.x global install (keeps the rules pack)
gor-mobile android-skills    # browse + install/remove optional Google skills (multi-select)
gor-mobile update            # pull rules + `android update` + repair
gor-mobile self-update       # update the CLI (curl-installer path)
gor-mobile uninstall         # --project (this repo) or --machine (user homes + ~/.gor-mobile)
```

`doctor` and `repair` are two-mode: they always cover the machine
(`~/.gor-mobile`) and Codex (if `~/.codex/` exists), plus the project in the
current directory when it carries a `.gor-mobile/marker.json` marker. `init`/`doctor`/
`repair`/`update` refuse to run on top of a legacy v0.2.x global install until
`gor-mobile migrate` clears it.

## Migrating from 0.2.x

v0.2.x installed globally into `~/.claude`. v0.3.0 is per-project. Migrate once:

```sh
brew upgrade gor-mobile        # or: npm i -g gor-mobile / self-update
gor-mobile migrate             # remove the old global footprint (keeps ~/.gor-mobile)
gor-mobile setup               # refresh machine-level prerequisites
cd ~/code/my-android-app
gor-mobile init                # per repo — repeat in each mobile project
```

`migrate` clears `~/.claude` (skills, agents, hooks, managed `CLAUDE.md`
section, managed MCP) and any co-installed `~/.codex` footprint, then asks
before removing a status line. It keeps `~/.gor-mobile` (the rules pack the new
model reads) and the CLI itself. It is idempotent — on a clean machine it prints
"nothing to migrate".

Rules pack:

```
gor-mobile rules list
gor-mobile rules use <url|path>
gor-mobile rules update
gor-mobile rules diff
gor-mobile rules validate
```

## Targets (`claude` | `codex`)

Both clients use the same project marker. When upgrading, run `gor-mobile setup`
once and `gor-mobile init` in each selected repository. `repair` can also refresh
an already marked project. `uninstall --project` removes the local override
and restores inheritance from global Superpowers settings.

| Project files | Claude Code | Codex |
|---|---|---|
| Hooks | `.claude/settings.local.json` | `.codex/hooks.json` |
| Skills | `.claude/skills/gor-mobile-*/SKILL.md` | `.agents/skills/gor-mobile-*/SKILL.md` |
| Reviewer | `.claude/agents/*.md` | `.codex/agents/*.toml` |
| Instructions | SessionStart | SessionStart |
| Superpowers override | `.claude/settings.local.json` | `.codex/config.toml` |

The Codex status line is a built-in component list rather than a command-backed
script: gor-mobile writes a recommended default into `~/.codex/config.toml` —
`tui.status_line = ["model-with-reasoning", "context-used", "five-hour-limit",
"weekly-limit", "task-progress"]` plus `status_line_use_colors = true` — merged
in surgically (everything else in `config.toml` is preserved) and tagged with a
`# gor-mobile` marker so `repair` refreshes it and `uninstall` removes only our
lines. A status_line you already configured yourself is never overwritten
without confirmation. Offered interactively in the wizard, skipped under
`--yes`.

The shared scripts live in `~/.gor-mobile/templates/`. SessionStart checks the
project marker before loading the client-specific workflow. The Codex hook
sets `GORM_CODEX=1`. No global Gor Mobile instructions are needed.

## No automatic git

gor-mobile skills never run `git commit`, `git branch`, `git checkout`,
or `git worktree add` on your behalf. Spec, plan, tests, and
implementation code all accumulate as uncommitted modifications in your
working tree. You review `git status` / `git diff` at your own pace and
commit when you're ready — on whichever branch you want.

If you want a feature branch or an isolated worktree, just say so
and gor-mobile runs the exact git command you asked for — nothing
more. There's no built-in worktree workflow that fires
automatically.

## Planning in Codex CLI

1. Open the initialized project and trust it if appropriate. Use
   [`/hooks`](https://developers.openai.com/codex/hooks/) to inspect and
   approve new or changed commands. Registration alone does not grant trust.
   Start a fresh chat after changes.
2. Check [`/skills`](https://developers.openai.com/codex/skills/) for the
   14 project skills. Invoke a skill directly with `$gor-mobile-writing-plans`
   or let Codex match the task.
3. In an idle chat, enter [`/plan`](https://developers.openai.com/codex/cli/slash-commands/)
   or `/plan <request>`. The skill cannot switch the client into Plan mode.
   The design and complete plan stay in chat until approval. If offered,
   “Yes, clear context and implement” transfers the plan to a fresh chat.
   Implementation saves the spec, plan and checkpoint once writes are allowed.
   `/compact` only summarizes the conversation.

Claude Code keeps its own approval dialog (or the side-panel plan review),
clear-context setting and checkpoint recovery described above.

## Delegation and cross-review

The controller describes task complexity, scope, allowed paths, relevant
examples, risks and verification in each brief. The client chooses the
model and reasoning settings according to its capabilities and policy.
Clients without dynamic selection keep their defaults. Sensitive changes,
large diffs and final plan reviews receive extra scrutiny.

For a standalone or final review, the top-level controller runs the native
`gor-mobile-code-reviewer` and requests one independent second pass.

| Host | Primary review | Independent review |
|---|---|---|
| Claude Code | Claude | Codex companion for a matching scope, otherwise Codex CLI |
| Codex | Codex | Claude Code CLI, when available |

The second pass uses the other provider and may incur usage charges. Respect
project policy and exclude credentials, unrelated work and local settings.
The CLI helper sends the selected patch (up to 1 MiB) via stdin and times
out after five minutes. The companion reviews its own selected Git scope.
Missing tools, denied permissions or missing reports are reported explicitly.
Merge duplicate findings and attribute each source. Per-task reviewers and
nested agents never start another cross-review.

## Rules packs

A rules pack is a git repo with `manifest.json` + `rules/*.md` + `examples/<layer>/*.kt`.
The default pack lives at
[gor-mobile-rules-default](https://github.com/gorban-dev/gor-mobile-rules-default). Fork it
to impose company-specific patterns:

```sh
gor-mobile rules use git@github.com:my-company/gor-mobile-rules-corp.git
```

## Skill registry

Use the Skill tool in Claude Code or `$gor-mobile-<id>` in Codex.
The installer appends shared instructions and then client-specific instructions.

| Skill (name: `gor-mobile-<id>`) | Source | Overlay |
|-|-|-|
| `brainstorming` | superpowers | rules-pack pointer |
| `writing-plans` | superpowers | no test steps by default + docs-first / examples-first / Compose gates + Build-less ladder (`Ladder:` per candidate unit, `Not built:` header) + baseline checks + client-specific plan approval |
| `subagent-driven-development` | superpowers | rules + isolated implementer + execution gates (baseline pass, unusable-gate breaker, process notes, no-op guard, tooling contract) |
| `executing-plans` | superpowers | task-loop classification (self-contained → delegate / dependent → main session / fork on user request) + review before dependents build on a layer task + baseline pass + unusable-gate rule |
| `dispatching-parallel-agents` | superpowers | — |
| `requesting-code-review` | superpowers | native reviewer + independent peer review when available |
| `receiving-code-review` | superpowers | — |
| `verification-before-completion` | superpowers | — |
| `systematic-debugging` | superpowers | rules + read-only Phase 2 evidence collection + fix where every caller routes through |
| `using-superpowers` | superpowers | client tools, skill routing, model selection |
| `compose-internals` | gor-mobile | Compose state, stability, recomposition and side effects |
| `using-android-cli` | gor-mobile (new) | thin orchestrator: delegates to `android` CLI via contract-validated commands; authoritative for Android device ops |
| `ast-index` | upstream `defendend/Claude-ast-index-search` v3.29.1 | Android-only scope, Claude initialization command or Codex CLI rebuild and marker |
| `writing-skills` | superpowers | — |

The 4 phase overlays (`brainstorming`, `executing-plans`,
`systematic-debugging`, `verification-before-completion`) each carry a one-line
pointer at `[[gor-mobile-using-android-cli]]`, which holds the canonical
phase→command mapping in one place.

## Uninstall

```sh
gor-mobile uninstall --project   # this repo: .claude footprint + .gor-mobile/marker.json + exclude lines
gor-mobile uninstall --machine   # user homes (~/.claude, ~/.codex) + ~/.gor-mobile + config
gor-mobile uninstall             # no flag: asks which (defaults to --machine under --yes)
# --machine prompts at the end whether to also remove the Android CLI:
#   /usr/local/bin/android (launcher, sudo may be required),
#   ~/.android/bin/android-cli + ~/.android/cli (CLI cache),
#   skills/android-cli/ (skill from `android init`).
# Your Android SDK / emulator state in ~/.android/ (avd, adbkey, cache, ...)
# is shared with Android Studio and is NOT touched.
brew uninstall gor-mobile
# or
npm uninstall -g gor-mobile
```

## Development

```sh
git clone https://github.com/gorban-dev/gor-mobile.git
cd gor-mobile
npm install
npm run build          # tsup -> dist/cli.js
npm run dev            # tsup --watch
npx tsc --noEmit       # typecheck
./bin/gor-mobile version
```

`dist/` is committed so a plain `git clone` + symlink works without running
`npm run build` first (the install.sh / brew formula both do rebuild, but
the checked-in bundle keeps `brew install` from failing when `npm` is
temporarily offline).

MIT licensed.
