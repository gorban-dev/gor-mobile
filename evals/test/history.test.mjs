import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendRecord, buildRecord, readHistory, renderDashboard } from "../lib/history.mjs";

const row = (variant, kase, split, pass, extra = {}) => ({ variant, harness: "claude", case: kase, split, pass, cost_usd: 0.5, duration_s: 10, turns: 4, model: "m", ...extra });
const rows = [
  row("base", "a", "train", false), row("cand", "a", "train", true),
  row("base", "b", "test", true), row("cand", "b", "test", true, { duration_s: 30, error: "timeout" }),
  { ...row("cand", "a", "train", true), harness: "codex" }
];
const meta = { stamp: "s1", date: "2026-12-19T10:00:00.000Z", variants: { base: { ref: "v0.5.3", sha: "aaa", dirty: 0, version: "0.5.3" }, cand: { ref: "working tree", sha: "bbb", dirty: 3, version: "0.6.0" } }, cli: { claude: "2.1.353" } };

test("buildRecord aggregates one client", () => {
  const r = buildRecord(rows, { harness: "claude", base: "base", cand: "cand", noise: 0.05, meta });
  assert.equal(r.runs, 4);
  assert.equal(r.errors, 1);
  assert.equal(r.cand.label, "0.6.0 (bbb+3)");
  assert.equal(r.base.label, "v0.5.3");
  assert.deepEqual(r.cases.a, { split: "train", base: 0, cand: 1 });
  assert.equal(r.train.mean, 1);
  assert.equal(r.totals.cand.pass.train, 1);
  assert.equal(r.totals.cand.duration_med, 20);
  assert.equal(r.totals.base.cost_per_run, 0.5);
  assert.equal(r.cli, "2.1.353");
  assert.equal(r.series, "claude");
  assert.equal(buildRecord(rows, { harness: "claude", base: "base", cand: "cand", noise: 0.05, meta: { ...meta, tier: "light" } }).series, "claude-light");
});

test("appendRecord replaces a re-recorded run; dashboard embeds the history", () => {
  const dir = mkdtempSync(join(tmpdir(), "gm-hist-"));
  try {
    const r = buildRecord(rows, { harness: "claude", base: "base", cand: "cand", noise: 0.05, meta });
    appendRecord(r, dir);
    appendRecord({ ...r, noise: 0.1 }, dir);
    appendRecord({ ...r, stamp: "s0", date: "2026-11-01T10:00:00.000Z" }, dir);
    const h = readHistory(dir);
    appendRecord({ ...r, series: "claude-light", tier: "light" }, dir);
    assert.deepEqual(h.claude.map((x) => x.stamp), ["s0", "s1"]);
    assert.deepEqual(readHistory(dir)["claude-light"].map((x) => x.stamp), ["s1"]);
    assert.equal(h.claude[1].noise, 0.1);
    const out = renderDashboard({ claude: [{ ...r, cand: { ...r.cand, label: "</script><b>" } }] }, join(dir, "d.html"));
    const html = readFileSync(out, "utf8");
    assert.ok(!html.includes("</script><b>"));
    assert.ok(html.includes("\\u003c/script>\\u003cb>"));
    assert.ok(!html.includes('"__DATA__"'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
