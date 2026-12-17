import { describe, expect, it } from 'vitest';

import {
  describeFilter,
  EMPTY_FILTER,
  filterTechniques,
  hasFilter,
  optionCount,
  toggleChoice,
  type TechniqueFilter,
} from './filter.js';
import { technique } from './fixtures.test-utils.js';

const senGeri = technique('sen geri', { type: ['taido'], sotai: ['sentai'], attack: ['kick'] });
const unGeri = technique('un geri', { type: ['taido'], sotai: ['untai'], attack: ['kick'] });
const henTsuki = technique('hen tsuki', { type: ['taido'], sotai: ['hentai'], attack: ['punch'] });
const kamae = technique('kamae', { type: ['kamae'] });
const all = [senGeri, unGeri, henTsuki, kamae];

const names = (list: { nameRomaji: string }[]) => list.map((t) => t.nameRomaji);
const with_ = (f: Partial<TechniqueFilter>): TechniqueFilter => ({ ...EMPTY_FILTER, ...f });

describe('filterTechniques', () => {
  it('shows everything with no filter', () => {
    expect(filterTechniques(all, EMPTY_FILTER)).toHaveLength(4);
  });

  it('matches any of several choices within a group', () => {
    const f = with_({ sotai_category: ['sentai', 'hentai'] });
    expect(names(filterTechniques(all, f))).toEqual(['sen geri', 'hen tsuki']);
  });

  it('requires every group with a choice to match', () => {
    const f = with_({ sotai_category: ['sentai', 'hentai'], attack_type: ['kick'] });
    expect(names(filterTechniques(all, f))).toEqual(['sen geri']);
  });

  it('searches every name, ignoring case', () => {
    expect(names(filterTechniques(all, with_({ q: 'GERI' })))).toEqual(['sen geri', 'un geri']);
    const named = technique('x', {}, { nameSv: 'Framspark' });
    expect(filterTechniques([named], with_({ q: 'spark' }))).toHaveLength(1);
  });

  it('filters by progress when a status lookup is given', () => {
    const statusOf = (t: { id: string }) => (t.id === unGeri.id ? 'learning' : 'not_started');
    const f = with_({ status: ['learning'] });
    expect(names(filterTechniques(all, f, statusOf))).toEqual(['un geri']);
  });
});

describe('optionCount', () => {
  it('counts what a choice would show, keeping the other groups', () => {
    const f = with_({ attack_type: ['kick'] });
    expect(optionCount(all, f, 'sotai_category', 'sentai')).toBe(1);
    expect(optionCount(all, f, 'sotai_category', 'hentai')).toBe(0);
  });

  it('ignores the group’s own choices, so adding one never shrinks its count', () => {
    const f = with_({ sotai_category: ['sentai'] });
    expect(optionCount(all, f, 'sotai_category', 'untai')).toBe(1);
  });
});

describe('toggleChoice and hasFilter', () => {
  it('turns a choice on and off', () => {
    const on = toggleChoice(EMPTY_FILTER, 'attack_type', 'kick');
    expect(on.attack_type).toEqual(['kick']);
    expect(hasFilter(on)).toBe(true);
    expect(hasFilter(toggleChoice(on, 'attack_type', 'kick'))).toBe(false);
  });

  it('counts a search text as a filter', () => {
    expect(hasFilter(with_({ q: ' sen ' }))).toBe(true);
    expect(hasFilter(with_({ q: '  ' }))).toBe(false);
  });
});

describe('describeFilter', () => {
  it('joins choices with "or" in brackets and groups with "and"', () => {
    const f = with_({ technique_type: ['taido'], sotai_category: ['sentai', 'hentai'], q: 'geri' });
    const text = describeFilter(f, (_g, code) => code, { or: 'or', and: 'and' });
    expect(text).toBe('taido and (sentai or hentai) and ”geri”');
  });
});
