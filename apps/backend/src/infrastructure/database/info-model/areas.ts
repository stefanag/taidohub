/**
 * Groups the Drizzle schema files into the areas of the information model.
 * One diagram per area keeps each readable; 50-odd tables in one diagram are
 * not. Every file in `schema/` (except the barrel) must be listed here:
 * `info-model.spec.ts` fails on a new file, so it gets a deliberate place.
 */
export interface InfoModelArea {
  id: string;
  title: string;
  description: string;
  files: readonly string[];
}

export const INFO_MODEL_AREAS: readonly InfoModelArea[] = [
  {
    id: 'identity',
    title: 'Identity and access',
    description:
      'Users and their better-auth sessions, accounts and verification tokens, the profile, the guided tours each user has finished or declined, and the OAuth tables behind the MCP server.',
    files: ['users.ts', 'user-profile.ts', 'oauth.ts', 'guided-tours.ts'],
  },
  {
    id: 'organisations',
    title: 'Organisations and memberships',
    description:
      'The organisation tree from international federation down to club, who belongs where in which role, and requests to join a club.',
    files: ['organisations.ts', 'memberships.ts', 'club-join-requests.ts'],
  },
  {
    id: 'ranks',
    title: 'Ranks and titles',
    description: 'Belt systems and their ranks, shogo titles, and each user’s rank history.',
    files: ['belt-systems.ts', 'belt-ranks.ts', 'shogo-titles.ts', 'rank-history.ts'],
  },
  {
    id: 'curriculum',
    title: 'Techniques, patterns and labels',
    description:
      'The practised content: techniques and patterns, their classification categories, and the tags and categories users attach to them.',
    files: ['classification-category.ts', 'technique.ts', 'pattern.ts', 'labels.ts'],
  },
  {
    id: 'grading-requirements',
    title: 'Grading requirements',
    description:
      'Requirement sets and what each rank requires, per age group: techniques, patterns, hokei groups and the scalar requirements.',
    files: ['grading-requirements.ts'],
  },
  {
    id: 'progress',
    title: 'Progress and training',
    description:
      'Students’ progress on content, instructor feedback, the training log, and operations proposed through MCP awaiting approval.',
    files: ['user-content-progress.ts', 'feedback.ts', 'training-log.ts', 'pending-operations.ts'],
  },
  {
    id: 'gradings',
    title: 'Grading events',
    description:
      'Gradings set by a club or federation, the ranks that can be graded to there, and who is enrolled.',
    files: ['grading-events.ts'],
  },
  {
    id: 'legal',
    title: 'Legal documents',
    description:
      'Terms, privacy notices and the cookie policy: their versions and translations, and who acknowledged which.',
    files: ['legal-documents.ts'],
  },
  {
    id: 'platform',
    title: 'Platform',
    description:
      'The audit log, feature flags, uploaded files, dashboard quotes, and the current and monthly statistics.',
    files: ['audit-log.ts', 'feature-flag.ts', 'files.ts', 'quotes.ts', 'statistics.ts'],
  },
];
