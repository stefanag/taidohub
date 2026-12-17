import type { ProgressStatus } from '@repo/contracts/progress';

import { searchableNames, type CatalogueNames } from '@/shared/lib/catalogue';

/** The filter group for the user's own progress (the others are classification roots). */
export const STATUS_GROUP = 'status';

/** A catalogue entry that can be filtered: its names and its classifications per root. */
export interface CatalogueItem extends CatalogueNames {
  id: string;
  classificationsByRoot: Partial<Record<string, readonly { code: string }[]>>;
}

/**
 * What a catalogue is filtered by: a search text, and per group (a
 * classification root, or `status`) the chosen codes.
 */
export interface CatalogueFilter {
  q: string;
  chosen: Readonly<Record<string, readonly string[]>>;
}

export const EMPTY_FILTER: CatalogueFilter = { q: '', chosen: {} };

/** The user's progress on an entry; entries without one count as not started. */
export type StatusOf<T extends CatalogueItem = CatalogueItem> = (item: T) => ProgressStatus;

function chosenIn(filter: CatalogueFilter, group: string): readonly string[] {
  return filter.chosen[group] ?? [];
}

function textMatches(item: CatalogueItem, q: string): boolean {
  const needle = q.trim().toLocaleLowerCase();
  return !needle || searchableNames(item).some((name) => name.includes(needle));
}

function groupMatches<T extends CatalogueItem>(
  item: T,
  group: string,
  chosen: readonly string[],
  statusOf: StatusOf<T> | undefined,
): boolean {
  if (chosen.length === 0) return true;
  if (group === STATUS_GROUP) return statusOf ? chosen.includes(statusOf(item)) : true;
  return (item.classificationsByRoot[group] ?? []).some((c) => chosen.includes(c.code));
}

/**
 * Whether an entry passes the filter: it contains the search text, and in
 * every group where something is chosen it has one of the choices (any of
 * several within a group, all groups together). `skip` leaves one group
 * out, for counting what each of its choices would give.
 */
export function matchesFilter<T extends CatalogueItem>(
  item: T,
  filter: CatalogueFilter,
  groups: readonly string[],
  statusOf?: StatusOf<T>,
  skip?: string,
): boolean {
  return (
    textMatches(item, filter.q) &&
    groups.every((g) => g === skip || groupMatches(item, g, chosenIn(filter, g), statusOf))
  );
}

export function filterItems<T extends CatalogueItem>(
  items: readonly T[],
  filter: CatalogueFilter,
  groups: readonly string[],
  statusOf?: StatusOf<T>,
): T[] {
  return items.filter((item) => matchesFilter(item, filter, groups, statusOf));
}

/**
 * How many entries a choice in a group would show, with the other groups'
 * choices and the search kept.
 */
export function optionCount<T extends CatalogueItem>(
  items: readonly T[],
  filter: CatalogueFilter,
  groups: readonly string[],
  group: string,
  code: string,
  statusOf?: StatusOf<T>,
): number {
  return items.filter(
    (item) =>
      matchesFilter(item, filter, groups, statusOf, group) &&
      groupMatches(item, group, [code], statusOf),
  ).length;
}

/** How many choices are on, across all groups. */
export function chosenCount(filter: CatalogueFilter): number {
  return Object.values(filter.chosen).reduce((n, codes) => n + codes.length, 0);
}

export function hasFilter(filter: CatalogueFilter): boolean {
  return filter.q.trim() !== '' || chosenCount(filter) > 0;
}

/** A filter with one choice in a group turned on or off. */
export function toggleChoice(
  filter: CatalogueFilter,
  group: string,
  code: string,
): CatalogueFilter {
  const current = chosenIn(filter, group);
  const next = current.includes(code) ? current.filter((c) => c !== code) : [...current, code];
  const { [group]: _drop, ...rest } = filter.chosen;
  return { ...filter, chosen: next.length > 0 ? { ...rest, [group]: next } : rest };
}

/**
 * The filter in words, group by group: each group's choices joined by "or"
 * (in brackets when more than one), the groups joined by "and", the search
 * text last in quotes. `nameOf` names a choice; `or` and `and` are the words.
 */
export function describeFilter(
  filter: CatalogueFilter,
  groups: readonly string[],
  nameOf: (group: string, code: string) => string,
  words: { or: string; and: string },
): string {
  const parts = groups
    .filter((g) => chosenIn(filter, g).length > 0)
    .map((g) => {
      const names = chosenIn(filter, g).map((code) => nameOf(g, code));
      return names.length > 1 ? `(${names.join(` ${words.or} `)})` : names[0]!;
    });
  if (filter.q.trim()) parts.push(`”${filter.q.trim()}”`);
  return parts.join(` ${words.and} `);
}
