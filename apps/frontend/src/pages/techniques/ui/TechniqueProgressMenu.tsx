import { PROGRESS_STATUSES, type Progress, type ProgressStatus } from '@repo/contracts/progress';
import { ChevronDown } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useUpsertTechniqueProgressMutation } from '@/entities/progress';
import { useErrorMessage } from '@/shared/api';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  ProgressPill,
  progressStatusLabelKey,
} from '@/shared/ui';

export interface TechniqueProgressMenuProps {
  techniqueId: string;
  /** Names the technique for screen readers. */
  techniqueName: string;
  /** The user's progress row for it; undefined when there is none yet (not started). */
  progress: Progress | undefined;
}

/**
 * The user's progress on a technique as a pill that opens a menu of the four
 * levels; the chosen level is saved at once. Notes and the practice date are
 * kept as they are (they are edited in the progress dialog).
 */
export function TechniqueProgressMenu({
  techniqueId,
  techniqueName,
  progress,
}: TechniqueProgressMenuProps): React.ReactElement {
  const { t } = useTranslation();
  const toMessage = useErrorMessage();
  const upsert = useUpsertTechniqueProgressMutation();
  const current: ProgressStatus = upsert.isPending
    ? upsert.variables.input.status
    : (progress?.status ?? 'not_started');

  const choose = (status: string) => {
    if (status === current) return;
    upsert.mutate({
      id: techniqueId,
      input: {
        status: status as ProgressStatus,
        studentNotes: progress?.studentNotes ?? '',
        lastPracticedAt: progress?.lastPracticedAt ?? null,
      },
    });
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <ProgressPill
            status={current}
            className="h-9"
            aria-label={t('techniques.progressMenu.trigger', {
              name: techniqueName,
              status: t(progressStatusLabelKey(current)),
            })}
            trailing={<ChevronDown className="size-4" aria-hidden />}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuLabel>{t('techniques.progressMenu.title')}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={current} onValueChange={choose}>
            {PROGRESS_STATUSES.map((status) => (
              <DropdownMenuRadioItem key={status} value={status} className="min-h-10">
                {t(progressStatusLabelKey(status))}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {upsert.isError ? (
        <p role="alert" className="m-0 text-xs text-error">
          {toMessage(upsert.error)}
        </p>
      ) : null}
    </div>
  );
}
