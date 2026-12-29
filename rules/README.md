# Rules

Every agent reads `core.md`, `autonomy.md` and, once it exists, `company.md` at the start of each session (`AGENTS.md`, section 2). `scheduling.md` is read by the scheduled checks.

| File | What it holds | Who changes it | Upgrades |
|------|---------------|----------------|----------|
| `core.md` | The rules every HQ shares. | The template. Put your own rules in `company.md` instead. | An upgrade brings the new version. If you changed your copy and the template changed it too, the upgrade asks you what to do; if you deleted it, it stays deleted (`UPGRADING.md`). |
| `autonomy.md` | How much agents may do without asking. | Only the owner raises it, by merging a PR with a decision record. Anyone may propose lowering it, with no record needed. | Kept. |
| `scheduling.md` | Whether checks run on a schedule, and which ones. | The owner. | Kept. |
| `company.md` | Your company's own rules: who the owner is, who approves what, where secrets live (never their values), and any lower agent cap. | The owner. | Kept. |

`company.md` is not in the template. Setup writes it from your answers (`START-HERE.md`, step 4). To see a finished one, open `examples/acme-widgets/rules/company.md`.

This folder is protected (`AGENTS.md`, section 5): an agent may propose a change by pull request, and only the owner merges it.
