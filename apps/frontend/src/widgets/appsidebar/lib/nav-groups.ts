import {
  Award,
  BarChart3,
  BookOpen,
  Bot,
  BrainCircuit,
  Building2,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  Dumbbell,
  FileSpreadsheet,
  FileText,
  Flag,
  GraduationCap,
  History,
  LayoutDashboard,
  LibraryBig,
  Scale,
  ScrollText,
  Swords,
  Tag,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
  type LucideIcon,
  Quote,
} from 'lucide-react';

export interface NavItem {
  to: string;
  icon: LucideIcon;
  labelKey: string;
}

export interface NavGroup {
  key: 'training' | 'teaching' | 'club' | 'federation' | 'system';
  /** The group's heading, which names the role it belongs to. */
  labelKey: string;
  items: NavItem[];
}

/** What the signed-in user is, as far as the navigation needs to know. */
export interface NavContext {
  isSysadmin: boolean;
  /** An instructor in any organisation. */
  isInstructor: boolean;
  /** Holds an active examiner appointment. */
  isExaminer: boolean;
  /** An orgadmin of a club. */
  isClubAdmin: boolean;
  /** An orgadmin of a national or international federation. */
  isFederationAdmin: boolean;
  flags: { trainingLog: boolean; selfTest: boolean; gradings: boolean };
}

const item = (to: string, icon: LucideIcon, labelKey: string): NavItem => ({ to, icon, labelKey });
const when = (condition: boolean, ...items: NavItem[]): NavItem[] => (condition ? items : []);

/**
 * The sidebar's groups, one per role, in order: the user's own training,
 * instructor and examiner, club, federation, system. A page that belongs to
 * several of the user's roles is shown once, in the last (most
 * administrative) of those groups; a group left without items is dropped.
 * Sysadmins see the federation group for every organisation, and the system
 * group. The profile lives in the user menu at the bottom (`NavUser`).
 *
 * Showing a link is not authorisation: every page and endpoint checks again.
 */
export function buildNavGroups(ctx: NavContext): NavGroup[] {
  const { flags } = ctx;
  const federation = ctx.isFederationAdmin || ctx.isSysadmin;

  const requirements = [
    item('/admin/requirement-sets', ClipboardList, 'nav.adminRequirementSets'),
    item('/admin/rank-requirements', ClipboardCheck, 'nav.adminRankRequirements'),
  ];
  const organisationAdmin = [
    ...when(
      flags.gradings,
      item('/admin/grading-results', FileSpreadsheet, 'nav.adminGradingResults'),
    ),
    ...requirements,
    item('/admin/legal-documents', Scale, 'nav.adminLegalDocuments'),
    item('/pending-operations', Bot, 'nav.pendingOperations'),
  ];

  const groups: NavGroup[] = [
    {
      key: 'training',
      labelKey: 'nav.group.training',
      items: [
        item('/dashboard', LayoutDashboard, 'nav.dashboard'),
        item('/progression', TrendingUp, 'nav.progression'),
        item('/grading-history', ScrollText, 'nav.gradingHistory'),
        item('/techniques', Swords, 'nav.techniques'),
        item('/patterns', BookOpen, 'nav.patterns'),
        ...when(flags.trainingLog, item('/training', Dumbbell, 'nav.training')),
        ...when(flags.selfTest, item('/self-test', BrainCircuit, 'nav.selfTest')),
        ...when(flags.gradings, item('/gradings', CalendarDays, 'nav.gradings')),
      ],
    },
    {
      key: 'teaching',
      labelKey: 'nav.group.teaching',
      items: [
        ...when(ctx.isInstructor, item('/students', GraduationCap, 'nav.students')),
        ...when(
          ctx.isExaminer && flags.gradings,
          item('/gradings/conditions', ClipboardCheck, 'nav.gradingConditions'),
        ),
        ...when(ctx.isInstructor, ...requirements),
      ],
    },
    {
      key: 'club',
      labelKey: 'nav.group.club',
      items: [
        ...when(
          ctx.isClubAdmin,
          item('/my-organisation', Building2, 'nav.myClub'),
          ...organisationAdmin,
        ),
        // The club's dashboard quotes: its orgadmins and instructors.
        ...when(ctx.isClubAdmin || ctx.isInstructor, item('/club/quotes', Quote, 'nav.clubQuotes')),
      ],
    },
    {
      key: 'federation',
      labelKey: 'nav.group.federation',
      items: [
        ...when(ctx.isFederationAdmin, item('/my-organisation', Building2, 'nav.myFederation')),
        ...when(
          federation && flags.gradings,
          item('/admin/grading-examiners', UserCheck, 'nav.adminGradingExaminers'),
        ),
        ...when(federation, ...organisationAdmin),
      ],
    },
    {
      key: 'system',
      labelKey: 'nav.group.system',
      items: when(
        ctx.isSysadmin,
        item('/students', GraduationCap, 'nav.students'),
        item('/admin/users', Users, 'nav.adminUsers'),
        item('/admin/organisations', Building2, 'nav.adminOrganisations'),
        item('/admin/belt-catalog', Award, 'nav.adminBeltCatalog'),
        item('/admin/quotes', Quote, 'nav.systemQuotes'),
        item('/admin/techniques', Wrench, 'nav.adminTechniques'),
        item('/admin/patterns', LibraryBig, 'nav.adminPatterns'),
        item('/admin/labels', Tag, 'nav.adminLabels'),
        item('/admin/feature-flags', Flag, 'nav.adminFeatureFlags'),
        item('/admin/statistics', BarChart3, 'nav.statistics'),
        item('/admin/audit-log', History, 'nav.adminAuditLog'),
        item('/admin/system-docs', FileText, 'nav.adminSystemDocs'),
      ),
    },
  ];

  // Each page once, in the last group that offers it.
  const lastGroup = new Map<string, number>();
  groups.forEach((g, i) => g.items.forEach((it) => lastGroup.set(it.to, i)));
  return groups
    .map((g, i) => ({ ...g, items: g.items.filter((it) => lastGroup.get(it.to) === i) }))
    .filter((g) => g.items.length > 0);
}

/** The item a path belongs to: the one whose `to` is its longest prefix. */
export function activeItem(groups: NavGroup[], pathname: string): string | undefined {
  let best: string | undefined;
  for (const g of groups) {
    for (const { to } of g.items) {
      if ((pathname === to || pathname.startsWith(`${to}/`)) && to.length > (best?.length ?? 0)) {
        best = to;
      }
    }
  }
  return best;
}
