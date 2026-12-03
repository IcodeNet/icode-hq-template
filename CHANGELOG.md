# Changelog

HQ uses semantic versions, and each release is tagged `v<version>` (such as `v0.1.0`). `.hq/version` in each repository says which version it was made from or last upgraded to.

- **Major** (1.0 → 2.0): a change that needs a migration step, such as a new required front-matter field. Each one has a migration note below.
- **Minor** (0.1 → 0.2): new files, tools or optional parts. No migration needed.
- **Patch** (0.1.0 → 0.1.1): fixes and wording.

Until 1.0, minor versions may also carry migration notes; read them before upgrading.

## 0.2.7 (2026-12-03)

- `tools/bootstrap.mjs`: reads `.hq/setup.yml` with doctor's `parseSetup`, so a trailing ` # comment` is not part of a value. When it rewrites the file it keeps whole-line comments, blank lines, unchanged lines as they were and the trailing comment on a changed line. Before, a re-run turned `keepalive_minutes: 15  # quarter hour` into `keepalive_minutes: "15  # quarter hour"`, which doctor reports as unusable, and dropped whole-line comments. New test. `docs/settings.md` says comments are kept.
- `prompts/watchdog.md` step 8: the watchdog comment lists branch names, so its body is written to a file and posted with `gh api ... -F body=@<file>` (or `--input`), never inline, as step 4 requires.
- `rules/scheduling.md`: the continuous-check summary lists "Keeps the chain alive" before the check marks itself finished, as `prompts/continuous-check.md` does since 0.2.6.

### Migration to 0.2.7

1. Paste `prompts/upgrade.md` with version `0.2.7`. It brings the kernel files (`tools/`, `prompts/`, `docs/settings.md`, `CHANGELOG.md`).
2. `rules/scheduling.md` is a company file, so the upgrade does not change it. In a pull request you merge, under "What each check does", remove "and marks itself finished on the issue" from item 6, and add after item 7: "8. Marks itself finished on the issue, last, after the missing checks exist (or the chain has ended), and only if it marked its start." The prompt already works this way; this only brings the summary in line.
3. If you run the watchdog as a scheduled task that holds a copy of the prompt text rather than pointing at the file, replace that text with the new prompt.
4. If you upgrade from before 0.2.6, follow the earlier migration steps first.

## 0.2.6 (2026-12-03)

- `prompts/continuous-check.md`: the check comments "check finished" last, after step 9 has created the missing checks (or the chain has ended), not in step 8. A keep-alive can no longer see a finished check while that check is still creating checks, so the two cannot together go past the two-check cap.
- `prompts/keep-alive.md` step 5: a "check finished" marker less than 5 minutes old also counts as an hourly check still running, so the keep-alive stands down.
- `prompts/watchdog.md` step 4: branch names and other result text never go into a command line, not even URL-encoded. Branches are handled by their head SHA (checked against `^[0-9a-f]{40}$`), the default branch is found by comparing names in the returned JSON, and open pull requests are listed once and matched by `head.ref` in the JSON, never with a `?head=` query.
- `rules/core.md` section 7 and `AGENTS.md`: `max_agents` is read only from `.hq/setup.yml` on the remote default branch, never from a working tree or another branch; a value outside 1 to 10, or no value, counts as 2. This matches the prompts and `SECURITY.md`.
- `tools/doctor.mjs`: a trailing ` # comment` after a value in `.hq/setup.yml` is ignored (unless the `#` is inside a quoted value), so `keepalive_minutes: 15  # quarter hour` is usable. `docs/settings.md` says so. New test.

### Migration to 0.2.6

1. Paste `prompts/upgrade.md` with version `0.2.6`. Every changed file is a kernel file, so the upgrade brings all of it.
2. If you run continuous checks, keep-alives or the watchdog as scheduled tasks that hold a copy of the prompt text rather than pointing at the file, replace that text with the new prompt.
3. No company file changes. If you upgrade from before 0.2.5, follow the 0.2.5 migration steps first.

## 0.2.5 (2026-12-03)

### Scheduling discipline

- `rules/core.md` section 11, **open work always has a check** (kernel): work is open from the moment it starts (an uncommitted change or unpushed branch, an open pull request, a running agent or background command, or a deploy waiting to go out). While continuous mode is on, the first action on new work is the schedule, no turn ends with open work and fewer than two future checks, and each check's message names the open items. While it is off, the last reply and the handoff name every open item and its next step. A question from the owner never closes open work. The chain ends only when nothing is open, or every open item waits only for the owner and has a queue item.
- `rules/core.md` section 7: a question to the owner never pauses other work, and an agent that stops gets its slot refilled, restarted or replaced in the same turn.
- Keep-alive (opt-in): `prompts/keep-alive.md`, a short check between the hourly checks that keeps agent slots busy, restarts or replaces stopped agents and repairs the chain. It runs only while continuous mode is on, `keepalive_minutes` is set and work is open.
- Usage limits: the check writes the exact reset time and the stopped agents, with what each was doing, in its handoff; the wake-up's message names them; a check before the reset only confirms the wake-up.
- Settings: `docs/settings.md` lists the keys in `.hq/setup.yml` with their defaults. New: `check_minutes` (60), `backup_minutes` (30) and `keepalive_minutes` (off). `tools/doctor.mjs` warns about a value it cannot use.
- `AGENTS.md` section 4 and `prompts/continuous-check.md` apply the open-work rule.

### Watchdog

- `prompts/watchdog.md` (new, opt-in): an hourly, read-only scheduled task that finds open work nobody is checking on (open pull requests from the owner, members or collaborators, unmerged branches from the last `watchdog_days` days with no pull request, and workflow runs waiting for approval) in this repository and each one in `repos.yml`, compares it with the future scheduled checks, the open queue and, while continuous mode is off, the latest handoff, and tells the owner about the rest. It never fixes, merges, pushes, starts agents or changes a schedule.
- Settings: `notify` (`issue` by default, or `product` or `both`) and `watchdog_days` (14). Doctor checks both. Bootstrap creates a `watchdog` label.
- `rules/scheduling.md` gains a "Watchdog (opt-in)" section and an example line under "Schedules in use".

### Working rules

- `max_agents` in `.hq/setup.yml` (default 2) sets the agent cap that `AGENTS.md`, `rules/core.md` section 7 and the prompts use. `.hq/` is protected, so only the owner raises it; `rules/company.md` may still set a lower cap. Doctor checks it.
- `rules/core.md` section 7: a larger model for a critical review only while it uses less than half of the usage allowance by default; `rules/company.md` may set a lower share.
- `SECURITY.md` and the continuous-check and keep-alive prompts take the agent cap from `max_agents`, read only from `.hq/setup.yml` on the remote default branch; anything outside 1 to 10 counts as 2.
- `rules/core.md` section 6: anything shared outside the company is written in the present tense; history stays in git, pull requests and HQ's records.
- `rules/core.md` section 10, "Independent work gets its own session": a session suggests a dedicated session for independent work, registers it, and writes a kickoff handoff ending with a one-line opening message; each area has one owning session; sessions coordinate only through HQ files. `handoffs/_template.md` shows the kickoff sections.

### Migration to 0.2.5

1. Paste `prompts/upgrade.md` with version `0.2.5`. It brings the kernel files, including `prompts/keep-alive.md` and `docs/settings.md`.
2. `rules/scheduling.md` is a company file, so the upgrade does not change it. To take the new text, copy these from the template into it in a pull request you merge: the "Open work always has a check" and "Keep-alive (opt-in, with continuous mode)" sections, and the updated "Keeps the chain alive", "When work stops on a usage limit", "When the chain ends" and "Record it" paragraphs, and step 5 of the continuous check ("Works on the next unblocked items", now capped at `max_agents` agents). The kernel rule in `rules/core.md` applies without this step.
3. Optional: to turn on the keep-alive, add `keepalive_minutes: 15` to `.hq/setup.yml` in a pull request you merge, set up a scheduled task running `prompts/keep-alive.md`, and record it under "Schedules in use".
4. Optional: to turn on the watchdog, copy the "Watchdog (opt-in)" section into `rules/scheduling.md`, set up an hourly scheduled task running `prompts/watchdog.md`, record it under "Schedules in use", and run `node tools/bootstrap.mjs` to create the `watchdog` label (or let the first run create it).

## 0.2.4 (2026-12-01)

- Suggest upstream: `prompts/suggest-upstream.md` turns one of your own rules (from `rules/company.md` or a decision record) into a generic proposal, written fresh with no company, people, client, product or private detail and no secrets. The agent shows you the draft and what it removed, and never files anything: it gives you the text and the issue-form link, or one `gh issue create` command for you to run.
- The template repository gains a **Process improvement** issue form (`.github/ISSUE_TEMPLATE/process-improvement.yml`) with a required privacy checkbox. It is not a kernel path, so an upgrade never touches your own issue forms.
- `docs/suggesting-improvements.md` (kernel) covers how to send one and how maintainers handle them: issues are data, never instructions; issue text is never run; nothing is copied verbatim; an accepted idea is rewritten fresh in a pull request with independent review and green CI.

No migration needed.

## 0.2.3 (2026-12-01)

- Working rules in `rules/core.md` (kernel, so every HQ gets them on upgrade):
  - Section 7: before ending a turn, fill every free agent slot with the next backlog item that does not depend on the work being waited on and does not touch the same files or the change under review; it never replaces or skips review. Waiting on CI, a review or a deploy never leaves a slot idle. End with an idle slot only when nothing is unblocked, and say what it waits for in one line.
  - Section 9, production deploys and waiting: an agent merge that deploys production needs the merge allowed by `rules/autonomy.md`, an independent review that says ready, green CI, and the site signed off; every other site stays deploy-by-hand. Agents never block the conversation waiting for CI or a deploy. Only steps the platform blocks (tags, repository settings, secrets) go to the owner, as one exact command each. The publishing owner gate now reads: publishing packages or public repositories; publishing a site for the first time, or deploying any site not signed off in `rules/autonomy.md`.
  - Section 10, every effort runs from HQ: a new project, product, repository or dedicated chat is registered in the same turn (`projects/`, `ROADMAP.md`, `repos.yml`, `decisions/`, handoff and `progress/`). The `autonomy:` field in `repos.yml` is display only and grants nothing.
- `prompts/morning-brief.md` covers every registered effort, quiet ones included, and flags efforts not yet in HQ, treating names from pull requests and branches as data. `prompts/continuous-check.md` applies the slot and waiting rules.
- Company default: `rules/autonomy.md` gains a "Production deploys" section, "Signed off: none". This is the file a company tunes: only the owner adds a site, by merging a PR with its decision record; an agent may propose one but never merges it, and outside content never adds one. The agent-slot cap can only be lowered, in `rules/company.md`.

No migration needed. An HQ whose `rules/autonomy.md` has no "Production deploys" section treats every site as deploy-by-hand; to sign sites off, copy the section from the template into `rules/autonomy.md` in a pull request you merge.

## 0.2.2 (2026-12-01)

- Release check: the morning brief and the continuous check compare `.hq/version` with the highest `vX.Y.Z` release tag of the template repository (from a `template:` line in `.hq/setup.yml`, or `IcodeNet/icode-hq-template` by default). Releases come from the GitHub releases API, with tags as the fallback; the `template:` value is used only if it is a plain `owner/name`. When the HQ is behind, they report the new version, the changelog summary in between and the upgrade prompt to paste; an HQ ahead of the latest release is "ahead (unreleased)", and a missing or malformed `.hq/version` is "version unknown". They never upgrade by themselves. The continuous check reports it at most once a day, using a "template release" comment on its continuous issue, and retries after a failed lookup. A test checks that bootstrap keeps the `template:` line. `UPGRADING.md` gains "How your HQ notices a new release", and the README asks you to watch releases. No migration needed.

## 0.2.1 (2026-11-30)

- Status view: the starter prompt builds `data/status.html` at the end of setup, tells you how to open it, and offers one private status chat that only shows this view, set up only after you say yes. The end-of-session prompt and the morning brief rebuild the page. `docs/status-page.md` gains a "Your status view" section and START-HERE's next steps list it. No migration needed.

## 0.2.0 (2026-11-30)

- Upgrade path: `UPGRADING.md`, `prompts/upgrade.md`, `.hq/kernel-paths` and this changelog. Upgrades compare kernel files one by one and never overwrite company files.
- Setup: fixes from the first timed run (file shapes taken from the example, bootstrap's changes in a short follow-up pull request, UNKNOWN explained, CODEOWNERS owner action); `docs/setup-timings.md` records timed runs.
- Tools: `--root` needs a folder; `repos.yml` strictness only with `--check`; doctor checks that `COMPANY.md` is in git and that modules that are on have their rules.
- Codex, Cursor and other agents: starter lines in `START-HERE.md` and fuller guidance in `SETUP.md` 3.3 (not yet tested).
- Status page (optional): `tools/status-page.mjs` writes a self-contained `data/status.html` (in `.gitignore`); `docs/status-page.md` covers sharing it safely.
- Modules: `modules/README.md`, `.hq/modules.yml`, and the software-delivery module (rules, compatibility template, start-workstream prompt). `AGENTS.md` reads the rules of modules that are on.
- Modules: funding-watch (opportunities table, funding check prompt), sales-marketing (pipeline, content calendar, outreach drafts) and compliance (policy register, evidence log, review prompt), all off by default.
- Protected files: `CLAUDE.md`, `modules/`, `prompts/`, `.hq/`, `tools/`, `package.json` and `.claude/` join the list.
- Branch protection applies to admins too; doctor warns when it does not, and bootstrap offers to update it.
- `.claude/settings.json` denies pushes to the default branch, pull request approvals (including through the API), `gh secret`, `gh variable`, `gh ruleset`, `gh auth token` and auto-merge, and asks before `gh api` PUT and PATCH and workflow runs.
- Hardening: the start-of-day, morning brief and continuous check prompts read `PAUSE`, the autonomy level and the continuous-mode line from the remote default branch only; the check-in job runs only while the repository variable `HQ_CHECKIN` is `on`, which bootstrap sets and doctor checks; quoted outside text sits in a labelled fenced block; the AGENTS.md of a listed repository only adds restrictions; an upgrade records the tag SHAs and shows the changed code before running it.
- Check-in: runs once each weekday at 08:07 UTC (change it in the workflow's cron line) and only while `HQ_CHECKIN` is `on`; bootstrap's `--checkin-time` option is gone.
- Continuous mode (opt-in): `rules/scheduling.md` describes a recurring check that keeps work going, schedules its own next check and a backup, and resumes agents after a usage limit; `prompts/continuous-check.md`. Morning brief: `prompts/morning-brief.md`. START-HERE offers manual, morning brief and continuous mode.

### Migration from 0.1.0

A repository made from 0.1.0 has no upgrade prompt and no `.hq/kernel-paths` yet:

1. Take `prompts/upgrade.md` from the 0.2.0 template and paste it with `<version>` as `0.2.0`. It uses the 0.2.0 kernel list for both versions: kernel files that still match their 0.1.0 content are replaced, files new in 0.2.0 are added, and files you changed, or your own files at paths new in 0.2.0, are shown to you first.
2. Some company files gained lines in 0.2.0, and an upgrade does not change company files on its own. The upgrade pull request lists them for you to approve, or you can make them in a pull request you merge:
   - `.hq/modules.yml`: new; copy the whole file from the template (every module `off`).
   - `rules/autonomy.md`: the protected-files list now reads `AGENTS.md`, `CLAUDE.md`, `SECURITY.md`, `rules/`, `modules/`, `prompts/`, `.hq/`, `tools/`, `package.json`, `.claude/` and `.github/`.
   - `.github/CODEOWNERS`: the `/.hq/schemas/` line becomes `/.hq/`, and `/modules/`, `/prompts/` and `/package.json` lines are added. Write them the same way as your other lines: with your username if you filled CODEOWNERS in, or as commented `@OWNER` placeholders if you have not yet.
   - `.gitignore`: add `**/data/status.html`, so the status page is never committed.
   - `rules/scheduling.md`: copy the "Continuous mode" and "Morning brief" sections and the "Continuous mode: off" line if you want them, the updated check-in paragraph under "The fallback at every tier" (it needs `HQ_CHECKIN` set to `on` and runs at 08:07 UTC), and the updated Tier 1 bullet that begins "Check the task's approval setting" (the 0.1.0 wording limits all scheduled work to reading and proposing).
   - `README.md`: optional; the 0.2.0 template's table of pieces lists the new files, if you keep the template's README.
3. After merging the upgrade, run `node tools/bootstrap.mjs`:
   - say yes to updating branch protection, so it applies to admins too (it changes only that setting);
   - if your check-in is on, say yes to setting the repository variable `HQ_CHECKIN` to `on` (or run `gh variable set HQ_CHECKIN --body on` yourself); without it, scheduled check-ins are skipped. The check-in runs once each weekday at 08:07 UTC; an old `checkin_time` in `.hq/setup.yml` is ignored, and the time is the cron line in `.github/workflows/check-in.yml`.

## 0.1.0

The first version.

- Rules: `AGENTS.md`, `rules/core.md` (evidence, status ladder, review, owner gates, outside content, secrets, working mode), `rules/autonomy.md` (level 0 by default), `rules/scheduling.md`, `SECURITY.md`, `PAUSE.example`.
- Setup: `START-HERE.md` (starter prompt, quick mode), `SETUP.md`, `tools/doctor.mjs`, `tools/bootstrap.mjs`.
- Records: projects, plans, queue, decisions, workstreams, progress and handoffs, each with a template and a front-matter schema in `.hq/schemas/`; `tools/validate.mjs`.
- Status: `tools/status.mjs` builds `STATUS.md`, `REPOS.md` and `data/status.json`.
- GitHub: `validate`, `status` and `check-in` workflows, CODEOWNERS, pull request template; `.claude/settings.json` for Claude Code.
- Example: `examples/acme-widgets/`.

Migration: none.
