import { describe, expect, it } from 'vitest';

import { BuildInfoSchema, buildInfoFrom, HealthResponseSchema } from '../health.js';

describe('health contract', () => {
  it('accepts its examples', () => {
    expect(BuildInfoSchema.parse(BuildInfoSchema.meta()?.example)).toBeTruthy();
    expect(HealthResponseSchema.parse(HealthResponseSchema.meta()?.example)).toBeTruthy();
  });

  it('builds the version from the commit date and short id', () => {
    const info = buildInfoFrom({
      commit: '3f9a1c2e5b7d4a6c8e0f1a2b3c4d5e6f7a8b9c0d',
      commitDate: '2026-12-18',
      environment: 'production',
      deployedAt: '2026-12-18T09:42:10Z',
    });
    expect(info).toEqual({
      version: '2026-12-18.3f9a1c2',
      commit: '3f9a1c2e5b7d4a6c8e0f1a2b3c4d5e6f7a8b9c0d',
      commitDate: '2026-12-18',
      environment: 'production',
      deployedAt: '2026-12-18T09:42:10Z',
    });
    expect(BuildInfoSchema.parse(info)).toEqual(info);
  });

  it('is a dev build without a commit, whatever else is set', () => {
    expect(buildInfoFrom({ environment: 'staging', commit: '  ' })).toEqual({
      version: 'dev',
      commit: null,
      commitDate: null,
      environment: 'dev',
      deployedAt: null,
    });
  });

  it('treats an unknown environment as dev', () => {
    expect(
      buildInfoFrom({ commit: 'abcdef1234', commitDate: '2026-01-02', environment: 'qa' })
        .environment,
    ).toBe('dev');
  });
});
