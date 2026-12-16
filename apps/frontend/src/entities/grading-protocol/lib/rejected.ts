import { type ErrorPayload } from '@repo/contracts/errors';
import * as React from 'react';

import { type ProtocolChange } from './changes.js';

import { HttpError } from '@/shared/api';

/**
 * Changes the server refused (offline plan, stage 3): the protocol was locked
 * or approved meanwhile, or the session ran out. They stay on the device and
 * are shown until the examiner sends them again or discards them; nothing
 * removes them automatically.
 */
export interface RejectedChange {
  id: string;
  change: ProtocolChange;
  status: number | null;
  error: ErrorPayload | null;
  at: string;
}

const KEY = 'taidohub.offline.rejected';
const listeners = new Set<() => void>();
let cache: RejectedChange[] | null = null;

function load(): RejectedChange[] {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(KEY);
    const value = raw ? (JSON.parse(raw) as unknown) : [];
    cache = Array.isArray(value) ? (value as RejectedChange[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function save(list: RejectedChange[]): void {
  cache = list;
  try {
    if (list.length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable: the list still lives in memory until reload */
  }
  listeners.forEach((l) => l());
}

/**
 * Keeps a refused change. A change already kept (the same `changeId`) is kept
 * once: the app may have closed before the device knew it was refused, so it
 * was sent, and refused, again at the next start.
 */
export function recordRejected(change: ProtocolChange, error: HttpError | null): void {
  if (change.changeId && load().some((r) => r.change.changeId === change.changeId)) return;
  save([
    ...load(),
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      change,
      status: error?.status ?? null,
      error: error?.payload ?? null,
      at: new Date().toISOString(),
    },
  ]);
}

export function removeRejected(id: string): void {
  save(load().filter((r) => r.id !== id));
}

export function rejectedChanges(): RejectedChange[] {
  return load();
}

/** Forgets every rejected change (sign-out, after the user agreed). */
export function forgetRejected(): void {
  save([]);
}

/** The error to show for a rejected change. */
export function rejectedError(rejected: RejectedChange): unknown {
  return rejected.status && rejected.error
    ? new HttpError(rejected.status, rejected.error)
    : new Error('rejected');
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Rejected changes, of one protocol or all; updates when the list changes. */
export function useRejectedChanges(protocolId?: string): RejectedChange[] {
  const all = React.useSyncExternalStore(subscribe, load, load);
  return React.useMemo(
    () => (protocolId ? all.filter((r) => r.change.protocolId === protocolId) : all),
    [all, protocolId],
  );
}
