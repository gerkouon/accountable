# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected, what the checks caught, including a test that failed once and passed on a rerun, and what a look by eye found that no test did. Read your earlier sessions on this change if your tool keeps them. If you can't see them, ask the person. Claude Code keeps them in `~/.claude/projects/<repo folder>/*.jsonl`: keep the rows whose `gitBranch` is this branch, and read what the person said, the errors, and each closing report (`ui-check`'s too). Its subagents' sessions are in `<session>/subagents/`: look there for blocked or failed calls, which their reports may leave out.
2. Compare these with what `docs/STATUS.md` records for earlier changes.
3. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead, and see the new check fail on the mistake before you fix it.
4. Write the mistakes seen only once in `docs/STATUS.md`, under this change, so the next round can tell when one happens again.
5. Remove anything out of date.
6. Run `npm run check`.
7. Improve this file, so that the next round makes a better change. Keep this as the last step.
