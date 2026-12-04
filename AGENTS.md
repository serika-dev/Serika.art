# Serika.art — notes for agents

Serika.art (branded **Serika Booru**) is an anime art image board: Next.js 16
(App Router) + Postgres (`lib/db.ts`) + Redis, images on Backblaze B2 behind
`cdn.serika.art`, deployed by Coolify from `main` with nixpacks
(`bun run build` / `bun run start`). The import, sample and autotag workers run
inside the Next server (`instrumentation.ts`). There is a native Android app in
`android/`.

## Safety

- **`.env.local` points at production.** The dev server and every script use
  the live Postgres, Redis and B2. Don't submit forms that create real posts,
  don't run write endpoints against real data, and don't run destructive SQL.
  Schema changes are additive and idempotent (see `runEnsureSchema` in
  `lib/db.ts`).
- Throwaway scripts go in `scripts/` (so imports resolve) and run with
  `bun --env-file=.env.local scripts/<name>.ts`; delete them afterwards.
- The owner may have uncommitted work in the tree: never stash, reset or commit
  it. Commit only your own files.
- Don't push, tag or send email unless the owner asks.

## Changelog (required for user-visible changes)

`CHANGELOG.md` at the repository root is the changelog, newest first, with an
`## Unreleased` section at the top. **Every user-visible change adds a bullet
under `## Unreleased`** in the same commit:

```bash
bun run changelog <Added|Changed|Fixed|Performance|Security|Removed> "**Short title** — what users notice now."
```

Kinds map to headings: Added → Features, Changed → Changes, Fixed → Bug Fixes,
Performance, Security, Removed. Editing `CHANGELOG.md` by hand is fine too;
keep the same headings and style:

```md
- **Short bold summary** — one or two plain sentences on what the user notices now.
```

- Plain words, what people see; no internal file or function names unless the
  change is for developers (API changes count as user-visible: name the
  endpoint or parameter).
- If an Unreleased bullet already covers the area, extend it instead of adding
  a near duplicate.
- Security entries describe the fix, not how to exploit the old behaviour.
- Never mention importing posts from Danbooru or other sites (the importer,
  import jobs, imported files): that work stays out of the public changelog.
- Internal refactors, docs-only and test-only changes don't get an entry.
- Never touch released sections, and never bump versions yourself.

The `/changelog` slash command (`.claude/commands/changelog.md`) writes an
entry for you. The public changelog page is `/changelog`, built from this file.

## Versions and releases

The website and the Android app share **one version** (semver), released by
the maintainer:

```bash
bun run release:dry [patch|minor|major]   # preview the diff, writes nothing
bun run release minor --commit --tag      # bump, commit "release: vX.Y.Z", annotated tag
git push && git push origin vX.Y.Z        # the script never pushes
```

`scripts/release.ts` bumps `package.json` and `android/app/build.gradle.kts`
(`versionName`, `versionCode + 1`), moves `## Unreleased` into
`## vX.Y.Z — YYYY-MM-DD` with its tag and commit, and leaves a fresh
Unreleased. Pushing a `v*` tag runs the Android Build & Release workflow.

**Never hard-code a version.** Import `APP_VERSION` / `VERSION_LABEL` /
`BUILD_SHA` from `lib/version.ts`; `next.config.ts` inlines them at build time.
`GET /api/version` reports the running build.

## Before you finish

1. `npx tsc --noEmit -p .` passes.
2. `npx eslint <files you touched>`: no new errors.
3. UI changes checked in a browser at desktop and phone width.
4. User-visible change → `## Unreleased` bullet in `CHANGELOG.md`.
5. Conventional commit messages: `feat(scope): …`, `fix(scope): …`, `perf: …`,
   `docs: …`, `chore: …`.
