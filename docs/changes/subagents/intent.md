# Intent: project subagents

## Problem

Reviewing a change against `docs/REVIEW.md`, and checking the screens against the brand, both mean a lot of reading and a lot of screenshots. Done in the main conversation, they fill it up and use the main model for work that doesn't need it.

## Proposed outcome

Two project subagents in `.claude/agents/`, both on Haiku:

- `reviewer` reviews a branch against `docs/REVIEW.md` and reports its findings as Important or Nit. It is read-only.
- `ui-check` opens each page of the running app with the Playwright MCP server, takes a screenshot, checks it against the brand skill and `docs/spec.md`, and reports what is off-brand or broken.

## Constraints

- Neither subagent changes code.
- Screenshots go to `.playwright-mcp/`, which git ignores.
- The person makes the commits and pushes.
