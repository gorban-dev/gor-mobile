#!/usr/bin/env node
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { homedir, tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { parseClaude } from "./lib/adapters/claude.mjs";
import { parseCodex } from "./lib/adapters/codex.mjs";
import { grade, changedFiles, routingDecided } from "./lib/graders.mjs";
import { acquireLock, cleanupStale, codexTokenHoursLeft, dropVariant, prepareRun, prepareVariant, releaseLock, teardownRun } from "./lib/sandbox.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const { values } = parseArgs({
  options: {
    variant: { type: "string", multiple: true },
    harness: { type: "string", default: "claude,codex" },
    split: { type: "string", default: "train" },
    tier: { type: "string", default: "light" },
    case: { type: "string" },
    runs: { type: "string" },
    "max-cost-usd": { type: "string" },
    concurrency: { type: "string", default: "1" },
    "claude-model": { type: "string" },
    "codex-model": { type: "string" },
    "allow-stale-codex-auth": { type: "boolean", default: false },
    "user-env": { type: "boolean", default: false },
    "limit-ceiling": { type: "string", default: "0.7" },
    "weekly-ceiling": { type: "string", default: "0.9" },
    "no-cache": { type: "boolean", default: false },
    resume: { type: "string" }
  }
});
// What defines a run; --resume restores these from meta.json so the remaining
// cells are measured the same way as the finished ones.
const RUN_ARGS = ["variant", "harness", "split", "tier", "case", "runs", "user-env", "claude-model", "codex-model"];
const resumeDir = values.resume ? resolve(values.resume) : null;
let resumedMeta = null;
if (resumeDir) {
  try { resumedMeta = JSON.parse(readFileSync(join(resumeDir, "meta.json"), "utf8")); } catch { /* reported below */ }
  if (!resumedMeta?.args) { console.error(`--resume: ${join(resumeDir, "meta.json")} is missing or has no args`); process.exit(1); }
  for (const k of RUN_ARGS) values[k] = resumedMeta.args[k];
}

const DEFAULT_TOOLS = ["Skill", "Agent","Read", "Glob", "Grep", "Write", "Edit", "Bash(ast-index:*)", "Bash(ls:*)", "Bash(cat:*)", "Bash(git status:*)", "Bash(git diff:*)"];

function loadCases() {
  const dir = join(REPO, "evals", "cases");
  const files = readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith(".json"));
  const glob = values.case ? new RegExp("^" + values.case.replace(/\*/g, ".*") + "$") : null;
  return files.map((f) => JSON.parse(readFileSync(join(dir, String(f)), "utf8")))
    .filter((c) => values.split === "all" || c.split === values.split)
    .filter((c) => values.tier === "all" || c.tier === values.tier)
    .filter((c) => !glob || glob.test(c.name));
}

const CHILDREN = new Set();

function exec(cmd, args, { cwd, env, timeoutMs, stopWhen }) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
    CHILDREN.add(p);
    const killGroup = () => { try { process.kill(-p.pid, "SIGKILL"); } catch { /* already gone */ } };
    let out = "";
    let timedOut = false, stopped = false;
    p.stdout.on("data", (d) => {
      out += d;
      if (stopWhen && !stopped && stopWhen(out)) { stopped = true; killGroup(); }
    });
    p.stderr.on("data", (d) => (out += d));
    const t = setTimeout(() => { timedOut = true; killGroup(); }, timeoutMs);
    p.on("close", (code) => { clearTimeout(t); CHILDREN.delete(p); killGroup(); resolve({ out, code, timedOut, stopped }); });
  });
}

function sessionError(harness, meta) {
  if (harness === "claude") {
    if (!meta.has_result) return "no result line";
    if (meta.is_error && meta.outcome !== "error_max_turns") return `claude ${meta.outcome ?? "error"}`;
    return undefined;
  }
  if (meta.error_message) return `codex: ${String(meta.error_message).slice(0, 200)}`;
  if (!meta.completed) return "codex: no turn.completed";
  return undefined;
}

async function runOnce(variant, kase, harness, n, resultsDir) {
  const run = prepareRun(variant, kase, { repo: REPO, root: ROOT, registry: REGISTRY });
  try {
    const timeoutMs = (kase.timeout_s ?? 900) * 1000;
    const started = Date.now();
    let res;
    if (harness === "claude") {
      const tools = kase.allowed_tools ?? DEFAULT_TOOLS;
      const bareTools = [...new Set(tools.map((t) => t.replace(/\(.*$/, "")))];
      const args = ["-p", kase.prompt, "--output-format", "stream-json", "--verbose", "--max-turns", String(kase.max_turns),
        "--no-session-persistence", "--tools", bareTools.join(","), "--allowedTools", ...tools];
      // By default the subject sees only what gor-mobile installed into the run
      // dir. The operator's own plugins and MCP servers (hundreds of tool
      // definitions on a working machine) would ride along in every turn, tie
      // the numbers to one machine and multiply the cost; --user-env opts back in.
      if (!values["user-env"]) args.push("--strict-mcp-config", "--setting-sources", "project,local");
      if (values["claude-model"]) args.push("--model", values["claude-model"]);
      res = await exec("claude", args, { cwd: run.workdir, env: variant.runEnv, timeoutMs });
    } else {
      const args = ["exec", "--json", "--skip-git-repo-check", "--ephemeral", "-s", "workspace-write", "-C", run.workdir, kase.prompt];
      if (values["codex-model"]) args.splice(1, 0, "-m", values["codex-model"]);
      const routing = kase.graders.every((g) => ["first_skill", "no_skill"].includes(Object.keys(g)[0]));
      const stopWhen = routing ? (out) => routingDecided(kase.graders, parseCodex(out.split("\n")).events) : undefined;
      res = await exec("codex", args, { cwd: run.workdir, env: { ...variant.runEnv, CODEX_HOME: run.codexHome }, timeoutMs, stopWhen });
    }
    const duration_s = Math.round((Date.now() - started) / 100) / 10;
    const rawDir = join(resultsDir, variant.name, harness, kase.name);
    mkdirSync(rawDir, { recursive: true });
    writeFileSync(join(rawDir, `${n}.jsonl`), res.out);
    const lines = res.out.split("\n");
    const { events, meta } = harness === "claude" ? parseClaude(lines) : parseCodex(lines);
    const ctx = { events, meta, workdir: run.workdir, changed: changedFiles(run.workdir) };
    const grades = [];
    for (const g of kase.graders) grades.push(await grade(g, ctx));
    const error = res.timedOut ? "timeout" : res.stopped ? undefined : sessionError(harness, meta) ?? (res.code !== 0 && events.length === 0 ? `exit ${res.code}` : undefined);
    // A run the API refused says nothing about the variant: the caller drops it instead of scoring a failure.
    const infra = harness === "claude"
      ? (meta.limit_rejected ? "limit" : meta.api_error ? `api error ${meta.api_error}` : undefined)
      : (/usage limit|rate limit|quota/i.test(String(meta.error_message ?? "")) ? "limit" : undefined);
    return {
      infra, limits: meta.limits, resetsAt: meta.limit_resets_at,
      row: {
        variant: variant.name, harness, case: kase.name, split: kase.split, run: n,
        pass: !error && grades.every((g) => g.pass), error, grades,
        cost_usd: meta.cost_usd, tokens: meta.input_tokens !== undefined ? meta.input_tokens + meta.output_tokens : undefined, model: meta.model,
        duration_s, turns: meta.turns, stopped_at_skill: res.stopped || undefined
      }
    };
  } finally {
    teardownRun(run, variant, REGISTRY);
  }
}

async function pool(tasks, size) {
  const it = tasks[Symbol.iterator]();
  await Promise.all(Array.from({ length: size }, async () => { for (const t of it) await t(); }));
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const resultsDir = resumeDir ?? join(REPO, "evals", "results", stamp);
// Outside the repo: Claude loads every ancestor CLAUDE.md, so runs under the repo would see the dev one.
const ROOT = realpathSync(mkdtempSync(join(tmpdir(), "gm-evals-")));
const REGISTRY = join(REPO, "evals", "results", "registry.json");
const LOCK = join(REPO, "evals", "results", ".lock");
mkdirSync(resultsDir, { recursive: true });
try { acquireLock(LOCK); } catch (e) { rmSync(ROOT, { recursive: true, force: true }); console.error(e.message); process.exit(1); }
const scores = join(resultsDir, "scores.jsonl");
const variants = [];
let cleaned = false;
function cleanup() {
  if (cleaned) return;
  cleaned = true;
  for (const c of CHILDREN) try { process.kill(-c.pid, "SIGKILL"); } catch { /* gone */ }
  for (const v of variants) try { dropVariant(v, REPO); } catch { /* best effort */ }
  rmSync(ROOT, { recursive: true, force: true });
  if (!existsSync(scores)) rmSync(resultsDir, { recursive: true, force: true });
  try { execFileSync("git", ["worktree", "prune"], { cwd: REPO }); } catch { /* best effort */ }
  releaseLock(LOCK);
}
process.on("exit", cleanup);
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { cleanup(); process.exit(130); });
try { execFileSync("git", ["worktree", "prune"], { cwd: REPO }); } catch { /* best effort */ }
cleanupStale(REGISTRY);

const specs = (values.variant ?? []).map((v) => v.split("="));
const harnesses = values.harness.split(",");
const ceiling = values["max-cost-usd"] ? Number(values["max-cost-usd"]) : Infinity;
let spent = 0;
// A subscription is not billed in dollars: the stop condition that matters is
// the share of the usage windows, which every Claude turn reports.
const limitCeiling = Number(values["limit-ceiling"]), weeklyCeiling = Number(values["weekly-ceiling"]);
const windows = {};
let halt = null, dropped = 0, completed = 0, planned = 0, already = 0;
const overCeiling = () => {
  for (const [name, u] of Object.entries(windows)) {
    const cap = name === "five_hour" ? limitCeiling : weeklyCeiling;
    if (u >= cap) return `${name} window at ${Math.round(u * 100)}% (ceiling ${Math.round(cap * 100)}%)`;
  }
  return null;
};
const git = (...a) => { try { return execFileSync("git", a, { cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; } };
// Identity of what a variant installs, so a resumed run cannot mix two versions.
const SUBJECT_PATHS = ["templates", "dist", "bin", "package.json"];
const treeId = (paths) => {
  const h = createHash("sha256");
  h.update(git("rev-parse", ...paths.map((p) => `HEAD:${p}`)) ?? "");
  h.update(git("diff", "HEAD", "--", ...paths) ?? "");
  h.update(git("ls-files", "--others", "--exclude-standard", "--", ...paths) ?? "");
  return h.digest("hex").slice(0, 16);
};
const subjectId = (spec) => (spec === "." ? treeId(SUBJECT_PATHS) : git("rev-parse", spec));
// A released ref gives the same answer to the same case until the harness, the
// fixture, the client or the model changes: its rows are scored once and reused,
// which halves every later check against that release.
const CACHE = join(REPO, "evals", "results", "cache");
const sha = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
try {
  if (specs.length === 0) throw new Error("need at least one --variant name=<git-ref|.>");
  if (harnesses.includes("codex")) {
    const auth = join(homedir(), ".codex", "auth.json");
    if (!existsSync(auth)) throw new Error(`codex harness requested but ${auth} is missing (run codex login)`);
    const hours = codexTokenHoursLeft(JSON.parse(readFileSync(auth, "utf8")));
    if (hours === null) console.warn("warning: cannot decode the codex access token, skipping the expiry check");
    else if (hours < 6 && !values["allow-stale-codex-auth"]) {
      throw new Error(`Codex access token expires in ${Math.max(hours, 0).toFixed(1)}h; run \`codex\` once to refresh its login, then retry`);
    }
  }
  const cases = loadCases();
  const subject = Object.fromEntries(specs.map(([name, spec]) => [name, subjectId(spec)]));
  for (const [name, id] of Object.entries(subject)) {
    const was = resumedMeta?.subject?.[name];
    if (was && was !== id) throw new Error(`--resume refused: variant "${name}" changed since the run started (templates, dist, bin or package.json); the remaining cells would measure another version`);
  }
  for (const [name, spec] of specs) variants.push(prepareVariant(name, spec, { repo: REPO, root: ROOT, harnesses }));
  // What was measured, for report.mjs --record: results rows only carry variant names.
  const cliVersion = (cmd) => { try { return execFileSync(cmd, ["--version"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; } };
  const describe = ([, spec]) => spec === "."
    ? { ref: "working tree", sha: git("rev-parse", "--short", "HEAD"), dirty: (git("status", "--porcelain") ?? "").split("\n").filter(Boolean).length, version: JSON.parse(readFileSync(join(REPO, "package.json"), "utf8")).version }
    : { ref: spec, sha: git("rev-parse", "--short", spec), dirty: 0, version: (() => { try { return JSON.parse(git("show", `${spec}:package.json`)).version; } catch { return spec; } })() };
  const cli = Object.fromEntries(harnesses.map((h) => [h, cliVersion(h)]));
  for (const h of harnesses) {
    const was = resumedMeta?.cli?.[h];
    if (was && was !== cli[h]) console.warn(`warning: ${h} was ${was} when the run started and is ${cli[h]} now; the resumed cells run on another client version`);
  }
  const meta = resumedMeta ?? {
    stamp, date: new Date().toISOString(), split: values.split, tier: values.tier, case: values.case ?? null, user_env: values["user-env"],
    args: Object.fromEntries(RUN_ARGS.map((k) => [k, values[k]])), subject,
    variants: Object.fromEntries(specs.map((s) => [s[0], describe(s)])), cli
  };
  const cell = (r) => `${r.variant}|${r.harness}|${r.case}|${r.run}`;
  const measuredBy = treeId(["evals/lib", "evals/fixtures", "evals/run.mjs"]);
  const cacheFile = (v, kase, harness, n) => (v.spec === "." || values["no-cache"] ? null
    : join(CACHE, String(subject[v.name]), harness, `${kase.name}-${n}-${sha([kase, measuredBy, cli[harness], values["user-env"], values["claude-model"], values["codex-model"]])}.json`));
  let reused = 0;
  const done = new Set(existsSync(scores) ? readFileSync(scores, "utf8").split("\n").filter(Boolean).map((l) => cell(JSON.parse(l))) : []);
  const tasks = [];
  for (const kase of cases) for (const harness of harnesses) {
    if (!kase.harness.includes(harness)) continue;
    for (let n = 0; n < Number(values.runs ?? kase.runs ?? 3); n++) for (const v of variants) {
      planned++;
      if (done.has(cell({ variant: v.name, harness, case: kase.name, run: n }))) { already++; continue; }
      const cached = cacheFile(v, kase, harness, n);
      if (cached && existsSync(cached)) {
        appendFileSync(scores, JSON.stringify({ ...JSON.parse(readFileSync(cached, "utf8")), variant: v.name, cached: true }) + "\n");
        already++; reused++;
        continue;
      }
      tasks.push(async () => {
        if (spent >= ceiling || halt) return;
        let res;
        try { res = await runOnce(v, kase, harness, n, resultsDir); }
        catch (e) { res = { row: { variant: v.name, harness, case: kase.name, split: kase.split, run: n, pass: false, error: String(e.message ?? e).slice(0, 300) } }; }
        Object.assign(windows, res.limits);
        if (res.infra) {
          dropped++;
          if (res.infra === "limit") halt ??= { reason: "the usage limit rejected a run", resetsAt: res.resetsAt };
          console.log(`DROP ${v.name} ${harness} ${kase.name}#${n} ${res.infra} (not a result, not recorded)`);
          return;
        }
        const { row } = res;
        spent += row.cost_usd ?? 0;
        completed++;
        appendFileSync(scores, JSON.stringify(row) + "\n");
        if (cached && !row.error) { mkdirSync(dirname(cached), { recursive: true }); writeFileSync(cached, JSON.stringify(row)); }
        console.log(`${row.pass ? "PASS" : "FAIL"} ${v.name} ${harness} ${kase.name}#${n}${row.error ? " " + row.error : ""}`);
        const over = overCeiling();
        if (over) halt ??= { reason: over };
      });
    }
  }
  const save = () => writeFileSync(join(resultsDir, "meta.json"), JSON.stringify({ ...meta, planned, completed: already + completed, halted: halt?.reason ?? null }, null, 2));
  save();
  if (already) console.log(`${already} of ${planned} cells are already scored${reused ? ` (${reused} reused from earlier runs of the same ref; --no-cache measures them again)` : ""}`);
  await pool(tasks, Number(values.concurrency));
  save();
} finally {
  cleanup();
}
const have = already + completed;
const share = Object.entries(windows).map(([k, u]) => `${k} ${Math.round(u * 100)}%`).join(", ");
console.log(`scores: ${scores}\ncells: ${have}/${planned}${dropped ? `, ${dropped} dropped` : ""}\nspent (claude): $${spent.toFixed(2)}${share ? `\nusage windows after the last run: ${share}` : ""}`);
if (have < planned) {
  const when = halt?.resetsAt ? `; that window resets ${new Date(halt.resetsAt * 1000).toISOString()}` : "";
  console.log(`incomplete: ${halt?.reason ?? (spent >= ceiling ? "cost ceiling reached" : "some runs were dropped")}${when}\nto continue: node evals/run.mjs --resume ${resultsDir}`);
  process.exitCode = 3;
}