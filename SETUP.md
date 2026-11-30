# Setup

This guide takes you from nothing to a working HQ. Follow it step by step; every step that needs you says exactly what to type or click.

## 1. What you get, and what you do not

**At the end of the quick start you have:**

1. a private repository made from the template;
2. `node tools/doctor.mjs` reporting no FAIL;
3. one merged setup pull request holding your company profile, rules, repositories, roadmap, one project, one plan and three or more queue items, each with a recommended default (plus a short follow-up with bootstrap's changes);
4. `node tools/validate.mjs` reporting no problems, and `STATUS.md` showing that project, plan and those questions;
5. one way to be called back: the check-in issue, a scheduled task in your agent product, or a prompt you know to paste tomorrow;
6. a handoff note with the exact next step.

**You do not have yet:** unattended agents, a morning brief, connected mail or calendar, other repositories attached, or a raised autonomy level. Those are day 2 (section 5).

The quick start is designed to take about ten minutes once the prerequisites are in place; a first-time user with nothing installed should allow 20 to 30 minutes. These are targets for a person; `docs/setup-timings.md` records each timed run. No run by a person is recorded yet; the simulated agent-side run shows the agent's own steps take under two minutes.

## 2. Before you start

| You need | Check it with | If it is missing |
|---|---|---|
| A GitHub account | Sign in at github.com | Create one |
| git | `git --version` | Install git from git-scm.com |
| The GitHub CLI, signed in | `gh auth status` | Install from cli.github.com, then `gh auth login` |
| Node 20 or later | `node --version` | Install the current LTS from nodejs.org |
| An AI agent that works in a git repository | Start it in any folder | Claude Code: install it and sign in |

The cloud path (section 3.2) needs only the GitHub account and the agent product; the agent runs the tools.

## 3. Quick start

### 3.1 Claude Code (local terminal)

1. Create your repository from the template and clone it. Replace `my-company-hq` with your own name:

   ```sh
   gh repo create my-company-hq --template IcodeNet/icode-hq-template --private --clone
   cd my-company-hq
   ```

2. Check the setup:

   ```sh
   node tools/doctor.mjs
   ```

   Fix anything marked FAIL; each line carries its fix. WARN lines can wait.

3. Start Claude Code in the folder (`claude`). Open `START-HERE.md`, copy the Claude Code lines and then the starter prompt, and paste them.
4. Answer the five questions. One-line answers are fine.
5. Read the pull request the agent opens. Ask for changes, or edit it yourself. Then merge it on GitHub, and pull: `git pull`.
6. Finish the setup:

   ```sh
   node tools/bootstrap.mjs
   ```

   Say yes to the check-in issue if you want a daily call-back, and yes to branch protection. It writes your choices to `.hq/setup.yml`, and a yes to CODEOWNERS fills in `.github/CODEOWNERS`. A yes to the check-in also sets the repository variable `HQ_CHECKIN` to `on`; if it cannot, it prints the `gh variable set` command for you to run (agents are not allowed to change repository variables). Ask the agent to open a short pull request with both files and merge it: the check-in workflow reads the committed `.hq/setup.yml`, so the check-in starts only once that is merged.

7. Run `node tools/doctor.mjs` again. "Merge guard: 3 of 3" is the target.

### 3.2 Cloud agent session

1. On the template's GitHub page, press **Use this template** → **Create a new repository**, and choose **Private**.
2. In your agent product, connect GitHub and give it access to that one repository. Look for a GitHub connector or a repository picker in its settings.
3. Start a session with the repository attached. From `START-HERE.md`, paste the cloud lines and then the starter prompt. The cloud lines ask the agent to run `node tools/doctor.mjs` and report the result.
4. Answer the five questions. Read the pull request on GitHub and merge it.
5. Ask the agent to run `node tools/bootstrap.mjs --no`. It installs the secret-scan hook and creates the labels, and prints every optional step it skipped as an owner action. To say yes to the optional steps (the check-in issue, CODEOWNERS and branch protection), either run bootstrap yourself in a terminal, or tell the agent yes in the session; it then runs `node tools/bootstrap.mjs --yes --owner-confirmed`, which turns on all of them. If GitHub refuses branch protection, bootstrap prints the setting to change: Settings → Branches → add a rule for `main` that requires a pull request.
6. If the session offers scheduled tasks, you may say yes to one weekday check. Check the task's approval setting: a run that waits for an approval with nobody there does nothing. Record it in `.hq/setup.yml` as a line such as `schedule: HQ start of day, weekdays 08:40` (by pull request) so doctor sees the call-back, and in `rules/scheduling.md`.

### 3.3 Codex, Cursor and other agents

Most such agents read `AGENTS.md` in the repository root, so the rules and the starter prompt apply; check that yours does. Use the steps in 3.1 with your agent in place of Claude Code, and paste the "Codex, Cursor and other agents" lines from `START-HERE.md` before the starter prompt.

- **No permission file applies to them.** `.claude/settings.json` is read only by Claude Code, so for these agents the rule that agents do not merge is a written rule only. Doctor still counts the permission file when it is present, so with branch protection on it shows "Merge guard: 3 of 3 active"; for these agents, read that as two real guards (the written rule and branch protection). Run `node tools/bootstrap.mjs` and say yes to branch protection before you rely on them.
- **Approvals:** keep the agent's own approval setting at "ask before running commands" (the name varies by product) until you have watched a few sessions.
- **Scheduling:** use the check-in issue or paste `prompts/start-of-day.md`; continuous mode needs a scheduler that can run the agent unattended.

These paths are not yet tested. When you run one, add a row to `docs/setup-timings.md`.

## 4. What "working" looks like

Run `node tools/doctor.mjs`. Each line is PASS, WARN, FAIL, UNKNOWN or INFO. UNKNOWN means doctor could not check (usually because `gh` lacks access to that setting); it never counts as a pass, and you can confirm it by hand in the repository settings. A working HQ shows:

- no FAIL lines;
- "Company files exist";
- a call-back line that is PASS, or a WARN you have chosen to accept because you paste `prompts/start-of-day.md` each morning;
- "Merge guard: 3 of 3 active", or "2 of 3" if your GitHub plan does not offer branch protection on private repositories (see section 7).

## 5. Day 2 checklist

1. Finish the company profile: ask the agent to ask you the remaining questions (the queue item "Finish the company profile").
2. Turn on branch protection for `main`, if bootstrap could not.
3. Choose a scheduling tier (`rules/scheduling.md`) and set it up.
4. Turn on a morning brief, if you want one, as a scheduled task or a prompt you paste.
5. Add other repositories to `repos.yml`, and give the agent access to each one.
6. Choose modules (`modules/README.md`) and turn them on in `.hq/modules.yml`.
7. Connect optional tools (mail, calendar, documents) only for the work that needs them.
8. Decide where secrets live, and record the locations in `rules/company.md`, never the values.
9. Watch the repository on GitHub so pull requests and check-in issues reach you.
10. Read `SECURITY.md` before you raise the autonomy level.
11. Keep your own rules in `rules/company.md`, not `rules/core.md`, so template upgrades keep them (see `UPGRADING.md`).

## 6. Scheduling

A repository cannot run agents by itself. HQ offers three tiers, described in `rules/scheduling.md`:

- **Tier 0, manual:** paste `prompts/start-of-day.md` when you start work. Works everywhere.
- **Tier 1, your agent product's scheduler:** a scheduled task that runs the start-of-day prompt, the morning brief, or continuous mode (a recurring check that does the next work and schedules the next check and a backup), where your product offers scheduled tasks.
- **Tier 2, a headless agent from a GitHub Action:** needs an API key and spends money. Off by default; documented only.

Whatever the tier, the check-in issue is the fallback: a GitHub Action opens one issue each weekday with the open questions, the work in flight and the next step. It needs no model and no key. While on, it runs once each weekday at 08:07 UTC for a few seconds (on a private repository GitHub counts a run as at least one minute of Actions time); while off, it uses nothing.

## 7. Safety: autonomy and the merge guard

The default is autonomy level 0: the agent proposes, a person merges. `rules/autonomy.md` describes levels 1 and 2; only you raise the level.

When an agent runs with your own GitHub login, three things stop it merging, and doctor reports how many are active:

1. **the written rule** in `AGENTS.md` and `rules/core.md`;
2. **the permission file** `.claude/settings.json`, which denies merge, force-push and tag commands in Claude Code;
3. **branch protection** on `main`, which requires a pull request, for admins too, and blocks force pushes and deletions. An admin can still change or remove the protection in the repository settings, so keep that step for yourself.

On some GitHub plans branch protection is not available for private repositories. You then have "Merge guard: 2 of 3 active". That is workable for a single owner, but it means a mistaken agent command could merge: keep the autonomy level at 0 and read every pull request before merging.

## 8. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| The agent cannot push or open a pull request | `gh` not signed in, or the cloud session has no access to the repository | `gh auth login`; or grant the repository in the agent product's GitHub settings |
| Doctor says "not made from the HQ template" | `.hq/version` is missing, usually because files were copied by hand | Create your own repository from the template ("Use this template" or `gh repo create --template`), then clone that |
| Doctor says the repository is public | Created with the wrong visibility | Settings → General → Danger Zone → Change visibility → Private, before adding anything |
| The `status` check fails | `STATUS.md` or `REPOS.md` is out of date | Run `node tools/status.mjs` on the branch and commit the result |
| The `validate` check on a pull request fails, or `node tools/validate.mjs` reports front-matter | A field is missing or misspelled | Run `node tools/validate.mjs`, read the named file and field, and ask the agent to fix it on the same branch |
| Branch protection could not be set | The plan does not offer it on private repositories, or your login is not an admin | Follow the printed manual step, or accept merge guard 2 of 3 |
| No check-in issue appears | Actions disabled; check-in not turned on; the repository variable `HQ_CHECKIN` is not `on`; scheduled workflows paused after a long quiet spell | Enable Actions; run bootstrap and say yes; run `gh variable set HQ_CHECKIN --body on` yourself; run the workflow once from the Actions tab |
| The agent ignores the rules | It did not read `AGENTS.md` | Start it in the repository root and tell it to read `AGENTS.md` first |
| The agent asks more than five questions | The quick-mode line is missing from the prompt | Copy the prompt again from `START-HERE.md` |
| A session stops on a usage limit | The plan's limit is reached | In continuous mode the check schedules a wake-up after the reset and resumes the agents; otherwise note the reset time and continue from the latest handoff note |
| Continuous mode stopped running | Both scheduled checks failed, or the computer they run on slept | Ask the agent to run `prompts/continuous-check.md` once (it reschedules both); keep the computer awake while work runs |
| A scheduled task ran and did nothing | It waited for an approval nobody gave | Check the task's approval setting; keep scheduled work to reading and proposing |

## 9. How to undo

- **Stop all agent work now:** create a file named `PAUSE` in the root and push it.
- **Turn off the check-in issue:** run `gh variable set HQ_CHECKIN --body off` yourself (scheduled runs are then skipped and use nothing), set `checkin: off` in `.hq/setup.yml`, or disable the workflow in the Actions tab.
- **Remove a scheduled task:** delete it in your agent product's scheduled tasks list.
- **Remove the pre-commit hook:** delete `.git/hooks/pre-commit` in your clone.
