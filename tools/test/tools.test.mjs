import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, cpSync, existsSync, readFileSync, chmodSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter } from '../lib/frontmatter.mjs';
import { validateFile, validateFrontmatter, scanText, scanSecrets, loadSchemas } from '../lib/checks.mjs';
import { diagnose, repoSlug, permissionFileStatus, settingsProblems, parseSetup, REQUIRED_DENY, REQUIRED_ASK } from '../doctor.mjs';
import { bootstrap, HOOK, readSetup } from '../bootstrap.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('the shipped permission file satisfies doctor and never blocks a normal branch push', () => {
  assert.deepEqual(permissionFileStatus(ROOT).missing, []);
  const rules = JSON.parse(readFileSync(join(ROOT, '.claude', 'settings.json'), 'utf8')).permissions.deny;
  assert.ok(!rules.some((r) => /:\*\)$/.test(r)), 'no rule ends in :*, which Claude Code reads as a trailing wildcard');
  assert.ok(!rules.includes('Bash(git push *)'));
});

// A gh stand-in that always fails, so tests never touch the network.
function fakeGh(dir) {
  const p = join(dir, 'gh-fail');
  writeFileSync(p, '#!/bin/sh\necho "not signed in" >&2\nexit 1\n');
  chmodSync(p, 0o755);
  return p;
}

function makeRepo({ remote = true, version = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'hq-test-'));
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  cpSync(join(ROOT, '.hq', 'schemas'), join(dir, '.hq', 'schemas'), { recursive: true });
  if (version) writeFileSync(join(dir, '.hq', 'version'), '0.1.0\n');
  if (remote) execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/acme-widgets/hq.git'], { cwd: dir });
  return dir;
}

const track = (dir) => execFileSync('git', ['add', '-A'], { cwd: dir });

test('front-matter: scalars, inline and block lists, comments, empty values', () => {
  const { data, errors } = parseFrontmatter(
    '---\nschema: 1\nid: website # the id\nrepos: [org/site, org/api]\nurl: https://x.test/#a\nevidence:\n  - pr https://x.test/1\n  - ci https://x.test/2\nanswer:\n---\nbody'
  );
  assert.deepEqual(errors, []);
  assert.equal(data.schema, 1);
  assert.equal(data.id, 'website');
  assert.deepEqual(data.repos, ['org/site', 'org/api']);
  assert.equal(data.url, 'https://x.test/#a');
  assert.deepEqual(data.evidence, ['pr https://x.test/1', 'ci https://x.test/2']);
  assert.equal(data.answer, null);
});

test('front-matter: reports unreadable lines and duplicate keys', () => {
  const { errors } = parseFrontmatter('---\nid: a\nid: b\nthis is not yaml\n---\n');
  assert.equal(errors.length, 2);
});

test('every shipped template validates against its schema', () => {
  const schemas = Object.fromEntries(loadSchemas(ROOT).map((s) => [s.folder, s]));
  const templates = {
    projects: '_template.md', plans: '_template.md', queue: '_template.md', decisions: '0000-template.md',
    workstreams: '_template.md', progress: '_template.md', handoffs: '_template.md',
  };
  for (const [folder, file] of Object.entries(templates)) {
    const errs = validateFile(readFileSync(join(ROOT, folder, file), 'utf8'), schemas[folder]);
    assert.deepEqual(errs, [], `${folder}/${file}`);
  }
});

test('validate: catches missing fields, bad enums, bad dates and unknown fields', () => {
  const dir = makeRepo();
  mkdirSync(join(dir, 'queue'));
  writeFileSync(join(dir, 'queue', '2026-01-20-host.md'), '---\nschema: 1\nid: q-001\nkind: maybe\ntitle: Host\nstatus: open\nraised: 20-01-2026\ncolour: red\n---\n');
  const msgs = validateFrontmatter(dir).map((f) => f.message).join('\n');
  assert.match(msgs, /missing required field "recommended"/);
  assert.match(msgs, /field "kind" should be one of/);
  assert.match(msgs, /field "raised" should be an ISO date/);
  assert.match(msgs, /unknown field "colour"/);
});

test('validate: progress entries need evidence', () => {
  const dir = makeRepo();
  mkdirSync(join(dir, 'progress'));
  writeFileSync(join(dir, 'progress', '2026-01-20-x.md'), '---\nschema: 1\ndate: 2026-01-20\nproject: website\nsummary: Done\nlevel: merged\nevidence: []\n---\n');
  assert.match(validateFrontmatter(dir).map((f) => f.message).join(), /evidence needs at least one/);
});

test('secret scan: finds keys by line and never returns the value', () => {
  const fake = 'ghp_' + 'a'.repeat(36);
  const hits = scanText(`ok\ntoken ${fake}\n-----BEGIN RSA ${'PRIVATE'} KEY-----\nexample ${fake} hq-allow-secret`);
  assert.deepEqual(hits.map((h) => h.line), [2, 3]);
  assert.ok(!JSON.stringify(hits).includes(fake));
});

test('secret scan: tracked files only, null outside git', () => {
  const dir = makeRepo();
  writeFileSync(join(dir, 'notes.md'), 'key AKIA' + 'A'.repeat(16) + '\n');
  assert.equal(scanSecrets(dir).length, 0, 'untracked files are not scanned');
  track(dir);
  assert.equal(scanSecrets(dir)[0].file, 'notes.md');
  assert.equal(scanSecrets(mkdtempSync(join(tmpdir(), 'hq-nogit-'))), null);
});

test('doctor: repo slug parsing', () => {
  assert.equal(repoSlug('https://github.com/acme-widgets/hq.git'), 'acme-widgets/hq');
  assert.equal(repoSlug('git@github.com:acme-widgets/hq.git'), 'acme-widgets/hq');
  assert.equal(repoSlug('https://example.com/x'), null);
});

test('doctor: without gh, network checks are UNKNOWN, never PASS', () => {
  const dir = makeRepo();
  const r = Object.fromEntries(diagnose(dir, { gh: fakeGh(dir) }).map((x) => [x.id, x.status]));
  assert.equal(r.gh, 'WARN');
  assert.equal(r.private, 'UNKNOWN');
  assert.equal(r.protection, 'UNKNOWN');
  assert.equal(r.actions, 'UNKNOWN');
  assert.equal(r.template, 'PASS');
  assert.equal(r.callback, 'WARN');
  assert.equal(r.tailored, 'INFO');
});

test('doctor: fails on old Node, missing version file, no remote, and secrets', () => {
  const dir = makeRepo({ remote: false, version: false });
  writeFileSync(join(dir, 'leak.txt'), '-----BEGIN OPENSSH ' + 'PRIVATE KEY-----\n');
  track(dir);
  const r = Object.fromEntries(diagnose(dir, { gh: fakeGh(dir), nodeVersion: '18.19.0' }).map((x) => [x.id, x]));
  assert.equal(r.node.status, 'FAIL');
  assert.equal(r.template.status, 'FAIL');
  assert.equal(r.git.status, 'FAIL');
  assert.equal(r.secrets.status, 'FAIL');
  assert.ok(!r.secrets.message.includes('BEGIN'));
});

test('doctor: PAUSE warns; permission file is checked for the deny list', () => {
  const dir = makeRepo();
  writeFileSync(join(dir, 'PAUSE'), '');
  assert.equal(diagnose(dir, { gh: fakeGh(dir) }).find((x) => x.id === 'pause').status, 'WARN');
  assert.equal(permissionFileStatus(dir).present, false);
  mkdirSync(join(dir, '.claude'));
  writeFileSync(join(dir, '.claude', 'settings.json'), JSON.stringify({ permissions: { deny: REQUIRED_DENY.map((c) => `Bash(${c} *)`), ask: REQUIRED_ASK.map((c) => `Bash(${c} *)`) } }));
  assert.deepEqual(permissionFileStatus(dir).missing, []);
  const guard = diagnose(dir, { gh: fakeGh(dir) }).find((x) => x.id === 'merge-guard');
  assert.match(guard.message, /2 of 3/);
});

test('doctor: CLI exits 1 on FAIL and prints JSON', () => {
  const dir = makeRepo({ version: false });
  let code = 0;
  let out = '';
  try {
    out = execFileSync('node', [join(ROOT, 'tools', 'doctor.mjs'), '--json'], { cwd: dir, env: { ...process.env, HQ_GH_BIN: fakeGh(dir) }, encoding: 'utf8' });
  } catch (err) {
    code = err.status;
    out = err.stdout;
  }
  assert.equal(code, 1);
  assert.ok(JSON.parse(out).results.length > 10);
});

test('bootstrap: dry run changes nothing', async () => {
  const dir = makeRepo();
  const { log } = await bootstrap(dir, { dryRun: true, answer: 'yes', gh: fakeGh(dir) });
  assert.ok(log.some((l) => l.status === 'PLAN'));
  assert.equal(existsSync(join(dir, '.git', 'hooks', 'pre-commit')), false);
  assert.equal(existsSync(join(dir, '.hq', 'setup.yml')), false);
});

test('bootstrap: installs the hook, records choices, and is idempotent', async () => {
  const dir = makeRepo();
  const first = await bootstrap(dir, { answer: 'yes', gh: fakeGh(dir) });
  assert.equal(readFileSync(join(dir, '.git', 'hooks', 'pre-commit'), 'utf8'), HOOK);
  assert.deepEqual(readSetup(dir), { surface: 'claude-code', checkin: 'on' });
  assert.ok(first.ownerActions.some((a) => a.includes('gh auth login')));
  const variable = first.ownerActions.filter((a) => a.includes('HQ_CHECKIN'));
  assert.deepEqual(variable, ['Turn on the check-in workflow: gh variable set HQ_CHECKIN --body on --repo acme-widgets/hq']);
  assert.ok(!first.log.some((l) => l.message.includes('HQ_CHECKIN')), 'a failed variable step is only an owner action');
  const second = await bootstrap(dir, { answer: 'yes', gh: fakeGh(dir) });
  assert.ok(second.log.every((l) => l.status !== 'PLAN'));
  assert.ok(second.log.some((l) => /already installed/.test(l.message)));
  assert.ok(second.log.some((l) => /already up to date/.test(l.message)));
});

test('bootstrap: keeps a template line in .hq/setup.yml when it rewrites the file', async () => {
  const dir = makeRepo();
  writeFileSync(join(dir, '.hq', 'setup.yml'), 'template: example-org/hq-template-fork\n');
  await bootstrap(dir, { answer: 'yes', gh: fakeGh(dir) });
  assert.match(readFileSync(join(dir, '.hq', 'setup.yml'), 'utf8'), /^template: example-org\/hq-template-fork$/m);
  assert.equal(readSetup(dir).template, 'example-org/hq-template-fork');
});

test('bootstrap: rewriting .hq/setup.yml keeps comment lines and trailing comments', async () => {
  const dir = makeRepo();
  const before = '# Owner settings\nkeepalive_minutes: 15  # quarter hour\n\n# Check-in\ncheckin: off # for now\nmax_agents: "3" # raised\n';
  writeFileSync(join(dir, '.hq', 'setup.yml'), before);
  await bootstrap(dir, { answer: 'yes', gh: fakeGh(dir) });
  const after = readFileSync(join(dir, '.hq', 'setup.yml'), 'utf8');
  assert.equal(after, '# Owner settings\nkeepalive_minutes: 15  # quarter hour\n\n# Check-in\ncheckin: on # for now\nmax_agents: "3" # raised\nsurface: claude-code\n');
  assert.deepEqual(readSetup(dir), { keepalive_minutes: '15', checkin: 'on', max_agents: '3', surface: 'claude-code' });
  assert.equal(diagnose(dir, { gh: fakeGh(dir) }).find((x) => x.id === 'settings').status, 'PASS');
  await bootstrap(dir, { answer: 'yes', gh: fakeGh(dir) });
  assert.equal(readFileSync(join(dir, '.hq', 'setup.yml'), 'utf8'), after, 'a second run changes nothing');
});

test('bootstrap: without a terminal or --yes, the check-in stays off', async () => {
  const dir = makeRepo();
  const { ownerActions } = await bootstrap(dir, { gh: fakeGh(dir) });
  assert.equal(readSetup(dir).checkin, 'off');
  assert.ok(!ownerActions.some((a) => a.includes('HQ_CHECKIN')));
});

test('doctor: check-in on needs the HQ_CHECKIN variable; WARN when it is not on, UNKNOWN when unreadable', () => {
  const dir = makeRepo();
  mkdirSync(join(dir, '.github', 'workflows'), { recursive: true });
  writeFileSync(join(dir, '.github', 'workflows', 'check-in.yml'), 'name: check-in\n');
  writeFileSync(join(dir, '.hq', 'setup.yml'), 'checkin: on\ncheckin_time: "08:30"\n');
  const gh = (value) => {
    const p = join(dir, `gh-var-${value}`);
    writeFileSync(p, `#!/bin/sh\ncase "$2" in\n  repos/acme-widgets/hq) echo private ;;\n  repos/acme-widgets/hq/actions/variables/HQ_CHECKIN) echo ${value} ;;\n  *) exit 1 ;;\nesac\n`);
    chmodSync(p, 0o755);
    return p;
  };
  const callback = (bin) => diagnose(dir, { gh: bin }).find((x) => x.id === 'callback');
  const off = callback(gh('off'));
  assert.equal(off.status, 'WARN');
  assert.match(off.fix, /gh variable set HQ_CHECKIN --body on --repo acme-widgets\/hq/);
  assert.equal(callback(gh('on')).status, 'PASS');
  assert.equal(callback(fakeGh(dir)).status, 'UNKNOWN');
});

test('bootstrap: leaves an existing, different pre-commit hook alone', async () => {
  const dir = makeRepo();
  mkdirSync(join(dir, '.git', 'hooks'), { recursive: true });
  writeFileSync(join(dir, '.git', 'hooks', 'pre-commit'), '#!/bin/sh\necho mine\n');
  const { log } = await bootstrap(dir, { answer: 'no', gh: fakeGh(dir) });
  assert.equal(readFileSync(join(dir, '.git', 'hooks', 'pre-commit'), 'utf8'), '#!/bin/sh\necho mine\n');
  assert.ok(log.some((l) => /different pre-commit hook/.test(l.message)));
});

test('check-in: posts on manual runs, and on the schedule only when on', async () => {
  const { shouldPost } = await import('../checkin.mjs');
  const at = new Date('2026-01-20T08:07:00Z');
  assert.equal(shouldPost({}, 'workflow_dispatch', at), true);
  assert.equal(shouldPost({}, 'schedule', at), false);
  assert.equal(shouldPost({ checkin: 'on' }, 'schedule', at), true);
  assert.equal(shouldPost({ checkin: 'off' }, 'schedule', at), false);
});

test('check-in: lists open queue items oldest first, live workstreams and the latest next step', async () => {
  const { buildCheckin } = await import('../checkin.mjs');
  const dir = makeRepo();
  mkdirSync(join(dir, 'queue'));
  mkdirSync(join(dir, 'handoffs'));
  writeFileSync(join(dir, 'queue', 'a.md'), '---\nschema: 1\nid: q-1\nkind: decision\ntitle: New one\nstatus: open\nrecommended: Yes\nraised: 2026-01-19\n---\n');
  writeFileSync(join(dir, 'queue', 'b.md'), '---\nschema: 1\nid: q-2\nkind: owner-action\ntitle: Old one @someone\nstatus: open\nrecommended: Do it\nraised: 2026-01-10\n---\n');
  writeFileSync(join(dir, 'queue', 'c.md'), '---\nschema: 1\nid: q-3\nkind: decision\ntitle: Done one\nstatus: answered\nrecommended: x\nraised: 2026-01-01\n---\n');
  writeFileSync(join(dir, 'handoffs', '2026-01-19.md'), '---\nschema: 1\ndate: 2026-01-19\nsession: s\nnext_step: First\n---\n');
  writeFileSync(join(dir, 'handoffs', '2026-01-20.md'), '---\nschema: 1\ndate: 2026-01-20\nsession: s\nnext_step: Merge the site PR\n---\n');
  const body = buildCheckin(dir, new Date('2026-01-20T08:00:00Z'));
  assert.match(body, /Waiting for you \(2\)/);
  assert.ok(body.indexOf('Old one') < body.indexOf('New one'), 'oldest first');
  assert.ok(!body.includes('Done one'));
  assert.ok(!body.includes('@someone'), 'mentions are defused');
  assert.match(body, /Merge the site PR/);
});

test('bootstrap: fills in CODEOWNERS only after a yes, and only once', async () => {
  const dir = makeRepo();
  mkdirSync(join(dir, '.github'));
  cpSync(join(ROOT, '.github', 'CODEOWNERS'), join(dir, '.github', 'CODEOWNERS'));
  const gh = join(dir, 'gh-user');
  writeFileSync(gh, '#!/bin/sh\nif [ "$2" = "user" ]; then echo acme-owner; exit 0; fi\nexit 1\n');
  chmodSync(gh, 0o755);
  await bootstrap(dir, { answer: 'no', gh });
  assert.match(readFileSync(join(dir, '.github', 'CODEOWNERS'), 'utf8'), /@OWNER/);
  await bootstrap(dir, { answer: 'yes', gh });
  const filled = readFileSync(join(dir, '.github', 'CODEOWNERS'), 'utf8');
  assert.match(filled, /^\/rules\/\s+@acme-owner$/m);
  assert.ok(!filled.includes('@OWNER'));
  const again = await bootstrap(dir, { answer: 'yes', gh });
  assert.ok(again.log.some((l) => /CODEOWNERS: already filled in/.test(l.message)));
});

test('review regressions: parser and validator', () => {
  const secret = 'sk-ant-' + 'x'.repeat(30);
  const bad = parseFrontmatter(`---\napi_key=${secret}\n---\n`);
  assert.ok(!JSON.stringify(bad.errors).includes(secret), 'malformed line text is never echoed');
  assert.equal(parseFrontmatter('\uFEFF---\nid: a\n---\n').found, true, 'BOM is ignored');
  assert.deepEqual(parseFrontmatter('---\nconstructor: a\ntoString: b\n---\n').errors, []);
  const schema = loadSchemas(ROOT).find((x) => x.folder === 'handoffs');
  const errs = validateFile('---\nschema: 1\ndate: 2026-02-30\nsession: s\nnext_step: n\n---\n', schema);
  assert.equal(errs.length, 1);
  assert.equal(errs[0].line, 3, 'field errors carry the field line');
});

test('review regressions: secret patterns', () => {
  assert.equal(scanText('DB_PASSWORD="hunter2hunter2"').length, 1); // hq-allow-secret
  assert.equal(scanText('client_secret: abcdefgh12345678').length, 1); // hq-allow-secret
  assert.equal(scanText('password=correcthorsebattery').length, 1); // hq-allow-secret
  assert.equal(scanText('token: "${{ secrets.API_TOKEN }}"').length, 0);
  assert.equal(scanText('password: "<your-password>"').length, 0);
  assert.equal(scanText('api_key = os.environ["API_KEY"]').length, 0);
  assert.equal(scanText('password: process.env.DB_PASSWORD').length, 0);
  assert.equal(scanText('const token = getToken();').length, 0);
});

test('review regressions: CLIs run from a path with a space', () => {
  const parent = mkdtempSync(join(tmpdir(), 'hq space-'));
  const dir = join(parent, 'my hq');
  mkdirSync(dir);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  let out = '';
  try {
    out = execFileSync('node', [join(dir, 'tools', 'doctor.mjs'), '--json'], { cwd: dir, env: { ...process.env, HQ_GH_BIN: fakeGh(parent) }, encoding: 'utf8' });
  } catch (err) {
    out = err.stdout;
  }
  assert.ok(JSON.parse(out).results.length > 10, 'doctor ran and printed its results');
});

test('review regressions: bootstrap --yes without a terminal needs --owner-confirmed', () => {
  const dir = makeRepo();
  let code = 0;
  try {
    execFileSync('node', [join(ROOT, 'tools', 'bootstrap.mjs'), '--yes'], { cwd: dir, env: { ...process.env, HQ_GH_BIN: fakeGh(dir) }, stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (err) {
    code = err.status;
  }
  assert.equal(code, 2);
  assert.equal(existsSync(join(dir, '.hq', 'setup.yml')), false);
});

test('status: generates STATUS.md, REPOS.md and status.json from the files, deterministically', async () => {
  const { generate, parseRepos } = await import('../status.mjs');
  const ex = join(ROOT, 'examples', 'acme-widgets');
  const a = generate(ex);
  const b = generate(ex);
  assert.deepEqual(a, b);
  assert.match(a['STATUS.md'], /Waiting for the owner \(3\)/);
  assert.ok(a['STATUS.md'].indexOf('Choose where the new shop is hosted') < a['STATUS.md'].indexOf('Finish the company profile'), 'longest waiting first');
  assert.ok(!a['STATUS.md'].includes('Agree the tone'), 'answered items are not waiting');
  assert.match(a['STATUS.md'], /product-pages/);
  assert.ok(!a['STATUS.md'].includes('| [site-scaffold]'), 'merged workstreams are not in flight');
  assert.equal(JSON.parse(a['data/status.json']).as_of, '2026-01-21');
  assert.deepEqual(parseRepos('- name: a/b\n  purpose: x # note\n- name: c/d\n').map((r) => r.name), ['a/b', 'c/d']);
  assert.match(a['REPOS.md'], /acme-widgets\/shop-site/);
});

test('status: an empty HQ says so, and cells cannot break the table', async () => {
  const { generate, renderStatus } = await import('../status.mjs');
  const dir = makeRepo();
  assert.match(generate(dir)['STATUS.md'], /No projects yet/);
  const out = renderStatus({ as_of: null, paused: true, projects: [], waiting: [{ title: 'a | b', kind: 'decision', waiting_days: 1, recommended: 'x', file: 'queue/x.md' }], workstreams: [], recent_progress: [], last_handoff: null });
  assert.match(out, /a \\\| b/);
  assert.match(out, /PAUSE is set/);
});

test('the shipped example and generated files are up to date', () => {
  for (const args of [[], ['--root', join(ROOT, 'examples', 'acme-widgets')]]) {
    execFileSync('node', [join(ROOT, 'tools', 'status.mjs'), '--check', ...args], { cwd: ROOT, encoding: 'utf8' });
    execFileSync('node', [join(ROOT, 'tools', 'validate.mjs'), ...args], { cwd: ROOT, encoding: 'utf8' });
  }
});

test('status: repos.yml in either style, quoted hashes kept, unreadable lines reported', async () => {
  const { parseRepos, renderStatus } = await import('../status.mjs');
  assert.deepEqual(parseRepos('repos:\n  - name: a/b\n    purpose: "Site #1"\n').map((r) => [r.name, r.purpose]), [['a/b', 'Site #1']]);
  assert.deepEqual(parseRepos('name a/b\n').unread, [1]);
  const out = renderStatus({ as_of: null, paused: false, projects: [], waiting: [{ title: 'A] (x) [b', kind: 'decision', waiting_days: 0, recommended: 'x', file: 'queue/a b.md' }], workstreams: [], recent_progress: [], last_handoff: null });
  assert.match(out, /\[A\\\] \(x\) \\\[b\]\(queue\/a%20b\.md\)/);
});

test('bootstrap: a skipped CODEOWNERS step leaves an owner action', async () => {
  const dir = makeRepo();
  mkdirSync(join(dir, '.github'));
  cpSync(join(ROOT, '.github', 'CODEOWNERS'), join(dir, '.github', 'CODEOWNERS'));
  const gh = join(dir, 'gh-user');
  writeFileSync(gh, '#!/bin/sh\nif [ "$2" = "user" ]; then echo acme-owner; exit 0; fi\nexit 1\n');
  chmodSync(gh, 0o755);
  const { ownerActions } = await bootstrap(dir, { answer: 'no', gh });
  assert.ok(ownerActions.some((a) => /CODEOWNERS/.test(a)));
});

test('kernel paths exist and never include company files', () => {
  const lines = readFileSync(join(ROOT, '.hq', 'kernel-paths'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  for (const p of lines) assert.ok(existsSync(join(ROOT, p)), `${p} exists`);
  for (const company of ['COMPANY.md', 'rules/company.md', 'rules/autonomy.md', 'repos.yml', 'ROADMAP.md', 'projects/', 'plans/', 'queue/', 'decisions/', 'workstreams/', 'progress/', 'handoffs/', 'internal/', '.hq/version', '.hq/setup.yml', '.github/CODEOWNERS', 'README.md', 'rules/scheduling.md', '.gitignore', '.hq/modules.yml']) {
    assert.ok(!lines.includes(company), `${company} is a company file`);
  }
});

test('the approved README hero image is unchanged and still shown', async (t) => {
  // Only in the template itself: in a company's copy the README is the company's.
  const origin = (() => { try { return execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return ''; } })();
  const slug = process.env.GITHUB_REPOSITORY || repoSlug(origin) || '';
  if (!/\/icode-hq-template$/.test(slug)) return t.skip('not the template repository');
  const { createHash } = await import('node:crypto');
  const svg = readFileSync(join(ROOT, 'docs', 'images', 'hq-hero.svg'));
  assert.equal(createHash('sha256').update(svg).digest('hex'), '7e49debcfd75c560c63cdde972d2ab27e24df4c6e4ad373dbb2270d70263338b',
    'docs/images/hq-hero.svg is the owner-approved image; change it only with the owner\'s yes and update this hash');
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.indexOf('docs/images/hq-hero.svg') > -1 && readme.indexOf('docs/images/hq-hero.svg') < 400, 'the hero image sits at the top of the README');
});
// The modules the template ships. A company's own modules are its own business,
// so these kernel tests never fail CI because of them.
const SHIPPED_MODULES = ['software-delivery', 'funding-watch', 'sales-marketing', 'compliance'];

test('modules: every shipped module has README and rules, and modules.yml lists it as on or off', () => {
  const states = Object.fromEntries(readFileSync(join(ROOT, '.hq', 'modules.yml'), 'utf8').split('\n').filter((l) => /^[a-z][\w-]*:/.test(l)).map((l) => l.split(':').map((x) => x.trim())));
  for (const name of SHIPPED_MODULES) {
    if (!existsSync(join(ROOT, 'modules', name))) continue; // a company may delete a module it does not use
    assert.ok(existsSync(join(ROOT, 'modules', name, 'README.md')), `${name} README`);
    assert.ok(existsSync(join(ROOT, 'modules', name, 'rules.md')), `${name} rules`);
    if (name in states) assert.ok(['on', 'off'].includes(states[name]), `${name} is on or off`);
  }
});

test('modules: every shipped module README has What it adds, What it needs and Main risk', () => {
  for (const name of SHIPPED_MODULES) {
    if (!existsSync(join(ROOT, 'modules', name, 'README.md'))) continue;
    const readme = readFileSync(join(ROOT, 'modules', name, 'README.md'), 'utf8');
    for (const heading of ['What it adds', 'What it needs', 'Main risk']) {
      assert.match(readme, new RegExp(`^## ${heading}$`, 'm'), `${name} README has "${heading}"`);
    }
  }
});

test('CLIs: --root followed by another flag is a usage error', () => {
  for (const tool of ['status.mjs', 'validate.mjs']) {
    let code = 0;
    try {
      execFileSync('node', [join(ROOT, 'tools', tool), '--root', '--check'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      code = err.status;
    }
    assert.equal(code, 2, tool);
  }
});

test('doctor: a COMPANY.md not in git is not yet "Company files exist"', () => {
  const dir = makeRepo();
  writeFileSync(join(dir, 'COMPANY.md'), '# Co\n');
  const r = diagnose(dir, { gh: fakeGh(dir) }).find((x) => x.id === 'tailored');
  assert.equal(r.status, 'INFO');
  track(dir);
  assert.equal(diagnose(dir, { gh: fakeGh(dir) }).find((x) => x.id === 'tailored').status, 'PASS');
});

test('status page: self-contained, escapes everything, no scripts, unsafe links neutralised', async () => {
  const { renderPage } = await import('../status-page.mjs');
  const { collect } = await import('../status.mjs');
  const html = renderPage(collect(join(ROOT, 'examples', 'acme-widgets')));
  assert.match(html, /Choose where the new shop is hosted/);
  assert.match(html, /href="\.\.\/queue\/2026-01-20-hosting\.md"/, 'file links resolve from data/');
  assert.ok(!/<script/i.test(html), 'no scripts');
  assert.ok(!/https?:\/\/(?!github\.com\/acme-widgets)/.test(html.replace(/<meta[^>]*>/g, '')), 'no external resources');
  const evil = renderPage({ as_of: null, paused: true, projects: [], waiting: [{ title: '<img src=x onerror=alert(1)>', kind: 'decision', waiting_days: 0, recommended: 'x', file: 'javascript:alert(1)' }], workstreams: [], recent_progress: [], last_handoff: null });
  assert.ok(!evil.includes('<img src=x'), 'titles are escaped');
  assert.ok(!evil.includes('javascript:'), 'unsafe links become #');
  assert.match(evil, /PAUSE is set/);
});

test('status page: the output file is ignored by git', () => {
  assert.match(readFileSync(join(ROOT, '.gitignore'), 'utf8'), /^\*\*\/data\/status\.html$/m);
});

test('doctor: a module that is on without rules is a FAIL', () => {
  const dir = makeRepo();
  writeFileSync(join(dir, '.hq', 'modules.yml'), 'funding-watch: on\nsales-marketing: off\n');
  assert.equal(diagnose(dir, { gh: fakeGh(dir) }).find((x) => x.id === 'modules').status, 'FAIL');
  mkdirSync(join(dir, 'modules', 'funding-watch'), { recursive: true });
  writeFileSync(join(dir, 'modules', 'funding-watch', 'rules.md'), '# r\n');
  assert.equal(diagnose(dir, { gh: fakeGh(dir) }).find((x) => x.id === 'modules').status, 'PASS');
});

test('permission file: push to the default branch is denied, branch pushes are not', () => {
  const { deny } = JSON.parse(readFileSync(join(ROOT, '.claude', 'settings.json'), 'utf8')).permissions;
  for (const r of ['Bash(git push * main)', 'Bash(git push * HEAD:main)', 'Bash(git push * main *)']) assert.ok(deny.includes(r), r);
  assert.ok(!deny.some((r) => /^Bash\(git push \* main\*\)$/.test(r)), 'no rule that would also catch main-feature branches');
  assert.ok(!deny.some((r) => /:\*\)$/.test(r)), 'no trailing :* legacy wildcard');
});

// A gh stand-in for one repository whose protection exists, with enforce_admins on or off.
function fakeGhProtection(dir, adminsOn) {
  const p = join(dir, `gh-prot-${adminsOn}`);
  const log = join(dir, 'gh-calls.log');
  writeFileSync(p, `#!/bin/sh
echo "$@" >> "${log}"
case "$*" in
  "api repos/acme-widgets/hq --jq .default_branch") echo main ;;
  "api repos/acme-widgets/hq --jq .visibility") echo private ;;
  "api repos/acme-widgets/hq/labels?per_page=100 --jq .[].name") printf 'check-in\\ndecision\\nowner-action\\ncontinuous\\nwatchdog\\n' ;;
  "api repos/acme-widgets/hq/branches/main/protection") echo '{"enforce_admins":{"url":"x","enabled":${adminsOn}},"allow_force_pushes":{"enabled":false}}' ;;
  "api -X POST repos/acme-widgets/hq/branches/main/protection/enforce_admins") echo '{"enabled":true}' ;;
  "auth status") exit 0 ;;
  *) exit 1 ;;
esac
`);
  chmodSync(p, 0o755);
  return { gh: p, log };
}

test('doctor: protection that admins can bypass is a WARN; with admins covered it is a PASS', () => {
  const dir = makeRepo();
  const off = fakeGhProtection(dir, false);
  assert.equal(diagnose(dir, { gh: off.gh }).find((x) => x.id === 'protection').status, 'WARN');
  const on = fakeGhProtection(dir, true);
  assert.equal(diagnose(dir, { gh: on.gh }).find((x) => x.id === 'protection').status, 'PASS');
});

test('bootstrap: existing protection is updated with the enforce_admins call only, never replaced', async () => {
  const dir = makeRepo();
  const { gh, log } = fakeGhProtection(dir, false);
  const { log: out } = await bootstrap(dir, { answer: 'yes', gh });
  const calls = readFileSync(log, 'utf8');
  assert.match(calls, /api -X POST repos\/acme-widgets\/hq\/branches\/main\/protection\/enforce_admins/);
  assert.ok(!/-X PUT .*\/protection/.test(calls), 'no full PUT over existing protection');
  assert.ok(out.some((l) => /now applies to admins too; other settings unchanged/.test(l.message)));
});

test('bootstrap: a check-in that is already on still gets HQ_CHECKIN, or an owner action', async () => {
  const dir = makeRepo();
  mkdirSync(join(dir, '.hq'), { recursive: true });
  writeFileSync(join(dir, '.hq', 'setup.yml'), 'surface: claude-code\ncheckin: on\n');
  const { ownerActions } = await bootstrap(dir, { answer: 'no', gh: fakeGh(dir) });
  assert.ok(ownerActions.some((a) => /gh variable set HQ_CHECKIN --body on/.test(a)));
});

test('settings: defaults and good values pass, unusable values are named', () => {
  assert.deepEqual(settingsProblems({}), []);
  assert.deepEqual(settingsProblems({ check_minutes: '90', backup_minutes: '30', keepalive_minutes: '15' }), []);
  assert.deepEqual(settingsProblems({ keepalive_minutes: 'off' }), []);
  assert.match(settingsProblems({ check_minutes: '30' })[0], /check_minutes/);
  assert.match(settingsProblems({ backup_minutes: '55' })[0], /backup_minutes .* 10 to 50/);
  assert.match(settingsProblems({ keepalive_minutes: '5' })[0], /keepalive_minutes/);
  assert.match(settingsProblems({ keepalive_minutes: 'often' })[0], /keepalive_minutes/);
  assert.deepEqual(settingsProblems({ notify: 'both', watchdog_days: '30' }), []);
  assert.match(settingsProblems({ notify: 'email' })[0], /notify/);
  assert.deepEqual(settingsProblems({ max_agents: '3' }), []);
  assert.match(settingsProblems({ max_agents: '0' })[0], /max_agents/);
  assert.match(settingsProblems({ watchdog_days: '0' })[0], /watchdog_days/);
});

test('doctor: warns about an unusable setting', () => {
  const dir = makeRepo();
  writeFileSync(join(dir, '.hq', 'setup.yml'), 'keepalive_minutes: 2\n');
  const r = diagnose(dir, { gh: fakeGh(dir) }).find((x) => x.id === 'settings');
  assert.equal(r.status, 'WARN');
  assert.match(r.message, /keepalive_minutes/);
});

test('settings: a trailing comment is not part of the value', () => {
  assert.deepEqual(parseSetup('keepalive_minutes: 15  # quarter hour\nmax_agents: "3" # raised\nnotify: issue\n# a whole-line comment\ntemplate: "a # b"\n'), {
    keepalive_minutes: '15', max_agents: '3', notify: 'issue', template: 'a # b',
  });
  const dir = makeRepo();
  writeFileSync(join(dir, '.hq', 'setup.yml'), 'keepalive_minutes: 15  # quarter hour\n');
  const r = diagnose(dir, { gh: fakeGh(dir) }).find((x) => x.id === 'settings');
  assert.equal(r.status, 'PASS');
});
