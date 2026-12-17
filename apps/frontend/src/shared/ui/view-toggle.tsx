import { LayoutGrid, List } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import type { ListView } from '@/shared/lib/view-preference';

import { cn } from '@/shared/lib/utils';

export type { ListView };

export interface ViewToggleProps {
  value: ListView;
  onChange: (view: ListView) => void;
  className?: string;
}

const VIEWS: { view: ListView; icon: typeof List; labelKey: string }[] = [
  { view: 'list', icon: List, labelKey: 'common.view.list' },
  { view: 'grid', icon: LayoutGrid, labelKey: 'common.view.grid' },
];

/**
 * Chooses between a list and a grid of cards. Two pressed-state buttons in a
 * group named "Show as"; on narrow screens only their icons show.
 */
export function ViewToggle({ value, onChange, className }: ViewToggleProps): React.ReactElement {
  const { t } = useTranslation();
  return (
    <div
      role="group"
      aria-label={t('common.view.label')}
      className={cn('flex gap-1 rounded-lg bg-surface-variant p-1', className)}
    >
      {VIEWS.map(({ view, icon: Icon, labelKey }) => {
        const on = value === view;
        return (
          <button
            key={view}
            type="button"
            aria-pressed={on}
            aria-label={t(labelKey)}
            onClick={() => onChange(view)}
            className={cn(
              'flex h-9 min-w-10 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
              on
                ? 'bg-surface-container-lowest text-primary shadow-sm'
                : 'text-on-surface-variant hover:bg-surface-container',
            )}
          >
            <Icon className="size-4" aria-hidden />
            <span aria-hidden className="hidden sm:inline">
              {t(labelKey)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
