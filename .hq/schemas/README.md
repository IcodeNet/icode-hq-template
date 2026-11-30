# Front-matter schemas

Each file in `projects/`, `plans/`, `queue/`, `decisions/`, `workstreams/`, `progress/` and `handoffs/` starts with a YAML front-matter block. The schema for that folder lists the required fields and the allowed values. `tools/validate.mjs` checks every file against it; files named `_template.md` or `0000-template.md` are skipped.

Field types:

| Type | Means |
|---|---|
| `string` | Any text on one line |
| `integer` | A whole number |
| `slug` | Lower-case letters, digits and hyphens, such as `website` or `q-014` |
| `date` | An ISO date, such as `2026-01-20` |
| `enum` | One of the listed `values` |
| `list` | A YAML list, either `[a, b]` or one `- item` per line |

Every block carries `schema: 1`, so tools can tell files written for a later template version.
