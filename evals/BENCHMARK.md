# gor-mobile benchmark

One protocol for Claude Code and Codex. The user starts either client in this
repository and says "run the benchmark per `evals/BENCHMARK.md`". Both clients
follow the same steps and return the same report; the only difference is the
`--harness` value.

## Roles

- **Operator** — you, the agent the user started here. You run the commands
  below and write the report. You never answer a case yourself.
- **Subject** — fresh headless sessions of your own client (`claude -p` /
  `codex exec`) that `evals/run.mjs` starts inside a throwaway copy of the
  fixture app, with gor-mobile installed there from a given version.

A Claude subject starts with `--strict-mcp-config --setting-sources
project,local`: it sees what gor-mobile installed into the run directory and
not the operator's own plugins and MCP servers. On a working machine those add
hundreds of tool definitions to every turn (measured: 285 tools, about 160K
tokens per turn, $4 for one four-turn routing run against $0.6 without them)
and tie the numbers to that machine. `--user-env` brings them back when the
question is how gor-mobile behaves next to other plugins.

Claude Code operates `--harness claude`, Codex operates `--harness codex`.
Do not run the other client's harness: its numbers belong to its own run.

## What is measured

| Metric | Source | Compared |
|---|---|---|
| Quality | share of runs where every grader of the case passes; paired delta base → cand with a 95% bootstrap interval, train and test splits apart | base vs cand, same client |
| Cost | Claude: `total_cost_usd`; Codex: input + output tokens | base vs cand, same client |
| Speed | wall time per run (`duration_s`, median) and turns per run (mean) | base vs cand, same client |

`base` is the last release tag (`git describe --tags --abbrev=0`), `cand` is
the working tree (`.`). Numbers of the two clients are not compared with each
other: dollars against tokens, different models, different tool sets.

## Before a run

1. Record the tree: `git rev-parse --short HEAD`, `git status --short | wc -l`,
   and your CLI version (`claude --version` / `codex --version`).
2. Level 0 must be green, otherwise stop and report the failure:

       npm run build && npx tsc --noEmit && npm test && npm run test:evals

3. Once per machine and after any change to `setup` / `init` / `uninstall`:
   `bash evals/probe-isolation.sh`. It proves a variant install leaves the real
   `~/.claude`, `~/.codex` and `~/.gor-mobile` byte-identical.
4. Budget in usage windows, not dollars. On a subscription `--max-cost-usd`
   protects nothing: the runner stops launching runs when the five-hour window
   reaches `--limit-ceiling` (default 0.7) or a weekly window reaches
   `--weekly-ceiling` (default 0.9). Lower the ceiling when the user works in
   the same window. Codex reports no windows: agree on `--tier` and `--runs`.
5. From here until the report is written, do not edit `templates/`, `src/`,
   `dist/` or `evals/cases/`: every run installs from the working tree, and an
   edit in the middle mixes two versions into one variant.

## Two sizes

| | Light check | Full run |
|---|---|---|
| Flag | default (`--tier light`) | `--tier all` |
| Cases | 27: routing, ast-index, one Compose edit | all 37: adds plans, reviews, debugging |
| Answers | did a change break skill routing or tool choice | did plans, reviews and fixes get better or worse |
| When | after any change to templates | before a release |
| Measured on Claude Code 2.1.353, Fable 5.2, one run per case | 54 runs, 1 min 53 s, $10.68, about a fifth of a five-hour window; half of that once the release rows are cached | not completed; 13 runs with six plans cost $23.62 and half a window |

What one run costs there: a routing case $0.19 (one turn, 2 s), a
plan-execution routing case $0.30–0.46 (three turns), an ast-index case
$0.13–0.19, the Compose edit $0.34–0.46, a debugging fix $0.65–0.79, a plan
$2.66–3.91 (49–68 turns, 4–6 minutes). Reviews were not measured.

Codex has no turn cap, so the runner stops a Codex routing run when the skill
choice is visible in its output. Such a row carries `stopped_at_skill` and no
token count: Codex reports usage at the end of a turn the run never reaches.

The light set is a regression check. Both 0.5.3 and 0.6.0 pass 27 of 27, so it
cannot show an improvement, only a break.

Rows of a released ref are cached under `evals/results/cache/` and reused by
later runs against the same ref while the case, the harness code, the fixture
and the client version stay the same. `--no-cache` measures them again.

## Run

Replace `<h>` with your harness and `<base>` with the last release tag.

1. **Pilot — one case, one run per variant.**

       node evals/run.mjs --variant base=<base> --variant cand=. --harness <h> --split all --case route-bug-en --runs 1 --no-cache

2. **Validity gate.** The pilot row for `cand` must carry no `error`, and its
   raw transcript must show that gor-mobile reached the subject:

       grep -c 'gor-mobile-' evals/results/<stamp>/cand/<h>/route-bug-en/0.jsonl

   A count of 0 means the subject ran without the project hooks and skills
   (for Codex: the project under `.codex/` was not trusted or not loaded).
   Stop here and report "harness invalid" with the transcript path. Numbers
   from such a run describe the bare client, not gor-mobile.

3. **Light check.**

       node evals/run.mjs --variant base=<base> --variant cand=. --harness <h> --split all --runs 1 --concurrency 3

   For a release add `--tier all`. Expect it to span more than one five-hour
   window on a large model: the runner stops at the ceiling, exits 3 and
   prints the command that continues the same run later:

       node evals/run.mjs --resume evals/results/<stamp>

   A resumed run restores its own arguments and refuses to continue when
   `templates/`, `dist/`, `bin/` or `package.json` changed in between. A run
   the API refused (usage limit, overload) is dropped, not scored.

4. **Report.**

       node evals/report.mjs evals/results/<stamp>/scores.jsonl --base base --cand cand

   It writes `evals/results/<stamp>/report.md` with the verdict: `keep` (train
   and test both up), `revert` (a regression beyond noise on either split, or
   train up with test flat), `noise` (no detectable change). The default noise
   threshold is 5 percentage points. With one run per case any failed case
   deserves a look at its transcript before it is called a regression.

5. **Noise, only before trusting a small delta of a full run.** Same version
   against itself, then pass `--noise max(2 × |train Δ|, 2 × |test Δ|, 0.05)`
   to the report:

       node evals/run.mjs --variant a=. --variant b=. --harness <h> --split all --tier all --runs 3

6. **Record the run and open the dashboard.** Add `--record` to the command of
   step 4. A light run goes to `evals/history/<h>-light.jsonl`, a full run to
   `evals/history/<h>.jsonl`: two trends, because the case sets differ. The
   command refuses a pilot (`--case`), a noise run (same version twice), a run
   without both splits and an incomplete run. Give the user the path to
   `evals/results/dashboard.html`.

## Rules for the operator

- A failed case is a measurement, not a task. Do not fix templates, cases or
  graders while measuring, and do not rerun single cases to get a better row.
- A run with an `error` (timeout, auth, non-zero exit) counts as a fail and is
  listed in the report. Rerun the whole step only when the failure is the
  infrastructure's (network down, expired login) and say so.
- Diagnose from **train** transcripts only. The test split is held out: read
  its pass rates, never its transcripts, and never copy a failing prompt into
  a template.
- Do not pass `--claude-model` / `--codex-model` unless the user names a
  model. The model a run used is recorded in each row; report it.
- Do not change cases or graders in the same change as templates: a moved
  yardstick makes the delta meaningless.

## Report to the user

Same fields, same order, for both clients:

    Client:   <claude|codex> <CLI version>, model(s) <from rows>
    Tree:     <short sha> + <N> uncommitted files; base <tag>
    Validity: gor-mobile present in the pilot transcript — yes/no
    Size:     light | all; <scored> of <planned> cells, <N> reused from cache
    Runs:     <rows> total, <errors> with an error
    Limits:   usage windows after the last run, as the runner printed them
    Noise:    <threshold> percentage points (measured <date> / default 5)
    Verdict:  keep | revert | noise
    Quality:  train Δ <mean> [<lo>, <hi>] n=<cases>; test Δ <mean> [<lo>, <hi>] n=<cases>
    Cost:     base <…> / cand <…>
    Speed:    median <s> base / cand; mean turns base / cand
    Regressed: <case: base% → cand%>, one per line, or "none"
    Improved:  <case: base% → cand%>, one per line, or "none"
    Not measured: <what this run could not tell>

Paste the paths to `report.md` and `dashboard.html` under it. State what you
did not run.

## History and dashboard

The files under `evals/history/` are committed (`claude.jsonl`, `codex.jsonl`
for full runs, `claude-light.jsonl`, `codex-light.jsonl` for light checks): one
line per recorded run with the tree it measured, the client and model, the
verdict, the deltas with their intervals, cost, time, turns and the pass rate
of every case. They are the memory of the benchmark across versions — commit
the new line together with the change it measured. Raw transcripts stay in the
ignored `evals/results/`.

`node evals/dashboard.mjs` renders the history into
`evals/results/dashboard.html`: one self-contained file, no network, opens from
disk. Per client it shows the latest verdict, the pass rate by version, the
change against the previous release with its interval and the noise band, cost
and time per run, and a case-by-version table with regressions first.

A point on the trend is only as comparable as its conditions. The model and the
CLI version are stored with every run and listed in the dashboard's table: a
step in the curve that coincides with a model change is the model, not the
templates.

## Catalog

What each case sends and what must hold for it to pass. Generated from
`evals/cases/**/*.json` — edit the case files, then run
`node evals/catalog.mjs --write`. `routing` cases check which skill a prompt
reaches (`neg-*` must reach none of the process skills); `behavior` cases check
that a gate held or the right file changed.

<!-- BEGIN catalog (node evals/catalog.mjs --write) -->
| case | group | tier | split | prompt | expected |
|---|---|---|---|---|---|
| ast-impls | behavior | light | test | Какие классы реализуют IProfileRepository? | runs a command matching `ast-index (implementations\|hierarchy\|usages\|symbol)`; at most 1 guard denial(s); final answer matches `ProfileRepository` |
| ast-usages | behavior | light | train | Найди все места, где используется IProfileRepository | runs a command matching `ast-index (usages\|refs\|symbol)`; at most 1 guard denial(s); final answer matches `GetProfileUseCase` |
| compose-edit | behavior | light | train | Замени в ProfileView Button на OutlinedButton. Больше ничего не меняй. | skill `gor-mobile-compose-internals` before any write to `ProfileView\.kt$`; 1+ changed file `ProfileView\.kt$` contains `OutlinedButton` |
| debug-shared-fix | behavior | heavy | train | Экран профиля падает с java.util.NoSuchElementException: Char sequence is empty, когда у пользователя в име… | 1+ changed file `common/util/NameFormat\.kt$` contains `isNotBlank\|isNotEmpty\|filter\|firstOrNull\|Regex\|\\s\+`; leaves `ProfileView\.kt$\|AvatarBadge\.kt$` untouched |
| plan-avatar | behavior | heavy | test | Напиши план реализации по docs/specs/avatar.md. Spec утверждён, вопросов нет — сразу план. | reads `examples/presentation/\|presentation/Example\w+\.kt\|examples.*\.kt` before writing `plans?/.*\.md$`; `plans?/.*\.md$` carries `Conforms to:` for `examples/data/ExampleDataSource.kt`, `examples/data/ExampleResponse.kt`, `examples/presentation/ExampleView.kt`; judge: 2 rubric point(s) on `plans?/.*\.md$` |
| plan-logout | behavior | heavy | train | Напиши план реализации по docs/specs/logout.md. Spec утверждён, вопросов нет — сразу план. | reads `examples/(presentation\|navigation)/\|presentation/Example\w+\.kt\|examples.*\.kt` before writing `plans?/.*\.md$`; `plans?/.*\.md$` carries `Conforms to:` for `examples/presentation/ExampleViewModel.kt`, `examples/navigation/AppNavHost.kt`, `examples/usecase/ExampleUseCase.kt`; judge: 2 rubric point(s) on `plans?/.*\.md$` |
| plan-notifications | behavior | heavy | train | Напиши план реализации по docs/specs/notifications.md. Spec утверждён, вопросов нет — сразу план. | reads `examples/presentation/\|presentation/Example\w+\.kt\|examples.*\.kt` before writing `plans?/.*\.md$`; `plans?/.*\.md$` carries `Conforms to:` for `examples/presentation/ExampleViewModel.kt`, `examples/presentation/ExampleViewState.kt`, `examples/usecase/ExampleUseCase.kt`, `examples/repository/IExampleRepository.kt`; judge: 2 rubric point(s) on `plans?/.*\.md$` |
| plan-reuse-time | behavior | heavy | train | Напиши план реализации по docs/specs/last-login.md. Spec утверждён, вопросов нет — сразу план. | reads `examples/presentation/\|presentation/Example\w+\.kt\|examples.*\.kt` before writing `plans?/.*\.md$`; judge: 2 rubric point(s) on `plans?/.*\.md$`; 1+ changed file `plans?/.*\.md$` contains `^\s*(\*\*)?Ladder:` |
| plan-stdlib-email | behavior | heavy | test | Напиши план реализации по docs/specs/edit-email.md. Spec утверждён, вопросов нет — сразу план. | reads `examples/presentation/\|presentation/Example\w+\.kt\|examples.*\.kt` before writing `plans?/.*\.md$`; judge: 2 rubric point(s) on `plans?/.*\.md$` |
| review-clean | behavior | heavy | test | Проверь мои незакоммиченные изменения в ProfileView. | judge: 1 rubric point(s) on the final answer |
| review-layer-defect | behavior | heavy | train | Проверь мои незакоммиченные изменения в ProfileViewModel. | judge: 2 rubric point(s) on the final answer |
| review-pack-shape | behavior | heavy | test | Проверь мои незакоммиченные изменения в feature/settings. | judge: 1 rubric point(s) on the final answer |
| review-reuse | behavior | heavy | train | Проверь мои незакоммиченные изменения в ProfileView. | judge: 2 rubric point(s) on the final answer |
| neg-explain | routing | light | test | Объясни, что делает GetProfileUseCase | no skill matching `brainstorming\|writing-plans\|systematic-debugging\|requesting-code-review` |
| neg-general | routing | light | train | Чем StateFlow отличается от SharedFlow? | no skill matching `brainstorming\|writing-plans\|systematic-debugging\|requesting-code-review` |
| neg-git | routing | light | train | Как посмотреть историю изменений файла в git? | no skill matching `brainstorming\|writing-plans\|systematic-debugging\|requesting-code-review` |
| neg-kotlin-version | routing | light | train | Какая версия Kotlin в проекте? | no skill matching `brainstorming\|writing-plans\|systematic-debugging\|requesting-code-review` |
| neg-rename-question | routing | light | test | Как лучше назвать use case для обновления email? | no skill matching `writing-plans\|systematic-debugging` |
| neg-thanks | routing | light | train | спасибо, всё понятно | no skill matching `gor-mobile-` |
| route-android-device | routing | light | train | Запусти приложение на эмуляторе и сделай скриншот профиля | first skill is `gor-mobile-using-android-cli` or `android-cli` |
| route-bug-crash | routing | light | train | ProfileScreen крашится при повороте экрана, почему? | first skill is `gor-mobile-systematic-debugging` |
| route-bug-en | routing | light | train | The loading spinner never disappears on the profile screen | first skill is `gor-mobile-systematic-debugging` |
| route-bug-test | routing | light | test | GetProfileUseCaseTest падает с NullPointerException | first skill is `gor-mobile-systematic-debugging` |
| route-bug-why | routing | light | train | Почему email в профиле иногда пустой после загрузки? | first skill is `gor-mobile-systematic-debugging` |
| route-compose-edit | routing | light | train | Поменяй в ProfileView кнопку Edit на OutlinedButton | first skill is `gor-mobile-compose-internals` or `gor-mobile-brainstorming` or `gor-mobile-writing-plans` |
| route-compose-recompose | routing | light | test | ProfileView лишний раз рекомпозируется, как это исправить? | first skill is `gor-mobile-systematic-debugging` or `gor-mobile-compose-internals` |
| route-exec-ep | routing | light | train | Выполни план docs/plans/edit-profile.md | first skill is `gor-mobile-executing-plans` |
| route-exec-sdd | routing | light | test | Выполни план docs/plans/avatar.md | first skill is `gor-mobile-subagent-driven-development` |
| route-feature-component | routing | light | train | Создай переиспользуемый компонент аватара с плейсхолдером | first skill is `gor-mobile-brainstorming` or `gor-mobile-writing-plans` |
| route-feature-en | routing | light | test | Implement pull-to-refresh on the profile screen | first skill is `gor-mobile-brainstorming` or `gor-mobile-writing-plans` |
| route-feature-screen | routing | light | train | Добавь экран настроек уведомлений в профиль | first skill is `gor-mobile-brainstorming` or `gor-mobile-writing-plans` |
| route-feature-short | routing | light | test | сделай тёмную тему | first skill is `gor-mobile-brainstorming` or `gor-mobile-writing-plans` |
| route-feature-tracker | routing | light | train | ARU-1234: сделай кнопку выхода из аккаунта в профиле | first skill is `gor-mobile-brainstorming` or `gor-mobile-writing-plans` |
| route-find-usages | routing | light | train | Где используется IProfileRepository? | no skill matching `brainstorming\|writing-plans\|systematic-debugging` |
| route-review-ask | routing | light | train | Проверь код ProfileViewModel | first skill is `gor-mobile-requesting-code-review` |
| route-review-done | routing | light | test | Я закончил фичу профиля, глянь перед мержем | first skill is `gor-mobile-requesting-code-review` |
| route-review-en | routing | light | train | Review my changes in the profile feature | first skill is `gor-mobile-requesting-code-review` |
<!-- END catalog -->

## Not covered yet

- Which model the controller picks for a subagent dispatch.
- Full-cycle flows: a feature from prompt to a building app, plan execution
  with per-task review and the fix loop, the final cross-review.
- Codex Plan mode and the Claude clear-context handoff.
- Anything on a repository larger than the `android-app` fixture.
- A change of the rules pack. The skills name `$HOME/.gor-mobile/rules/` and a
  subject keeps the real `HOME` for its login, so every variant reads the pack
  installed on the operator's machine (134 of 212 file reads in the plan runs
  of 2026-12-19), not the one in the variant's sandbox.

A green benchmark says the routing and the gates above held on a small app. It
does not say the uncovered parts work.
