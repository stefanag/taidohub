import { type QueryKey } from '@tanstack/react-query';
import * as React from 'react';

/**
 * What is kept on the device for offline use, and until when (offline plan,
 * decision 5). A feature registers a set of query keys under an id, such as
 * a grading it prepared; only those queries are written to the device, and
 * only until the set expires. Unsent changes are kept apart from this and
 * never expire.
 */
export interface KeptSet {
  id: string;
  /** The last day (YYYY-MM-DD, local) the data stays on the device. */
  until: string;
  /** When the set was last fetched in full (ISO), or null while preparing. */
  preparedAt: string | null;
  queryKeys: QueryKey[];
}

const KEY = 'taidohub.offline.kept';
const listeners = new Set<() => void>();
let cache: KeptSet[] | null = null;

function today(now: Date = new Date()): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function load(): KeptSet[] {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(KEY);
    const value = raw ? (JSON.parse(raw) as unknown) : [];
    cache = Array.isArray(value) ? (value as KeptSet[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function save(sets: KeptSet[]): void {
  cache = sets;
  try {
    if (sets.length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(sets));
  } catch {
    /* storage full or unavailable: nothing is kept */
  }
  listeners.forEach((l) => l());
}

/** The sets that have not expired. */
export function keptSets(now: Date = new Date()): KeptSet[] {
  const day = today(now);
  return load().filter((s) => s.until >= day);
}

export function keptSet(id: string): KeptSet | undefined {
  return keptSets().find((s) => s.id === id);
}

/** Registers (or replaces) a set, and drops the expired ones. */
export function keep(set: KeptSet): void {
  save([...keptSets().filter((s) => s.id !== set.id), set]);
}

/** Forgets every set (sign-out). */
export function forgetKept(): void {
  save([]);
}

const same = (a: QueryKey, b: QueryKey): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Whether a query belongs to a set that has not expired. */
export function isKept(queryKey: QueryKey, now: Date = new Date()): boolean {
  return keptSets(now).some((s) => s.queryKeys.some((k) => same(k, queryKey)));
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A set, updating when it changes. */
export function useKeptSet(id: string): KeptSet | undefined {
  const snapshot = React.useSyncExternalStore(
    subscribe,
    () => load(),
    () => load(),
  );
  return React.useMemo(() => {
    const day = today();
    return snapshot.find((s) => s.id === id && s.until >= day);
  }, [snapshot, id]);
}

/** The local date `days` after `date` (YYYY-MM-DD). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return today(d);
}

export { today as localToday };
