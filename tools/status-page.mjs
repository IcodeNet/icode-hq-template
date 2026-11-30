#!/usr/bin/env node
// Writes data/status.html: a single self-contained page built from the same
// data as STATUS.md. No build step, no network, no scripts in the page.
// The file is in .gitignore, so it stays on your machine until you choose to
// share it. Read docs/status-page.md before publishing it anywhere.
//
//   node tools/status-page.mjs                 write data/status.html
//   node tools/status-page.mjs --root <folder> another HQ folder

import { writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collect } from './status.mjs';

const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
const safeHref = (v) => {
  const s = String(v ?? '');
  if (/^https:\/\//i.test(s)) return esc(s);
  // Repository files are linked relative to data/, where the page is written.
  return /^[\w][\w./-]*$/.test(s) && !s.includes('..') ? esc(`../${s}`) : '#';
};
const dash = (v) => (v === null || v === undefined || v === '' ? '–' : esc(v));

function table(headers, rows) {
  if (!rows.length) return '';
  return `<table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;
}

export function renderPage(s) {
  const projects = table(
    ['Project', 'State', 'Owner', 'Priority', 'Target', 'Plans'],
    s.projects.map((p) => [
      `<a href="${safeHref(p.file)}">${esc(p.title)}</a>`,
      `<span class="pill">${dash(p.state)}</span>`,
      dash(p.owner),
      dash(p.priority),
      dash(p.target),
      p.plans.map((pl) => `${esc(pl.id)} (${esc(pl.state)})`).join(', ') || '–',
    ])
  );
  const waiting = table(
    ['Waiting for the owner', 'Kind', 'Waiting', 'Recommended default'],
    s.waiting.map((q) => [
      `<a href="${safeHref(q.file)}">${esc(q.title)}</a>`,
      dash(q.kind),
      q.waiting_days === null ? '–' : `${esc(q.waiting_days)} d`,
      dash(q.recommended),
    ])
  );
  const flight = table(
    ['Workstream', 'State', 'Repository', 'Branch', 'Pull request'],
    s.workstreams.map((w) => [esc(w.id), `<span class="pill">${dash(w.state)}</span>`, dash(w.repo), dash(w.branch), w.pr ? (/^https:\/\//i.test(String(w.pr)) ? `<a href="${safeHref(w.pr)}">${esc(w.pr)}</a>` : esc(w.pr)) : '–'])
  );
  const progress = table(
    ['Date', 'Project', 'Summary', 'Level'],
    s.recent_progress.map((p) => [dash(p.date), dash(p.project), `<a href="${safeHref(p.file)}">${esc(p.summary)}</a>`, `<span class="pill">${dash(p.level)}</span>`])
  );
  const card = (label, n) => `<div class="card"><div class="n">${n}</div><div class="l">${esc(label)}</div></div>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>HQ status</title>
<style>
:root{color-scheme:dark;--bg:#070b16;--panel:#0f1a36;--line:#24407e;--text:#dbeafe;--muted:#93a4c3;--accent:#60a5fa;--warn:#fbbf24}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif}
main{max-width:1100px;margin:0 auto;padding:32px 20px 64px}h1{font-size:26px;margin:0 0 4px}h2{font-size:17px;margin:32px 0 10px;color:var(--accent)}
.sub{color:var(--muted);margin:0 0 20px}.banner{border:1px solid var(--warn);color:var(--warn);padding:10px 14px;border-radius:8px;margin:0 0 20px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}.card{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:14px}
.n{font-size:28px;font-weight:700}.l{color:var(--muted)}table{width:100%;border-collapse:collapse;background:var(--panel);border:1px solid var(--line);border-radius:10px;overflow:hidden}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--muted);font-weight:600}tr:last-child td{border-bottom:0}
a{color:var(--accent)}.pill{display:inline-block;padding:1px 8px;border:1px solid var(--line);border-radius:999px;font-size:13px}.empty{color:var(--muted)}
@media (max-width:640px){th:nth-child(n+4),td:nth-child(n+4){display:none}}
</style>
</head>
<body>
<main>
<h1>HQ status</h1>
<p class="sub">${s.as_of ? `As of the latest dated entry: ${esc(s.as_of)}.` : 'No dated entries yet.'} Generated from the repository files by <code>tools/status-page.mjs</code>.</p>
${s.paused ? '<p class="banner"><strong>PAUSE is set.</strong> Agents do no work until the owner removes it.</p>' : ''}
<div class="cards">${card('Projects', s.projects.length)}${card('Waiting for the owner', s.waiting.length)}${card('In flight', s.workstreams.length)}${card('Recent progress', s.recent_progress.length)}</div>
<h2>Projects</h2>${projects || '<p class="empty">No projects yet.</p>'}
<h2>Waiting for the owner</h2>${waiting || '<p class="empty">Nothing is waiting.</p>'}
<h2>In flight</h2>${flight || '<p class="empty">No workstreams in flight.</p>'}
<h2>Recent progress</h2>${progress || '<p class="empty">Nothing recorded yet.</p>'}
<h2>Latest handoff</h2>${s.last_handoff ? `<p><a href="${safeHref(s.last_handoff.file)}">${esc(s.last_handoff.date)}</a>: ${esc(s.last_handoff.next_step)}</p>` : '<p class="empty">No handoff note yet.</p>'}
</main>
</body>
</html>
`;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const rootArg = process.argv.indexOf('--root');
  if (rootArg > 0 && (!process.argv[rootArg + 1] || process.argv[rootArg + 1].startsWith('--'))) {
    console.error('usage: node tools/status-page.mjs [--root <folder>]');
    process.exit(2);
  }
  const root = rootArg > 0 ? resolve(process.argv[rootArg + 1]) : resolve(process.env.HQ_ROOT || process.cwd());
  const out = join(root, 'data', 'status.html');
  mkdirSync(join(root, 'data'), { recursive: true });
  writeFileSync(out, renderPage(collect(root)));
  console.log(`status-page: wrote ${out}. It is not committed; see docs/status-page.md before sharing it.`);
}
