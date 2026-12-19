import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { GOR_MOBILE_HOME, HOME, MANAGED_TAG } from "../constants.js";
import type { HookEntry, ManagedSettings } from "../types.js";
import type { TargetSpec } from "../targets.js";
import { ensureParentDir, readJsonSafe, writeJson } from "./paths.js";

type HookType = "SessionStart" | "UserPromptSubmit" | "PreToolUse";

// Path-independent fingerprint of each managed hook's command. The absolute
// path in the stored command differs per machine (it embeds $HOME / a custom
// GOR_MOBILE_HOME), but the `templates/<file>.sh` tail is invariant — match on
// it so legacy, untagged entries are still recognized as ours.
const HOOK_MARKER: Record<HookType, string> = {
  SessionStart: "templates/session-start-hook.sh",
  UserPromptSubmit: "templates/user-prompt-submit-hook.sh",
  PreToolUse: "templates/ast-index-guard-hook.sh"
};

// An entry is ours if it carries the managed tag OR its command points at our
// template. The second clause is the load-bearing one: entries written before
// MANAGED_TAG existed (old bash CLI), by a manual edit, a format migration, or
// a broken merge that dropped the tag have no tag yet must still be collapsed —
// otherwise they accumulate and each one re-injects the full hook payload.
function isManagedEntry(entry: HookEntry, hookType: HookType): boolean {
  if ((entry._managed_by ?? "") === MANAGED_TAG) return true;
  const marker = HOOK_MARKER[hookType];
  return (entry.hooks ?? []).some(
    (h) => h.type === "command" && typeof h.command === "string" && h.command.includes(marker)
  );
}

function ensureSettingsFile(hooksFile: string): ManagedSettings {
  ensureParentDir(hooksFile);
  if (!existsSync(hooksFile)) {
    writeJson(hooksFile, {});
  }
  return readJsonSafe<ManagedSettings>(hooksFile, {});
}

// Replace every managed entry (tagged or legacy-untagged) for this event with a
// single freshly-tagged one. Returns how many prior managed entries were folded
// in, so callers can report `collapsed N → 1` when self-healing duplicates.
// For Claude the file is settings.json (other keys preserved); for Codex it is
// a dedicated hooks.json — same `{ "hooks": { ... } }` shape either way.
function upsertHook(target: TargetSpec, hookType: HookType): { collapsed: number } {
  const { hooksFile } = target;
  const settings = ensureSettingsFile(hooksFile);
  settings.hooks = settings.hooks ?? {};
  const existing = settings.hooks[hookType] ?? [];
  const previous = existing.filter((entry) => !isManagedEntry(entry, hookType));
  settings.hooks[hookType] = [...previous, expectedHook(target, hookType)];
  writeJson(hooksFile, settings);
  return { collapsed: existing.length - previous.length };
}

function removeHook(hooksFile: string, hookType: HookType): void {
  if (!existsSync(hooksFile)) return;
  const settings = readJsonSafe<ManagedSettings>(hooksFile, {});
  if (!settings.hooks || !settings.hooks[hookType]) return;
  const remaining = settings.hooks[hookType].filter(
    (entry) => !isManagedEntry(entry, hookType)
  );
  if (remaining.length === 0) {
    delete settings.hooks[hookType];
  } else {
    settings.hooks[hookType] = remaining;
  }
  writeJson(hooksFile, settings);
}

// The same definition drives installation and doctor. Never execute commands
// taken from project settings as a diagnostic probe.
function expectedHook(target: TargetSpec, event: HookType): HookEntry {
  const codex = target.id === "codex";
  const matchers: Record<HookType, string> = {
    SessionStart: codex ? "startup|clear|compact|resume|fork" : "startup|clear|compact|resume",
    UserPromptSubmit: "",
    PreToolUse: codex ? "Bash" : "Grep|Bash"
  };
  const prefix = codex && event !== "PreToolUse" ? "GORM_CODEX=1 " : "";
  const command = `${prefix}bash "${GOR_MOBILE_HOME}/${HOOK_MARKER[event]}"`;
  // Pin Git Bash for Claude on Windows. Codex uses a different hook schema.
  return {
    _managed_by: MANAGED_TAG,
    matcher: matchers[event],
    hooks: [codex ? { type: "command", command } : { type: "command", command, shell: "bash" }]
  };
}

export function hookMatchesTemplate(event: HookType, target: TargetSpec): boolean {
  const settings = readJsonSafe<ManagedSettings>(target.hooksFile, {});
  const entry = settings.hooks?.[event]?.find(item => isManagedEntry(item, event));
  const expected = expectedHook(target, event);
  const actual = entry?.hooks?.[0];
  const wanted = expected.hooks[0]!;
  return entry?.matcher === expected.matcher && entry.hooks?.length === 1 &&
    actual?.type === wanted.type && actual.command === wanted.command && actual.shell === wanted.shell;
}

export function installSessionStartHook(target: TargetSpec): { collapsed: number } {
  return upsertHook(target, "SessionStart");
}

export function removeSessionStartHook(target: TargetSpec): void {
  removeHook(target.hooksFile, "SessionStart");
}

export function installUserPromptSubmitHook(target: TargetSpec): { collapsed: number } {
  return upsertHook(target, "UserPromptSubmit");
}

export function removeUserPromptSubmitHook(target: TargetSpec): void {
  removeHook(target.hooksFile, "UserPromptSubmit");
}

// Codex ships PreToolUse too (stable since codex-cli 0.142, same exit-2 +
// stderr deny contract — developers.openai.com/codex/hooks), but has no Grep
// tool (grep only ever arrives via Bash) and intercepts only simple shell
// commands, so its matcher is Bash-only and the prose contour stays as the
// backstop for the partial coverage.
export function installAstIndexGuardHook(target: TargetSpec): { collapsed: number } {
  return upsertHook(target, "PreToolUse");
}

export function removeAstIndexGuardHook(target: TargetSpec): void {
  removeHook(target.hooksFile, "PreToolUse");
}

// Claude Code's plan-approval dialog is the one place the harness clears
// context exactly once, at the plan→execute seam ("Yes, clear context …").
// The option is gated by this setting, off by default — the writing-plans
// handoff relies on it, so init/repair enable it in settings.local.json.
// If a future CLI drops the setting, the dialog simply loses the option and
// the overlay's AskUserQuestion fallback still covers the seam.
export const CLEAR_CONTEXT_ON_PLAN_ACCEPT = "showClearContextOnPlanAccept";

/** Returns true if this run turned the setting on (false = already enabled). */
export function enableClearContextOnPlanAccept(file: string): boolean {
  const settings = ensureSettingsFile(file);
  if (settings[CLEAR_CONTEXT_ON_PLAN_ACCEPT] === true) return false;
  settings[CLEAR_CONTEXT_ON_PLAN_ACCEPT] = true;
  writeJson(file, settings);
  return true;
}

export function removeClearContextOnPlanAccept(file: string): void {
  if (!existsSync(file)) return;
  const settings = readJsonSafe<ManagedSettings>(file, {});
  if (!(CLEAR_CONTEXT_ON_PLAN_ACCEPT in settings)) return;
  delete settings[CLEAR_CONTEXT_ON_PLAN_ACCEPT];
  writeJson(file, settings);
}

// Subagents dispatched by the execution skills go through the session's
// permission checks; a Bash call outside the allowlist stalls the run on a
// prompt. These entries cover verification, device work and review packaging.
// `node` is deliberately NOT allowed broadly (that would grant unprompted
// arbitrary code execution to every session in the repo) — see
// codexCompanionAllowEntry() for the exact-path rule scoped to the installed
// Codex companion script.
export const AGENT_PERMISSION_ENTRIES = [
  "Bash(git diff:*)",
  "Bash(git status:*)",
  "Bash(git rev-parse:*)",
  "Bash(git symbolic-ref:*)",
  "Bash(git log:*)",
  "Bash(ls:*)",
  "Bash(./gradlew:*)",
  // on-device verification via the android CLI must run unprompted
  "Bash(android:*)",
  // The android CLI reads no device state, and `android input` cannot reach a
  // node without text or content description, so those two paths end in `adb`
  // (see the using-android-cli skill). Subcommands are listed one by one: a blanket
  // `adb shell` entry is a shell on the device, which is not what a
  // verification step needs.
  "Bash(adb devices:*)",
  "Bash(adb shell input:*)",
  "Bash(adb shell dumpsys:*)",
  "Bash(adb shell am start:*)",
  "Bash(adb shell pm list:*)",
  "Bash(adb logcat:*)",
  // runtime evidence for the systematic-debugging overlay; every debroid
  // command is read-or-control on a debuggable process and returns JSON
  "Bash(debroid:*)",
  // KMM repos verify the iOS half from the same plan. `xcrun` is not allowed
  // broadly (it fronts the whole toolchain) — only the simulator control it
  // actually needs.
  "Bash(xcodebuild:*)",
  "Bash(xcrun simctl:*)"
];

const CROSS_REVIEW_ENV = "GOR_MOBILE_CROSS_REVIEW=1";

// The final review's CLI route, spelled as the Claude review overlay runs it
// from the project root. The helper only pipes a prepared patch to a read-only
// `codex exec`.
export const CROSS_REVIEW_HELPER_ENTRY =
  "Bash(node .claude/skills/gor-mobile-requesting-code-review/scripts/cross-review.mjs:*)";

/**
 * Resolve the newest installed Codex companion script and return an exact-path
 * Bash allow entry for it, or null when the plugin is not installed. No shell
 * involved (plain fs readdir + mtime sort), unlike the `ls -t` listing a review
 * dispatch would run at review time.
 *
 * The entry carries the `GOR_MOBILE_CROSS_REVIEW=1` prefix the review overlay
 * prescribes: Claude Code matches an allow rule against the whole command
 * line, so `Bash(node <path>:*)` does not cover the prefixed call (measured on
 * Claude Code 2.1.353).
 */
export function codexCompanionAllowEntry(): string | null {
  const codexDir = join(HOME, ".claude", "plugins", "cache", "openai-codex", "codex");
  if (!existsSync(codexDir)) return null;
  let versions: string[];
  try {
    versions = readdirSync(codexDir);
  } catch {
    return null;
  }
  let newest: { scriptPath: string; mtimeMs: number } | null = null;
  for (const version of versions) {
    const scriptPath = join(codexDir, version, "scripts", "codex-companion.mjs");
    if (!existsSync(scriptPath)) continue;
    let mtimeMs: number;
    try {
      mtimeMs = statSync(scriptPath).mtimeMs;
    } catch {
      continue;
    }
    if (!newest || mtimeMs > newest.mtimeMs) newest = { scriptPath, mtimeMs };
  }
  return newest ? `Bash(${CROSS_REVIEW_ENV} node ${newest.scriptPath}:*)` : null;
}

/**
 * Marker-recorded codex-companion allow entries that no longer match the
 * current resolution — left behind after a plugin update moves the newest
 * version's script path. init/repair fold these into the same staleOwned
 * scrub as STALE_PERMISSION_ENTRIES instead of letting them pile up in
 * settings.local.json and managed_permissions until uninstall.
 */
export function staleCodexCompanionEntries(managed: string[]): string[] {
  const current = codexCompanionAllowEntry();
  const pattern = /^Bash\((?:GOR_MOBILE_CROSS_REVIEW=1 )?node .*codex-companion\.mjs:\*\)$/;
  return managed.filter((e) => pattern.test(e) && e !== current);
}

/** The SDD skill and its subagents invoke the SDD scripts by absolute path. */
export function sddScriptsAllowEntry(): string {
  return `Bash(${join(GOR_MOBILE_HOME, "scripts")}/:*)`;
}

/** Entries whose exact text depends on this machine — resolved at install time. */
export function dynamicAgentAllowEntries(): string[] {
  const entries = [sddScriptsAllowEntry(), CROSS_REVIEW_HELPER_ENTRY];
  const codex = codexCompanionAllowEntry();
  if (codex) entries.push(codex);
  return entries;
}

// Entries earlier dev builds wrote that current builds must scrub (only when
// the marker proves we wrote them).
export const STALE_PERMISSION_ENTRIES = ["Bash(node:*)"];

// 0.4.x init/repair wrote this key for the gor-execute workflow. Kept only so
// the legacy cleanup (init/repair/uninstall) can remove what the marker says
// we wrote; nothing writes it anymore.
export const WORKFLOW_SIZE_GUIDELINE = "workflowSizeGuideline";

export function removeWorkflowSizeGuideline(file: string): void {
  if (!existsSync(file)) return;
  const settings = readJsonSafe<ManagedSettings>(file, {});
  if (!(WORKFLOW_SIZE_GUIDELINE in settings)) return;
  delete settings[WORKFLOW_SIZE_GUIDELINE];
  writeJson(file, settings);
}

/** Merge entries into permissions.allow; returns the ones actually added. */
export function ensurePermissionAllow(file: string, entries: string[]): string[] {
  const settings = ensureSettingsFile(file);
  settings.permissions = settings.permissions ?? {};
  const allow = settings.permissions.allow ?? [];
  const added = entries.filter((e) => !allow.includes(e));
  if (added.length === 0) return [];
  settings.permissions.allow = [...allow, ...added];
  writeJson(file, settings);
  return added;
}

export function removePermissionAllow(file: string, entries: string[]): void {
  if (!existsSync(file) || entries.length === 0) return;
  const settings = readJsonSafe<ManagedSettings>(file, {});
  const allow = settings.permissions?.allow;
  if (!allow) return;
  const remaining = allow.filter((e) => !entries.includes(e));
  if (remaining.length === allow.length) return;
  settings.permissions!.allow = remaining;
  writeJson(file, settings);
}

export function countManagedHooks(hookType: HookType, target: TargetSpec): number {
  const settings = readJsonSafe<ManagedSettings>(target.hooksFile, {});
  const entries = settings.hooks?.[hookType] ?? [];
  return entries.filter((e) => isManagedEntry(e, hookType)).length;
}

export function hasManagedHook(hookType: HookType, target: TargetSpec): boolean {
  return countManagedHooks(hookType, target) > 0;
}

// Path-based probe used by target detection — true if either managed hook event
// has at least one of our entries in the given hooks file.
export function hasManagedHooksInFile(hooksFile: string): boolean {
  const settings = readJsonSafe<ManagedSettings>(hooksFile, {});
  for (const hookType of ["SessionStart", "UserPromptSubmit", "PreToolUse"] as const) {
    const entries = settings.hooks?.[hookType] ?? [];
    if (entries.some((e) => isManagedEntry(e, hookType))) return true;
  }
  return false;
}
