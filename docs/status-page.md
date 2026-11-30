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
