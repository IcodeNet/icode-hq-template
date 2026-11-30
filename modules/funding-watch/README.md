# Funding watch

For companies that look for grants, competitions and other funding: it keeps one table of open opportunities, checked against each funder's own page.

## What it adds
- `rules.md`: how agents read funder pages and record what they find.
- `opportunities.md`: a template for the table of opportunities and its log. Copy it to `funding/opportunities.md` when you first use the module.
- `prompts/funding-check.md`: the prompt for one check of the named funder pages.

## What it needs
- A list of funder pages to read, at the top of `funding/opportunities.md`. The agent reads only these pages.
- Web access for the agent.
- The owner's yes before the check runs on a schedule (`rules/scheduling.md`). Until then, a person runs it by pasting the prompt.

## Main risk
Wrong facts. A funding page can change, and a summary can drift from it, so every amount, eligibility rule and deadline is copied from the funder's own page and checked there again before it is written. Applying, registering and contacting a funder are always the owner's.
