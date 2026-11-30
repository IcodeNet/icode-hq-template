---
schema: 1
id: website-v1
title: Website, first version
project: website
state: draft
updated: 2026-01-20
---

# Website, first version

## Definition of done
A short list of checkable statements. Each one names how it is verified.

1. The home page is live at the agreed address (observed in a browser).
2. CI passes on the default branch (CI run link).

## Work

| # | Item | Repository | Branch | Depends on | State |
|---|---|---|---|---|---|
| 1 | Scaffold the site | org/site | feat/scaffold | | planned |
| 2 | Home page content | org/site | feat/home | 1 | planned |

## Join order
The order in which branches merge, when items run in parallel.

## Risks and owner gates
Anything that needs the owner: add it to `queue/` and link it here.
