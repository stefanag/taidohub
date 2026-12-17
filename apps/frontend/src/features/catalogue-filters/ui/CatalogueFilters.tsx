import { PROGRESS_STATUSES } from '@repo/contracts/progress';
import { Search, X } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  describeFilter,
  EMPTY_FILTER,
  filterItems,
  hasFilter,
  optionCount,
  STATUS_GROUP,
  toggleChoice,
  type CatalogueFilter,
  type CatalogueItem,
  type StatusOf,
} from '../lib/filter.js';

import type { RootCode } from '@repo/contracts/classification-category';

import { useClassificationCategoriesByRootsQuery } from '@/entities/classification-category';
import { classificationName, nameLangOf } from '@/shared/lib/catalogue';
import { cn } from '@/shared/lib/utils';
import { Input, Label, progressStatusLabelKey } from '@/shared/ui';

/** A filter group: a classification root (or `status`) and its heading. */
export interface FilterGroupDef {
  id: RootCode | typeof STATUS_GROUP;
  label: string;
}

/** Words that depend on what the catalogue holds (techniques, patterns). */
export interface CatalogueCountTexts {
  /** "13 of 111 techniques". */
  result: (count: number, total: number) => string;
  /** "technique" / "techniques", read after a choice's count. */
  unit: (count: number) => string;
}

export interface CatalogueFiltersProps<T extends CatalogueItem> {
  /** The whole catalogue: the counts and the result are worked out from it. */
  items: readonly T[];
  value: CatalogueFilter;
  onChange: (next: CatalogueFilter) => void;
  /** The groups, in the order shown; `status` needs `statusOf`. */
  groups: readonly FilterGroupDef[];
  statusOf?: StatusOf<T>;
  texts: CatalogueCountTexts;
}

interface Choice {
  code: string;
  name: string;
}

/** The choices of each filter group, named in the user's language. */
function useFilterChoices(groups: readonly FilterGroupDef[]) {
  const { t, i18n } = useTranslation();
  const lang = nameLangOf(i18n.resolvedLanguage ?? i18n.language);
  const roots = groups.map((g) => g.id).filter((id): id is RootCode => id !== STATUS_GROUP);
  const options = useClassificationCategoriesByRootsQuery(roots);
  const choices = (group: string): Choice[] =>
    group === STATUS_GROUP
      ? PROGRESS_STATUSES.map((s) => ({ code: s, name: t(progressStatusLabelKey(s)) }))
      : (options[group as RootCode] ?? []).map((c) => ({
          code: c.code,
          name: classificationName(c, lang),
        }));
  const nameOf = (group: string, code: string): string =>
    choices(group).find((c) => c.code === code)?.name ?? code;
  return { choices, nameOf, ids: groups.map((g) => g.id) };
}

/**
 * The filter panel for a catalogue: one row of choices per group, each with
 * how many entries it would show, a line on how choices combine, and the
 * result in words with "clear filters".
 */
export function CatalogueFilters<T extends CatalogueItem>({
  items,
  value,
  onChange,
  groups,
  statusOf,
  texts,
}: CatalogueFiltersProps<T>): React.ReactElement {
  const { t } = useTranslation();
  const { choices, nameOf, ids } = useFilterChoices(groups);
  const count = filterItems(items, value, ids, statusOf).length;
  const summary = describeFilter(value, ids, nameOf, {
    or: t('catalogue.filters.or'),
    and: t('catalogue.filters.and'),
  });
  const titleId = React.useId();

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3.5 rounded-xl bg-surface-container-low p-4 md:px-6 md:py-5"
    >
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id={titleId} className="m-0 text-base font-bold">
          {t('catalogue.filters.title')}
        </h2>
        <p className="m-0 text-sm text-on-surface-variant">{t('catalogue.filters.help')}</p>
      </div>
      {groups.map((group) => (
        <div
          key={group.id}
          role="group"
          aria-label={group.label}
          className="flex flex-col gap-2 md:grid md:grid-cols-[140px_minmax(0,1fr)] md:items-center md:gap-3"
        >
          <span
            aria-hidden
            className="font-label text-xs font-semibold tracking-[0.08em] text-on-surface-variant uppercase"
          >
            {group.label}
          </span>
          <div className="flex flex-wrap gap-2">
            {choices(group.id).map((choice) => {
              const on = (value.chosen[group.id] ?? []).includes(choice.code);
              const n = optionCount(items, value, ids, group.id, choice.code, statusOf);
              return (
                <button
                  key={choice.code}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange(toggleChoice(value, group.id, choice.code))}
                  className={cn(
                    'flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:outline-none',
                    on
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container',
                  )}
                >
                  {choice.name}{' '}
                  <span
                    className={cn(
                      'font-label text-xs',
                      on ? 'text-surface-container-high' : 'text-on-surface-variant',
                    )}
                  >
                    {n} <span className="sr-only">{texts.unit(n)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div
        role="status"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-surface-dim pt-3 text-sm"
      >
        <span>
          {texts.result(count, items.length)}
          {hasFilter(value) ? `: ${summary}` : null}
        </span>
        {hasFilter(value) ? (
          <button
            type="button"
            onClick={() => onChange(EMPTY_FILTER)}
            className="flex min-h-9 items-center gap-1.5 rounded-md px-2.5 font-bold text-primary hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            <X className="size-4" aria-hidden />
            {t('catalogue.filters.clear')}
          </button>
        ) : null}
      </div>
    </section>
  );
}

export interface CatalogueSearchFieldProps {
  value: string;
  onChange: (q: string) => void;
  label: string;
  placeholder: string;
  className?: string;
}

/** Searches a catalogue by any of its entries' names. */
export function CatalogueSearchField({
  value,
  onChange,
  label,
  placeholder,
  className,
}: CatalogueSearchFieldProps): React.ReactElement {
  const id = React.useId();
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-outline"
          aria-hidden
        />
        <Input
          id={id}
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-11 pl-10"
        />
      </div>
    </div>
  );
}

/**
 * The chosen filters as removable chips with the result count, for small
 * screens where the panel itself sits in a sheet.
 */
export function ActiveCatalogueFilters<T extends CatalogueItem>({
  items,
  value,
  onChange,
  groups,
  statusOf,
  texts,
}: CatalogueFiltersProps<T>): React.ReactElement {
  const { t } = useTranslation();
  const { nameOf, ids } = useFilterChoices(groups);
  const count = filterItems(items, value, ids, statusOf).length;
  const chosen = ids.flatMap((group) =>
    (value.chosen[group] ?? []).map((code) => ({ group, code, name: nameOf(group, code) })),
  );
  return (
    <div className="flex flex-col gap-2">
      {chosen.length > 0 ? (
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {chosen.map((c) => (
            <li key={`${c.group}:${c.code}`}>
              <button
                type="button"
                onClick={() => onChange(toggleChoice(value, c.group, c.code))}
                aria-label={t('catalogue.filters.remove', { name: c.name })}
                className="flex min-h-9 items-center gap-1.5 rounded-full bg-primary py-1 pr-2 pl-3 text-sm font-semibold text-on-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:outline-none"
              >
                {c.name}
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p role="status" className="m-0 text-sm text-on-surface-variant">
        {texts.result(count, items.length)}
      </p>
    </div>
  );
}
