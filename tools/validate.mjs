#!/usr/bin/env node
// Checks every HQ file's front-matter against .hq/schemas and scans tracked
// files for obvious secrets. Read-only.
//
//   node tools/validate.mjs            all checks
//   node tools/validate.mjs --secrets  secret scan only (used by the pre-commit hook)
//   node tools/validate.mjs --json     machine-readable output
//   node tools/validate.mjs --root examples/acme-widgets
//                                      check another HQ folder with this repository's schemas
//
// Exit code: 0 when clean, 1 when anything is found, 2 when the script cannot run.

import { resolve } from 'node:path';
import { validateFrontmatter, scanSecrets } from './lib/checks.mjs';

const args = new Set(process.argv.slice(2));
const rootArg = process.argv.indexOf('--root');
if (rootArg > 0 && (!process.argv[rootArg + 1] || process.argv[rootArg + 1].startsWith('--'))) {
  console.error('usage: node tools/validate.mjs [--secrets] [--json] [--root <folder>]');
  process.exit(2);
}
const schemaRoot = resolve(process.env.HQ_ROOT || process.cwd());
const root = rootArg > 0 ? resolve(process.argv[rootArg + 1]) : schemaRoot;

try {
  const frontmatter = args.has('--secrets') ? [] : validateFrontmatter(root, schemaRoot);
  const secrets = scanSecrets(root);
  if (secrets === null) {
    console.error('validate: not inside a git repository, so tracked files cannot be listed.');
    process.exit(2);
  }
  const findings = [
    ...frontmatter.map((f) => ({ check: 'front-matter', ...f })),
    ...secrets.map((f) => ({ check: 'secret', ...f })),
  ];
  if (args.has('--json')) {
    console.log(JSON.stringify({ ok: findings.length === 0, findings }, null, 2));
  } else if (findings.length === 0) {
    console.log('validate: no problems found.');
  } else {
    for (const f of findings) console.log(`${f.file}:${f.line}  ${f.check}: ${f.message}`);
    if (secrets.length) {
      console.log('\nA possible secret is tracked. Remove it, and treat it as leaked: rotate it at the provider.');
      console.log('If a line is a deliberate, harmless example, add the marker hq-allow-secret to that line.');
    }
    console.log(`\nvalidate: ${findings.length} problem(s).`);
  }
  process.exit(findings.length === 0 ? 0 : 1);
} catch (err) {
  console.error(`validate: could not run: ${err.message}`);
  process.exit(2);
}
