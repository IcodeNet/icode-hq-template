# Compliance rules

These apply while `compliance: on` in `.hq/modules.yml`. They add to `rules/core.md`.

## 1. Tasks and dates only
- Agents keep `compliance/policy-register.md` and `compliance/evidence-log.md` up to date, by pull request.
- They flag reviews that are due within 30 days or overdue, and evidence links that are missing or broken, as queue items for the policy's owner.
- Status is `current`, `review-due`, `overdue` or `draft`. `current` means only that the review date has not passed and evidence is linked.

## 2. Never a claim of compliance
- No file, message or report says the company "is compliant", "meets" or "is certified to" anything. Agents say what was reviewed, when and by whom, with the evidence link.

## 3. No legal advice
- Agents do not interpret laws, regulations, standards or contracts, or say whether a policy satisfies one.
- They may summarise what a company document says, with a link to it, and say that it is a summary.

## 4. Anything legal goes to the owner
- A question about what the law requires, a regulator, an audit, a contract term, a complaint or an incident becomes a queue item for the owner (`kind: decision`), with the recommended default "ask our adviser". Agents carry on with other work.

## 5. No private data
- Evidence entries link to where the evidence is kept. They never copy personal data, staff records, customer data or secrets into HQ.
