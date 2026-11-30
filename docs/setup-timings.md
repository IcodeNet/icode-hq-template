# Setup timings

This file records timed setup runs. Until a run by a person is recorded here, the time quoted in `SETUP.md` is a target. Each run follows `SETUP.md` only, by someone (or a session) who did not write the guide, timed with a stopwatch or with timestamps before and after each step. The slowest run by a person on each surface is the figure to quote; simulated agent-side runs show where the agent's own time goes.

| Date | Surface | Agent product and version | Who ran it | Create repo | Doctor | Interview | Agent writes PR | Review and merge | Bootstrap | Total | PR link | What went wrong |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-11-30 | Claude Code path (3.1), simulated | Claude Code path simulated in a cloud session, Fable model | Independent cold session, scripted owner answers | not timed (owner step) | 2 s | 0 s (5 questions, 5 scripted answers) | 65 s (9 s reading rules, 56 s writing, validate, status, push, PR) | not timed (owner step) | 4 s (`--no`) | 78 s of steps; 1 min 54 s wall clock, excluding review and merge | https://github.com/IcodeNet/hq-timed-run/pull/2 | No blocking defect. Should-fix: no format for COMPANY.md, rules/company.md, ROADMAP.md; second PR for `.hq/setup.yml`; bootstrap's CODEOWNERS skip printed no owner action; UNKNOWN unexplained. Environment: `gh auth status` false negative through a proxy; `gh pr create` blocked, REST used. |

## What the runs do not yet measure

- A person thinking and typing interview answers, copying the prompt, reviewing and merging.
- Installing git, gh, Node or the agent product, and signing in.
- The interactive and "yes" paths of bootstrap (check-in issue, CODEOWNERS, branch protection, "Merge guard: 3 of 3").
- macOS or Windows, and the permission file inside a live Claude Code session.
