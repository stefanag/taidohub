import { PROGRESS_STATUSES } from '@repo/contracts/progress';
import { Search, X } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  describeFilter,
  EMPTY_FILTER,
  FILTER_ROOTS,
  filterTechniques,
  hasFilter,
  optionCount,
  toggleChoice,
  type FilterGroup,
  type FilterRoot,
  type StatusOf,
  type TechniqueFilter,
} from '../lib/filter.js';

import type { ClassificationCategory } from '@repo/contracts/classification-category';
import type { Technique } from '@repo/contracts/techniques';

import { useClassificationCategoriesByRootQuery } from '@/entities/classification-category';
import { classificationName, nameLangOf } from '@/entities/technique';
import { cn } from '@/shared/lib/utils';
import { Input, Label, progressStatusLabelKey } from '@/shared/ui';

const GROUP_LABEL: Record<FilterGroup, string> = {
  status: 'techniques.filters.status',
  technique_type: 'techniques.filters.techniqueType',
  sotai_category: 'techniques.filters.sotaiCategory',
  attack_type: 'techniques.filters.attackType',
};

export interface TechniqueFiltersProps {
  /** The whole catalogue: the counts and the result are worked out from it. */
  techniques: readonly Technique[];
  value: TechniqueFilter;
  onChange: (next: TechniqueFilter) => void;
  /** Given: a "My progress" group is shown first, filtering by it. */
  statusOf?: StatusOf;
}

interface Choice {
  code: string;
  name: string;
}

/** The choices of each filter group, named in the user's language. */
function useFilterChoices(withStatus: boolean) {
  const { t, i18n } = useTranslation();
  const lang = nameLangOf(i18n.resolvedLanguage ?? i18n.language);
  const type = useClassificationCategoriesByRootQuery('technique_type');
  const sotai = useClassificationCategoriesByRootQuery('sotai_category');
  const attack = useClassificationCategoriesByRootQuery('attack_type');
  const options: Record<FilterRoot, ClassificationCategory[]> = {
    technique_type: type.data ?? [],
    sotai_category: sotai.data ?? [],
    attack_type: attack.data ?? [],
  };
  const choices = (group: FilterGroup): Choice[] =>
    group === 'status'
      ? PROGRESS_STATUSES.map((s) => ({ code: s, name: t(progressStatusLabelKey(s)) }))
      : options[group].map((c) => ({ code: c.code, name: classificationName(c, lang) }));
  const nameOf = (group: FilterGroup, code: string): string =>
    choices(group).find((c) => c.code === code)?.name ?? code;
  const groups: FilterGroup[] = withStatus ? ['status', ...FILTER_ROOTS] : [...FILTER_ROOTS];
  return { choices, nameOf, groups };
}

/**
 * The filter panel for techniques: one row of choices per group, each with
 * how many techniques it would show, a line on how choices combine, and the
 * result in words with "clear all".
 */
export function TechniqueFilters({
  techniques,
  value,
  onChange,
  statusOf,
}: TechniqueFiltersProps): React.ReactElement {
  const { t } = useTranslation();
  const { choices, nameOf, groups } = useFilterChoices(statusOf !== undefined);
  const count = filterTechniques(techniques, value, statusOf).length;

  const summary = describeFilter(value, nameOf, {
    or: t('techniques.filters.or'),
    and: t('techniques.filters.and'),
  });

  return (
    <section
      aria-labelledby="technique-filters-title"
      className="flex flex-col gap-3.5 rounded-xl bg-surface-container-low p-4 md:px-6 md:py-5"
    >
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="technique-filters-title" className="m-0 text-base font-bold">
          {t('techniques.filters.title')}
        </h2>
        <p className="m-0 text-sm text-on-surface-variant">{t('techniques.filters.help')}</p>
      </div>
      {groups.map((group) => (
        <div
          key={group}
          role="group"
          aria-label={t(GROUP_LABEL[group])}
          className="flex flex-col gap-2 md:grid md:grid-cols-[140px_minmax(0,1fr)] md:items-center md:gap-3"
        >
          <span
            aria-hidden
            className="font-label text-xs font-semibold tracking-[0.08em] text-on-surface-variant uppercase"
          >
            {t(GROUP_LABEL[group])}
          </span>
          <div className="flex flex-wrap gap-2">
            {choices(group).map((choice) => {
              const on = (value[group] as string[]).includes(choice.code);
              const n = optionCount(techniques, value, group, choice.code, statusOf);
              return (
                <button
                  key={choice.code}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange(toggleChoice(value, group, choice.code))}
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
                    {n}{' '}
                    <span className="sr-only">
                      {t('techniques.filters.countUnit', { count: n })}
                    </span>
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
          {t('techniques.filters.result', { count, total: techniques.length })}
          {hasFilter(value) ? `: ${summary}` : null}
        </span>
        {hasFilter(value) ? (
          <button
            type="button"
            onClick={() => onChange(EMPTY_FILTER)}
            className="flex min-h-9 items-center gap-1.5 rounded-md px-2.5 font-bold text-primary hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            <X className="size-4" aria-hidden />
            {t('techniques.filters.clear')}
          </button>
        ) : null}
      </div>
    </section>
  );
}

export interface TechniqueSearchFieldProps {
  value: string;
  onChange: (q: string) => void;
  className?: string;
}

/** Searches techniques by any of their names. */
export function TechniqueSearchField({
  value,
  onChange,
  className,
}: TechniqueSearchFieldProps): React.ReactElement {
  const { t } = useTranslation();
  const id = React.useId();
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={id}>{t('techniques.search.label')}</Label>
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
          placeholder={t('techniques.search.placeholder')}
          className="h-11 pl-10"
        />
      </div>
    </div>
  );
}

export interface ActiveTechniqueFiltersProps {
  techniques: readonly Technique[];
  value: TechniqueFilter;
  onChange: (next: TechniqueFilter) => void;
  statusOf?: StatusOf;
}

/**
 * The chosen filters as removable chips with the result count, for small
 * screens where the panel itself sits in a sheet.
 */
export function ActiveTechniqueFilters({
  techniques,
  value,
  onChange,
  statusOf,
}: ActiveTechniqueFiltersProps): React.ReactElement {
  const { t } = useTranslation();
  const { nameOf, groups } = useFilterChoices(statusOf !== undefined);
  const count = filterTechniques(techniques, value, statusOf).length;
  const chosen = groups.flatMap((group) =>
    (value[group] as string[]).map((code) => ({ group, code, name: nameOf(group, code) })),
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
                aria-label={t('techniques.filters.remove', { name: c.name })}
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
        {t('techniques.filters.result', { count, total: techniques.length })}
      </p>
    </div>
  );
}
