import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseListView, readViewPreference, saveViewPreference } from './view-preference.js';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('view preference', () => {
  it('remembers the view per page', () => {
    expect(readViewPreference('techniques')).toBe('grid');
    saveViewPreference('techniques', 'list');
    expect(readViewPreference('techniques')).toBe('list');
    expect(readViewPreference('admin-techniques')).toBe('grid');
    expect(readViewPreference('admin-techniques', 'list')).toBe('list');
  });

  it('ignores an unknown stored value and storage that fails', () => {
    localStorage.setItem('taidohub.view.techniques', 'table');
    expect(readViewPreference('techniques')).toBe('grid');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(readViewPreference('techniques', 'list')).toBe('list');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(() => saveViewPreference('techniques', 'grid')).not.toThrow();
  });

  it('reads a view search param', () => {
    expect(parseListView('list')).toBe('list');
    expect(parseListView('grid')).toBe('grid');
    expect(parseListView('table')).toBeUndefined();
    expect(parseListView(undefined)).toBeUndefined();
  });
});
