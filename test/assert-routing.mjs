import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const read = file => readFileSync(file, "utf8");
const forcedModel = /\b(?:sonnet|haiku|opus|gpt-\d[\w.-]*)\b|\b(?:model|(?:model_)?reasoning_effort)\s*[:=]/i;

for (const client of ["claude", "codex"]) {
  const codex = client === "codex";
  const root = codex ? ".agents/skills" : ".claude/skills";
  const agent = codex ? ".codex/agents/gor-mobile-code-reviewer.toml" : ".claude/agents/gor-mobile-code-reviewer.md";
  const skill = name => read(join(root, "gor-mobile-" + name, "SKILL.md"));
  assert.equal(readdirSync(root).filter(name => name.startsWith("gor-mobile-")).length, 14);
  const files = readdirSync(root, { recursive: true })
    .filter(p => p.startsWith("gor-mobile-") && p.endsWith(".md"))
    .map(p => join(root, p));
  for (const file of [agent, ...files]) {
    const match = read(file).match(forcedModel);
    assert.ok(!match, file + " pins a model or effort: " + match?.[0]);
  }
  const routing = skill("using-superpowers");
  assert.match(routing, /complexity/i);
  assert.match(routing, /default/i);
  assert.match(routing, codex ? /spawn_agent/ : /\bAgent\b/);
  const review = skill("requesting-code-review");
  assert.match(review, /gor-mobile-code-reviewer/);
  assert.match(review, /Extra scrutiny/);
  if (codex) {
    assert.match(review, /never invoke codex-companion/i);
    assert.match(skill("writing-plans"), /\/compact/);
    for (const file of files) {
      const match = read(file).match(/CODEX_COMPANION|\/codex:|\b(?:Task|Agent|Skill)\(|\bTask tool\b|\bTodoWrite\b|\bExitPlanMode\b/);
      assert.ok(!match, file + " contains a Claude-only instruction: " + match?.[0]);
    }
  } else {
    assert.match(review, /CODEX_COMPANION/);
    assert.match(skill("writing-plans"), /ExitPlanMode/);
  }
}

const claudePlan = read(".claude/skills/gor-mobile-writing-plans/SKILL.md");
const codexPlan = read(".agents/skills/gor-mobile-writing-plans/SKILL.md");
const settings = JSON.parse(read(".claude/settings.local.json"));
assert.equal(settings.showClearContextOnPlanAccept, true);
assert.match(claudePlan, /Write the initial checkpoint[\s\S]*EnterPlanMode[\s\S]*ExitPlanMode[\s\S]*AskUserQuestion[\s\S]*\/clear/);
assert.match(claudePlan, /ExitPlanMode[\s\S]*Side-panel plan review[\s\S]*plan-for-review\.md[\s\S]*exactly one sentence[\s\S]*No \x60AskUserQuestion\x60 in this branch[\s\S]*neither plan mode nor a plan-review file/);
assert.match(claudePlan, /user-initiated plan mode[\s\S]*skip step 1[\s\S]*step 0/);
assert.match(read(".claude/skills/gor-mobile-brainstorming/SKILL.md"), /On Claude there is no spec-approval pause/);
assert.doesNotMatch(claudePlan, /\x60\/plan\x60|Yes, clear context and implement/);
assert.match(codexPlan, /\x60\/plan\x60/);
assert.match(codexPlan, /Yes, clear context and implement/);
assert.doesNotMatch(codexPlan, /unconditionally, first|showClearContextOnPlanAccept|AskUserQuestion/);
assert.doesNotMatch(read(".agents/skills/gor-mobile-ast-index/SKILL.md"), /\/ast-index:initialize-android/);
