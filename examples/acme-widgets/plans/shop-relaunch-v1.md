---
schema: 1
id: shop-relaunch-v1
title: Shop relaunch, first version
project: shop-relaunch
state: in-progress
updated: 2026-01-21
---

# Shop relaunch, first version

## Definition of done
1. Every current product has a page on the preview site (checked in a browser on a phone).
2. Checkout works end to end in the shop platform's test mode (observed order in test mode).
3. CI passes on `main` of `acme-widgets/shop-site` (CI run link).
4. Sam approves the switch-over date (queue item).

## Work

| # | Item | Repository | Branch | Depends on | State |
|---|---|---|---|---|---|
| 1 | Site scaffold | acme-widgets/shop-site | feat/scaffold | | merged |
| 2 | Product pages | acme-widgets/shop-site | feat/product-pages | 1 | in-review |
| 3 | Checkout in test mode | acme-widgets/shop-site | feat/checkout | 2 | planned |
| 4 | Switch-over checklist | acme-widgets/hq | docs/switch-over | 3 | planned |

## Join order
1, then 2, then 3. Item 4 can start once 3 is in review.

## Risks and owner gates
- Hosting choice: `queue/2026-01-20-hosting.md`.
- Going live is publishing, so the switch-over waits for Sam.
