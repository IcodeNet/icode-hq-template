# Rules

Every agent reads the rules in this folder at the start of each session (`AGENTS.md`, section 2).

| File | What it holds | Who changes it | Upgrades |
|------|---------------|----------------|----------|
| `core.md` | The rules every HQ shares. | The template. Put your own rules in `company.md` instead. | Replaced by each upgrade. |
| `autonomy.md` | How much agents may do without asking. | Only the owner, by merging a PR with a decision record. | Kept. |
| `scheduling.md` | Whether checks run on a schedule, and which ones. | The owner. | Kept. |
| `company.md` | Your company's own rules: who the owner is, who approves what, where secrets live (never their values), and any lower agent cap. | The owner. | Kept. |

`company.md` is not in the template. Setup writes it from your answers (`START-HERE.md`, step 4). To see a finished one, open `examples/acme-widgets/rules/company.md`.

This folder is protected (`AGENTS.md`, section 5): an agent may propose a change by pull request, and only the owner merges it.
