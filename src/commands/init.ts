import { cpSync, existsSync } from "node:fs";
import { join } from "node:path";
import pc from "picocolors";
import { cancel, isCancel, select } from "@clack/prompts";
import {
  CLAUDE_JSON,
  DEV_KNOWLEDGE_MCP_NAME,
  GOR_MOBILE_TEMPLATES_DIR,
  GOR_MOBILE_VERSION,
  LEGACY_PROJECT_MARKER_NAME,
  PROJECT_MARKER_NAME,
  PROJECT_STATE_DIR
} from "../constants.js";
import { provisionProjectAndroidSkill } from "../helpers/android-cli.js";
import { androidCliPath } from "../helpers/deps.js";
import { astIndexPath } from "../helpers/ast-index.js";
import { debroidSkillSourceDir } from "../helpers/debroid.js";
import { resolveDevKnowledgeKey } from "../helpers/dev-knowledge.js";
import { applyEnabledPlugins, SUPERPOWERS_KEY } from "../helpers/enabled-plugins.js";
import { copyHookTemplates, installAgents, installSkills } from "../helpers/install-assets.js";
import {
  cleanLegacyProjectMcp,
  LEGACY_PROJECT_MCP_FILE,
  malformedMcpMessage,
  registerLocalMcp,
  removeApprovedMcpServers
} from "../helpers/mcp-register.js";
import {
  classifyDir,
  detectPlatform,
  ensureGitignoreFallback,
  ensureLocalExclude,
  findGitRoot,
  gitInit,
  hasProjectMarker,
  legacyProjectMarkerPath,
  migrateProjectMarker,
  readProjectMarker,
  removeLocalExclude,
  writeProjectMarker,
  type ProjectMarker,
  type ProjectPlatform
} from "../helpers/project.js";
import { readManifest } from "../helpers/rules-pack.js";
import { migrateStateLayout } from "../helpers/state-artifacts.js";
import {
  AGENT_PERMISSION_ENTRIES,
  CLEAR_CONTEXT_ON_PLAN_ACCEPT,
  dynamicAgentAllowEntries,
  staleCodexCompanionEntries,
  enableClearContextOnPlanAccept,
  ensurePermissionAllow,
  installAstIndexGuardHook,
  installSessionStartHook,
  installUserPromptSubmitHook,
  removePermissionAllow,
  STALE_PERMISSION_ENTRIES,
  WORKFLOW_SIZE_GUIDELINE
} from "../helpers/settings-merge.js";
import { describeLegacyCleanup, LEGACY_RUNNER_AGENT, removeLegacyWorkflows } from "../helpers/workflows-legacy.js";
import { CODEX_EXCLUDES, installProjectCodex, removeLegacyCodexWorkflow } from "../helpers/codex-project.js";
import { agentHomeExists, projectClaudeSpec } from "../targets.js";
import { confirmStep } from "../ui/confirm-step.js";
import { log } from "../ui/log.js";
import { note } from "../ui/note.js";
import { forceNoTui, isTuiOn } from "../ui/tui-mode.js";

export interface InitOptions {
  dryRun?: boolean;
  yes?: boolean;
  noTui?: boolean;
  tui?: boolean;
  platform?: string;
  /** comma-separated extra plugins to enable in settings.local.json. */
  plugins?: string;
  /** current date, injected for testability (YYYY-MM-DD). */
  now?: string;
}

// Local-ignore entries so nothing gor-mobile writes shows up in git. The
// marker lives under .gor-mobile/, so that one directory line covers it.
const EXCLUDE_ENTRIES = [".claude/", `${PROJECT_STATE_DIR}/`, ...(agentHomeExists("codex") ? CODEX_EXCLUDES : [])];

function machineReady(): { ok: boolean; reason?: string } {
  if (!existsSync(join(GOR_MOBILE_TEMPLATES_DIR, "session-start-hook.sh"))) {
    return { ok: false, reason: "hook scripts not found in ~/.gor-mobile/templates" };
  }
  if (!readManifest()) {
    return { ok: false, reason: "rules pack not installed in ~/.gor-mobile/rules" };
  }
  return { ok: true };
}

function parsePlatformFlag(raw: string | undefined): ProjectPlatform | null {
  if (!raw) return null;
  const t = raw.trim().toLowerCase();
  if (t === "android" || t === "ios") return t;
  throw new Error(`unknown --platform '${raw}' (expected android or ios)`);
}

async function resolvePlatform(
  root: string,
  opts: InitOptions,
  marker: ProjectMarker
): Promise<ProjectPlatform> {
  const fromFlag = parsePlatformFlag(opts.platform);
  if (fromFlag) return fromFlag;
  if (marker.platform) return marker.platform;
  const detected = detectPlatform(root);
  if (detected) return detected;

  // Greenfield: no build markers → ask (never guess).
  if (opts.yes || !isTuiOn()) {
    log.info("No build markers found — defaulting platform to android (override with --platform).");
    return "android";
  }
  const pick = await select<ProjectPlatform>({
    message: "What platform is this project?",
    options: [
      { value: "android", label: "Android", hint: "Kotlin / Jetpack" },
      { value: "ios", label: "iOS", hint: "Swift (early support)" }
    ],
    initialValue: "android"
  });
  if (isCancel(pick)) {
    cancel("Cancelled");
    process.exit(130);
  }
  return pick;
}

async function ensureGit(root: string, opts: InitOptions): Promise<"git" | "gitignore" | "none"> {
  if (findGitRoot(root)) return "git";
  if (opts.dryRun) return "none";

  const doInit = opts.yes
    ? true
    : await confirmStep("This folder is not a git repo. Run 'git init' now? (needed for local-only install)", true);
  if (doInit && (await gitInit(root))) {
    log.ok("git init");
    return "git";
  }
  return "gitignore";
}

async function writeExcludes(root: string, mode: "git" | "gitignore" | "none"): Promise<void> {
  if (mode === "none") return;
  if (mode === "git") {
    const res = await ensureLocalExclude(root, EXCLUDE_ENTRIES);
    if (res && res.added.length > 0) log.ok(`Local ignore updated (${res.file})`);
    else log.info("Local ignore already covers gor-mobile files");
    return;
  }
  const res = ensureGitignoreFallback(root, EXCLUDE_ENTRIES);
  if (res.added.length > 0) {
    log.warn(`No git repo — wrote ${res.added.join(", ")} to .gitignore (will be committed).`);
  }
}

export async function cmdInit(opts: InitOptions = {}): Promise<void> {
  if (opts.noTui || opts.tui === false) forceNoTui();

  // A real init needs the machine set up; a dry-run only describes the plan, so
  // it works anywhere and just warns when setup is missing.
  const ready = machineReady();
  if (!ready.ok && !opts.dryRun) {
    log.err(`Machine not set up: ${ready.reason}.`);
    log.info("Run 'gor-mobile setup' once per machine, then re-run 'gor-mobile init' here.");
    process.exit(1);
  }

  const root = process.cwd();
  const spec = projectClaudeSpec(root);
  const marker = readProjectMarker(root);
  const reinit = hasProjectMarker(root);
  const legacyMarker = existsSync(legacyProjectMarkerPath(root));

  console.log("");
  console.log(pc.bold(pc.magenta(`gor-mobile init`)) + pc.dim(`  ·  ${root}`));
  if (reinit) log.info("Existing install found — refreshing (idempotent re-init).");
  if (opts.dryRun) log.info("DRY RUN — no changes will be made");

  // Re-init and an explicit --platform both mean the user already answered the
  // question this gate asks; a marker platform means we installed here before.
  const gateApplies = !reinit && !marker.platform && !opts.platform;
  if (gateApplies) {
    const { shape, evidence } = classifyDir(root);
    const why = evidence.join(", ");
    if (opts.dryRun) {
      if (shape === "foreign") log.warn(`would refuse: foreign directory (${why})`);
      else if (shape === "empty") log.info("would prompt: empty directory (greenfield)");
    } else if (shape === "foreign") {
      if (opts.yes || !isTuiOn()) {
        log.err(`This does not look like an Android/iOS project: ${why}.`);
        log.info("Re-run with --platform android|ios if this is intentional.");
        process.exit(1);
      }
      const proceed = await confirmStep(
        `This does not look like an Android/iOS project (${why}). Install anyway?`,
        false
      );
      if (!proceed) {
        cancel("Cancelled");
        process.exit(130);
      }
    } else if (shape === "empty" && !(opts.yes || !isTuiOn())) {
      const proceed = await confirmStep(
        "This folder is empty. Initialize it as a new project?",
        true
      );
      if (!proceed) {
        cancel("Cancelled");
        process.exit(130);
      }
    } else if (shape === "empty") {
      log.info("Empty folder — initializing as a greenfield project.");
    }
  }

  const platform = await resolvePlatform(root, opts, marker);
  log.info(`Platform: ${platform}`);

  if (opts.dryRun) {
    if (!ready.ok) {
      log.warn(`Machine not set up (${ready.reason}) — run 'gor-mobile setup' before a real init.`);
    }
    console.log("");
    for (const line of [
      ...(agentHomeExists("codex") ? ["Codex: install .agents/skills + .codex agents/hooks and disable Superpowers locally"] : []),
      `install skills → ${spec.skillsDir}`,
      `install agents → ${spec.agentsDir}`,
      `permission allowlist for skill subagents (git/ls, gradle, android CLI, adb, debroid, SDD scripts + codex companion) → ${spec.hooksFile}`,
      ...((marker.managed_workflows?.length ?? 0) > 0 ||
      (marker.managed_settings ?? []).includes(WORKFLOW_SIZE_GUIDELINE) ||
      existsSync(join(spec.agentsDir, LEGACY_RUNNER_AGENT))
        ? [`remove 0.4.x leftovers: .claude/workflows/gor-*.js, agents/gor-mobile-runner.md, ${WORKFLOW_SIZE_GUIDELINE}`]
        : []),
      `merge SessionStart + UserPromptSubmit + PreToolUse → ${spec.hooksFile}`,
      `disable ${SUPERPOWERS_KEY} in ${spec.hooksFile}` +
        (opts.plugins ? ` (+enable ${opts.plugins})` : ""),
      `enable ${CLEAR_CONTEXT_ON_PLAN_ACCEPT} in ${spec.hooksFile}`,
      `register ${DEV_KNOWLEDGE_MCP_NAME} → ${CLAUDE_JSON} (local scope, projects["${root}"])`,
      "android init → copy stock skill into .claude/skills, drop Claude-home copy",
      `write ${PROJECT_MARKER_NAME} (platform=${platform})`,
      ...(legacyMarker
        ? [`move ${LEGACY_PROJECT_MARKER_NAME} → ${PROJECT_MARKER_NAME}, drop its exclude line`]
        : []),
      ...(existsSync(join(root, LEGACY_PROJECT_MCP_FILE))
        ? [`drop ${DEV_KNOWLEDGE_MCP_NAME} from ${LEGACY_PROJECT_MCP_FILE}, clear its exclude line`]
        : []),
      `git exclude += ${EXCLUDE_ENTRIES.join(", ")}`
    ]) {
      console.log(`    ${pc.dim("[dry-run]")} ${line}`);
    }
    return;
  }

  const gitMode = await ensureGit(root, opts);

  if (agentHomeExists("codex")) {
    // Older shared scripts only support global Codex hooks.
    copyHookTemplates();
    installProjectCodex(root);
    removeLegacyCodexWorkflow();
  }

  // Hooks → settings.local.json (never committed by Claude Code).
  installSessionStartHook(spec);
  installUserPromptSubmitHook(spec);
  installAstIndexGuardHook(spec);
  log.ok(`Hooks → ${spec.hooksFile}`);

  const skills = installSkills(spec);
  log.ok(`${skills.installed.length} gor-mobile-* skills → ${spec.skillsDir}`);
  if (skills.missingPrefix.length > 0) {
    log.warn(`Frontmatter rewrite issues in ${skills.missingPrefix.length} skill(s)`);
  }

  const agents = installAgents(spec);
  log.ok(`${agents.length} review agents → ${spec.agentsDir}`);

  const legacy = removeLegacyWorkflows(spec, marker);
  const legacyNote = describeLegacyCleanup(legacy);
  if (legacyNote) log.ok(legacyNote);

  const allowEntries = [...AGENT_PERMISSION_ENTRIES, ...dynamicAgentAllowEntries()];
  const addedPerms = ensurePermissionAllow(spec.hooksFile, allowEntries);
  if (addedPerms.length > 0) log.ok(`Permission allowlist +${addedPerms.length} (skill subagents run unprompted)`);

  const staleOwned = [
    ...STALE_PERMISSION_ENTRIES.filter((e) => (marker.managed_permissions ?? []).includes(e)),
    ...staleCodexCompanionEntries(marker.managed_permissions ?? [])
  ];
  if (staleOwned.length > 0) {
    removePermissionAllow(spec.hooksFile, staleOwned);
    log.ok(`Scrubbed stale permission entr${staleOwned.length === 1 ? "y" : "ies"}: ${staleOwned.join(", ")}`);
  }

  const extraPlugins = (opts.plugins ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const managedPlugins = applyEnabledPlugins(spec.hooksFile, extraPlugins, [SUPERPOWERS_KEY]);
  log.ok(
    extraPlugins.length > 0
      ? `Plugins: disabled superpowers, enabled ${extraPlugins.join(", ")}`
      : "Disabled duplicate superpowers plugin for this repo"
  );

  // Ownership comes from the marker: a same-named entry we did not write is a
  // hand-configured server and must survive an idempotent re-init.
  const mcp = registerLocalMcp(root, marker.managed_mcp ?? []);
  if (mcp.written) {
    log.ok(`${DEV_KNOWLEDGE_MCP_NAME} → ${mcp.path} (local scope, nothing in the repo)`);
  } else if (mcp.malformed) {
    log.warn(malformedMcpMessage(mcp.path));
  } else {
    log.info(`${DEV_KNOWLEDGE_MCP_NAME} already configured by hand — left as is`);
  }

  // Installs before 0.3.6 put the server in <repo>/.mcp.json. Local scope
  // replaces it, so the stray file, its approval entry and its ignore line go.
  const legacyMcp = cleanLegacyProjectMcp(root, marker.managed_mcp ?? []);
  if (legacyMcp.malformed) {
    log.warn(malformedMcpMessage(legacyMcp.path));
  } else if (legacyMcp.removed.length > 0) {
    removeApprovedMcpServers(spec.hooksFile, legacyMcp.removed);
    await removeLocalExclude(root, [LEGACY_PROJECT_MCP_FILE]);
    log.ok(
      legacyMcp.fileDeleted
        ? `Removed ${LEGACY_PROJECT_MCP_FILE} (server now lives in local scope)`
        : `Dropped ${legacyMcp.removed.join(", ")} from ${LEGACY_PROJECT_MCP_FILE}`
    );
  }
  const managedMcp = mcp.written
    ? [...new Set([...(marker.managed_mcp ?? []), DEV_KNOWLEDGE_MCP_NAME])]
    : (marker.managed_mcp ?? []);

  if (resolveDevKnowledgeKey().key === null) {
    log.warn("Developer Knowledge API key not set — run 'gor-mobile mcp' to add it");
  }

  const clearContextEnabled = enableClearContextOnPlanAccept(spec.hooksFile);
  const managedSettings = clearContextEnabled
    ? [...new Set([...(marker.managed_settings ?? []), CLEAR_CONTEXT_ON_PLAN_ACCEPT])]
    : (marker.managed_settings ?? []);
  if (clearContextEnabled) {
    log.ok(`Enabled ${CLEAR_CONTEXT_ON_PLAN_ACCEPT} (plan-approval "clear context" option)`);
  }

  const android = await provisionProjectAndroidSkill(spec.skillsDir);
  if (android.installed) log.ok(`android-cli skill → ${spec.skillsDir}/android-cli/`);
  else if (!android.ran) log.warn("android CLI not on PATH — skipped android-cli skill (run 'gor-mobile setup')");
  else log.warn(`android-cli skill not placed: ${android.error ?? "stock skill missing"}`);

  const debroidSrc = debroidSkillSourceDir();
  if (existsSync(join(debroidSrc, "SKILL.md"))) {
    cpSync(debroidSrc, join(spec.skillsDir, "debroid-cli"), { recursive: true });
    log.ok(`debroid-cli skill → ${spec.skillsDir}/debroid-cli/`);
  }

  if (platform === "android") noteAstIndex(root);

  const stateMigration = migrateStateLayout(root);
  if (stateMigration.migrated.length > 0) {
    log.ok(`Migrated ${stateMigration.migrated.length} checkpoint(s) → .gor-mobile/state/<plan>/progress.md`);
  }

  const nextMarker: ProjectMarker = {
    ...marker,
    platform,
    version: GOR_MOBILE_VERSION,
    installed_at: opts.now ?? marker.installed_at ?? new Date().toISOString().slice(0, 10),
    managed_plugins: managedPlugins,
    managed_settings: managedSettings.filter((k) => k !== WORKFLOW_SIZE_GUIDELINE),
    managed_permissions: [
      ...new Set([
        ...(marker.managed_permissions ?? []).filter((e) => !staleOwned.includes(e)),
        ...addedPerms
      ])
    ],
    managed_mcp: managedMcp,
    artifact_ttl_days: typeof marker.artifact_ttl_days === "number" ? marker.artifact_ttl_days : 30
  };
  delete nextMarker.managed_workflows;
  writeProjectMarker(root, nextMarker);
  log.ok(`Wrote ${PROJECT_MARKER_NAME}`);

  // Pre-0.3.5 installs kept the marker at the repo root; the fresh one is
  // already written, so this only clears the stray file and its ignore line.
  if (migrateProjectMarker(root)) {
    log.ok(`Moved ${LEGACY_PROJECT_MARKER_NAME} → ${PROJECT_MARKER_NAME}`);
    if (gitMode === "git") await removeLocalExclude(root, [LEGACY_PROJECT_MARKER_NAME]);
  }

  await writeExcludes(root, gitMode);

  outro(root, platform);
}

function noteAstIndex(root: string): void {
  if (!astIndexPath()) return;
  if (existsSync(join(root, ".claude", "rules", "ast-index.md")) || existsSync(join(root, ".gor-mobile", "ast-index.ready"))) return;
  note(
    [
      "ast-index CLI detected but this repo is not indexed yet. To enable the",
      "structural-search guard, initialize the index once from the project root.",
      "  Codex: ast-index rebuild && touch .gor-mobile/ast-index.ready",
      "  Claude Code: /ast-index:initialize-android"
    ].join("\n"),
    "ast-index (optional)"
  );
}

function outro(root: string, platform: ProjectPlatform): void {
  console.log("");
  console.log(`  ${pc.green("✓")} ${pc.bold("gor-mobile initialized for this repo")}`);
  console.log("");
  console.log(pc.bold("  Next steps:"));
  const steps =
    detectPlatform(root) === null
      ? [
          "Open Claude Code or Codex in this folder.",
          `Ask it to scaffold your ${platform} project — the brainstorming skill drives 'android' CLI.`
        ]
      : [
          "Open Claude Code or Codex in this folder.",
          "In Codex, trust the project and review /hooks before starting a new chat."
        ];
  for (const s of steps) console.log(`    ${pc.cyan(s)}`);
  console.log("");
}
