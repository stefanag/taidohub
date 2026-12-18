import { buildInfoFrom, type BuildInfo } from '@repo/contracts/health';

/**
 * Which build of the web app this is. The deploy passes the commit, its
 * date and the environment into the Vite build (`VITE_APP_*`, see
 * deploy/hetzner/Dockerfile); without them it is a local `dev` build. The
 * server's build is in /api/health.
 */
export const WEB_BUILD: BuildInfo = buildInfoFrom({
  commit: import.meta.env.VITE_APP_COMMIT as string | undefined,
  commitDate: import.meta.env.VITE_APP_COMMIT_DATE as string | undefined,
  environment: import.meta.env.VITE_APP_ENVIRONMENT as string | undefined,
});

/** A build's version as shown to people: `2026-12-18 · 3f9a1c2`, or `dev`. */
export function displayVersion(build: Pick<BuildInfo, 'commit' | 'commitDate'>): string {
  if (!build.commit) return 'dev';
  return `${build.commitDate ?? '?'} · ${build.commit.slice(0, 7)}`;
}
