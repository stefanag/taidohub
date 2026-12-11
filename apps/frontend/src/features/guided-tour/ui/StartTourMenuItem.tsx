import { Compass } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { GETTING_STARTED } from '../model/tours.js';
import { useGuidedTour } from '../model/use-guided-tour.js';

import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { DropdownMenuItem } from '@/shared/ui';

/**
 * "Tour" in the user menu: starts the getting-started tour again. `onStart`
 * runs first, so the caller can close what would cover the tour (the mobile
 * sidebar).
 */
export function StartTourMenuItem({
  onStart,
}: {
  onStart?: () => void;
}): React.ReactElement | null {
  const { t } = useTranslation();
  const enabled = useFeatureFlag('guided-tour');
  const { start } = useGuidedTour();
  if (!enabled) return null;
  return (
    <DropdownMenuItem
      onSelect={() => {
        onStart?.();
        start(GETTING_STARTED.id);
      }}
      data-testid="start-tour"
    >
      <Compass />
      {t('tour.menuItem')}
    </DropdownMenuItem>
  );
}
