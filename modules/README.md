# Modules

Modules are optional parts of HQ for one kind of work. Each one is a folder with a `README.md` (what it adds, what it needs and its main risk), a `rules.md` (rules agents follow while it is on) and any file templates or prompts it uses.

`.hq/modules.yml` says which modules are on. A module's rules apply only while it is on, and they add to `rules/core.md`; they never weaken it.

| Module | Adds | Needs |
|---|---|---|
| [software-delivery](software-delivery/README.md) | Rules for changing code in other repositories: workstream briefs, pull requests, review, CI gates, version pins, autonomy per repository | GitHub access to those repositories |
| [funding-watch](funding-watch/README.md) | A table of funding opportunities checked on each funder's own page, a check prompt, and queue items for good fits closing within 14 days | A list of funder pages; web access; the owner's yes before it runs on a schedule |
| [sales-marketing](sales-marketing/README.md) | A pipeline by name and role only, a content calendar, and outreach drafts that a person sends | A description of what the company sells; a person who sends every message |
| [compliance](compliance/README.md) | A policy register with owners and review dates, and an evidence log. It does not make the company compliant with anything | A named owner for each policy; links to where the policies are kept |

Modules in this folder come with the template and are replaced on upgrade. Put a module of your own in `modules/<name>/` with its own README (the same three sections help readers: what it adds, what it needs, main risk) and `rules.md`, and list it in `.hq/modules.yml`; upgrades keep folders they do not know.

To turn a module on, ask an agent to set it to `on` in `.hq/modules.yml` and open a pull request, then merge it yourself: `.hq/` and `modules/` are protected files, so a person merges every change to them. To turn one off, set it to `off`.
