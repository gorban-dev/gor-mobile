#!/usr/bin/env bash
# SessionStart hook: inject the gor-mobile-using-superpowers SKILL.md (plus the
# managed workflow pointers that used to live in CLAUDE.md) as additionalContext.
#
# Both clients require a project marker. GORM_CODEX selects the Codex layout.
#
# The injection is two blocks so the skill-discipline envelope closes on the
# routing rules — the signal the model anchors on.

set -euo pipefail

# A peer reviewer must never start another workflow or touch session state.
if [[ -n "${GOR_MOBILE_CROSS_REVIEW:-}" ]]; then
    printf '{}\n'
    exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

input="$(cat)"
cwd="$(printf '%s' "$input" | jq -r '.cwd // empty' 2>/dev/null || true)"
[[ -n "$cwd" ]] || cwd="$PWD"
src="$(printf '%s' "$input" | jq -r '.source // empty' 2>/dev/null || true)"

# Repo root via the marker walk. Both clients
# use it to locate the .gor-mobile/state checkpoint.
root=""
marker=""
dir="$cwd"
while [[ -n "$dir" && "$dir" != "/" ]]; do
    for candidate in "$dir/.gor-mobile/marker.json" "$dir/.gor-mobile.json"; do
        [[ -f "$candidate" ]] || continue
        root="$dir"; marker="$candidate"; break
    done
    [[ -n "$root" ]] && break
    [[ "$dir" == "$HOME" ]] && break
    nd="$(dirname "$dir")"
    [[ "$nd" == "$dir" ]] && break
    dir="$nd"
done

platform=""
[[ -n "$marker" ]] && platform="$(jq -r '.platform // empty' "$marker" 2>/dev/null || true)"

# Plan mode and diagnostic probes must leave the working tree unchanged.
planning=""
if [[ "${GORM_CODEX:-}" == 1 && "$(printf '%s' "$input" | jq -r '.permission_mode // empty' 2>/dev/null || true)" == plan ]]; then
    planning=1
fi
readonly_session="${planning}${GORM_DIAGNOSTIC:-}"
if [[ -n "$root" && -z "$readonly_session" ]]; then
    session_id="$(printf '%s' "$input" | jq -r '.session_id // empty' 2>/dev/null || true)"
    if [[ "$session_id" =~ ^[A-Za-z0-9._-]+$ ]]; then
        rm -f "$root/.gor-mobile/state/.reminded-$session_id" 2>/dev/null || true
    fi
    # Flags of sessions that never came back would pile up, one per session.
    find "$root/.gor-mobile/state" -maxdepth 1 -name '.reminded-*' -mtime +1 -delete 2>/dev/null || true
fi
if [[ -z "$root" ]]; then
    printf '{}\n'
    exit 0
fi
skills_dir="$root/.claude/skills"
if [[ "${GORM_CODEX:-}" == 1 ]]; then
    skills_dir="$root/.agents/skills"
elif [[ -n "${GORM_SKILLS_DIR:-}" ]]; then
    # Ignore pre-migration global Codex registrations.
    printf '{}\n'
    exit 0
fi

SKILL_FILE="$skills_dir/gor-mobile-using-superpowers/SKILL.md"
if [[ ! -f "$SKILL_FILE" ]]; then
    printf '{}\n'
    exit 0
fi

# A stale index is worse than a missing one: it answers from the state the repo
# was in at the last rebuild, and the answer is self-consistent. Refresh before
# the first query of the session. Fail-open — a broken indexer must never take
# the skill injection down with it (this file runs under `set -euo pipefail`).
# Only reached once we know the hook is actually going to inject something —
# a repo with the marker but no SKILL_FILE exits above without paying for this.
ast_index_note=""
if [[ -z "$readonly_session" && ( -f "$root/.claude/rules/ast-index.md" || -f "$root/.gor-mobile/ast-index.ready" ) ]] \
    && command -v ast-index >/dev/null 2>&1; then
    # Bound the subprocess: a hang here is worse than an error, since errors
    # are caught below but a hang blocks the session forever. GORM_AST_INDEX_
    # WATCHDOG_SECS overrides the 10s default (tests use a short value).
    # Validated as a plain digit string before any arithmetic use, same as
    # $changed/$deleted below: an identifier-shaped value (true/false/off/
    # disabled/none/...) would otherwise hit bash arithmetic under `set -u`
    # as an unset-variable reference — a fatal error even inside a `while`
    # condition, since that's `set -u`, not `set -e` — and take the whole
    # hook down, not just this block. Falls back to the 10s default.
    upd_out="${TMPDIR:-/tmp}/gor-mobile-ast-index-update.$$"
    watchdog_secs="${GORM_AST_INDEX_WATCHDOG_SECS:-10}"
    [[ "$watchdog_secs" =~ ^[0-9]+$ ]] || watchdog_secs=10
    # Poll granularity is a latency optimization for the common already-fresh
    # case, not a correctness guarantee: POSIX only promises whole-second
    # `sleep`, and BusyBox / some minimal coreutils builds reject a fractional
    # argument outright (nonzero exit). Probe once; fall back to 1s polling
    # when fractions are rejected — the correct degradation, not a bug. Both
    # modes scale watchdog_ticks so the bound still fires at approximately
    # watchdog_secs.
    poll_arg="0.1"
    ticks_per_sec=10
    if ! sleep 0.01 2>/dev/null; then
        poll_arg="1"
        ticks_per_sec=1
    fi
    # `* ticks_per_sec` on a validated digit string can't overflow into
    # anything pathological; watchdog_secs=0 yields watchdog_ticks=0, so the
    # loop body never runs and the process is killed immediately instead of
    # looping.
    watchdog_ticks=$((watchdog_secs * ticks_per_sec))
    # This subshell must be incapable of aborting the hook, whatever happens
    # inside it. `set -m` puts the backgrounded job in its own process group
    # (pgid == its pid, since `exec` replaces the subshell instead of forking
    # again), so the watchdog can `kill` the *group* — a file-scanning indexer
    # plausibly forks worker processes, and killing only the direct child
    # would leave those running as orphans after the hook returns. The `trap
    # ... EXIT` is what makes that kill+wait cleanup unconditional: it fires
    # on every way this subshell can end, including an early `set -e` abort
    # from a broken command anywhere in the body (a rejected fractional
    # `sleep` is exactly this shape) — not only the ordinary fall-through
    # after the while loop. The trailing `|| true` on the subshell invocation
    # is the other half of the guarantee: even if the subshell still exits
    # nonzero after its own cleanup runs, that status dies right here and
    # never reaches this script's own `set -e`.
    (
        upd_pid=""
        trap '
            if [[ -n "$upd_pid" ]]; then
                kill -9 -"$upd_pid" >/dev/null 2>&1 || true
                wait "$upd_pid" >/dev/null 2>&1 || true
            fi
        ' EXIT
        set -m
        (cd "$root" && exec ast-index update >"$upd_out" 2>/dev/null) &
        upd_pid=$!
        ticks=0
        while kill -0 "$upd_pid" 2>/dev/null && [[ $ticks -lt "$watchdog_ticks" ]]; do
            sleep "$poll_arg"
            ticks=$((ticks + 1))
        done
    ) 2>/dev/null || true
    upd="$(cat "$upd_out" 2>/dev/null || true)"
    rm -f "$upd_out"
    # Parsed from stdout's own "Updated: <total> files (<changed> changed,
    # <deleted> deleted)" line, not the "Found N new/changed files, M deleted
    # files" summary — the real CLI prints that one to stderr, which this
    # block discards by design (a noisy or crashing indexer must never leak
    # into the hook). "Index is up to date." (the fresh-index case) has no
    # "Updated:" line, so it falls through the same empty-match, no-note path
    # below as a stub that prints nothing at all.
    # Only the first match: an indexer that logs more than one "Updated: ..."
    # line must not turn changed/deleted into multi-line values (breaks the
    # arithmetic below with "syntax error in expression"). Both values are
    # validated as plain digit strings, then read in base 10 explicitly: a
    # leading-zero count like "008" would otherwise be parsed as octal and
    # abort with "value too great for base".
    counts="$(printf '%s' "$upd" | grep -o 'Updated: [0-9]* files ([0-9]* changed, [0-9]* deleted)' | head -n1 || true)"
    changed="$(printf '%s' "$counts" | sed -n 's/.*(\([0-9]*\) changed.*/\1/p')"
    deleted="$(printf '%s' "$counts" | sed -n 's/.*, \([0-9]*\) deleted).*/\1/p')"
    if [[ "$changed" =~ ^[0-9]+$ && "$deleted" =~ ^[0-9]+$ ]] \
        && [[ $((10#$changed + 10#$deleted)) -gt 0 ]]; then
        ast_index_note="<gor-mobile-ast-index>
The ast-index database was stale and has been refreshed: ${changed} changed
files, ${deleted} deleted. Anything concluded in earlier sessions from the
index-backed subcommands (symbol, class, hierarchy, implementations, outline,
refs, module/deps/api) may have been built on the pre-refresh state — a changed
file returned a false negative, a deleted one returned a phantom result with a
path and a line number. Re-verify such conclusions before relying on them.
</gor-mobile-ast-index>"
    fi
fi

content=$(cat "$SKILL_FILE")

# Former CLAUDE.md managed section — workflow pointers, copied next to this
# script by the CLI. Injected here so no file is written into the repo.
pointers=""
SNIPPET_FILE="$SCRIPT_DIR/claude-md-snippet.md"
[[ "${GORM_CODEX:-}" == 1 ]] && SNIPPET_FILE="$SCRIPT_DIR/agents-md-snippet-codex.md"
[[ -f "$SNIPPET_FILE" ]] && pointers="$(cat "$SNIPPET_FILE")"

if [[ "$platform" == "ios" ]]; then
    addendum="iOS/Swift project. Architecture rules live in \$HOME/.gor-mobile/rules/
(read via manifest.json / examples/index.json). See overlay sections inside
each SKILL.md for how to use them."
else
    addendum="Android/Kotlin projects: architecture rules live in \$HOME/.gor-mobile/rules/
(read via manifest.json / examples/index.json). See overlay sections
inside each SKILL.md for how to use them.

On Android-target sessions, invoke [[gor-mobile-using-android-cli]] before
research/exec/verify phases — it owns the phase→CLI-command mapping and
is authoritative for Android device ops.

A skill the user names that is not installed is not therefore missing: the
android CLI carries its own catalog of Google's domain skills, which neither
.claude/skills nor the user skills folder nor the plugin marketplaces can
see. Run 'android skills find <name>' before reporting any skill absent —
it exits 0 even on a miss, so read its output. To install what it finds,
follow the stock [[android-cli]] skill; the gor-mobile gotchas live in
[[gor-mobile-using-android-cli]].

Compose code: before writing or modifying any @Composable, invoke
[[gor-mobile-compose-internals]] — its rules digest (9 composable
properties, state, side effects) is mandatory, including for ad-hoc
edits outside a planned workflow."
fi

# Retention sweep: .gor-mobile plan artifacts are working files, not
# documentation — anything worth keeping long-term lives in git. Delete
# plans/specs/state entries untouched for artifact_ttl_days (marker field,
# default 30; 0 disables). Freshness is linked through the plan slug: a plan
# file, its workspace (state/<slug>/), and any spec its checkpoint references
# live and die as one unit while any of them is fresh. Runs before the
# checkpoint block so a just-pruned checkpoint is never advertised.
retention_note=""
if [[ -z "$readonly_session" ]]; then
    ttl_days="$(jq -r '.artifact_ttl_days // empty' "$marker" 2>/dev/null || true)"
    [[ "$ttl_days" =~ ^[0-9]+$ ]] || ttl_days=30
    gm="$root/.gor-mobile"
    if [[ "$ttl_days" -gt 0 && -d "$gm" ]]; then
        # 1) fresh slugs: plan file touched, workspace containing any recent
        #    file, or legacy flat checkpoint touched — within the TTL window.
        fresh_slugs=" "
        for f in "$gm"/plans/*.md; do
            [[ -e "$f" ]] || continue
            [[ -n "$(find "$f" -mtime "-$ttl_days" 2>/dev/null)" ]] || continue
            fresh_slugs="${fresh_slugs}$(basename "$f" .md) "
        done
        for d in "$gm"/state/*/; do
            [[ -d "$d" ]] || continue
            [[ -n "$(find "$d" -type f -mtime "-$ttl_days" -print -quit 2>/dev/null)" ]] || continue
            fresh_slugs="${fresh_slugs}$(basename "$d") "
        done
        for f in "$gm"/state/*.progress.md; do
            [[ -e "$f" ]] || continue
            [[ -n "$(find "$f" -mtime "-$ttl_days" 2>/dev/null)" ]] || continue
            fresh_slugs="${fresh_slugs}$(basename "$f" .progress.md) "
        done
        # 2) specs referenced by a fresh plan's checkpoint stay alive even
        #    when their own mtime is old (specs are read, not rewritten).
        protected_specs=" "
        for p in "$gm"/state/*/progress.md "$gm"/state/*.progress.md; do
            [[ -e "$p" ]] || continue
            case "$p" in
                */progress.md) slug="$(basename "$(dirname "$p")")" ;;
                *) slug="$(basename "$p" .progress.md)" ;;
            esac
            [[ "$fresh_slugs" == *" $slug "* ]] || continue
            while IFS= read -r ref; do
                protected_specs="${protected_specs}$(basename "$ref") "
            done < <(grep -o 'specs/[A-Za-z0-9._-]*\.md' "$p" 2>/dev/null | sort -u || true)
        done
        # 3) prune everything whose slug is stale.
        pruned=0
        for d in "$gm"/state/*/; do
            [[ -d "$d" ]] || continue
            [[ "$fresh_slugs" == *" $(basename "$d") "* ]] && continue
            rm -rf "$d" 2>/dev/null || continue
            pruned=$((pruned + 1))
        done
        for f in "$gm"/state/*.progress.md; do
            [[ -e "$f" ]] || continue
            [[ "$fresh_slugs" == *" $(basename "$f" .progress.md) "* ]] && continue
            rm -f "$f" 2>/dev/null || continue
            pruned=$((pruned + 1))
        done
        for f in "$gm"/plans/*.md; do
            [[ -e "$f" ]] || continue
            [[ "$fresh_slugs" == *" $(basename "$f" .md) "* ]] && continue
            rm -f "$f" 2>/dev/null || continue
            pruned=$((pruned + 1))
        done
        for f in "$gm"/specs/*.md; do
            [[ -e "$f" ]] || continue
            [[ -n "$(find "$f" -mtime "-$ttl_days" 2>/dev/null)" ]] && continue
            [[ "$protected_specs" == *" $(basename "$f") "* ]] && continue
            rm -f "$f" 2>/dev/null || continue
            pruned=$((pruned + 1))
        done
        if [[ "$pruned" -gt 0 ]]; then
            retention_note="<gor-mobile-retention>
Session-start retention sweep removed ${pruned} stale plan artifact(s) —
plans/specs/state under .gor-mobile/ untouched for ${ttl_days}+ days. Configure
via \"artifact_ttl_days\" in .gor-mobile/marker.json (0 disables the sweep).
</gor-mobile-retention>"
        fi
    fi
fi

# Project-local checkpoint (written by the plan/execution skills on safe
# boundaries). If present, point the session at it — strongly after a compact/
# resume, softly otherwise — so state is rehydrated from disk, not the summary.
checkpoint_block=""
if [[ -z "$planning" ]]; then
    state_dir="$root/.gor-mobile/state"
    cp_file="$(ls -t "$state_dir"/*/progress.md "$state_dir"/*.progress.md 2>/dev/null | head -1 || true)"
    if [[ -n "$cp_file" ]]; then
        # A clear right after a checkpoint was written (< 60 min) is the
        # writing-plans handoff — plan approved with "Yes, clear context" or a
        # manual /clear after the side panel or the fallback dialog — so
        # rehydrate strictly.
        # An old checkpoint on an unrelated /clear stays a soft pointer.
        fresh=""
        [[ -n "$(find "$cp_file" -mmin -60 2>/dev/null)" ]] && fresh=1
        if [[ "${GORM_CODEX:-}" == 1 ]]; then
            checkpoint_block="<gor-mobile-resume>
Possible checkpoint: ${cp_file}
Use it only if it matches the current task and approved plan. A new request or
a plan transferred by Codex takes precedence. Compaction never grants approval.
</gor-mobile-resume>"
        elif [[ "$src" == "compact" || "$src" == "resume" ]]; then
            checkpoint_block="<gor-mobile-resume>
You are resuming a gor-mobile session after a compaction. A checkpoint exists at:
  ${cp_file}
BEFORE anything else: read it and the plan/spec it references. Take task state
from the checkpoint and the plan, NOT from the summary above. Continue from its
'Next action'.
</gor-mobile-resume>"
        elif [[ "$src" == "clear" && -n "$fresh" ]]; then
            checkpoint_block="<gor-mobile-resume>
Context was cleared at the plan→execution boundary (the clear option was
chosen at the writing-plans handoff). A fresh checkpoint exists at:
  ${cp_file}
BEFORE anything else: read it and the plan/spec it references, then start
executing with the sub-skill named in the plan header
(gor-mobile-subagent-driven-development or gor-mobile-executing-plans). If the
user's first message asks for something unrelated instead, do that and leave the
checkpoint alone.
</gor-mobile-resume>"
        else
            checkpoint_block="<gor-mobile-resume>
A gor-mobile checkpoint exists at ${cp_file}. If you are resuming prior work,
read it and its referenced plan/spec before continuing.
</gor-mobile-resume>"
        fi
    fi
fi

injection="<gor-mobile-skill-discipline>
You have gor-mobile superpowers.

**Below is the full content of your 'gor-mobile-using-superpowers' skill - your introduction to using skills. For all other skills, invoke them by name:**

${content}
</gor-mobile-skill-discipline>

<gor-mobile-workflow-pointers>
${pointers}
</gor-mobile-workflow-pointers>

<gor-mobile-android-addendum>
${addendum}
</gor-mobile-android-addendum>"

[[ -n "$checkpoint_block" ]] && injection="$injection

$checkpoint_block"

[[ -n "$ast_index_note" ]] && injection="$injection

$ast_index_note"

[[ -n "$retention_note" ]] && injection="$injection

$retention_note"

jq -n --arg ctx "$injection" '{
    hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: $ctx
    }
}'
