#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { existsSync } from "node:fs";
import { caseRates, mean, median, pairedDelta, verdict } from "./lib/stats.mjs";
import { appendRecord, buildRecord, readHistory, renderDashboard } from "./lib/history.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { base: { type: "string" }, cand: { type: "string" }, noise: { type: "string", default: "0.05" }, record: { type: "boolean", default: false } }
});
const file = positionals[0];
const rows = readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const { base, cand } = values;
const noise = Number(values.noise);
const die = (msg) => { console.error(`report: ${msg}`); process.exit(1); };
if (!file) die("usage: report.mjs <scores.jsonl> --base <variant> --cand <variant> [--noise N]");
if (!base || !cand) die("--base and --cand are required");
const variantsInRows = new Set(rows.map((r) => r.variant));
for (const v of [base, cand]) if (!variantsInRows.has(v)) die(`variant "${v}" not found in ${file} (have: ${[...variantsInRows].join(", ")})`);
if (!Number.isFinite(noise)) die(`--noise must be a number, got "${values.noise}"`);
const pct = (x) => `${(x * 100).toFixed(1)}`;
const fmt = (d) => `${pct(d.mean)} [${pct(d.lo)}, ${pct(d.hi)}] n=${d.n}`;

const deltas = new Map();
for (const harness of new Set(rows.map((r) => r.harness))) {
  const hr = rows.filter((r) => r.harness === harness);
  deltas.set(harness, {
    train: pairedDelta(caseRates(hr.filter((r) => r.split === "train")), base, cand),
    test: pairedDelta(caseRates(hr.filter((r) => r.split === "test")), base, cand)
  });
}
if ([...deltas.values()].every((d) => d.train.n === 0)) die(`train n=0 for every harness: no cases with both ${base} and ${cand}`);

const metaFile = join(dirname(file), "meta.json");
const meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, "utf8")) : null;
const incomplete = meta?.planned && rows.length < meta.planned;
const out = [`# Eval report: ${base} → ${cand}`, "", `noise threshold ${pct(noise)} п.п.`, ""];
if (incomplete) out.push(`**Прогон не завершён: ${rows.length} из ${meta.planned} ячеек${meta.halted ? ` (${meta.halted})` : ""}. Вердикт ниже посчитан по части набора.** Продолжить: \`node evals/run.mjs --resume ${dirname(file)}\``, "");
for (const harness of [...new Set(rows.map((r) => r.harness))]) {
  const hr = rows.filter((r) => r.harness === harness);
  const { train, test } = deltas.get(harness);
  if (test.n === 0) console.warn(`report: warning: ${harness} test n=0, verdict has no held-out evidence`);
  out.push(`## ${harness}: ${verdict({ train, test, noise })}`, "", `- train Δ ${fmt(train)}`, `- test Δ ${fmt(test)}`);
  const models = (v) => [...new Set(hr.filter((r) => r.variant === v && r.model).map((r) => r.model))].join(", ") || "n/a";
  out.push(`- модели ${base}/${cand}: ${models(base)} / ${models(cand)}`);
  const errors = hr.filter((r) => r.error).length;
  if (errors) out.push(`- прогонов с ошибкой: ${errors} (в pass-rate считаются провалом)`);
  const cost = (v) => hr.filter((r) => r.variant === v).reduce((s, r) => s + (r.cost_usd ?? 0), 0);
  const tokens = (v) => hr.filter((r) => r.variant === v).reduce((s, r) => s + (r.tokens ?? 0), 0);
  out.push(`- стоимость ${base}/${cand}: $${cost(base).toFixed(2)} / $${cost(cand).toFixed(2)}; токены ${tokens(base)} / ${tokens(cand)}`);
  const stat = (v, key, f) => { const xs = hr.filter((r) => r.variant === v && typeof r[key] === "number").map((r) => r[key]); return xs.length ? f(xs).toFixed(1) : "n/a"; };
  out.push(`- время прогона, медиана, с, ${base}/${cand}: ${stat(base, "duration_s", median)} / ${stat(cand, "duration_s", median)}; ходов в среднем: ${stat(base, "turns", mean)} / ${stat(cand, "turns", mean)}`, "");
  out.push("| case | split | " + base + " | " + cand + " |", "|---|---|---:|---:|");
  const rates = caseRates(hr);
  for (const [k, cell] of rates) {
    const c = k.split("|")[1];
    const split = hr.find((r) => r.case === c)?.split ?? "";
    const cellFmt = (v) => (v in cell ? pct(cell[v]) : "—");
    out.push(`| ${c} | ${split} | ${cellFmt(base)} | ${cellFmt(cand)} |`);
  }
  out.push("");
}
const md = out.join("\n");
writeFileSync(join(dirname(file), "report.md"), md);

// History is for full runs of a version against the previous release: a pilot
// or a same-version noise run would draw as a point on the trend.
if (values.record) {
  if (!meta) die("--record needs meta.json next to scores.jsonl (written by run.mjs)");
  if (incomplete) die(`--record refused: ${rows.length} of ${meta.planned} cells are scored; finish with run.mjs --resume first`);
  if (meta.case) die(`--record refused: the run was filtered with --case ${meta.case}`);
  if (meta.variants?.[base]?.ref === meta.variants?.[cand]?.ref) die("--record refused: base and cand are the same version (a noise run)");
  for (const [harness, d] of deltas) {
    if (d.train.n === 0 || d.test.n === 0) die(`--record refused: ${harness} lacks a split (train n=${d.train.n}, test n=${d.test.n}); run with --split all`);
  }
  for (const harness of deltas.keys()) console.log(`recorded → ${appendRecord(buildRecord(rows, { harness, base, cand, noise, meta }))}`);
  console.log(`dashboard → ${renderDashboard(readHistory(), join(dirname(file), "..", "dashboard.html"))}`);
}
console.log(md);