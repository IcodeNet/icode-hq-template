# Status page

`node tools/status-page.mjs` writes `data/status.html`: one page with your projects, the decisions waiting for you, work in flight, recent progress and the latest handoff. It is built from the same files as `STATUS.md`, has no scripts, and opens straight from disk in a browser.

The file is in `.gitignore`, so git leaves it out of commits unless someone adds it by force (`git add -f`). Folder-sync tools and copying still move it, so treat it as private. With `--root`, check that folder's own `.gitignore`.

## Before you share or publish it

The page shows your company's project names, decisions and plans. Treat it like the repository itself.

- **Do not publish it on a public site.** GitHub Pages sites are public by default; check your plan's current access controls before you turn Pages on.
- To share it inside the company, use a host that requires sign-in and lets you invite named people, and check the host's current limits and pricing before you set it up (setting up a paid service is an owner decision).
- Never add `data/status.html` to git in a public repository, and never remove it from `.gitignore` there.
- The page has `noindex`, but that only asks search engines not to list it; it does not keep anyone out.

The page shows the same projects, decisions, work and progress as `STATUS.md`, as cards and tables; `STATUS.md` remains the full record.

## Example

`node tools/status-page.mjs --root examples/acme-widgets` writes the page for the example company, so you can see it before you have your own data.

## Your status view

The starter prompt builds this page at the end of setup, and the end-of-session prompt and the morning brief rebuild it, so it stays current. Open it with `open data/status.html` (macOS), `xdg-open data/status.html` (Linux) or `start data/status.html` (Windows).

If your agent product can keep a private chat or a private live page, the starter prompt offers to set up one **status chat** that only shows this view. It refreshes from the default branch when you ask, or when the end-of-session prompt or morning brief runs; it never runs on a schedule of its own. It is set up only after you say yes. The rules above still apply: the chat or page stays private to you, and it is never published on a public site.
