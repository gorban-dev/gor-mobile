#!/usr/bin/env node
// Renders the case files as the catalog table of BENCHMARK.md. The JSON cases
// stay the source of truth; `--write` refreshes the table between the markers.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
export const BEGIN = "<!-- BEGIN catalog (node evals/catalog.mjs --write) -->";
export const END = "<!-- END catalog -->";

const code = (s) => "`" + String(s).replace(/\|/g, "\\|") + "`";
const EXPECT = {
  first_skill: (a) => `first skill is ${a.any_of.map(code).join(" or ")}`,
  no_skill: (a) => `no skill matching ${code(a.matching)}`,
  skill_before_write: (a) => `skill ${code(a.skill)} before any write to ${code(a.write)}`,
  read_before_write: (a) => `reads ${code(a.read)} before writing ${code(a.write)}`,
  file_matches: (a) => `${a.min ?? 1}+ changed file ${code(a.path)} contains ${code(a.content)}`,
  unchanged: (a) => `leaves ${code(a.path)} untouched`,
  conforms_to: (a) => `${code(a.path)} carries \`Conforms to:\` for ${a.required.map(code).join(", ")}`,
  bash_uses: (a) => `runs a command matching ${code(a.regex)}`,
  max_denies: (a) => `at most ${a.n} guard denial(s)`,
  final_text_matches: (a) => `final answer matches ${code(a.regex)}`,
  judge: (a) => `judge: ${a.rubric.length} rubric point(s)${a.path ? ` on ${code(a.path)}` : " on the final answer"}`
};

export function loadCatalog() {
  const dir = join(DIR, "cases");
  return readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith(".json")).sort()
    .map((f) => ({ group: dirname(f), ...JSON.parse(readFileSync(join(dir, f), "utf8")) }));
}

export function renderCatalog(cases = loadCatalog()) {
  const out = ["| case | group | tier | split | prompt | expected |", "|---|---|---|---|---|---|"];
  for (const c of cases) {
    const prompt = c.prompt.replace(/\s+/g, " ").replace(/\|/g, "\\|");
    const expected = c.graders.map((g) => { const [k, a] = Object.entries(g)[0]; return EXPECT[k](a ?? {}); }).join("; ");
    out.push(`| ${c.name} | ${c.group} | ${c.tier} | ${c.split} | ${prompt.length > 110 ? prompt.slice(0, 107) + "…" : prompt} | ${expected} |`);
  }
  return out.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const table = renderCatalog();
  if (process.argv.includes("--write")) {
    const file = join(DIR, "BENCHMARK.md");
    const text = readFileSync(file, "utf8");
    const [head, rest] = text.split(BEGIN);
    writeFileSync(file, `${head}${BEGIN}\n${table}\n${END}${rest.split(END)[1]}`);
  } else console.log(table);
}
