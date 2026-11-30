#!/usr/bin/env node
// Builds the body of the "HQ check-in" issue from this repository's files.
// Read-only; used by .github/workflows/check-in.yml. No model, no network.
//
//   node tools/checkin.mjs --event schedule --out check-in.md
//
// It decides whether to post: always for a manual run (workflow_dispatch);
// for the schedule, only when .hq/setup.yml says "checkin: on" and the
// workflow's own once-a-day schedule fires. The
// decision is written to $GITHUB_OUTPUT. Handoff notes are named by date
// (YYYY-MM-DD.md, or YYYY-MM-DD-slug.md), so the last one by name is the latest.

import { existsSync, readFileSync, readdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import { readSetup } from './bootstrap.mjs';

const SKIP = new Set(['_template.md', '0000-template.md', 'README.md']);

function entries(root, folder) {
  const dir = join(root, folder);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md') && !SKIP.has(f))
    .sort()
    .map((f) => ({ file: `${folder}/${f}`, ...parseFrontmatter(readFileSync(join(dir, f), 'utf8')).data }));
}

const clean = (v) => String(v ?? '').replace(/[\r\n]+/g, ' ').replace(/`/g, "'").replace(/@/g, '@\u200b').replace(/#(\d)/g, '#\u200b$1').trim();

function ageDays(raised, now) {
  const t = Date.parse(String(raised));
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((now - t) / 86_400_000));
}

export function shouldPost(setup, event, now = new Date()) {
  if (event === 'workflow_dispatch') return true;
  // The workflow runs once each weekday; the time is set by its cron line.
  return setup.checkin === 'on';
}

export function buildCheckin(root, now = new Date()) {
  const lines = [`# HQ check-in, ${now.toISOString().slice(0, 10)}`, ''];
  if (existsSync(join(root, 'PAUSE'))) lines.push('> **PAUSE is set.** Agents do no work until the owner removes it.', '');

  const open = entries(root, 'queue')
    .filter((q) => q.status === 'open')
    .map((q) => ({ ...q, age: ageDays(q.raised, now) }))
    .sort((a, b) => (b.age ?? 0) - (a.age ?? 0));
  lines.push(`## Waiting for you (${open.length})`, '');
  if (!open.length) lines.push('Nothing is waiting for you.');
  for (const q of open) {
    lines.push(`- **${clean(q.title)}** (${clean(q.kind)}, ${q.age === null ? 'age unknown' : `${q.age} day${q.age === 1 ? '' : 's'}`}). Recommended: ${clean(q.recommended)}. \`${clean(q.file)}\``);
  }

  const live = entries(root, 'workstreams').filter((w) => !['merged', 'dropped'].includes(w.state));
  lines.push('', `## In flight (${live.length})`, '');
  if (!live.length) lines.push('No workstreams are in flight.');
  for (const w of live) lines.push(`- ${clean(w.id)}: ${clean(w.state)} on \`${clean(w.repo)}\` branch \`${clean(w.branch)}\`${w.pr ? `, ${clean(w.pr)}` : ''}`);

  const handoffs = entries(root, 'handoffs');
  const last = handoffs[handoffs.length - 1];
  lines.push('', '## Next step from the latest handoff', '');
  lines.push(last ? `${clean(last.next_step)} (\`${clean(last.file)}\`)` : 'No handoff note yet.');

  lines.push(
    '',
    '## To continue',
    '',
    'Start a session in this repository and paste `prompts/start-of-day.md`.',
    '',
    '<sub>Generated from the repository files by `tools/checkin.mjs`. No model was run.</sub>',
    ''
  );
  return lines.join('\n');
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const val = (name) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const root = resolve(process.env.HQ_ROOT || process.cwd());
  const post = shouldPost(readSetup(root), val('event') || 'workflow_dispatch');
  const body = buildCheckin(root);
  if (val('out')) writeFileSync(val('out'), body);
  else console.log(body);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `post=${post}\n`);
  console.error(post ? 'check-in: posting' : 'check-in: not this hour, or check-in is off');
}
