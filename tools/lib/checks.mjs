// Shared checks for validate.mjs and doctor.mjs: front-matter against the
// schemas in .hq/schemas, and a scan of tracked files for obvious secrets.
// Findings name the file and line, never the secret value.

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseFrontmatter } from './frontmatter.mjs';

const SKIP = new Set(['_template.md', '0000-template.md', 'README.md']);

export function loadSchemas(root) {
  const dir = join(root, '.hq', 'schemas');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ name: f.replace(/\.json$/, ''), ...JSON.parse(readFileSync(join(dir, f), 'utf8')) }));
}

function typeError(value, spec) {
  if (value === null || value === undefined) return null;
  switch (spec.type) {
    case 'string':
      return typeof value === 'string' || typeof value === 'number' ? null : 'should be text on one line';
    case 'integer':
      if (!Number.isInteger(value)) return 'should be a whole number';
      return spec.values && !spec.values.includes(value) ? `should be one of: ${spec.values.join(', ')}` : null;
    case 'slug':
      return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(value)) ? null : 'should use lower-case letters, digits and hyphens';
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/.test(String(value)) && !Number.isNaN(Date.parse(String(value))) &&
        new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === String(value)
        ? null
        : 'should be an ISO date such as 2026-01-20';
    case 'enum':
      return spec.values.includes(value) ? null : `should be one of: ${spec.values.join(', ')}`;
    case 'list':
      return Array.isArray(value) ? null : 'should be a list, such as [a, b]';
    default:
      return `unknown type "${spec.type}" in the schema`;
  }
}

export function validateFile(text, schema) {
  const { found, data, lines = {}, errors } = parseFrontmatter(text);
  const at = (key) => lines[key] || 1;
  const out = errors.map((e) => ({ line: e.line, message: e.message }));
  if (!found) {
    if (!out.length) out.push({ line: 1, message: 'no front-matter block (the file should start with ---)' });
    return out;
  }
  for (const key of schema.required) {
    const v = data[key];
    if (v === undefined || v === null) {
      out.push({ line: 1, message: `missing required field "${key}"` });
    }
  }
  if (Array.isArray(data.evidence) && schema.required.includes('evidence') && data.evidence.length === 0) {
    out.push({ line: at('evidence'), message: 'evidence needs at least one link, commit or run' });
  }
  for (const [key, value] of Object.entries(data)) {
    const spec = schema.fields[key];
    if (!spec) { out.push({ line: at(key), message: `unknown field "${key}"` }); continue; }
    const err = typeError(value, spec);
    if (err) out.push({ line: at(key), message: `field "${key}" ${err}` });
  }
  return out;
}

export function validateFrontmatter(root, schemaRoot = root) {
  const findings = [];
  for (const schema of loadSchemas(schemaRoot)) {
    const dir = join(root, schema.folder);
    if (!existsSync(dir) || !statSync(dir).isDirectory()) continue;
    for (const f of readdirSync(dir).sort()) {
      if (!f.endsWith('.md') || SKIP.has(f)) continue;
      const path = join(dir, f);
      for (const e of validateFile(readFileSync(path, 'utf8'), schema)) {
        findings.push({ file: relative(root, path), line: e.line, message: e.message });
      }
    }
  }
  return findings;
}

const SECRET_PATTERNS = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['AWS access key', /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b/],
  ['Anthropic API key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ['OpenAI-style API key', /\bsk-(proj-)?[A-Za-z0-9]{32,}\b/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Azure storage key', /AccountKey=[A-Za-z0-9+/=]{40,}/],
  ['password or key assignment', /(?:^|[_\W])(password|passwd|pwd|secret|api_?key|access_?key|token)\s*[:=]\s*(["'][^"'\s$<{]{8,}["']|[A-Za-z0-9+/_-]{8,}(?=\s|$))/i],
];

export function listTrackedFiles(root) {
  try {
    return execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\0')
      .filter(Boolean);
  } catch {
    return null;
  }
}

export function scanText(text) {
  const hits = [];
  text.split('\n').forEach((line, i) => {
    for (const [kind, re] of SECRET_PATTERNS) {
      if (re.test(line) && !/hq-allow-secret/.test(line)) hits.push({ line: i + 1, kind });
    }
  });
  return hits;
}

export function scanSecrets(root, files = listTrackedFiles(root)) {
  if (files === null) return null;
  const findings = [];
  for (const f of files) {
    let text;
    try {
      const buf = readFileSync(join(root, f));
      if (buf.length > 1_000_000 || buf.includes(0)) continue;
      text = buf.toString('utf8');
    } catch {
      continue;
    }
    for (const hit of scanText(text)) findings.push({ file: f, line: hit.line, message: `looks like a ${hit.kind}` });
  }
  return findings;
}
