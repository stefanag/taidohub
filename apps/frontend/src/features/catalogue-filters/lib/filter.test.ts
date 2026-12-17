import { describe, expect, it } from 'vitest';

import {
  describeFilter,
  EMPTY_FILTER,
  filterItems,
  hasFilter,
  optionCount,
  STATUS_GROUP,
  toggleChoice,
  type CatalogueFilter,
} from './filter.js';
import { technique } from './fixtures.test-utils.js';

const senGeri = technique('sen geri', { type: ['taido'], sotai: ['sentai'], attack: ['kick'] });
const unGeri = technique('un geri', { type: ['taido'], sotai: ['untai'], attack: ['kick'] });
const henTsuki = technique('hen tsuki', { type: ['taido'], sotai: ['hentai'], attack: ['punch'] });
const kamae = technique('kamae', { type: ['kamae'] });
const all = [senGeri, unGeri, henTsuki, kamae];
const GROUPS = ['technique_type', 'sotai_category', 'attack_type', STATUS_GROUP];

const names = (list: { nameRomaji: string }[]) => list.map((t) => t.nameRomaji);
const with_ = (chosen: Record<string, string[]>, q = ''): CatalogueFilter => ({ q, chosen });

describe('filterItems', () => {
  it('shows everything with no filter', () => {
    expect(filterItems(all, EMPTY_FILTER, GROUPS)).toHaveLength(4);
  });

  it('matches any of several choices within a group', () => {
    const f = with_({ sotai_category: ['sentai', 'hentai'] });
    expect(names(filterItems(all, f, GROUPS))).toEqual(['sen geri', 'hen tsuki']);
  });

  it('requires every group with a choice to match', () => {
    const f = with_({ sotai_category: ['sentai', 'hentai'], attack_type: ['kick'] });
    expect(names(filterItems(all, f, GROUPS))).toEqual(['sen geri']);
  });

  it('ignores choices in groups the page does not show', () => {
    const f = with_({ attack_type: ['kick'] });
    expect(filterItems(all, f, ['technique_type'])).toHaveLength(4);
  });

  it('searches every name, ignoring case', () => {
    expect(names(filterItems(all, with_({}, 'GERI'), GROUPS))).toEqual(['sen geri', 'un geri']);
    const named = technique('x', {}, { nameSv: 'Framspark' });
    expect(filterItems([named], with_({}, 'spark'), GROUPS)).toHaveLength(1);
  });

  it('filters by progress when a status lookup is given', () => {
    const statusOf = (t: { id: string }) => (t.id === unGeri.id ? 'learning' : 'not_started');
    const f = with_({ status: ['learning'] });
    expect(names(filterItems(all, f, GROUPS, statusOf))).toEqual(['un geri']);
  });
});

describe('optionCount', () => {
  it('counts what a choice would show, keeping the other groups', () => {
    const f = with_({ attack_type: ['kick'] });
    expect(optionCount(all, f, GROUPS, 'sotai_category', 'sentai')).toBe(1);
    expect(optionCount(all, f, GROUPS, 'sotai_category', 'hentai')).toBe(0);
  });

  it('ignores the group’s own choices, so adding one never shrinks its count', () => {
    const f = with_({ sotai_category: ['sentai'] });
    expect(optionCount(all, f, GROUPS, 'sotai_category', 'untai')).toBe(1);
  });
});

describe('toggleChoice and hasFilter', () => {
  it('turns a choice on and off, dropping an emptied group', () => {
    const on = toggleChoice(EMPTY_FILTER, 'attack_type', 'kick');
    expect(on.chosen).toEqual({ attack_type: ['kick'] });
    expect(hasFilter(on)).toBe(true);
    const off = toggleChoice(on, 'attack_type', 'kick');
    expect(off.chosen).toEqual({});
    expect(hasFilter(off)).toBe(false);
  });

  it('counts a search text as a filter', () => {
    expect(hasFilter(with_({}, ' sen '))).toBe(true);
    expect(hasFilter(with_({}, '  '))).toBe(false);
  });
});

describe('describeFilter', () => {
  it('joins choices with "or" in brackets and groups with "and", in group order', () => {
    const f = with_({ sotai_category: ['sentai', 'hentai'], technique_type: ['taido'] }, 'geri');
    const text = describeFilter(f, GROUPS, (_g, code) => code, { or: 'or', and: 'and' });
    expect(text).toBe('taido and (sentai or hentai) and ”geri”');
  });
});
