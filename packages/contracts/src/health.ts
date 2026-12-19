import { z } from 'zod';

/**
 * Which build of TaidoHub is running, as the deploy recorded it: the
 * commit's date and short id (`2026-12-18 · 3f9a1c2`), the environment and
 * when it was deployed. Locally, `dev`. Public, like the health check
 * itself: none of it is secret.
 */
export const BuildInfoSchema = z
  .object({
    version: z
      .string()
      .describe('The commit date and short id, `2026-12-18.3f9a1c2`; `dev` for a local build.'),
    commit: z.string().nullable().describe('The full commit id; null for a local build.'),
    commitDate: z.iso.date().nullable().describe('The commit date (UTC); null for a local build.'),
    environment: z
      .enum(['production', 'staging', 'dev'])
      .describe('Where it runs; `dev` for a local build.'),
    deployedAt: z.iso
      .datetime()
      .nullable()
      .describe('When this build was deployed on the server; null for a local build.'),
  })
  .meta({
    id: 'BuildInfo',
    description: 'Which build of TaidoHub is running.',
    example: {
      version: '2026-12-18.3f9a1c2',
      commit: '3f9a1c2e5b7d4a6c8e0f1a2b3c4d5e6f7a8b9c0d',
      commitDate: '2026-12-18',
      environment: 'staging',
      deployedAt: '2026-12-18T09:42:10Z',
    },
  });

export const HealthResponseSchema = BuildInfoSchema.extend({
  status: z
    .enum(['ok', 'error'])
    .describe('`ok` when the server and its database answer; `error` (with HTTP 503) otherwise.'),
  database: z
    .enum(['ok', 'unavailable'])
    .describe('Whether the database answered a query within two seconds.'),
  uptime: z.number().describe('Seconds since the server process started.'),
}).meta({
  id: 'HealthResponse',
  description:
    'Health probe: the server is up, its database answers, and which build it runs. HTTP 503 with `status: error` when the database does not answer.',
  example: {
    status: 'ok',
    database: 'ok',
    uptime: 42.13,
    version: '2026-12-18.3f9a1c2',
    commit: '3f9a1c2e5b7d4a6c8e0f1a2b3c4d5e6f7a8b9c0d',
    commitDate: '2026-12-18',
    environment: 'staging',
    deployedAt: '2026-12-18T09:42:10Z',
  },
});

export type BuildInfo = z.infer<typeof BuildInfoSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type BuildEnvironment = BuildInfo['environment'];

/**
 * The build info from its parts, as the server and the web app both build
 * it from their environment: without a commit it is a local `dev` build.
 */
export function buildInfoFrom(parts: {
  commit?: string | undefined;
  commitDate?: string | undefined;
  environment?: string | undefined;
  deployedAt?: string | undefined;
}): BuildInfo {
  const commit = parts.commit?.trim() || null;
  const commitDate = parts.commitDate?.trim() || null;
  const env = parts.environment?.trim();
  const environment: BuildEnvironment = env === 'production' || env === 'staging' ? env : 'dev';
  return {
    version: commit ? `${commitDate ?? 'unknown'}.${commit.slice(0, 7)}` : 'dev',
    commit,
    commitDate,
    environment: commit ? environment : 'dev',
    deployedAt: parts.deployedAt?.trim() || null,
  };
}
