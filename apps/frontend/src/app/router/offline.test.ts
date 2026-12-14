import { describe, expect, it } from 'vitest';

import { worksOffline } from './offline.js';

const e1 = '00000000-0000-4000-8000-000000000001';
const n1 = '00000000-0000-4000-8000-000000000002';

describe('worksOffline', () => {
  const protocol = `/gradings/${e1}/enrolments/${n1}/protocol`;

  it('opens a grading and its protocols with the flag on', () => {
    expect(worksOffline(protocol, true)).toBe(true);
    expect(worksOffline(`/gradings/${e1}`, true)).toBe(true);
  });

  it('opens nothing with the flag off', () => {
    expect(worksOffline(protocol, false)).toBe(false);
    expect(worksOffline(`/gradings/${e1}`, false)).toBe(false);
  });

  it('never opens other pages', () => {
    for (const path of [
      '/dashboard',
      '/gradings',
      '/gradings/new',
      `/gradings/${e1}/edit`,
      '/gradings/conditions',
    ]) {
      expect(worksOffline(path, true)).toBe(false);
    }
  });
});
