---
description: Add an Unreleased CHANGELOG.md entry for the current change
allowed-tools: Read, Edit, Bash(git diff:*), Bash(git log:*), Bash(git status:*), Bash(bun run changelog:*)
---

Add a bullet for the current change under `## Unreleased` in `CHANGELOG.md`.

Change to describe: $ARGUMENTS (if empty, read `git diff HEAD` and the last
few `git log --oneline` entries for what this task changed).

Rules:
- Only user-visible changes (features, fixes, performance people can feel,
  security, API changes). Internal refactors, docs and tests don't get an entry.
- Put it under the right heading in `## Unreleased`: `### Features`,
  `### Changes`, `### Bug Fixes`, `### Performance`, `### Security`,
  `### Removed`. `bun run changelog <Added|Changed|Fixed|Performance|Security|Removed> "..."`
  does this for you. Don't touch released version sections.
- Match the style: `- **Short bold summary** — one or two plain sentences on
  what the user notices now.` Plain words; name API endpoints or parameters
  when the change is to the API.
- If an existing Unreleased bullet already covers the area, extend it instead
  of adding a near duplicate.
- Security entries describe the fix, not how to exploit the old behaviour.
- Never mention importing posts from Danbooru or other sites (the importer,
  import jobs, imported files), or admin and staff-only tools.
- Then tell the user which release this needs (patch for fixes, minor for new
  features or redesigns, major for breaking changes) per AGENTS.md; cut it with
  `bun run release <bump>` when the change ships.

Show the final bullet(s) you added.
