import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BEGIN, END, renderCatalog } from "../catalog.mjs";
import { median } from "../lib/stats.mjs";

test("BENCHMARK.md catalog matches the case files", () => {
  const doc = readFileSync(new URL("../BENCHMARK.md", import.meta.url), "utf8");
  const embedded = doc.split(BEGIN)[1].split(END)[0].trim();
  assert.equal(embedded, renderCatalog(), "run: node evals/catalog.mjs --write");
});

test("median", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});
