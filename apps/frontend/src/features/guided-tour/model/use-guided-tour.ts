import { type TourId } from '@repo/contracts/guided-tours';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { runTour, type RunStep } from '../lib/run-tour.js';

import { useSetTourStatus } from './queries.js';
import { TOURS, type TourFlag } from './tours.js';

import { useFeatureFlag } from '@/shared/lib/feature-flags';

const SMALL_SCREEN = '(max-width: 767px)';

/**
 * Starts a tour and records how it ended. Steps whose feature is off are
 * left out; steps in the sidebar become centred cards on small screens,
 * where the sidebar is hidden.
 */
export function useGuidedTour(): { start: (tourId: TourId) => void } {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const router = useRouter();
  const setStatus = useSetTourStatus();
  const flags: Record<TourFlag, boolean> = {
    'grading-events': useFeatureFlag('grading-events'),
    help: useFeatureFlag('help'),
  };
  const start = (tourId: TourId): void => {
    const tour = TOURS[tourId];
    const small =
      typeof window.matchMedia === 'function' && window.matchMedia(SMALL_SCREEN).matches;
    const steps: RunStep[] = tour.steps
      .filter((s) => (s.when ? flags[s.when] : true))
      .map((s) => ({
        ...(s.anchor && !(s.inSidebar && small) ? { element: `[data-tour="${s.anchor}"]` } : {}),
        ...(s.path ? { path: s.path } : {}),
        title: t(`tour.${tourId}.${s.id}.title`),
        body: t(`tour.${tourId}.${s.id}.body`),
      }));
    // The tour outlives the button that started it (a menu item unmounts as
    // its menu closes); runTour itself stops a tour that is already running.
    runTour({
      steps,
      labels: {
        next: t('tour.next'),
        previous: t('tour.previous'),
        done: t('tour.done'),
        close: t('tour.close'),
        progress: t('tour.progress', { current: '{{current}}', total: '{{total}}' }),
      },
      navigate: (to) => void navigate({ to }),
      currentPath: () => router.state.location.pathname,
      onEnd: (status) => setStatus.mutate({ tourId, version: tour.version, status }),
    });
  };

  return { start };
}
