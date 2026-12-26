# Labs: "Inside Red Oak"

The exhibition on `/labs` is drawn from public records in `src/data/showcase/`. Change a record and
the map, text version, engine details, technology index and timeline all follow.

| File | What it holds |
| --- | --- |
| `engines.json` | Each system: purpose, duties, what works, what's next, status, place on the map |
| `relations.json` | Every connection, and one sentence saying what it is |
| `infrastructure.json` | Machines and services, by role only |
| `workforce.json` | Each AI, its job, and how it's connected today |
| `workflows.json` | The four step-by-step examples |
| `technologies.json` | Each tool, why it's here, what it solves |
| `milestones.json` | The timeline |
| `snapshots.json` | Extra facts for a published Stack Snapshot, matched by article |

## Rules

- **Nothing syncs here by itself.** A person edits or approves every record in a pull request. The
  site never reads from or calls a private system.
- **Roles, never addresses.** No IP addresses, host names, usernames, file paths, model sizes,
  ports or client details. A test scans for the common ones; read your change anyway.
- **Status is evidence.** `working` means in regular use. `building` means some of it works.
  `planned` means agreed and not started. When unsure, use the lower one.
- **Screenshots** in `src/assets/labs/` are the real apps on made-up data. Check every pixel of a
  new one for paths, names and addresses.

## Common changes

- **Something shipped:** change its `status`, move the line from `next` to `today`, add a milestone.
- **A new article about an engine:** add the article's file name (without `.md`) to that engine's `articles`.
- **A new Stack Snapshot:** publish it as usual and it appears here. To show its number, what changed
  and what works, add an entry to `snapshots.json`.
- **A new system:** add it to `engines.json` with an `at` position, then its relations. A test fails if a
  line would run under another box; nudge `bend` on that relation.
- **The full-screen system map** (`/labs/system-map`): replace `src/assets/labs/red-oak-system-map.html`. It keeps
  its own statuses, so change them there and in the ecosystem graphic when `engines.json` changes.
- **The sharing image:** build, serve the site, then run `node scripts/labs/share-image.mjs <address>`.

The build stops with a plain message if a record is missing a field or points at something that
doesn't exist. That check (`src/lib/showcase/schema.ts`) is also what a proposed update from
Publisher would have to pass before anyone reviews it.
