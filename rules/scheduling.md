# Scheduling

A repository cannot start agents. Something outside it has to: a person, an agent product's scheduler, or a GitHub Action. HQ works at every tier, and nothing is scheduled until the owner says yes.

**Current tier: 0 (manual). Continuous mode: off.** The owner changes this line when a schedule is set up, and records each schedule's name and time below.

## The fallback at every tier: the check-in issue

`.github/workflows/check-in.yml` runs each weekday. When the repository variable `HQ_CHECKIN` is `on` and `.hq/setup.yml` says `checkin: on`, it opens one issue titled "HQ check-in", or updates the open one, with the open queue items and their age, the workstreams in flight, the latest handoff's next step, and the prompt to paste. GitHub notifies the owner. It runs no model and needs no key. While on, it runs once each weekday at 08:07 UTC (change the time in the workflow's cron line) and posts once a day; on a private repository GitHub counts a run as at least one minute of the plan's Actions allowance. While `HQ_CHECKIN` is not `on`, scheduled runs are skipped and use nothing. Turn it on with `node tools/bootstrap.mjs`.

## Tier 0: manual

The owner pastes `prompts/start-of-day.md` at the start of a working session and `prompts/end-of-session.md` at the end. This works with every agent product.

## Tier 1: the agent product's own scheduler

If your agent product offers scheduled tasks, one weekday task that runs `prompts/start-of-day.md` is enough.

- Each run starts fresh and reads the repository. That is what HQ is for: the notes carry the state.
- Check the task's approval setting. A run that waits for an approval with nobody there does nothing. Keep a start-of-day task to reading, proposing and opening pull requests; continuous mode (below) does more, within `rules/autonomy.md`.
- A run that stops on a usage limit writes where it stopped and the exact next step in its handoff note. Resuming automatically after the reset is a feature of some products; where it exists, record how it is set up below.

## Continuous mode (opt-in, Tier 1)

Continuous mode keeps work moving without anyone starting each session. A recurring check runs `prompts/continuous-check.md`, does the next unblocked work, and makes sure the next check is already scheduled before it ends.

It is off until the owner says yes. Every check spends usage, including checks that find nothing to do: an hourly check with its backup is up to about 48 runs a day. Set a usage or spending cap in your agent product first, and keep the autonomy level at 0 unless you have decided otherwise. To turn it on, the owner merges a pull request that changes the line above to "Continuous mode: on" (this file is under `rules/`, so a person merges it), then sets up the first check.

**What each check does** (the full steps are in the prompt):

1. Fetches the remote and reads `PAUSE`, the autonomy level and the "Continuous mode" line above only from the default branch on the remote, never from its own clone or branch. Checks for `PAUSE` first. While it exists, the check does nothing except report that HQ is paused, and schedules no further checks. Removing `PAUSE` does not restart the chain; the owner restarts it, or the next morning brief does.
2. Checks that this file says "Continuous mode: on". If it does not, the check schedules nothing and stops, so turning the line off ends the chain.
3. Marks its start on an open GitHub issue labelled `continuous`. If another check started (or last said it is still running) less than 40 minutes ago and has not marked itself finished, this check does not work: it only confirms the schedule. A long check refreshes its marker every 30 minutes, so two checks never work at once. Only markers from the account the checks run as count.
4. Reads the state (status, open queue, latest handoff, open pull requests and CI), verifying from the source.
5. Works on the next unblocked items within the caps in `rules/core.md`: at most `max_agents` agents (two by default), reviews by a separate session, fixes, and merges only where `rules/autonomy.md` allows, never a protected file. At level 0 it leaves ready pull requests for the owner and says so in the queue.
6. Records progress, queue changes and a handoff note with the exact next step.
7. **Keeps the chain alive:** the repository never has more than two future checks: the next one (in `check_minutes`, an hour by default) and a backup `backup_minutes` after that (30 minutes by default). A check creates only the missing ones, and none if two exist, so a missed or failed check never breaks the chain and checks never pile up. Each check's message names the open items (pull requests, branches, agents), so a fresh session can pick them up.
8. Marks itself finished on the issue, last, after the missing checks exist (or the chain has ended), and only if it marked its start.

The intervals are settings in `.hq/setup.yml`; `docs/settings.md` lists them with their defaults.

**When work stops on a usage limit:** the check records the exact reset time and which agents stopped, with what each was doing, in its handoff note. It schedules a one-off wake-up two minutes after the reset unless one already exists; the wake-up's message names the agents to resume and what each was doing. On waking it resumes each stopped agent where it stopped, within the agent cap and never as a duplicate. If the limit still applies, it tries again 15 minutes later. It does not ask the owner. The hourly chain keeps going during the pause: a check that fires before the reset only confirms that the wake-up is scheduled.

**When the chain ends:** the chain ends only when nothing is open, or when every open item waits only for the owner and has a queue item (`rules/core.md` section 11). Then the check tells the owner what is waiting for them (through the queue, and the check-in issue if it is on) and schedules nothing further. The owner restarts it by saying so, or by the next morning brief.

### Open work always has a check

While continuous mode is on, work that a session starts is never left without a scheduled check (`rules/core.md` section 11). The first action on new work is the schedule; no turn ends with open work and fewer than two future checks, unless every open item waits only for the owner and has a queue item ("When the chain ends"); a question from the owner never closes open work. This is what stops a fix from sitting half-done because the conversation moved on.

### Keep-alive (opt-in, with continuous mode)

A short check that runs between the hourly checks and confirms that work is actually happening. It runs `prompts/keep-alive.md` every `keepalive_minutes` (set it in `.hq/setup.yml`; 15 is a good value, and it is off until set). It runs only while continuous mode is on, `PAUSE` does not exist and work is open.

Each keep-alive:

1. reads `PAUSE` and the mode from the remote default branch, like the hourly check;
2. does nothing, and schedules nothing, if an hourly check is running (its marker on the `continuous` issue is less than 40 minutes old), because that check keeps the slots and the chain itself;
3. checks that every agent slot is busy, up to the cap in `rules/core.md`: it gives an idle slot the next unblocked item, restarts or replaces a stopped agent, and asks a silent one for its status;
4. makes sure the next hourly check and its backup exist, creating only the missing ones;
5. schedules the next keep-alive (never more than one future keep-alive), or none when nothing is open or every open item waits only for the owner and has a queue item.

The keep-alive is small, but it runs often: every 15 minutes is up to 96 runs a day. Turn it on only with a usage cap in place. In agent products where a scheduled run comes back to the same session, the keep-alive can see and resume that session's agents; where each run starts fresh, it works from the handoff note and the open pull requests instead.

**Keep the scheduler able to run:** if scheduled tasks run on a computer (rather than in the cloud), that computer must stay awake while work runs. On macOS, `caffeinate -i` in a terminal keeps it awake until you stop it.

**Record it:** add each recurring check, the keep-alive, the watchdog and the morning brief, under "Schedules in use" below and as a `schedule:` line in `.hq/setup.yml`, by pull request.

### Morning brief

A weekday scheduled task that runs `prompts/morning-brief.md`: a short stand-up across the work (done since yesterday, in progress, blocked, each with its link) and the owner's tasks for today, split into **Only you** (decisions, approvals, accounts, payments) and **Together** (questions where the owner needs to clarify something), deadlines first. It reads and reports, and refreshes the git-ignored `data/status.html`; it changes nothing else. Its one other action: when continuous mode is on, `PAUSE` does not exist, there is unblocked work and no check is scheduled, it schedules the next check.

### Watchdog (opt-in)

An hourly scheduled task that runs `prompts/watchdog.md` and looks for open work that nobody is checking on: open pull requests, unmerged recent branches and workflow runs waiting for approval (such as a deploy), in this repository and each one in `repos.yml`. It compares them with the future scheduled checks (the keep-alive included), the open queue items and, while continuous mode is off, the latest handoff note. It tells the owner about every item none of them names.

- It reads and reports. Its only write is the watchdog issue and its label in the HQ repository itself. It never fixes, merges, pushes, starts agents or changes a schedule; the session that owns the work schedules the missing check.
- It tells the owner through `notify` in `.hq/setup.yml`: `issue` (the default) comments on an open issue labelled `watchdog`, and GitHub sends the notification; `product` uses the agent product's own notification, such as a push notification; `both` does both. It repeats an unchanged list at most once a day.
- `watchdog_days` (default 14) sets how recent an unmerged branch must be to count.
- Run it in the cloud where your agent product offers that, so it keeps watching when a computer sleeps. Hourly is up to 24 short runs a day; set a usage cap first.
- It needs to see the agent product's scheduled tasks. Where it cannot list them, it says "schedules unreadable" and reports every open item.

## Tier 2: a headless agent from a GitHub Action

A workflow on a cron can run an agent non-interactively with an API key stored as a repository secret. This spends money on every run and gives an unattended agent access to the repository, so:

- it is off by default and not part of the quick start;
- it uses the standard model and one agent only;
- the agent never merges at autonomy level 0, and a workflow that runs it never triggers on content from people outside the company (issues, comments, forks);
- the owner sets a monthly spending limit with the API provider before turning it on.

## Local timer (Claude Code)

A system timer can run Claude Code non-interactively with the start-of-day prompt. Check your installed version's help for its non-interactive flag before relying on it (`claude --help`). This spends usage on every run.

- **macOS or Linux (cron):** `crontab -e`, then a weekday line such as
  `40 8 * * 1-5 cd /path/to/my-company-hq && claude -p "$(cat prompts/start-of-day.md)" >> .hq/local-run.log 2>&1`
- **Windows (Task Scheduler):** create a basic task, weekly on weekdays, that runs `claude` with the same arguments in the repository folder.

`.hq/local-run.log` is already in `.gitignore`.

A local timer runs an agent unattended with your own login, so:

- never add flags that skip permission prompts or approvals;
- keep the prompt to reading, proposing and opening pull requests;
- set a usage or spending cap in your agent product first;
- `PAUSE` stops it: the first step of every run checks for it.

## Schedules in use

None.

<!-- Example:
- Weekday start of day: agent product scheduled task "HQ start of day", 08:40 Europe/London, set up 2026-01-20 (decision 0003)
- Watchdog: agent product scheduled task "HQ watchdog", hourly at :44 UTC, in the cloud, set up 2026-01-22 (decision 0004)
-->
