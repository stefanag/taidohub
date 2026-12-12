import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useMyToursQuery, useSetTourStatus } from '../model/queries.js';
import { availableTours, TOURS, type TourAudience } from '../model/tours.js';
import { useGuidedTour, useTourFlags } from '../model/use-guided-tour.js';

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
 * Offers one tour per page load: getting started first, to a signed-in user
 * who has neither finished nor declined its current version, and after that
 * the tour for each role they hold (`audience`), in sidebar order. It never
 * starts a tour by itself. The app layout leaves it out while a sysadmin is
 * impersonating someone (`impersonating`), so the answer is never recorded
 * on another user's behalf.
 */
export function TourOffer({
  impersonating,
  audience,
}: {
  impersonating: boolean;
  audience: TourAudience;
}): React.ReactElement | null {
  const { t } = useTranslation();
  const enabled = useFeatureFlag('guided-tour');
  const active = enabled && !impersonating;
  const { data: tours, isSuccess } = useMyToursQuery(active);
  const setStatus = useSetTourStatus();
  const { start } = useGuidedTour(audience);
  const flags = useTourFlags();
  const [answered, setAnswered] = React.useState(false);

  const offered = availableTours(audience, flags)
    .map((id) => TOURS[id])
    .find((tour) => {
      const done = tours?.find((d) => d.tourId === tour.id);
      return !done || done.version < tour.version;
    });
  if (!active || !isSuccess || answered || !offered) return null;
  const texts = offered.id === 'getting-started' ? 'tour.offer' : `tour.offer.${offered.id}`;

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : decline())}>
      <DialogContent data-testid="tour-offer" data-tour-id={offered.id}>
        <DialogHeader>
          <DialogTitle>{t(`${texts}.title`)}</DialogTitle>
          <DialogDescription>{t(`${texts}.description`)}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={decline}>
            {t('tour.offer.notNow')}
          </Button>
          <Button
            onClick={() => {
              setAnswered(true);
              start(offered.id);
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
    setStatus.mutate({ tourId: offered!.id, version: offered!.version, status: 'dismissed' });
  }
}
