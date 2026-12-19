import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { caseRates, mean, median, pairedDelta, verdict } from "./stats.mjs";

const EVALS = join(dirname(fileURLToPath(import.meta.url)), "..");
export const HISTORY_DIR = join(EVALS, "history");

const nums = (rows, key) => rows.map((r) => r[key]).filter((x) => typeof x === "number");
const orNull = (xs, f) => (xs.length ? f(xs) : null);

function totals(rows) {
  const rate = (rs) => (rs.length ? rs.filter((r) => r.pass).length / rs.length : null);
  return {
    rows: rows.length,
    pass: { all: rate(rows), train: rate(rows.filter((r) => r.split === "train")), test: rate(rows.filter((r) => r.split === "test")) },
    cost_per_run: orNull(nums(rows, "cost_usd"), mean),
    tokens_per_run: orNull(nums(rows, "tokens"), mean),
    duration_med: orNull(nums(rows, "duration_s"), median),
    turns_mean: orNull(nums(rows, "turns"), mean)
  };
}

// One history record per client per recorded run: the aggregates the dashboard
// draws plus per-case rates. Raw transcripts stay in the ignored results dir.
export function buildRecord(rows, { harness, base, cand, noise, meta }) {
  const hr = rows.filter((r) => r.harness === harness);
  const delta = (split) => pairedDelta(caseRates(hr.filter((r) => r.split === split)), base, cand);
  const train = delta("train"), test = delta("test");
  const cases = {};
  for (const [k, cell] of caseRates(hr)) {
    const name = k.split("|")[1];
    cases[name] = { split: hr.find((r) => r.case === name)?.split, base: cell[base], cand: cell[cand] };
  }
  const models = (v) => [...new Set(hr.filter((r) => r.variant === v && r.model).map((r) => r.model))];
  const of = (v) => meta?.variants?.[v] ?? {};
  const candLabel = of(cand).version ? `${of(cand).version}${of(cand).dirty ? ` (${of(cand).sha}+${of(cand).dirty})` : ` (${of(cand).sha})`}` : cand;
  return {
    stamp: meta?.stamp ?? new Date().toISOString(), date: meta?.date ?? new Date().toISOString(), harness, cli: meta?.cli?.[harness] ?? null,
    // A light run and a full run answer different questions on different case sets: separate trends.
    tier: meta?.tier ?? "all", series: `${harness}${(meta?.tier ?? "all") === "all" ? "" : `-${meta.tier}`}`,
    base: { label: of(base).ref ?? base, sha: of(base).sha ?? null },
    cand: { label: candLabel, version: of(cand).version ?? cand, sha: of(cand).sha ?? null, dirty: of(cand).dirty ?? 0 },
    noise, verdict: verdict({ train, test, noise }), runs: hr.length, errors: hr.filter((r) => r.error).length,
    train, test, models: { base: models(base), cand: models(cand) },
    totals: { base: totals(hr.filter((r) => r.variant === base)), cand: totals(hr.filter((r) => r.variant === cand)) },
    cases
  };
}

export function readHistory(dir = HISTORY_DIR) {
  const out = {};
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".jsonl")).sort()) {
    out[f.replace(/\.jsonl$/, "")] = readFileSync(join(dir, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
      .sort((a, b) => a.date.localeCompare(b.date));
  }
  return out;
}

// Re-recording the same run replaces its line instead of adding a second one.
export function appendRecord(record, dir = HISTORY_DIR) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${record.series ?? record.harness}.jsonl`);
  const kept = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean).filter((l) => JSON.parse(l).stamp !== record.stamp) : [];
  writeFileSync(file, "");
  for (const l of [...kept, JSON.stringify(record)]) appendFileSync(file, l + "\n");
  return file;
}

export function renderDashboard(history, out) {
  const template = readFileSync(join(EVALS, "lib", "dashboard.html"), "utf8");
  const data = JSON.stringify({ generated: new Date().toISOString(), history }).replace(/</g, "\\u003c");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, template.replace('"__DATA__"', () => data));
  return out;
}
