/** How a collection is shown: rows in a list, or cards in a grid. */
export type ListView = 'list' | 'grid';

const PREFIX = 'taidohub.view.';

/**
 * The view (list or grid) last used on a page, remembered on this device;
 * `fallback` when none is saved or storage cannot be read.
 */
export function readViewPreference(page: string, fallback: ListView = 'grid'): ListView {
  try {
    const saved = localStorage.getItem(PREFIX + page);
    return saved === 'list' || saved === 'grid' ? saved : fallback;
  } catch {
    return fallback;
  }
}

/** Remembers the view chosen on a page; does nothing when storage is unavailable. */
export function saveViewPreference(page: string, view: ListView): void {
  try {
    localStorage.setItem(PREFIX + page, view);
  } catch {
    // Private mode or storage disabled: the view is still in the URL.
  }
}

/** A `view` search param as a ListView, or undefined when absent or unknown. */
export function parseListView(value: unknown): ListView | undefined {
  return value === 'list' || value === 'grid' ? value : undefined;
}
