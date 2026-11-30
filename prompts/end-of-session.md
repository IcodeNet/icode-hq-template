# End of session

Paste this before you close a session, or let the agent run it when its work stops.

```text
End this HQ session.

1. For each item that finished, add one file in progress/ (copy progress/_template.md)
   with its level on the status ladder and its evidence: pull request, commit, CI run or
   observed output. No evidence, no entry.
2. Update queue/: close answered items with the answer and date; add new questions for
   me, each with a recommended default and, for actions, the exact command or setting.
3. Update the state of each project, plan and workstream you touched.
4. Write a dated handoff note in handoffs/ (copy handoffs/_template.md): done, in flight
   with branch and where it stopped, waiting for me, and the exact next step.
5. Run node tools/validate.mjs and fix anything it reports, then node tools/status.mjs
   to rebuild STATUS.md, REPOS.md and data/status.json, and node tools/status-page.mjs
   to refresh data/status.html (git-ignored; it stays on this machine). If a status
   chat is set up, refresh it too.
6. Put these changes on a branch and open one pull request, or add them to the session's
   open pull request. Merge only if rules/autonomy.md allows it.
```
