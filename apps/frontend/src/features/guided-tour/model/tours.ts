import { type TourId } from '@repo/contracts/guided-tours';

/**
 * The tours as data. A step points at a `data-tour="<anchor>"` element, or
 * at nothing (a centred card). A step with a `path` opens that page first.
 * `when` leaves a step out while its feature is off. Texts are
 * `tour.<tour>.<step>.title|body` in the locale files.
 *
 * Raising `version` offers the tour again to everyone who has finished or
 * declined an older version: do it when the steps change noticeably.
 */
export type TourFlag = 'grading-events' | 'help';

export interface TourStepSpec {
  id: string;
  anchor?: string;
  /** In the sidebar, which is hidden on small screens: shown as a card there. */
  inSidebar?: boolean;
  path?: string;
  when?: TourFlag;
}

export interface TourSpec {
  id: TourId;
  version: number;
  steps: readonly TourStepSpec[];
}

export const GETTING_STARTED: TourSpec = {
  id: 'getting-started',
  version: 1,
  steps: [
    { id: 'welcome' },
    { id: 'menu', anchor: 'nav-training', inSidebar: true },
    { id: 'dashboard', anchor: 'page-dashboard', path: '/dashboard' },
    { id: 'progression', anchor: 'page-progression', path: '/progression' },
    { id: 'gradings', anchor: 'page-gradings', path: '/gradings', when: 'grading-events' },
    { id: 'help', anchor: 'help-button', when: 'help' },
    { id: 'userMenu', anchor: 'user-menu', inSidebar: true },
    { id: 'done' },
  ],
};

export const TOURS: Readonly<Record<TourId, TourSpec>> = { 'getting-started': GETTING_STARTED };
