#!/usr/bin/env bash
# UserPromptSubmit hook: skill-routing reminder injected before the first user
# prompt of a session inside a gor-mobile project.
#
# Both clients require a project marker.
#
# Once per session, not per prompt: the reminder used to ride on every prompt
# and accumulate in the transcript (~360 tokens each). A once-stated instruction
# is retained; the flag file keyed by session_id makes later prompts a no-op.
# The SessionStart hook clears its own flag on every start, so a compact / clear /
# resume gets the reminder once more.

set -euo pipefail

# A peer reviewer must never start another workflow or touch session state.
if [[ -n "${GOR_MOBILE_CROSS_REVIEW:-}" ]]; then
    printf '{}\n'
    exit 0
fi

input="$(cat)"
cwd="$(printf '%s' "$input" | jq -r '.cwd // empty' 2>/dev/null || true)"
[[ -n "$cwd" ]] || cwd="$PWD"

root=""
dir="$cwd"
while [[ -n "$dir" && "$dir" != "/" ]]; do
    if [[ -f "$dir/.gor-mobile/marker.json" || -f "$dir/.gor-mobile.json" ]]; then
        root="$dir"; break
    fi
    [[ "$dir" == "$HOME" ]] && break
    nd="$(dirname "$dir")"
    [[ "$nd" == "$dir" ]] && break
    dir="$nd"
done
if [[ -z "$root" ]]; then
    printf '{}\n'
    exit 0
fi

# Plan mode may be entered after the first prompt. Never consume the execution reminder here.
if [[ "${GORM_CODEX:-}" == 1 && "$(printf '%s' "$input" | jq -r '.permission_mode // empty' 2>/dev/null || true)" == plan ]]; then
    jq -n '{hookSpecificOutput: {hookEventName: "UserPromptSubmit",
        additionalContext: "Codex Plan mode. Use gor-mobile-writing-plans. Inspect read-only, clarify decisions, and present the complete plan in chat. Defer file writes, builds and execution until approved in a writable mode."}}'
    exit 0
fi

# session_id is validated as a plain token before it becomes a file name.
session_id="$(printf '%s' "$input" | jq -r '.session_id // empty' 2>/dev/null || true)"
[[ "$session_id" =~ ^[A-Za-z0-9._-]+$ ]] || session_id=""
flag=""
if [[ -n "$session_id" && -z "${GORM_DIAGNOSTIC:-}" ]]; then
    flag="$root/.gor-mobile/state/.reminded-$session_id"
    if [[ -f "$flag" ]]; then
        printf '{}\n'
        exit 0
    fi
fi

reminder='<gor-mobile-turn-reminder>
Route the request to a gor-mobile skill before the first tool call or clarifying question — the skills carry the repo'"'"'s Android conventions and gates, which the code does not show:

- "add/make/build/implement/create/do" a feature/screen/component/task (including tracker IDs like ARU-1234) → gor-mobile-brainstorming or gor-mobile-writing-plans.
- Bug/failure/unexpected behavior/"why does X happen" → gor-mobile-systematic-debugging.
- "Review this code" / completion claims → gor-mobile-requesting-code-review.
- Running an existing written plan → the sub-skill named in the plan header: gor-mobile-subagent-driven-development or gor-mobile-executing-plans.

A non-gor-mobile skill match (tracker, figma) does not replace this routing. gor-mobile flows never run git commit / branch / checkout / worktree — the user decides when to commit and on which branch.
</gor-mobile-turn-reminder>'

if [[ -n "$flag" ]]; then
    { mkdir -p "$(dirname "$flag")" && : > "$flag"; } 2>/dev/null || true
fi

jq -n --arg ctx "$reminder" '{
    hookSpecificOutput: {
        hookEventName: "UserPromptSubmit",
        additionalContext: $ctx
    }
}'
