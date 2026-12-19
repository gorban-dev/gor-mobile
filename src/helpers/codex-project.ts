import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execa } from "execa";
import { CODEX_CONFIG_TOML, HOME, gorMobileRoot } from "../constants.js";
import { projectCodexSpec, TARGETS, type TargetSpec } from "../targets.js";
import { log } from "../ui/log.js";
import { hasManagedSection, removeManagedSection } from "./claude-md-section.js";
import { installAgents, installSkills } from "./install-assets.js";
import { ensureParentDir } from "./paths.js";
import {
  installAstIndexGuardHook, installSessionStartHook, installUserPromptSubmitHook,
  removeAstIndexGuardHook, removeSessionStartHook, removeUserPromptSubmitHook
} from "./settings-merge.js";

export const CODEX_EXCLUDES = [
  "/.agents/skills/gor-mobile-*/", "/.codex/agents/gor-mobile-*.toml",
  "/.codex/hooks.json", "/.codex/config.toml"
];

// Codex uses a different official marketplace ID for API-key sessions.
const marketplaces = ["openai-curated", "openai-api-curated", "openai-curated-remote", "local-superpowers"];
const begin = "# BEGIN gor-mobile Superpowers";
const end = "# END gor-mobile Superpowers";
const read = (file: string) => existsSync(file) ? readFileSync(file, "utf8") : "";

function pluginTable(text: string, market: string): string | undefined {
  return text.split(/(?=^[ \t]*\[)/m).find(table =>
    new RegExp(`^[ \\t]*\\[\\s*plugins\\s*\\.\\s*["']superpowers@${market}["']\\s*\\]`).test(table));
}

export function hasStandaloneSuperpowers(): boolean {
  return existsSync(join(HOME, ".agents", "skills", "superpowers", "using-superpowers", "SKILL.md"));
}

export async function setupSuperpowers(): Promise<void> {
  const config = read(CODEX_CONFIG_TOML);
  if (hasStandaloneSuperpowers()) {
    log.warn("Standalone Superpowers found. Project plugin settings cannot hide standalone skills. Use the plugin for isolation.");
    return;
  }
  if (marketplaces.some(m => pluginTable(config, m))) {
    log.info("Keeping existing Codex Superpowers settings.");
    return;
  }
  for (const market of marketplaces.slice(0, 2)) {
    const result = await execa("codex", ["plugin", "add", `superpowers@${market}`],
      { reject: false, timeout: 60_000 });
    if (result.exitCode === 0) {
      log.ok(`Global Codex plugin installed: superpowers@${market}`);
      return;
    }
  }
  log.warn("Could not install Superpowers. Install it from the official Codex plugin catalog.");
}

// Tag existing enabled flags so uninstall restores them without duplicating TOML tables.
function projectConfig(file: string, disable: boolean): void {
  const original = read(file);
  let text = original;
  const start = original.search(/^# BEGIN gor-mobile Superpowers\r?$/m);
  if (start >= 0) {
    const stop = original.indexOf(end, start);
    if (stop < 0) throw new Error(`Incomplete gor-mobile block in ${file}`);
    // Do not remove unrelated lines inserted into the generated section.
    const managed = original.slice(start + begin.length, stop).trim().split(/\r?\n/);
    if (managed.some((line, i) => i % 2 === 0
      ? !marketplaces.some(m => line === `[plugins."superpowers@${m}"]`)
      : line !== "enabled = false")) {
      throw new Error(`Modified gor-mobile block in ${file}. Preserve custom settings outside the block.`);
    }
    text = original.slice(0, start) + original.slice(stop + end.length).replace(/^\r?\n/, "");
  }
  // Restore an explicit project preference before re-applying the override.
  text = text.replace(/^(\s*enabled\s*=\s*)false # gor-mobile: was true(.*)$/gm, "$1true$2");
  if (disable) {
    const entries: string[] = [];
    for (const market of marketplaces) {
      const existing = pluginTable(text, market);
      if (existing) {
        if (/^\s*enabled\s*=\s*true\b/m.test(existing)) {
          const updated = existing.replace(/^(\s*enabled\s*=\s*)true\b/m, "$1false # gor-mobile: was true");
          text = text.replace(existing, () => updated);
        } else if (!/^\s*enabled\s*=\s*false\b/m.test(existing)) {
          throw new Error(`Missing enabled flag for superpowers@${market} in ${file}`);
        }
        continue;
      }
      entries.push(`[plugins."superpowers@${market}"]\nenabled = false`);
    }
    if (entries.length) {
      if (text && !text.endsWith("\n")) text += "\n";
      text += [begin, ...entries, end, ""].join("\n");
    }
  }
  if (original === text) return;
  if (!text) rmSync(file);
  else {
    ensureParentDir(file);
    writeFileSync(file, text);
  }
}

export function projectSuperpowersDisabled(root: string): boolean {
  const text = read(join(root, ".codex", "config.toml"));
  return marketplaces.every(m => /^\s*enabled\s*=\s*false\b/m.test(pluginTable(text, m) ?? ""));
}

export function installProjectCodex(root: string): void {
  const target = projectCodexSpec(root);
  if (existsSync(target.hooksFile)) JSON.parse(read(target.hooksFile));
  projectConfig(join(target.home, "config.toml"), true);
  installSkills(target);
  installAgents(target);
  installSessionStartHook(target);
  installUserPromptSubmitHook(target);
  installAstIndexGuardHook(target);
  log.ok("Codex project skills, reviewer and hooks installed. Superpowers plugin disabled locally.");
  if (hasStandaloneSuperpowers()) {
    log.warn("Standalone Superpowers is still discoverable. SessionStart instructs Codex to skip it in this project.");
  }
  log.info("Trust this project in Codex. Review new or changed commands in /hooks, then start a fresh chat. Check /skills and use /plan for planning.");
}

function removeWorkflow(target: TargetSpec): void {
  removeSessionStartHook(target);
  removeUserPromptSubmitHook(target);
  removeAstIndexGuardHook(target);
  if (target.instructionsFile && hasManagedSection(target.instructionsFile)) {
    removeManagedSection(target.instructionsFile);
  }
  for (const name of readdirSync(join(gorMobileRoot(), "templates", "skills"))) {
    if (!name.startsWith(".")) rmSync(join(target.skillsDir, `gor-mobile-${name}`), { recursive: true, force: true });
  }
  for (const name of ["gor-mobile-code-reviewer.toml", "gor-mobile-code-reviewer-deep.toml"]) {
    rmSync(join(target.agentsDir, name), { force: true });
  }
}

export function removeLegacyCodexWorkflow(): void {
  removeWorkflow(TARGETS.codex);
}

export function removeProjectCodex(root: string): void {
  const target = projectCodexSpec(root);
  removeWorkflow(target);
  projectConfig(join(target.home, "config.toml"), false);
  const settings = JSON.parse(read(target.hooksFile) || "{}");
  if (Object.keys(settings).length === 1 && settings.hooks && !Object.keys(settings.hooks).length) {
    rmSync(target.hooksFile);
  }
}
