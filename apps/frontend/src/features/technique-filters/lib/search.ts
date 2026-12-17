import { PROGRESS_STATUSES, type ProgressStatus } from '@repo/contracts/progress';

import { codesFromParam, codesToParam, type TechniqueFilter } from './filter.js';

/**
 * A technique filter in the URL: the search text, and each group's choices
 * as comma-separated codes (`?type=taidotechnique,kamae&attack=kick`).
 */
export interface TechniqueFilterSearch {
  q?: string;
  type?: string;
  sotai?: string;
  attack?: string;
  status?: string;
}

const KEYS = ['q', 'type', 'sotai', 'attack', 'status'] as const;

/** The filter's keys from a route's raw search, keeping only non-empty strings. */
export function parseTechniqueFilterSearch(search: Record<string, unknown>): TechniqueFilterSearch {
  const out: TechniqueFilterSearch = {};
  for (const key of KEYS) {
    const v = search[key];
    if (typeof v === 'string' && v.length > 0) out[key] = v;
  }
  return out;
}

export function filterFromSearch(search: TechniqueFilterSearch): TechniqueFilter {
  return {
    q: search.q ?? '',
    technique_type: codesFromParam(search.type),
    sotai_category: codesFromParam(search.sotai),
    attack_type: codesFromParam(search.attack),
    status: codesFromParam(search.status).filter((s): s is ProgressStatus =>
      (PROGRESS_STATUSES as readonly string[]).includes(s),
    ),
  };
}

/** The filter as search params; empty groups are left out. */
export function searchFromFilter(filter: TechniqueFilter): TechniqueFilterSearch {
  const entries: [keyof TechniqueFilterSearch, string | undefined][] = [
    ['q', filter.q.length > 0 ? filter.q : undefined],
    ['type', codesToParam(filter.technique_type)],
    ['sotai', codesToParam(filter.sotai_category)],
    ['attack', codesToParam(filter.attack_type)],
    ['status', codesToParam(filter.status)],
  ];
  const out: TechniqueFilterSearch = {};
  for (const [key, value] of entries) if (value !== undefined) out[key] = value;
  return out;
}
