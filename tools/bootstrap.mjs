#!/usr/bin/env node
// HQ bootstrap: the one-off setup steps that a template cannot carry.
// Idempotent: each step checks first, acts only if needed, and says "already
// done" otherwise. It never touches company files, never stores a token, and
// never turns on anything that calls a model.
//
//   node tools/bootstrap.mjs              ask before each optional step
//   node tools/bootstrap.mjs --dry-run    print what it would do, change nothing
//   node tools/bootstrap.mjs --yes        say yes to every optional step
//   node tools/bootstrap.mjs --no         say no to every optional step
//   options: --surface=claude-code|cloud|other
//   An agent without a terminal may pass --yes only with --owner-confirmed, after
//   the owner has said yes in the session.
//
// Without a terminal (an agent running it) and without --yes or --no, every
// optional step is skipped and printed as an owner action.

import { existsSync, readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { repoSlug, parseSetup } from './doctor.mjs';

export const LABELS = [
  { name: 'check-in', color: '1f6feb', description: 'Daily HQ check-in' },
  { name: 'decision', color: 'd4a72c', description: 'Needs an owner decision' },
  { name: 'owner-action', color: 'cf222e', description: 'Only the owner can do this' },
  { name: 'continuous', color: '8250df', description: 'Continuous-mode check markers' },
  { name: 'watchdog', color: 'bf3989', description: 'Open work with no scheduled check' },
];

export const HOOK = `#!/bin/sh
# HQ pre-commit hook: blocks commits that contain an obvious secret.
node tools/validate.mjs --secrets || {
  echo "Commit blocked: a possible secret was found. See the lines above."
  exit 1
}
`;

function sh(cmd, args, cwd) {
  try {
    return { ok: true, out: execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() };
  } catch (err) {
    return { ok: false, out: String(err.stdout || ''), err: String(err.stderr || err.message || '') };
  }
}

export function readSetup(root) {
  const p = join(root, '.hq', 'setup.yml');
  return existsSync(p) ? parseSetup(readFileSync(p, 'utf8')) : {};
}

const formatValue = (v) => (/^\d/.test(String(v)) ? `"${String(v).replace(/"/g, '')}"` : String(v));

// The trailing " # comment" on a "key: value" line, read the same way as parseSetup.
function trailingComment(rest) {
  const q = rest.match(/^(["']).*?\1(\s+#.*)?$/);
  if (q) return q[2] || '';
  const c = rest.match(/(^|\s+)#.*$/);
  return c ? c[0] : '';
}

// Writes the values into .hq/setup.yml. Lines whose value is unchanged, whole-line
// comments, blank lines and keys not in values are kept as they are. A changed value
// keeps its line's trailing comment. New keys go at the end.
export function writeSetup(root, values) {
  const p = join(root, '.hq', 'setup.yml');
  const text = existsSync(p) ? readFileSync(p, 'utf8') : '# Written by tools/bootstrap.mjs. Safe to edit by hand.\n';
  const lines = text.replace(/\n$/, '').split('\n');
  const seen = new Set();
  const out = lines.map((line) => {
    const m = line.match(/^([\w-]+):\s*(.*?)\s*$/);
    if (!m || !(m[1] in values) || seen.has(m[1])) return line;
    seen.add(m[1]);
    if (parseSetup(line)[m[1]] === String(values[m[1]])) return line;
    const comment = trailingComment(m[2]);
    return `${m[1]}: ${formatValue(values[m[1]])}${comment ? (/^\s/.test(comment) ? comment : ` ${comment}`) : ''}`;
  });
  for (const [k, v] of Object.entries(values)) if (!seen.has(k)) out.push(`${k}: ${formatValue(v)}`);
  mkdirSync(join(root, '.hq'), { recursive: true });
  writeFileSync(p, out.join('\n') + '\n');
}

export async function bootstrap(root, opts = {}) {
  const { dryRun = false, answer = 'ask', surface = 'claude-code', gh = process.env.HQ_GH_BIN || 'gh', ask } = opts;
  const log = [];
  const say = (status, message) => log.push({ status, message });
  const decide = async (question) => {
    if (answer === 'yes') return true;
    if (answer === 'no' || !ask) return false;
    return ask(question);
  };
  const ownerActions = [];

  // 1. Pre-commit secret hook
  const hooksDir = sh('git', ['rev-parse', '--git-path', 'hooks'], root);
  if (!hooksDir.ok) {
    say('FAIL', 'Not inside a git repository; run bootstrap from your HQ clone.');
    return { log, ownerActions };
  }
  const hookPath = join(resolve(root, hooksDir.out), 'pre-commit');
  if (existsSync(hookPath) && readFileSync(hookPath, 'utf8') === HOOK) say('DONE', 'Secret-scan pre-commit hook: already installed');
  else if (existsSync(hookPath)) {
    say('SKIP', 'A different pre-commit hook exists; left unchanged');
    ownerActions.push(`Add this line to ${hookPath}: node tools/validate.mjs --secrets || exit 1`);
  } else if (dryRun) say('PLAN', 'Would install the secret-scan pre-commit hook');
  else {
    mkdirSync(resolve(root, hooksDir.out), { recursive: true });
    writeFileSync(hookPath, HOOK);
    chmodSync(hookPath, 0o755);
    say('DONE', 'Installed the secret-scan pre-commit hook');
  }

  // 2. Labels
  const remote = sh('git', ['remote', 'get-url', 'origin'], root);
  const slug = remote.ok ? repoSlug(remote.out) : null;
  const existing = slug ? sh(gh, ['api', `repos/${slug}/labels?per_page=100`, '--jq', '.[].name'], root) : { ok: false };
  if (!existing.ok) {
    say('SKIP', 'Labels: could not reach the repository through gh');
    ownerActions.push('Sign in with `gh auth login`, then run node tools/bootstrap.mjs again to create the labels.');
  } else {
    const have = new Set(existing.out.split('\n'));
    for (const l of LABELS) {
      if (have.has(l.name)) say('DONE', `Label "${l.name}": already exists`);
      else if (dryRun) say('PLAN', `Would create the label "${l.name}"`);
      else {
        const r = sh(gh, ['api', `repos/${slug}/labels`, '-f', `name=${l.name}`, '-f', `color=${l.color}`, '-f', `description=${l.description}`], root);
        say(r.ok ? 'DONE' : 'SKIP', r.ok ? `Created the label "${l.name}"` : `Could not create the label "${l.name}"`);
      }
    }
  }

  // 3. Check-in issue (off until the owner says yes)
  const setup = readSetup(root);
  const next = { ...setup, surface: setup.surface || surface };
  const setCheckinVariable = () => {
    const cmd = `gh variable set HQ_CHECKIN --body on --repo ${slug || '<owner>/<repo>'}`;
    const v = slug ? sh(gh, ['variable', 'set', 'HQ_CHECKIN', '--body', 'on', '--repo', slug], root) : { ok: false };
    if (v.ok) say('DONE', 'Set the repository variable HQ_CHECKIN to on');
    else ownerActions.push(`Turn on the check-in workflow: ${cmd}`);
  };
  if (setup.checkin === 'on') {
    say('DONE', 'Check-in issue: already on (the time is set by the cron line in .github/workflows/check-in.yml)');
    const current = slug ? sh(gh, ['api', `repos/${slug}/actions/variables/HQ_CHECKIN`, '--jq', '.value'], root) : { ok: false };
    if (!(current.ok && current.out === 'on')) {
      if (dryRun) say('PLAN', 'Would offer to set the repository variable HQ_CHECKIN to on');
      else if (await decide('The check-in is on in .hq/setup.yml, but the repository variable HQ_CHECKIN is not. Set it to on?')) setCheckinVariable();
      else ownerActions.push(`Turn on the check-in workflow: gh variable set HQ_CHECKIN --body on --repo ${slug || '<owner>/<repo>'}`);
    }
  }
  else if (await decide('Turn on the weekday check-in issue? It opens one GitHub issue each weekday with open questions and the next step. No model and no key; while on, one short GitHub Actions run each weekday at 08:07 UTC (on a private repository it counts as at least one minute); nothing while off.')) {
    next.checkin = 'on';
    say(dryRun ? 'PLAN' : 'DONE', `${dryRun ? 'Would turn' : 'Turned'} on the check-in issue at 08:07 UTC on weekdays (edit the cron line in .github/workflows/check-in.yml to change it)`);
    // The workflow job runs only while this repository variable is "on".
    if (!dryRun) setCheckinVariable();
  } else {
    next.checkin = 'off';
    say('SKIP', 'Check-in issue: left off');
    ownerActions.push('When you want a daily call-back, run node tools/bootstrap.mjs and say yes to the check-in issue.');
  }

  // 4. CODEOWNERS (ask first; fills in the owner's GitHub username)
  const coPath = join(root, '.github', 'CODEOWNERS');
  const coText = existsSync(coPath) ? readFileSync(coPath, 'utf8') : null;
  if (coText === null) {
    say('SKIP', 'CODEOWNERS: .github/CODEOWNERS is missing');
    ownerActions.push('Restore .github/CODEOWNERS from the template, then run node tools/bootstrap.mjs again.');
  }
  else if (!coText.includes('@OWNER')) say('DONE', 'CODEOWNERS: already filled in');
  else {
    const me = sh(gh, ['api', 'user', '--jq', '.login'], root);
    if (!me.ok || !/^[A-Za-z0-9-]+$/.test(me.out)) {
      say('SKIP', 'CODEOWNERS: could not read your GitHub username through gh');
      ownerActions.push('In .github/CODEOWNERS, replace OWNER with your GitHub username and uncomment the path lines.');
    } else if (dryRun) say('PLAN', `Would fill in CODEOWNERS with @${me.out}`);
    else if (await decide(`Make @${me.out} the code owner of the protected files (AGENTS.md, CLAUDE.md, SECURITY.md, rules/, modules/, prompts/, .hq/, tools/, package.json, .claude/, .github/)?`)) {
      const filled = coText.split(/\r?\n/).map((l) => (/^# \/\S+\s+@OWNER$/.test(l) ? l.slice(2).replace('@OWNER', `@${me.out}`) : l)).join('\n');
      writeFileSync(coPath, filled);
      say('DONE', `Filled in CODEOWNERS with @${me.out} (commit it by pull request)`);
    } else {
      say('SKIP', 'CODEOWNERS: left unfilled');
      ownerActions.push('Fill in CODEOWNERS later: run node tools/bootstrap.mjs and say yes, or replace OWNER with your GitHub username in .github/CODEOWNERS and uncomment the path lines.');
    }
  }

  // 5. Branch protection (ask first)
  if (slug && existing.ok) {
    const branch = sh(gh, ['api', `repos/${slug}`, '--jq', '.default_branch'], root);
    const name = branch.ok ? branch.out : 'main';
    const current = sh(gh, ['api', `repos/${slug}/branches/${name}/protection`], root);
    const adminsCovered = current.ok && /"enforce_admins":\{[^}]*"enabled":true/.test(current.out.replace(/\s/g, ''));
    if (current.ok && adminsCovered) say('DONE', `Branch protection on ${name}: already on, admins included`);
    else if (dryRun) say('PLAN', current.ok ? `Would offer to make protection on ${name} apply to admins too, keeping its other settings` : `Would offer to protect ${name}: require a pull request, no force pushes or deletions`);
    else if (await decide(current.ok ? `Update protection on ${name} so it applies to admins too?` : `Protect ${name}? Changes then need a pull request, for admins too, with no force pushes or deletions.`)) {
      if (current.ok) {
        // Protection already exists: turn on admin enforcement only, keeping every other setting.
        const r = sh(gh, ['api', '-X', 'POST', `repos/${slug}/branches/${name}/protection/enforce_admins`], root);
        if (r.ok) say('DONE', `Branch protection on ${name} now applies to admins too; other settings unchanged`);
        else {
          say('SKIP', `Could not update protection on ${name}: GitHub refused the request`);
          ownerActions.push(`In GitHub: Settings → Branches → edit the rule for ${name} and tick "Do not allow bypassing the above settings".`);
        }
      } else {
        const body = JSON.stringify({
          required_status_checks: null,
          enforce_admins: true,
          required_pull_request_reviews: { require_code_owner_reviews: false, required_approving_review_count: 0, dismiss_stale_reviews: true },
          restrictions: null,
          allow_force_pushes: false,
          allow_deletions: false,
        });
        let r;
        try {
          execFileSync(gh, ['api', '-X', 'PUT', `repos/${slug}/branches/${name}/protection`, '--input', '-'], { cwd: root, input: body, stdio: ['pipe', 'pipe', 'pipe'] });
          r = { ok: true };
        } catch (err) {
          r = { ok: false, err: String(err.stderr || err.message) };
        }
        if (r.ok) say('DONE', `Protected ${name}`);
        else {
          say('SKIP', `Could not protect ${name}: ${/Upgrade|403/.test(r.err) ? 'not available on this GitHub plan for private repositories' : 'GitHub refused the request'}`);
          ownerActions.push(`In GitHub: Settings → Branches → add a rule for ${name} that requires a pull request and blocks force pushes and deletions. If your plan does not offer it, merge guard is 2 of 3; see SECURITY.md.`);
        }
      }
    } else {
      say('SKIP', 'Branch protection: left off');
      ownerActions.push(`Protect ${name} later: run node tools/bootstrap.mjs and say yes.`);
    }
  }

  // 6. Record the choices
  const changed = JSON.stringify(next) !== JSON.stringify(setup);
  if (!changed) say('DONE', '.hq/setup.yml: already up to date');
  else if (dryRun) say('PLAN', `Would write .hq/setup.yml: ${Object.entries(next).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  else {
    writeSetup(root, next);
    say('DONE', 'Wrote .hq/setup.yml (merge it by pull request; the check-in workflow reads the committed file)');
  }

  return { log, ownerActions };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) || '').split('=')[1] || fallback;
  const answer = args.includes('--yes') ? 'yes' : args.includes('--no') ? 'no' : 'ask';
  if (answer === 'yes' && !process.stdin.isTTY && !args.includes('--owner-confirmed')) {
    console.error('bootstrap: --yes without a terminal also needs --owner-confirmed, used only after the owner said yes in this session.');
    process.exit(2);
  }
  const interactive = process.stdin.isTTY && answer === 'ask';
  const rl = interactive ? createInterface({ input: process.stdin, output: process.stdout }) : null;
  const ask = rl ? async (q) => /^y(es)?$/i.test((await rl.question(`${q} [y/N] `)).trim()) : null;
  try {
    const { log, ownerActions } = await bootstrap(resolve(process.env.HQ_ROOT || process.cwd()), {
      dryRun: args.includes('--dry-run'),
      answer,
      ask,
      surface: opt('surface', 'claude-code'),
    });
    for (const l of log) console.log(`${l.status.padEnd(5)} ${l.message}`);
    if (ownerActions.length) {
      console.log('\nOwner actions:');
      ownerActions.forEach((a, i) => console.log(`${i + 1}. ${a}`));
    }
    console.log('\nNext: node tools/doctor.mjs');
    process.exitCode = log.some((l) => l.status === 'FAIL') ? 1 : 0;
  } catch (err) {
    console.error(`bootstrap: could not run: ${err.message}`);
    process.exitCode = 2;
  } finally {
    rl?.close();
  }
}
