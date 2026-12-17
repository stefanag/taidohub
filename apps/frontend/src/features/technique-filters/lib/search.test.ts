import { describe, expect, it } from 'vitest';

import { EMPTY_FILTER } from './filter.js';
import { filterFromSearch, parseTechniqueFilterSearch, searchFromFilter } from './search.js';

describe('technique filter search params', () => {
  it('keeps only non-empty string params', () => {
    expect(parseTechniqueFilterSearch({ type: 'a,b', sotai: '', attack: 3, other: 'x' })).toEqual({
      type: 'a,b',
    });
  });

  it('round-trips a filter through the URL', () => {
    const filter = {
      ...EMPTY_FILTER,
      q: 'geri',
      technique_type: ['taido', 'kamae'],
      attack_type: ['kick'],
      status: ['learning' as const],
    };
    const search = searchFromFilter(filter);
    expect(search).toEqual({ q: 'geri', type: 'taido,kamae', attack: 'kick', status: 'learning' });
    expect(filterFromSearch(search)).toEqual(filter);
  });

  it('drops unknown progress statuses', () => {
    expect(filterFromSearch({ status: 'learning,bogus' }).status).toEqual(['learning']);
  });
});
