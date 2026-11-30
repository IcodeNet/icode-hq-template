// A small reader for the front-matter subset HQ uses: `key: value` lines,
// inline lists `[a, b]`, block lists (`- item` lines), integers, and empty
// values. It has no dependencies on purpose. Anything outside the subset is
// reported as an error rather than guessed at. Inline lists split on commas, so
// a list item cannot itself contain a comma. Error messages never repeat a
// line's text, so a secret on a malformed line is not printed.

export function splitFrontmatter(text) {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n');
  if (lines[0] !== '---') return { found: false, block: [], body: text };
  const end = lines.indexOf('---', 1);
  if (end === -1) return { found: false, block: [], body: text, error: 'front-matter has no closing ---' };
  return { found: true, block: lines.slice(1, end), startLine: 2, body: lines.slice(end + 1).join('\n') };
}

export function stripComment(value) {
  // A comment starts at " #" outside quotes. URLs such as https://x/#a keep their #.
  let quote = null;
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (quote) { if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '#' && (i === 0 || value[i - 1] === ' ' || value[i - 1] === '\t')) return value.slice(0, i).trimEnd();
  }
  return value;
}

function scalar(raw) {
  const v = raw.trim();
  if (v === '' || v === '~' || v === 'null') return null;
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1);
  if (/^-?\d+$/.test(v)) return Number(v);
  return v;
}

export function parseFrontmatter(text) {
  const split = splitFrontmatter(text);
  if (!split.found) return { found: false, data: {}, errors: split.error ? [{ line: 1, message: split.error }] : [] };
  const data = Object.create(null);
  const lines = Object.create(null);
  const errors = [];
  let listKey = null;
  split.block.forEach((rawLine, i) => {
    const line = rawLine.replace(/\t/g, '  ');
    const lineNo = split.startLine + i;
    if (line.trim() === '' || line.trim().startsWith('#')) return;
    const item = line.match(/^\s+-\s*(.*)$/) || line.match(/^-\s+(.*)$/);
    if (item) {
      if (!listKey) { errors.push({ line: lineNo, message: 'list item without a key above it' }); return; }
      if (!Array.isArray(data[listKey])) data[listKey] = [];
      data[listKey].push(scalar(stripComment(item[1])));
      return;
    }
    const kv = line.match(/^([A-Za-z_][\w-]*):(.*)$/);
    if (!kv) { errors.push({ line: lineNo, message: 'this line is not in the form key: value' }); listKey = null; return; }
    const [, key, rest] = kv;
    const value = stripComment(rest).trim();
    lines[key] = lineNo;
    if (Object.hasOwn(data, key)) errors.push({ line: lineNo, message: `duplicate key "${key}"` });
    if (value.startsWith('[')) {
      if (!value.endsWith(']')) { errors.push({ line: lineNo, message: `unclosed list for "${key}"` }); return; }
      const inner = value.slice(1, -1).trim();
      data[key] = inner === '' ? [] : inner.split(',').map(scalar);
      listKey = null;
    } else if (value === '') {
      data[key] = null;
      listKey = key;
    } else {
      data[key] = scalar(value);
      listKey = null;
    }
  });
  return { found: true, data, lines, errors };
}
