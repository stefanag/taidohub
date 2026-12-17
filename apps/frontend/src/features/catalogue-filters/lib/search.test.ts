import { describe, expect, it } from 'vitest';

import { filterFromSearch, parseFilterSearch, searchFromFilter } from './search.js';

const PARAMS = { technique_type: 'type', attack_type: 'attack', status: 'status' };

describe('catalogue filter search params', () => {
  it('keeps only the filter’s non-empty string params', () => {
    expect(
      parseFilterSearch({ type: 'a,b', attack: '', status: 3, other: 'x', q: 'sen' }, PARAMS),
    ).toEqual({ type: 'a,b', q: 'sen' });
  });

  it('round-trips a filter through the URL', () => {
    const filter = {
      q: 'geri',
      chosen: { technique_type: ['taido', 'kamae'], attack_type: ['kick'], status: ['learning'] },
    };
    const search = searchFromFilter(filter, PARAMS);
    expect(search).toEqual({ q: 'geri', type: 'taido,kamae', attack: 'kick', status: 'learning' });
    expect(filterFromSearch(search, PARAMS)).toEqual(filter);
  });

  it('drops unknown progress statuses', () => {
    expect(filterFromSearch({ status: 'learning,bogus' }, PARAMS).chosen).toEqual({
      status: ['learning'],
    });
  });
});
