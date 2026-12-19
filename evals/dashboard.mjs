#!/usr/bin/env node
// Renders evals/history/*.jsonl into one self-contained HTML file (no network,
// opens from disk). Usage: node evals/dashboard.mjs [--history <dir>] [--out <file>]
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { HISTORY_DIR, readHistory, renderDashboard } from "./lib/history.mjs";

const { values } = parseArgs({ options: { history: { type: "string" }, out: { type: "string" } } });
const out = values.out ?? join(dirname(fileURLToPath(import.meta.url)), "results", "dashboard.html");
console.log(renderDashboard(readHistory(values.history ?? HISTORY_DIR), out));
