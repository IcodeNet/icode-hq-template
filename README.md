# HQ: your company's AI head office

<p align="center">
  <img src="docs/images/hq-hero.svg" alt="A company drawn as a building, with the HQ as a brain on the roof sending neurons down into every floor: sales and marketing, software delivery, operations, finance, people and customer support." width="100%">
</p>

HQ is a GitHub template for running a company's work with AI agents. One private repository holds your plans, decisions, progress, reviews and handoff notes, plus the rules every agent follows. You paste one starter prompt, the agent interviews you, and it proposes your first plan as a pull request. You stay in charge: the agent proposes, you decide.

This is the process iCode uses day to day, written as a template anyone can use. It is version 0.x: useful and in active use, and still settling.

## Who it is for

- **Technical owners and leads** who are happy with git, GitHub and a terminal, and use an AI coding agent such as Claude Code.
- Small teams that want agents to do real work without losing track of what was decided, what is done and what is waiting for a person.

If you would rather have it set up for you, iCode offers a paid setup service.

## What you get

- **One set of rules for every agent:** evidence before "done", independent review, owner gates for anything risky, and a stop switch. See `AGENTS.md` and `rules/core.md`.
- **A decision queue:** every question for you comes with a recommended default, so work carries on while you decide.
- **A paper trail:** plans, decisions, progress entries and handoff notes, so any new session picks up where the last one stopped.
- **Safe defaults:** agents never merge at the default autonomy level, nothing runs on a schedule until you say so, and secrets are scanned for in CI. See `SECURITY.md`.

## What it does not do

- It does not replace your judgement. Agents follow written rules; you still review and merge.
- It does not schedule anything by itself. A repository cannot run agents; scheduled check-ins depend on your agent product or on a GitHub Action you turn on.
- It does not make your company compliant with any law or standard.
- It is not hosted. It is files in your own repository.

## Quick start

You need: a GitHub account, git, the `gh` CLI signed in, Node 20 or later, and an AI agent that can work in a git repository (Claude Code is the first one this template is tested with).

1. Click **Use this template** → **Create a new repository**. Choose **Private**.
2. Clone your new repository and open it in your agent.
3. Open `START-HERE.md`, copy the starter prompt for your agent, and paste it.
4. Answer the interview questions. Review the pull request the agent opens, then merge it yourself.
5. Open your status view: `node tools/status-page.mjs`, then open `data/status.html`. The agent can also set up a private status chat that shows it.

`SETUP.md` covers the full setup, including branch protection and the checks.

To hear about new versions, watch this template's repository for releases: **Watch** → **Custom** → **Releases**. `UPGRADING.md` explains how to take one.

To send a process improvement back, paste `prompts/suggest-upstream.md` in your HQ. It turns one of your rules into a generic draft for the template's **Process improvement** issue form; you read it and send it yourself. See `docs/suggesting-improvements.md`.

## The pieces

| Path | What it is |
|---|---|
| `AGENTS.md` | The entry point every agent reads first |
| `rules/core.md` | Evidence, review, owner gates, outside content, secrets, working mode |
| `rules/autonomy.md` | The current autonomy level and what each level allows |
| `SECURITY.md` | The safety defaults and what to do if something goes wrong |
| `START-HERE.md` | The starter prompt and its variants |
| `SETUP.md` | Full setup, day 2 checklist, troubleshooting and how to undo |
| `prompts/` | Start of day, end of session, morning brief, continuous check, keep-alive, watchdog, independent review, critical review, upgrade and suggest upstream |
| `rules/scheduling.md` | The scheduling tiers and the schedules in use |
| `PAUSE.example` | Rename to `PAUSE` to stop all agent work |
| `projects/`, `plans/`, `queue/`, `decisions/` | Your projects, plans, questions for you, and decision records, one file each |
| `workstreams/`, `progress/`, `handoffs/` | Briefs for parallel agents, finished items with evidence, end-of-session notes |
| `internal/` | Private notes that never leave the repository |
| `.hq/` | The template version, the front-matter schemas and the list of kernel paths an upgrade replaces |
| `CHANGELOG.md`, `UPGRADING.md` | What changed in each version, and how to take a newer one without touching your company files |
| `tools/` | `doctor.mjs` (read-only health check), `bootstrap.mjs` (one-off setup), `validate.mjs` (front-matter and secret scan), `status.mjs` (builds `STATUS.md`), `checkin.mjs` (the check-in issue); plain Node, no dependencies |
| `STATUS.md`, `REPOS.md`, `data/status.json` | Generated views of projects, decisions waiting, work in flight and repositories |
| `tools/status-page.mjs`, `docs/status-page.md` | An optional one-page dashboard, kept on your machine; read the guide before sharing it |
| `docs/suggesting-improvements.md`, `.github/ISSUE_TEMPLATE/` | How to send a generic process improvement back to the template, and how maintainers handle it |
| `docs/settings.md` | The settings in `.hq/setup.yml`, such as check intervals, with their defaults |
| `examples/acme-widgets/` | A filled-in invented company, so you can see the end state |
| `modules/`, `.hq/modules.yml` | Optional parts for one kind of work, such as software delivery, and which ones are on |

## Licence

MIT. See `LICENSE`.
