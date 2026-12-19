## Claude Code tools

Before entering plan mode, invoke `gor-mobile-brainstorming` if you have
not already brainstormed. Invoke Gor Mobile skills with the Skill tool.
Track work in the available task list. Use Agent (or Task on older clients) for independent work.
Select `gor-mobile-code-reviewer` for code review. Send follow-ups to the
original implementer when supported. Only fork a session on user request.

## Model selection in Claude Code

Here the controller is the selector: no harness chooses for you. The Agent
tool takes a per-dispatch `model` parameter, and a dispatch without it runs
on the session model. Set it on every implementer, reviewer and investigator
dispatch from the complexity the brief states:

- an isolated edit with a complete specification, a non-behavioral check
  (wiring, resources, compile-and-shape) or a re-review of a small fix →
  the smallest tier the tool offers;
- integration across components, a routine per-task review, evidence
  gathering → the middle tier;
- a design decision, a high-risk surface, a deep or final review, and a task
  that came back blocked or failed twice → no override, the session model.

Never select a tier above the session model.
