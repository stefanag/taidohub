import type { ProgressStatus } from '@repo/contracts/progress';
import type { Technique } from '@repo/contracts/techniques';

/** The classification roots techniques are filtered by, in the order they are shown. */
export const FILTER_ROOTS = ['technique_type', 'sotai_category', 'attack_type'] as const;
export type FilterRoot = (typeof FILTER_ROOTS)[number];

/** A filter group: one classification root, or the user's own progress. */
export type FilterGroup = FilterRoot | 'status';

/**
 * What the techniques are filtered by: a search text, and per group the
 * chosen codes (classification codes, or progress statuses).
 */
export interface TechniqueFilter {
  q: string;
  technique_type: string[];
  sotai_category: string[];
  attack_type: string[];
  status: ProgressStatus[];
}

export const EMPTY_FILTER: TechniqueFilter = {
  q: '',
  technique_type: [],
  sotai_category: [],
  attack_type: [],
  status: [],
};

/** The user's progress on a technique; techniques without one count as not started. */
export type StatusOf = (technique: Technique) => ProgressStatus;

function textMatches(t: Technique, q: string): boolean {
  const needle = q.trim().toLocaleLowerCase();
  if (!needle) return true;
  return [t.nameRomaji, t.nameJa, t.nameSv, t.nameEn, t.nameFi].some((name) =>
    name.toLocaleLowerCase().includes(needle),
  );
}

function groupMatches(
  t: Technique,
  group: FilterGroup,
  chosen: readonly string[],
  statusOf: StatusOf | undefined,
): boolean {
  if (chosen.length === 0) return true;
  if (group === 'status') return statusOf ? chosen.includes(statusOf(t)) : true;
  return t.classificationsByRoot[group].some((c) => chosen.includes(c.code));
}

const GROUPS: FilterGroup[] = [...FILTER_ROOTS, 'status'];

/**
 * Whether a technique passes the filter: it contains the search text, and in
 * every group where something is chosen it has one of the choices (any of
 * several within a group, all groups together). `skip` leaves one group out,
 * for counting what each of its choices would give.
 */
export function matchesFilter(
  t: Technique,
  filter: TechniqueFilter,
  statusOf?: StatusOf,
  skip?: FilterGroup,
): boolean {
  return (
    textMatches(t, filter.q) &&
    GROUPS.every((g) => g === skip || groupMatches(t, g, filter[g], statusOf))
  );
}

export function filterTechniques(
  techniques: readonly Technique[],
  filter: TechniqueFilter,
  statusOf?: StatusOf,
): Technique[] {
  return techniques.filter((t) => matchesFilter(t, filter, statusOf));
}

/**
 * How many techniques a choice in a group would show, with the other groups'
 * choices and the search kept.
 */
export function optionCount(
  techniques: readonly Technique[],
  filter: TechniqueFilter,
  group: FilterGroup,
  code: string,
  statusOf?: StatusOf,
): number {
  return techniques.filter(
    (t) => matchesFilter(t, filter, statusOf, group) && groupMatches(t, group, [code], statusOf),
  ).length;
}

export function hasFilter(filter: TechniqueFilter): boolean {
  return filter.q.trim() !== '' || GROUPS.some((g) => filter[g].length > 0);
}

/** A filter with one choice in a group turned on or off. */
export function toggleChoice(
  filter: TechniqueFilter,
  group: FilterGroup,
  code: string,
): TechniqueFilter {
  const chosen = filter[group] as string[];
  const next = chosen.includes(code) ? chosen.filter((c) => c !== code) : [...chosen, code];
  return { ...filter, [group]: next };
}

/**
 * The filter in words, group by group: each group's choices joined by "or"
 * (in brackets when more than one), the groups joined by "and", the search
 * text last in quotes. `nameOf` names a choice; `or` and `and` are the words.
 */
export function describeFilter(
  filter: TechniqueFilter,
  nameOf: (group: FilterGroup, code: string) => string,
  words: { or: string; and: string },
): string {
  const parts = GROUPS.filter((g) => filter[g].length > 0).map((g) => {
    const names = (filter[g] as string[]).map((code) => nameOf(g, code));
    return names.length > 1 ? `(${names.join(` ${words.or} `)})` : names[0]!;
  });
  if (filter.q.trim()) parts.push(`”${filter.q.trim()}”`);
  return parts.join(` ${words.and} `);
}

/** A group's choices from a comma-separated search param. */
export function codesFromParam(value: string | undefined): string[] {
  return value ? value.split(',').filter(Boolean) : [];
}

/** A group's choices as a search param; undefined when none is chosen. */
export function codesToParam(codes: readonly string[]): string | undefined {
  return codes.length > 0 ? codes.join(',') : undefined;
}
