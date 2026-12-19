# evals

Measures gor-mobile templates on Claude and Codex: which skill a prompt routes to, and whether the gates (examples-first `Conforms to:`, docs-first, ast-index guard, compose-internals) hold.

    bash evals/probe-isolation.sh                     # once per machine / after setup changes
    node evals/run.mjs --variant base=<tag> --variant cand=. --split all --runs 1   # light check, 27 cases; --tier all for all 37
    node evals/report.mjs evals/results/<stamp>/scores.jsonl --base base --cand cand --noise 0.05
    node evals/run.mjs --resume evals/results/<stamp> # continue a run the usage limit stopped
    node evals/report.mjs … --record                  # complete runs only: append to evals/history/, rebuild the dashboard
    node evals/dashboard.mjs                          # evals/history/*.jsonl → evals/results/dashboard.html
    npm run test:evals                                # unit tests for adapters, graders, stats

Running it as a benchmark on both clients, with one report format and the catalog of cases: [BENCHMARK.md](BENCHMARK.md).

Protocol (spec: docs/specs/2026-09-29-eval-harness-design.md): run A/A first to size the noise; one template surface per round; keep only when train and test both rise; read train transcripts only.

Runs cost real money: Claude reports `total_cost_usd`, pass `--max-cost-usd` to cap it. Codex usage is logged as tokens.

The gor-mobile CLI calls (setup, init, uninstall) run under a fake HOME (plus JAVA_TOOL_OPTIONS=-Duser.home, since the `android` binary ignores $HOME) inside the variant dir so that `android init` cannot touch the real `~/.claude/skills`; `claude -p` and `codex exec` keep the real HOME for auth. As a result the Developer Knowledge MCP registration and the android-cli stock skill may be absent in eval sessions (same for both variants).

Ref variants (`name=<git-ref>`) are checked out into a temp worktree that symlinks the working tree's `node_modules`; if dependencies differ between refs, run `npm install` first.