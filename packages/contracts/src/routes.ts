/**
 * Typed route path constants shared by frontend (fetch/TanStack Query) and
 * backend (controller path discovery, e2e tests). Functions are used for
 * parameterised paths so call sites get a typed `id`.
 */

export const AuthRoutes = {
  base: '/api/auth',
  signIn: '/api/auth/sign-in/email',
  signUp: '/api/auth/sign-up/email',
  signOut: '/api/auth/sign-out',
  session: '/api/auth/get-session',
} as const;

/**
 * Self-service account actions handled by NestJS. Deliberately NOT under
 * `/api/auth/*` — better-auth's handler owns that prefix as a catch-all and
 * would 404 any path it does not recognise.
 */
export const AccountRoutes = {
  setPassword: '/api/account/set-password',
  signInProviders: '/api/account/sign-in-providers',
  acceptWithGoogle: '/api/account/accept-with-google',
} as const;

export const RegistrationRoutes = {
  register: '/api/registration',
  federations: '/api/registration/federations',
  legalTexts: '/api/registration/legal-texts',
  googleIntent: '/api/registration/google-intent',
  /** Delete the signed-in user's own account. */
  ownAccount: '/api/account',
} as const;

export const TrainingLogRoutes = {
  sessions: '/api/training-sessions',
  session: (id: string) => `/api/training-sessions/${id}` as const,
  goal: '/api/training-goals/me',
} as const;

export const GuidedTourRoutes = {
  list: '/api/me/tours',
  one: (tourId: string) => `/api/me/tours/${tourId}` as const,
} as const;

export const ClubJoinRequestRoutes = {
  clubs: '/api/club-join-requests/clubs',
  mine: '/api/club-join-requests/mine',
  create: '/api/club-join-requests',
  pending: '/api/club-join-requests/pending',
  cancel: (id: string) => `/api/club-join-requests/${id}` as const,
  approve: (id: string) => `/api/club-join-requests/${id}/approve` as const,
  decline: (id: string) => `/api/club-join-requests/${id}/decline` as const,
} as const;

export const GradingEventRoutes = {
  list: '/api/grading-events',
  next: '/api/grading-events/next',
  organisers: '/api/grading-events/organisers',
  one: (id: string) => `/api/grading-events/${id}` as const,
  candidates: (id: string) => `/api/grading-events/${id}/candidates` as const,
  enrolments: (id: string) => `/api/grading-events/${id}/enrolments` as const,
  enrolment: (id: string, enrolmentId: string) =>
    `/api/grading-events/${id}/enrolments/${enrolmentId}` as const,
  examiners: (id: string) => `/api/grading-events/${id}/examiners` as const,
  examinerCandidates: (id: string) => `/api/grading-events/${id}/examiner-candidates` as const,
  result: (enrolmentId: string) => `/api/grading-enrolments/${enrolmentId}/result` as const,
} as const;

/** Guest enrolment through a grading's shared link (plan 2026-12-19-guest-grading-enrolment). */
export const GradingGuestRoutes = {
  form: (token: string) => `/api/grading-guest/form/${encodeURIComponent(token)}` as const,
  confirm: '/api/grading-guest/confirm',
  manage: (token: string) => `/api/grading-guest/manage/${encodeURIComponent(token)}` as const,
  link: (eventId: string) => `/api/grading-events/${eventId}/guest-link` as const,
  applications: (eventId: string) => `/api/grading-events/${eventId}/guest-applications` as const,
  decide: (
    eventId: string,
    applicationId: string,
    action: 'approve' | 'decline' | 'resend-result',
  ) => `/api/grading-events/${eventId}/guest-applications/${applicationId}/${action}` as const,
  claims: '/api/me/guest-gradings',
  claim: (applicationId: string) => `/api/me/guest-gradings/${applicationId}/claim` as const,
} as const;

export const GradingProtocolRoutes = {
  forEnrolment: (enrolmentId: string) =>
    `/api/grading-enrolments/${enrolmentId}/protocols` as const,
  form: (enrolmentId: string) => `/api/grading-enrolments/${enrolmentId}/protocol-form` as const,
  one: (id: string) => `/api/grading-protocols/${id}` as const,
  mark: (id: string, checkpointKey: string) =>
    `/api/grading-protocols/${id}/marks/${encodeURIComponent(checkpointKey)}` as const,
  lock: (id: string) => `/api/grading-protocols/${id}/lock` as const,
  approve: (id: string) => `/api/grading-protocols/${id}/approve` as const,
} as const;

export const GradingConditionRoutes = {
  list: '/api/grading-conditions',
  resolve: (id: string) => `/api/grading-conditions/${id}/resolve` as const,
} as const;

export const GradingResultRoutes = {
  list: '/api/grading-results',
  csv: '/api/grading-results/csv',
  organisations: '/api/grading-results/organisations',
} as const;

export const GradingExaminerRoutes = {
  list: '/api/grading-examiners',
  federations: '/api/grading-examiners/federations',
  candidates: '/api/grading-examiners/candidates',
  mine: '/api/grading-examiners/mine',
  one: (id: string) => `/api/grading-examiners/${id}` as const,
} as const;

export const AccountExportRoutes = {
  export: '/api/account/export',
} as const;

export const LegalRoutes = {
  published: '/api/legal/published',
  invitation: '/api/legal/invitation',
  documents: '/api/legal-documents',
  document: (id: string) => `/api/legal-documents/${id}` as const,
  versions: (documentId: string) => `/api/legal-documents/${documentId}/versions` as const,
  version: (versionId: string) => `/api/legal-documents/versions/${versionId}` as const,
  translation: (versionId: string, locale: string) =>
    `/api/legal-documents/versions/${versionId}/translations/${locale}` as const,
  publish: (versionId: string) => `/api/legal-documents/versions/${versionId}/publish` as const,
} as const;

export const UsersRoutes = {
  base: '/api/users',
  me: '/api/users/me',
  byId: (id: string) => `/api/users/${id}` as const,
  invite: '/api/users/invite',
  add: '/api/users/add',
  deactivate: (id: string) => `/api/users/${id}/deactivate` as const,
  reactivate: (id: string) => `/api/users/${id}/reactivate` as const,
  sendPasswordReset: (id: string) => `/api/users/${id}/send-password-reset` as const,
  meProfile: '/api/users/me/profile',
  profileById: (id: string) => `/api/users/${id}/profile` as const,
} as const;

export const HealthRoute = '/api/health' as const;

export const OrganisationsRoutes = {
  base: '/api/admin/organisations',
  byId: (id: string) => `/api/admin/organisations/${id}` as const,
  /** PUT: set or remove a Swedish club's SB&K number. */
  sbkId: (id: string) => `/api/admin/organisations/${id}/sbk-id` as const,
  /** GET: the clubs anywhere below an organisation. */
  clubsBelow: (id: string) => `/api/admin/organisations/${id}/clubs` as const,
} as const;

export const AuditLogRoutes = {
  base: '/api/admin/audit-log',
} as const;

export const MembershipsRoutes = {
  base: '/api/memberships',
  byId: (id: string) => `/api/memberships/${id}` as const,
} as const;

export const BeltSystemsRoutes = {
  base: '/api/belt-systems',
  byId: (id: string) => `/api/belt-systems/${id}` as const,
} as const;

export const BeltRanksRoutes = {
  base: '/api/ranks',
  byId: (id: string) => `/api/ranks/${id}` as const,
  /** PUT the picture itself (body = the file, Content-Type = its type); DELETE removes it. */
  image: (id: string) => `/api/ranks/${id}/image` as const,
} as const;

export const QuotesRoutes = {
  /** GET with organisationId or scope=system; POST with the same query. */
  list: '/api/quotes',
  byId: (id: string) => `/api/quotes/${id}` as const,
  /** PUT the picture itself (body = the file); DELETE removes it. */
  background: (id: string) => `/api/quotes/${id}/background` as const,
  /** GET ?lang= — a random quote for the dashboard. */
  random: '/api/quotes/random',
  /** GET — the clubs the caller may manage quotes for. */
  clubs: '/api/quotes/clubs',
  /** GET / PUT — a club's quote settings (`?organisationId=`). */
  settings: '/api/quotes/settings',
  /** GET — the scope's quotes as a file (`?scope=system` or `?organisationId=`). */
  export: '/api/quotes/export',
  /** POST — a batch of a file's quotes, added to the scope. */
  import: '/api/quotes/import',
} as const;

export const DashboardRoutes = {
  /** GET — what needs the caller's attention (counts and links). */
  attention: '/api/dashboard/attention',
} as const;

export const FilesRoutes = {
  /** GET a stored file's content, with a session; private files are only read here. */
  byId: (id: string) => `/api/files/${id}` as const,
} as const;

export const ShogoTitlesRoutes = {
  base: '/api/shogo-titles',
  byCode: (code: string) => `/api/shogo-titles/${code}` as const,
  /** PUT the belt picture itself (body = the file, Content-Type = its type); DELETE removes it. */
  image: (code: string) => `/api/shogo-titles/${code}/image` as const,
} as const;

export const RankHistoryRoutes = {
  byUser: (userId: string) => `/api/rank-history/${userId}` as const,
  byId: (id: string) => `/api/rank-history/${id}` as const,
  verify: (id: string) => `/api/rank-history/${id}/verify` as const,
  unverify: (id: string) => `/api/rank-history/${id}/unverify` as const,
  unifiedForUser: (userId: string) => `/api/grading-events/history/${userId}` as const,
} as const;

export const PublicRoutes = {
  rankBySlug: (slug: string) => `/api/public/ranks/${slug}` as const,
} as const;

export const FeedbackRoutes = {
  /** GET ?entityType=&entityId=&studentId= → thread | null. */
  threads: '/api/feedback/threads',
  /** GET → threads[] for a single student. */
  threadsByStudent: (studentId: string) => `/api/feedback/threads/student/${studentId}` as const,
  /** GET → comments[] for one thread. POST → create comment. */
  threadComments: (threadId: string) => `/api/feedback/threads/${threadId}/comments` as const,
  /** POST → upsert per-(thread, user) last-read timestamp. */
  threadRead: (threadId: string) => `/api/feedback/threads/${threadId}/read` as const,
  /** PATCH / DELETE on a single comment (author + 24h window). */
  commentById: (commentId: string) => `/api/feedback/comments/${commentId}` as const,
  /** PUT (upsert-replace) / DELETE the actor's reaction on a comment. */
  commentReactions: (commentId: string) => `/api/feedback/comments/${commentId}/reactions` as const,
  /** GET → { count } of threads with unread visible comments for the actor. */
  unreadCount: '/api/feedback/unread-count',
  /** GET → inbox: threads with unread activity, with student name + context label prejoined. */
  inbox: '/api/feedback/inbox',
} as const;

export const RequirementSetsRoutes = {
  base: '/api/requirement-sets',
  byId: (id: string) => `/api/requirement-sets/${id}` as const,
  activate: (id: string) => `/api/requirement-sets/${id}/activate` as const,
  deactivate: (id: string) => `/api/requirement-sets/${id}/deactivate` as const,
  clone: (id: string) => `/api/requirement-sets/${id}/clone` as const,
} as const;

export const RankRequirementsRoutes = {
  byRankId: (rankId: string) => `/api/requirements/${rankId}` as const,
} as const;

export const PendingOperationsRoutes = {
  base: '/api/pending-operations',
  approve: (id: string) => `/api/pending-operations/${id}/approve` as const,
  reject: (id: string) => `/api/pending-operations/${id}/reject` as const,
} as const;
