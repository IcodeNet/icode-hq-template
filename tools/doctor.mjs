#!/usr/bin/env node
// HQ doctor: checks that this repository is set up safely. Read-only. It never
// writes, never calls a model, and makes no network call except through `gh`
// to this repository. A check that cannot run reports UNKNOWN, never PASS.
//
//   node tools/doctor.mjs          one line per check
//   node tools/doctor.mjs --json   machine-readable output
//
// Exit code: 0 with no FAIL, 1 with any FAIL, 2 if the script itself cannot run.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateFrontmatter, scanSecrets } from './lib/checks.mjs';

const MIN_NODE = 20;
export const REQUIRED_DENY = ['gh pr merge', 'gh api *merge', 'git push --force', 'git push * --force', 'git push -f', 'git push * main', 'git tag', 'git push --tags', 'gh secret'];
export const REQUIRED_ASK = ['tools/bootstrap.mjs *--yes', 'gh api -X PUT'];

function run(cmd, args, cwd) {
  try {
    return { ok: true, out: execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() };
  } catch (err) {
    return { ok: false, out: String(err.stdout || ''), err: String(err.stderr || err.message || '') };
  }
}

// Parses the simple "key: value" lines of .hq/setup.yml. A trailing " # comment" is
// dropped, unless the "#" is inside a quoted value.
export function parseSetup(text) {
  const out = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^([\w-]+):\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2];
    const q = v.match(/^(["'])(.*?)\1(\s+#.*)?$/);
    if (q) v = q[2];
    else v = v.replace(/(^|\s+)#.*$/, '').replace(/^["']|["']$/g, '');
    out[m[1]] = v;
  }
  return out;
}

function readSetup(root) {
  const p = join(root, '.hq', 'setup.yml');
  if (!existsSync(p)) return {};
  return parseSetup(readFileSync(p, 'utf8'));
}

// Settings in .hq/setup.yml that prompts read (docs/settings.md). Returns one message
// per value that cannot be used; the prompts then fall back to the default.
export function settingsProblems(setup) {
  const problems = [];
  const whole = (v) => /^\d+$/.test(String(v)) ? Number(v) : null;
  const check = setup.check_minutes === undefined ? 60 : whole(setup.check_minutes);
  if (setup.check_minutes !== undefined && (check === null || check < 60)) problems.push('check_minutes must be a whole number of at least 60');
  const backup = whole(setup.backup_minutes);
  const limit = (check === null || check < 60 ? 60 : check) - 10;
  if (setup.backup_minutes !== undefined && (backup === null || backup < 10 || backup > limit)) problems.push(`backup_minutes must be a whole number from 10 to ${limit}`);
  if (setup.keepalive_minutes !== undefined && setup.keepalive_minutes !== 'off') {
    const k = whole(setup.keepalive_minutes);
    if (k === null || k < 10) problems.push('keepalive_minutes must be off or a whole number of at least 10');
  }
  if (setup.max_agents !== undefined) {
    const m = whole(setup.max_agents);
    if (m === null || m < 1 || m > 10) problems.push('max_agents must be a whole number from 1 to 10');
  }
  if (setup.notify !== undefined && !['issue', 'product', 'both'].includes(setup.notify)) problems.push('notify must be issue, product or both');
  if (setup.watchdog_days !== undefined) {
    const d = whole(setup.watchdog_days);
    if (d === null || d < 1 || d > 90) problems.push('watchdog_days must be a whole number from 1 to 90');
  }
  return problems;
}

export function repoSlug(remoteUrl) {
  const m = String(remoteUrl).match(/github\.com[/:]([^/]+)\/([^/.\s]+?)(\.git)?\/?$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

export function permissionFileStatus(root) {
  const p = join(root, '.claude', 'settings.json');
  if (!existsSync(p)) return { present: false, missing: [...REQUIRED_DENY, ...REQUIRED_ASK] };
  try {
    const perms = JSON.parse(readFileSync(p, 'utf8')).permissions || {};
    const deny = (perms.deny || []).join('\n');
    const guarded = [...(perms.deny || []), ...(perms.ask || [])].join('\n');
    return { present: true, missing: [...REQUIRED_DENY.filter((c) => !deny.includes(c)), ...REQUIRED_ASK.filter((c) => !guarded.includes(c))] };
  } catch {
    return { present: true, missing: [...REQUIRED_DENY, ...REQUIRED_ASK], unreadable: true };
  }
}

export function diagnose(root, { gh = process.env.HQ_GH_BIN || 'gh', nodeVersion = process.versions.node } = {}) {
  const results = [];
  const add = (id, status, message, fix = '') => results.push({ id, status, message, fix });

  // Node
  const major = Number(String(nodeVersion).split('.')[0]);
  if (major >= MIN_NODE) add('node', 'PASS', `Node ${nodeVersion}`);
  else add('node', 'FAIL', `Node ${nodeVersion} is too old`, `Install Node ${MIN_NODE} or later.`);

  // Git and remote
  const inGit = run('git', ['rev-parse', '--is-inside-work-tree'], root);
  const remote = run('git', ['remote', 'get-url', 'origin'], root);
  if (!inGit.ok) add('git', 'FAIL', 'Not inside a git repository', 'Run doctor from the root of your HQ clone.');
  else if (!remote.ok) add('git', 'FAIL', 'The repository has no "origin" remote', 'Clone your HQ repository from GitHub, or add the remote.');
  else add('git', 'PASS', 'Git repository with an origin remote');
  const slug = remote.ok ? repoSlug(remote.out) : null;

  // Template version
  const versionFile = join(root, '.hq', 'version');
  if (existsSync(versionFile)) add('template', 'PASS', `Made from HQ template ${readFileSync(versionFile, 'utf8').trim()}`);
  else add('template', 'FAIL', 'No .hq/version: this repository was not made from the HQ template', 'Create your own repository from the template, then clone that.');

  // PAUSE
  if (existsSync(join(root, 'PAUSE'))) add('pause', 'WARN', 'PAUSE exists: all agent work is paused', 'Remove PAUSE when you want agents to work again.');
  else add('pause', 'PASS', 'Not paused');

  // gh
  const ghAuth = run(gh, ['auth', 'status'], root);
  const ghWorks = slug ? run(gh, ['api', `repos/${slug}`, '--jq', '.visibility'], root) : { ok: false };
  const ghUsable = ghAuth.ok || ghWorks.ok;
  if (ghUsable) add('gh', 'PASS', 'gh can reach GitHub');
  else add('gh', 'WARN', 'gh is not installed or not signed in: the agent cannot open pull requests', 'Run: gh auth login');

  // Visibility
  const internalDir = join(root, 'internal');
  const internalHasContent = existsSync(internalDir) && readdirSync(internalDir).some((f) => f !== 'README.md' && f !== '.gitkeep');
  if (!ghWorks.ok) add('private', 'UNKNOWN', 'Could not read the repository visibility', 'Sign in with gh, then run doctor again.');
  else if (ghWorks.out === 'private' || ghWorks.out === 'internal') add('private', 'PASS', `Repository is ${ghWorks.out}`);
  else if (internalHasContent) add('private', 'FAIL', 'Repository is public and internal/ has content', 'Make the repository private in Settings → General → Danger Zone, now.');
  else add('private', 'WARN', 'Repository is public', 'HQ holds company plans. Make it private unless you mean to share it.');

  // Front-matter
  const fm = validateFrontmatter(root);
  if (fm.length === 0) add('frontmatter', 'PASS', 'Front-matter is valid');
  else add('frontmatter', 'FAIL', `${fm.length} front-matter problem(s), first: ${fm[0].file}: ${fm[0].message}`, 'Run node tools/validate.mjs for the full list.');

  // Secrets
  const secrets = scanSecrets(root);
  if (secrets === null) add('secrets', 'UNKNOWN', 'Could not list tracked files');
  else if (secrets.length === 0) add('secrets', 'PASS', 'No obvious secrets in tracked files');
  else add('secrets', 'FAIL', `Possible secret at ${secrets[0].file}:${secrets[0].line} (${secrets.length} in all)`, 'Remove it and rotate it at the provider; deleting it from git does not undo the leak.');

  // Agent permission file
  const perm = permissionFileStatus(root);
  if (!perm.present) add('permissions', 'WARN', 'No .claude/settings.json: Claude Code is not blocked from merging', 'Restore .claude/settings.json from the template.');
  else if (perm.missing.length) add('permissions', 'WARN', `.claude/settings.json no longer denies: ${perm.missing.join(', ')}`, 'Restore the deny list from the template.');
  else add('permissions', 'PASS', 'Claude Code permission file denies merge, force-push and tags (it covers the usual command forms; it is not a security boundary)');

  // Modules that are on must have their rules
  const modulesFile = join(root, '.hq', 'modules.yml');
  if (existsSync(modulesFile)) {
    const on = readFileSync(modulesFile, 'utf8').split('\n').map((l) => l.match(/^([a-z][\w-]*):\s*on\s*(#.*)?$/)).filter(Boolean).map((m) => m[1]);
    const missing = on.filter((name) => !existsSync(join(root, 'modules', name, 'rules.md')));
    if (missing.length) add('modules', 'FAIL', `Module(s) on without rules: ${missing.join(', ')}`, 'Restore modules/<name>/rules.md, or set the module to off in .hq/modules.yml.');
    else add('modules', 'PASS', on.length ? `Modules on: ${on.join(', ')}` : 'No modules on');
  }

  // CODEOWNERS
  const co = join(root, '.github', 'CODEOWNERS');
  const owners = existsSync(co) ? readFileSync(co, 'utf8').split('\n').filter((l) => /^\/\S+\s+@\S+/.test(l) && !l.includes('@OWNER')) : [];
  if (owners.length) add('codeowners', 'PASS', `CODEOWNERS names an owner for ${owners.length} protected path(s)`);
  else add('codeowners', 'WARN', 'CODEOWNERS has no owner yet', 'Run node tools/bootstrap.mjs and say yes to filling in CODEOWNERS.');

  // Branch protection
  let protection = 'unknown';
  if (slug && ghUsable) {
    const branch = run(gh, ['api', `repos/${slug}`, '--jq', '.default_branch'], root);
    const p = run(gh, ['api', `repos/${slug}/branches/${branch.ok ? branch.out : 'main'}/protection`], root);
    const text = p.err + p.out;
    if (p.ok) protection = /"enforce_admins":\{[^}]*"enabled":true/.test(p.out.replace(/\s/g, '')) ? 'on' : 'admins-bypass';
    else if (/Branch not protected/i.test(text)) protection = 'off';
    else if (/Upgrade to GitHub Pro|make this repository public/i.test(text)) protection = 'unavailable';
  }
  if (protection === 'on') add('protection', 'PASS', 'Branch protection is on for the default branch (an admin can still change or remove it in Settings)');
  else if (protection === 'admins-bypass') add('protection', 'WARN', 'Branch protection is on, but admins (including an agent on your login) can bypass it', 'Run node tools/bootstrap.mjs and say yes to updating branch protection.');
  else if (protection === 'off') add('protection', 'WARN', 'The default branch is not protected', 'Run node tools/bootstrap.mjs and say yes to branch protection.');
  else if (protection === 'unavailable') add('protection', 'WARN', 'Branch protection is not available on this plan for private repositories', 'Accept "merge guard 2 of 3", or move to a plan that offers it.');
  else add('protection', 'UNKNOWN', 'Could not read branch protection', 'Sign in with gh as a repository admin, then run doctor again.');

  // Actions
  if (slug && ghUsable) {
    const a = run(gh, ['api', `repos/${slug}/actions/permissions`, '--jq', '.enabled'], root);
    if (a.ok && a.out === 'true') add('actions', 'PASS', 'GitHub Actions is enabled');
    else if (a.ok) add('actions', 'WARN', 'GitHub Actions is disabled: checks and check-ins will not run', 'Enable Actions in Settings → Actions → General.');
    else add('actions', 'UNKNOWN', 'Could not read the Actions setting', 'Check Settings → Actions → General by hand; Actions must be allowed.');
  } else add('actions', 'UNKNOWN', 'Could not read the Actions setting', 'Check Settings → Actions → General by hand; Actions must be allowed.');

  // Call-back
  const setup = readSetup(root);
  const checkinWorkflow = existsSync(join(root, '.github', 'workflows', 'check-in.yml'));
  if (setup.checkin === 'on' && !checkinWorkflow) add('callback', 'WARN', 'Check-in is on in .hq/setup.yml but .github/workflows/check-in.yml is missing', 'Restore the workflow from the template.');
  else if (setup.checkin === 'on') {
    // The workflow job runs only while the repository variable HQ_CHECKIN is "on".
    const fix = `Run: gh variable set HQ_CHECKIN --body on --repo ${slug || '<owner>/<repo>'}`;
    const v = slug && ghUsable ? run(gh, ['api', `repos/${slug}/actions/variables/HQ_CHECKIN`, '--jq', '.value'], root) : { ok: false, out: '', err: '' };
    const notSet = !v.ok && ghWorks.ok && /404|Not Found/i.test(v.err + v.out);
    if (v.ok && v.out === 'on') add('callback', 'PASS', 'Check-in issue is on (once each weekday)');
    else if (v.ok || notSet) add('callback', 'WARN', 'Check-in is on in .hq/setup.yml, but the repository variable HQ_CHECKIN is not "on", so the workflow skips every scheduled run', fix);
    else add('callback', 'UNKNOWN', 'Check-in is on in .hq/setup.yml, but the repository variable HQ_CHECKIN could not be read', `Sign in with gh as a repository admin and run doctor again, or check Settings → Secrets and variables → Actions → Variables. ${fix}`);
  }
  else if (setup.schedule) add('callback', 'PASS', `Scheduled check recorded: ${setup.schedule}`);
  else add('callback', 'WARN', 'Manual mode: nothing calls you back', 'Paste prompts/start-of-day.md each morning, or run bootstrap and turn on the check-in issue.');

  // Settings
  const settings = settingsProblems(setup);
  if (settings.length) add('settings', 'WARN', `.hq/setup.yml: ${settings.join('; ')}`, 'Fix the value (docs/settings.md), or remove the line to use the default; until then the prompts use the default.');
  else add('settings', 'PASS', 'Settings in .hq/setup.yml are usable');

  // Tailoring
  const tracked = run('git', ['ls-files', '--error-unmatch', 'COMPANY.md'], root);
  if (existsSync(join(root, 'COMPANY.md')) && tracked.ok) add('tailored', 'PASS', 'Company files exist');
  else if (existsSync(join(root, 'COMPANY.md'))) add('tailored', 'INFO', 'COMPANY.md exists but is not in git yet', 'Merge the setup pull request, then git pull.');
  else add('tailored', 'INFO', 'Not tailored yet', 'Paste the starter prompt from START-HERE.md.');

  // Merge guard
  const active = ['written rule'];
  if (perm.present && perm.missing.length === 0) active.push('permission file (Claude Code only)');
  if (protection === 'on') active.push('branch protection');
  add('merge-guard', 'INFO', `Merge guard: ${active.length} of 3 active (${active.join(', ')})`);

  return results;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const root = resolve(process.env.HQ_ROOT || process.cwd());
    const results = diagnose(root);
    if (process.argv.includes('--json')) console.log(JSON.stringify({ results }, null, 2));
    else {
      for (const r of results) console.log(`${r.status.padEnd(7)} ${r.message}${r.fix ? `\n        fix: ${r.fix}` : ''}`);
    }
    process.exit(results.some((r) => r.status === 'FAIL') ? 1 : 0);
  } catch (err) {
    console.error(`doctor: could not run: ${err.message}`);
    process.exit(2);
  }
}
