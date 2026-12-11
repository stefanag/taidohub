import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useMyToursQuery, useSetTourStatus } from '../model/queries.js';
import { GETTING_STARTED } from '../model/tours.js';
import { useGuidedTour } from '../model/use-guided-tour.js';

import { useFeatureFlag } from '@/shared/lib/feature-flags';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui';

/**
 * Offers the getting-started tour once: to a signed-in user who has neither
 * finished nor declined its current version. It never starts by itself.
 * The app layout leaves it out while a sysadmin is impersonating someone
 * (`impersonating`), so the answer is never recorded on another user's behalf.
 */
export function TourOffer({
  impersonating,
}: {
  impersonating: boolean;
}): React.ReactElement | null {
  const { t } = useTranslation();
  const enabled = useFeatureFlag('guided-tour');
  const active = enabled && !impersonating;
  const { data: tours, isSuccess } = useMyToursQuery(active);
  const setStatus = useSetTourStatus();
  const { start } = useGuidedTour();
  const [answered, setAnswered] = React.useState(false);

  const done = tours?.find((tour) => tour.tourId === GETTING_STARTED.id);
  const open =
    active && isSuccess && !answered && (!done || done.version < GETTING_STARTED.version);
  if (!open) return null;

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : decline())}>
      <DialogContent data-testid="tour-offer">
        <DialogHeader>
          <DialogTitle>{t('tour.offer.title')}</DialogTitle>
          <DialogDescription>{t('tour.offer.description')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={decline}>
            {t('tour.offer.notNow')}
          </Button>
          <Button
            onClick={() => {
              setAnswered(true);
              start(GETTING_STARTED.id);
            }}
          >
            {t('tour.offer.start')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  function decline(): void {
    setAnswered(true);
    setStatus.mutate({
      tourId: GETTING_STARTED.id,
      version: GETTING_STARTED.version,
      status: 'dismissed',
    });
  }
}
