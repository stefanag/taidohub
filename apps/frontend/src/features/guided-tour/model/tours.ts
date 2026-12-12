import { TOUR_IDS, type TourId } from '@repo/contracts/guided-tours';

/**
 * The tours as data. A step points at a `data-tour="<anchor>"` element, or
 * at nothing (a centred card). A step with a `path` opens that page first.
 * `when` leaves a step out while its feature is off, `role` while the user
 * holds none of those roles. Texts are `tour.<tour>.<step>.title|body` in
 * the locale files.
 *
 * Getting started is for everyone; each role tour is for the users who see
 * that role's group in the sidebar (`audience`), mirroring `buildNavGroups`.
 * Showing a tour is not authorisation: every page checks again.
 *
 * Raising `version` offers the tour again to everyone who has finished or
 * declined an older version: do it when the steps change noticeably.
 */
export type TourFlag = 'grading-events' | 'help';
export type TourFlags = Readonly<Record<TourFlag, boolean>>;

/** The user's roles, as the sidebar works them out. */
export interface TourAudience {
  isSysadmin: boolean;
  isInstructor: boolean;
  isExaminer: boolean;
  isClubAdmin: boolean;
  isFederationAdmin: boolean;
}
export type TourRole = keyof TourAudience;

export const NO_ROLES: TourAudience = {
  isSysadmin: false,
  isInstructor: false,
  isExaminer: false,
  isClubAdmin: false,
  isFederationAdmin: false,
};

export interface TourStepSpec {
  id: string;
  anchor?: string;
  /** In the sidebar, which is hidden on small screens: shown as a card there. */
  inSidebar?: boolean;
  path?: string;
  when?: TourFlag;
  /** Shown only to users with any of these roles. */
  role?: readonly TourRole[];
}

export interface TourSpec {
  id: TourId;
  version: number;
  /** Offered only to users with any of these roles; none means everyone. */
  audience?: readonly TourRole[];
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

export const TEACHING: TourSpec = {
  id: 'teaching',
  version: 1,
  audience: ['isInstructor', 'isExaminer'],
  steps: [
    { id: 'welcome' },
    { id: 'menu', anchor: 'nav-teaching', inSidebar: true },
    { id: 'students', anchor: 'page-students', path: '/students', role: ['isInstructor'] },
    {
      id: 'conditions',
      anchor: 'page-grading-conditions',
      path: '/gradings/conditions',
      role: ['isExaminer'],
      when: 'grading-events',
    },
    {
      id: 'requirements',
      anchor: 'page-requirement-sets',
      path: '/admin/requirement-sets',
      role: ['isInstructor'],
    },
    { id: 'done' },
  ],
};

export const CLUB: TourSpec = {
  id: 'club',
  version: 1,
  audience: ['isClubAdmin'],
  steps: [
    { id: 'welcome' },
    { id: 'menu', anchor: 'nav-club', inSidebar: true },
    { id: 'organisation', anchor: 'page-my-organisation', path: '/my-organisation' },
    {
      id: 'report',
      anchor: 'page-grading-report',
      path: '/admin/grading-results',
      when: 'grading-events',
    },
    { id: 'requirements', anchor: 'page-requirement-sets', path: '/admin/requirement-sets' },
    { id: 'legal', anchor: 'page-legal-documents', path: '/admin/legal-documents' },
    { id: 'pending', anchor: 'page-pending-operations', path: '/pending-operations' },
    { id: 'done' },
  ],
};

export const FEDERATION: TourSpec = {
  id: 'federation',
  version: 1,
  audience: ['isFederationAdmin', 'isSysadmin'],
  steps: [
    { id: 'welcome' },
    { id: 'menu', anchor: 'nav-federation', inSidebar: true },
    {
      id: 'organisation',
      anchor: 'page-my-organisation',
      path: '/my-organisation',
      role: ['isFederationAdmin'],
    },
    {
      id: 'examiners',
      anchor: 'page-grading-examiners',
      path: '/admin/grading-examiners',
      when: 'grading-events',
    },
    {
      id: 'report',
      anchor: 'page-grading-report',
      path: '/admin/grading-results',
      when: 'grading-events',
    },
    { id: 'requirements', anchor: 'page-requirement-sets', path: '/admin/requirement-sets' },
    { id: 'legal', anchor: 'page-legal-documents', path: '/admin/legal-documents' },
    { id: 'done' },
  ],
};

export const SYSTEM: TourSpec = {
  id: 'system',
  version: 1,
  audience: ['isSysadmin'],
  steps: [
    { id: 'welcome' },
    { id: 'menu', anchor: 'nav-system', inSidebar: true },
    { id: 'users', anchor: 'page-users', path: '/admin/users' },
    { id: 'organisations', anchor: 'page-organisations', path: '/admin/organisations' },
    { id: 'flags', anchor: 'page-feature-flags', path: '/admin/feature-flags' },
    { id: 'auditLog', anchor: 'page-audit-log', path: '/admin/audit-log' },
    { id: 'docs', anchor: 'page-system-docs', path: '/admin/system-docs' },
    { id: 'done' },
  ],
};

export const TOURS: Readonly<Record<TourId, TourSpec>> = {
  'getting-started': GETTING_STARTED,
  teaching: TEACHING,
  club: CLUB,
  federation: FEDERATION,
  system: SYSTEM,
};

const holdsAny = (audience: TourAudience, roles: readonly TourRole[] | undefined): boolean =>
  roles === undefined || roles.some((role) => audience[role]);

/** The steps of a tour this user sees, given their roles and the features that are on. */
export function tourSteps(
  tour: TourSpec,
  audience: TourAudience,
  flags: TourFlags,
): TourStepSpec[] {
  return tour.steps.filter((s) => (s.when ? flags[s.when] : true) && holdsAny(audience, s.role));
}

/**
 * The tours this user can take, getting started first: a role tour needs one
 * of its roles and at least one of its pages left after filtering.
 */
export function availableTours(audience: TourAudience, flags: TourFlags): TourId[] {
  return TOUR_IDS.filter((id) => {
    const tour = TOURS[id];
    if (!tour.audience) return true;
    return (
      holdsAny(audience, tour.audience) &&
      tourSteps(tour, audience, flags).some((s) => s.path !== undefined)
    );
  });
}
