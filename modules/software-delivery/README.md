# Software delivery

For companies whose agents change code in other repositories: a website, an app, internal tools.

## What it adds
- `rules.md`: how agents work in another repository, from brief to merge.
- `compatibility.md`: a template for recording which versions of shared pieces work together, for companies with more than one repository that depend on each other.
- `prompts/start-workstream.md`: the prompt that starts one agent on one brief.

## What it needs
- Each repository listed in `repos.yml`, with its CI checks and its autonomy level.
- The agent given access to each repository (`gh` signed in locally, or the repository attached to a cloud session).
- Branch protection on each repository's default branch, so that a pull request and the CI checks are required.

## Main risk
Merge rights. Every repository starts at autonomy level 0: the agent opens pull requests and a person merges. Only the owner raises the level, in `rules/autonomy.md` with a decision record; `repos.yml` mirrors it, and the lower of the two applies.
