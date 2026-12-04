// App version + build info, shared by the UI, server components and the API.
// Ported from SerikaCord.
//
// next.config.ts inlines NEXT_PUBLIC_APP_VERSION / NEXT_PUBLIC_BUILD_SHA /
// NEXT_PUBLIC_BUILD_TIME at build time, so everything Next compiles reports the
// build it shipped in. The fallbacks only matter for scripts run from source.
//
// Never hard-code a version string in the UI — import APP_VERSION / VERSION_LABEL.
// Version numbers are bumped by `bun run release` (scripts/release.ts).
import packageJson from '../package.json';

export interface VersionInfo {
  version: string;
  commit: string | null;
  builtAt: string | null;
  environment: 'production' | 'development';
}

/** Semver of this build, e.g. "1.0.0". */
export const APP_VERSION: string = process.env.NEXT_PUBLIC_APP_VERSION || packageJson.version;

const rawSha = (
  process.env.NEXT_PUBLIC_BUILD_SHA ||
  process.env.SOURCE_COMMIT ||
  process.env.COOLIFY_GIT_COMMIT_SHA ||
  process.env.GIT_COMMIT ||
  ''
)
  .trim()
  .toLowerCase();

/** Full commit SHA of this build, or null when it was built outside git/CI. */
export const BUILD_COMMIT: string | null = /^[0-9a-f]{7,40}$/.test(rawSha) ? rawSha : null;

/** Short commit SHA ("a1b2c3d"), or "dev" when unknown. */
export const BUILD_SHA: string = BUILD_COMMIT ? BUILD_COMMIT.slice(0, 7) : 'dev';

/** ISO timestamp of the build, or null when unknown. */
export const BUILD_TIME: string | null = process.env.NEXT_PUBLIC_BUILD_TIME || null;

/** "v1.0.0 (a1b2c3d)" — the label shown in the footer and bug reports. */
export const VERSION_LABEL = `v${APP_VERSION} (${BUILD_SHA})`;

/** Public GitHub link for this build's commit, if known. */
export const BUILD_COMMIT_URL: string | null = BUILD_COMMIT
  ? `https://github.com/serika-dev/Serika.art/commit/${BUILD_COMMIT}`
  : null;

/** Payload of GET /api/version. */
export function getVersionInfo(): VersionInfo {
  return {
    version: APP_VERSION,
    commit: BUILD_COMMIT,
    builtAt: BUILD_TIME,
    environment: process.env.NODE_ENV === 'production' ? 'production' : 'development',
  };
}
