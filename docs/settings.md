# Settings

HQ keeps its settings in `.hq/setup.yml`, one `key: value` per line. `tools/bootstrap.mjs` writes the setup choices and keeps every other line, comments included, and you can edit the file by hand. `.hq/` is a protected path, so a change to it is a pull request the owner merges. Prompts read the file from the remote default branch, never from a working copy.

A trailing ` # comment` after a value is not part of the value. A missing key means its default. `node tools/doctor.mjs` warns about a value it cannot use, and the prompts fall back to the default for it.

| Key | Default | What it does |
|---|---|---|
| `surface` | `claude-code` | The agent product you set HQ up with. Written by bootstrap. |
| `checkin` | `off` | The weekday check-in issue (`rules/scheduling.md`). Written by bootstrap. |
| `schedule` | none | A note of a scheduled task you set up, such as `HQ start of day, weekdays 08:40`. Doctor reports it. |
| `template` | `IcodeNet/icode-hq-template` | The template repository the release check follows, as `owner/name`. |
| `max_agents` | `2` | The most agents working at once (`rules/core.md` section 7). A whole number from 1 to 10. Only the owner raises it; `rules/company.md` may set a lower cap. |
| `check_minutes` | `60` | Minutes between continuous checks. At least 60. |
| `backup_minutes` | `30` | Minutes after the next continuous check that its backup runs. From 10 to `check_minutes` minus 10. |
| `keepalive_minutes` | `off` | Minutes between keep-alives (`prompts/keep-alive.md`), or `off`. At least 10; 15 is a good value. It runs only while continuous mode is on and work is open. |
| `notify` | `issue` | How the watchdog tells the owner: `issue` (a comment on the open `watchdog` issue, which GitHub notifies), `product` (the agent product's own notification, such as a push notification) or `both`. |
| `watchdog_days` | `14` | How many days back the watchdog looks for unmerged branches. From 1 to 90. |

Every scheduled run spends usage, including runs that find nothing to do. Set a usage or spending cap in your agent product before you shorten an interval or turn on the keep-alive.

Example:

```yaml
checkin: on
check_minutes: 60
backup_minutes: 30
keepalive_minutes: 15
notify: issue
watchdog_days: 14
```
