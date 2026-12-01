# Upgrading

GitHub template repositories copy files once, with no link back. HQ upgrades by replacing **kernel** files from a newer template version and leaving **company** files alone.

- **Kernel files** are listed in `.hq/kernel-paths`: the rules every HQ shares, the tools, the workflows, the prompts and the guides. An upgrade replaces them.
- **Company files** are everything else: `README.md`, `COMPANY.md`, `rules/company.md`, `rules/autonomy.md`, `rules/scheduling.md`, `repos.yml`, `ROADMAP.md`, `.gitignore`, `.github/CODEOWNERS`, `.hq/modules.yml`, your projects, plans, queue, decisions, workstreams, progress, handoffs and `internal/` (except its README). An upgrade changes a company file in only two cases: it writes the new version into `.hq/version`, and it applies a migration step that `CHANGELOG.md` names (for example adding a new front-matter field). A step that changes your records is applied directly; one that changes any other company file is listed for you to approve first. Both are listed in the upgrade pull request.

Kernel paths are compared file by file. A file you added inside a kernel folder (for example your own prompt in `prompts/`) is kept. A kernel file you deleted stays deleted unless you say otherwise; if you deleted a whole kernel folder (for example `examples/`), new files the template adds there are left out too and listed for you. A kernel file the newer version drops is proposed for removal in the pull request, never removed silently.

Template releases are tagged `v<version>`, such as `v0.2.0`. The upgrade reads the template repository, so your session needs read access to it.

## How your HQ notices a new release

The morning brief and the continuous check compare `.hq/version` with the highest `vX.Y.Z` release of the template repository, taken from its GitHub releases (or, if that call fails, from its tags). They read the template repository from a `template: owner/name` line in `.hq/setup.yml`, use it only if it is a plain `owner/name`, and use `IcodeNet/icode-hq-template` when there is none. The result is up to date, ahead (unreleased), version unknown (when `.hq/version` is missing or not `X.Y.Z`), lookup failed, or a newer version available. When one is available, the brief adds one line with the new version, a summary of the changelog entries in between (including migration steps) and the prompt to paste. The continuous check reports at most once a day and records each successful lookup as a "template release" comment on its continuous issue; after a failed lookup it records nothing and tries again at the next check. Neither one upgrades anything. `prompts/upgrade.md` always fetches from `IcodeNet/icode-hq-template`: if you follow a fork, change the two clone lines in your paste to that repository. To hear about releases on GitHub as well, watch the template repository: **Watch** → **Custom** → **Releases**.

Put your own rules in `rules/company.md`, not in `rules/core.md`, so an upgrade keeps them.

## How to upgrade

1. Read `CHANGELOG.md` in the newer template version, from your version (in `.hq/version`) up to the one you want. Note any migration steps.
2. Start an agent session in your HQ repository and paste `prompts/upgrade.md`, filling in the version. If your repository has no copy of the prompt yet (repositories made from 0.1.0), take it from the template.
3. The agent opens one pull request. Read it, check that CI passes, and merge it yourself: it changes protected files.

Never merge the template's history into your repository (for example by adding it as a remote and running `git merge`). The histories are unrelated, and the merge would mix template commits into your company's record.

## If you changed a kernel file

The upgrade prompt compares each kernel file with the version your repository came from. If the template did not change that file, your version is kept without asking. If both of you changed it, the agent stops, shows you the difference, and offers four choices: keep yours, take the new version, combine the two, or move your change into a company file such as `rules/company.md` (created if needed). The same happens if you already have your own file at a path the template now uses.

Changes to `.claude/settings.json` and `.github/workflows/` are shown to you before they are made, and listed separately in the pull request, so a change to what agents may run, or to what CI checks, is never made without you.

If you add your own scripts to `package.json`, the upgrade shows the difference and asks, like any other kernel file you changed.
