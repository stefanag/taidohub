import { describe, expect, it } from 'vitest';

import { displayVersion, WEB_BUILD } from './build-info.js';

describe('build info', () => {
  it('is a dev build in tests (no VITE_APP_COMMIT)', () => {
    expect(WEB_BUILD).toMatchObject({ version: 'dev', commit: null, environment: 'dev' });
  });

  it('shows the commit date and short id', () => {
    expect(
      displayVersion({
        commit: '3f9a1c2e5b7d4a6c8e0f1a2b3c4d5e6f7a8b9c0d',
        commitDate: '2026-12-18',
      }),
    ).toBe('2026-12-18 · 3f9a1c2');
    expect(displayVersion({ commit: null, commitDate: null })).toBe('dev');
  });
});
