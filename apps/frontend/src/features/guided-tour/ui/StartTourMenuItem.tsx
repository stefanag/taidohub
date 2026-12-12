import { Compass } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { availableTours, type TourAudience } from '../model/tours.js';
import { useGuidedTour, useTourFlags } from '../model/use-guided-tour.js';

import { useFeatureFlag } from '@/shared/lib/feature-flags';
import {
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/shared/ui';

/**
 * "Tour" in the user menu. With only getting started available it starts
 * that tour; with role tours too (`audience`) it opens a submenu with one
 * entry per tour. `onStart` runs first, so the caller can close what would
 * cover the tour (the mobile sidebar).
 */
export function StartTourMenuItem({
  audience,
  onStart,
}: {
  audience: TourAudience;
  onStart?: () => void;
}): React.ReactElement | null {
  const { t } = useTranslation();
  const enabled = useFeatureFlag('guided-tour');
  const flags = useTourFlags();
  const { start } = useGuidedTour(audience);
  if (!enabled) return null;
  const tours = availableTours(audience, flags);

  if (tours.length === 1) {
    return (
      <DropdownMenuItem
        onSelect={() => {
          onStart?.();
          start(tours[0]!);
        }}
        data-testid="start-tour"
      >
        <Compass />
        {t('tour.menuItem')}
      </DropdownMenuItem>
    );
  }

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger data-testid="start-tour">
        <Compass />
        {t('tour.menuItem')}
      </DropdownMenuSubTrigger>
      <DropdownMenuPortal>
        <DropdownMenuSubContent>
          {tours.map((id) => (
            <DropdownMenuItem
              key={id}
              onSelect={() => {
                onStart?.();
                start(id);
              }}
              data-testid={`start-tour-${id}`}
            >
              {t(`tour.names.${id}`)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuPortal>
    </DropdownMenuSub>
  );
}
