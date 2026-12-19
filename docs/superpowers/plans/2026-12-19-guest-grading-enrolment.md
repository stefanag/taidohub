# Guest Grading Enrolment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

**Status:** proposed (2026-12-19). Decisions 1–7 agreed with Stefan; Q4 is open and only affects
task 7.

**Goal:** A grading's organiser can share a link through which a taidoka enrols without an account.
After the taidoka confirms their address and the organiser approves, the guest is on the grading's
list like any enrolment, is examined and reported as usual, gets the result by email, appears in the
federation report, and can later attach the grading to an account. The federation report gains an
`SbkId` column.

**Tech Stack:** NestJS 11 + Drizzle (PostgreSQL 18), CASL, Zod contracts with `nestjs-zod`, React 19

- TanStack Router/Query (FSD), Vitest, Playwright.

**Builds on:** `2026-12-08-grading-events.md` (events, enrolments, results, reports),
`2026-12-10-grading-protocols.md`, `2026-11-26-self-registration.md` (public forms, rate limit,
legal texts), `2026-12-18-club-sbk-id.md`.

## Agreed decisions (Stefan, 2026-12-19)

1. **Both email confirmation and organiser approval.** A guest application counts only after the
   guest opens the confirmation link, and joins the grading's list only after someone who manages
   the event approves it.
2. **Clubs in the system only.** The guest picks a club inside the grading's scope (the organiser and
   the clubs below it), the same rule members are held to. No free-text club.
3. **A later account claims the grading.** A signed-in user whose verified email matches a guest
   enrolment can attach it; a pass (two-step and fulfilled-condition passes included) is then
   registered in their rank history as a verified grading of that event.
4. **No guests under 13** (`SELF_REGISTRATION_MIN_AGE`). Younger taidokas are enrolled by their
   instructor as today.

5. **The grading's examiners approve.** Only the examiners assigned to the event
   (`grading_event_examiner`) see the pending applications and approve or decline them. The
   organiser's admins turn the link on and off but do not approve; until examiners are assigned,
   applications wait.
6. **When the result is mailed:** when a pass is reported or corrected to a pass, so the guest has
   a new rank (a two-step pass included), and when the condition of a conditional pass is fulfilled.
   Contents: grading, date, rank passed, score; no protocol notes.
7. **Retention: 12 months.** The guest's email and tokens are erased 12 months after the grading,
   which is also the window for claiming it; the name, birth date, sex and club stay on the
   enrolment for the federation reports, as for deleted accounts today.

## Open question

- **Q4 Other outcomes:** is the guest mailed on a fail, on a conditional pass when it is reported,
  and when a condition is not fulfilled? Until answered: not mailed (decision 6 read literally).

## Architecture

**Data.**

- `grading_event.guest_link_token` (text, nullable, unique): the shared code, 32 random bytes as
  base64url. NULL means the link is off. Turning it on, off or renewing it is `update` on the event.
- New table `grading_guest_application`: `id`, `event_id`, `rank_id` (sought), `held_rank_id`
  (declared, nullable = none), `first_name`, `last_name`, `birth_date`, `sex` (`F|M|X`),
  `club_organisation_id`, `email` (lower-cased), `locale`, `confirm_token_hash`,
  `confirm_expires_at`, `confirmed_at`, `manage_token_hash`, `status`
  (`unconfirmed|pending|approved|declined|withdrawn`), `decided_by_user_id`, `decided_at`,
  `enrolment_id` (unique, set on approval), `privacy_document_id` (the privacy text shown),
  `result_mailed_at`, `created_at`. One open (`unconfirmed|pending|approved`) application per event
  and email (partial unique index). Tokens are stored as SHA-256 hashes only.
- Approval inserts a normal `grading_enrolment` with `user_id = NULL` and `enrolled_by_user_id` = the
  approver, and writes the person snapshot (`taidoka_*`, `club_*`) at once. Every existing query of
  enrolments (lists, protocols, results, conditions, reports) therefore sees approved guests only,
  untouched.
- `snapshotSource` / `reportResult`: for an enrolment with a guest application, the person and club
  come from the application and the applied grade from `held_rank_id`, never from a user.
- `copy-policy.ts`: `grading_guest_application` names, birth date and email `pseudonymise`, tokens
  `null`; `guest_link_token` `null`.

**Public endpoints** (`@Public()`, feature flag `guest-grading-enrolment`, the registration
rate limiter keyed on the client address, `GradingGuestController`):

- `GET /api/grading-guest/:token` — the event (title, date, time, location, organiser), the offered
  ranks, the clubs in scope, the privacy text. 404 when the link is off, the event is not published
  or enrolment has closed.
- `POST /api/grading-guest/:token` — the application. Answers 202 the same way whether or not the
  address already has an open application (no address probing); sends the confirmation mail.
  Refuses `TOO_YOUNG`, `RANK_NOT_OFFERED`, `RANK_ALREADY_HELD` (declared rank at or above the
  sought one), `NOT_IN_GRADING_SCOPE` (club), `ENROLMENT_CLOSED`.
- `POST /api/grading-guest/confirm` `{ token }` — `unconfirmed → pending`; answers the application's
  summary. The organiser is not mailed: the event page shows the number of pending applications.
- `GET|DELETE /api/grading-guest/manage/:token` — the guest sees their application and withdraws it
  (before the grading day). Withdrawing an approved one withdraws its enrolment.

**Signed-in endpoints** (`GradingEventsController`):

- `PUT|DELETE /api/grading-events/:id/guest-link` — turn on/renew (returns the URL) or off. Gate
  `@CheckAbility('update', 'GradingEvent')`, service checks `canManage` on the concrete event.
- `GET /api/grading-events/:id/guest-applications` and
  `POST /api/grading-events/:id/guest-applications/:appId/approve|decline` — gate
  `@CheckAbility('update', 'GradingEnrolment')` (as result reporting), service checks that the actor
  is an examiner of this event (`examinedEvents`); others get 404. Approve creates the enrolment
  (same rank, scope and duplicate checks as `enrol`; a guest and a member with the same name are
  both allowed). Both mail the guest. The event page shows managers the number of pending
  applications, without their contents.
- `GET /api/me/guest-gradings` and `POST /api/me/guest-gradings/:appId/claim` — for a user with
  `emailVerified` (invited accounts count as verified once their password is set): the approved
  applications with the same email; claiming sets `enrolment.user_id`, records the passes through
  `RankHistoryService.recordEventPass` (skipping a rank the user already holds), clears the guest's
  email and tokens and is audited.

**Email.** `EmailService` gains `sendGuestEnrolmentConfirm`, `sendGuestEnrolmentDecision`,
`sendGradingResult` (templates in en/sv/fi beside the existing ones). The result mail is sent after
the transaction commits; a failure is logged and leaves `result_mailed_at` NULL so a resend button
on the enrolment row can retry.

**Report.** `GRADING_REPORT_COLUMNS` gains `SbkId` after `Club`; `GradingReportRowSchema.sbkId`
(string, nullable). `reportRows` left-joins `organisations` on `club_organisation_id` and reads the
club's current `sbk_id` (no snapshot: the number belongs to the club, not the grading). The admin
results page and the CSV show it.

**Web.**

- Public page `app/router/routes/grading-guest.$token.tsx` → `pages/grading-guest-enrolment`
  (form with the privacy text, "Create an account instead" link to `/register`), plus
  `/grading-guest/confirm` and `/grading-guest/manage/$token`. Outside `_app`, like `/register`.
- `features/grading-guest-link` on the event page: on/off, copy, renew; and
  `features/grading-guest-applications`: pending list with approve/decline.
- The enrolment list shows a "Guest" badge (`enrolment.isGuest`); the protocol page uses the
  enrolment's snapshot name for guests.
- Dashboard card "Gradings registered with your email" with a claim button (`features/claim-guest-grading`).
- Help articles (gradings, organiser guide) in en/sv/fi; organiser tour step for the link if a
  grading tour exists.

## Global Constraints

- No new dependency. Tokens with `node:crypto` (`randomBytes`, `createHash('sha256')`).
- Migration from `drizzle-kit generate` only; info model and OpenAPI regenerated.
- New error codes in `ErrorCodes` with `errors.api.<CODE>` in en/sv/fi: `GUEST_LINK_OFF`,
  `GUEST_TOKEN_INVALID`, `GUEST_APPLICATION_DECIDED`, `GUEST_EMAIL_NOT_VERIFIED`.
- Every string in en/sv/fi (Finnish: vyökoe, seura, ohjaaja, liitto). Swedish UI says
  "graderingskriterier", never "graderingskrav".
- Hard Rule 2: the public endpoints authorise by token; the signed-in ones by CASL gate plus the
  service's `canManage` on the concrete event.
- The guest's data never reaches a public response except back to the holder of its manage token.

## Review Focus

1. **A guest's result reported twice or corrected** must not clobber the guest snapshot with NULLs
   (today's `snapshotSource` reads the user) — test `reportResult` on a guest enrolment twice.
2. **Approving after enrolment closed or the event was cancelled**, or approving twice concurrently:
   one enrolment at most (unique `enrolment_id`), clear error otherwise.
3. **Claiming when the user already holds the rank** (entered by hand): no duplicate rank-history
   row; the enrolment is still attached.
4. **Link renewed while applications are in flight**: existing confirm and manage tokens keep
   working; only new applications need the new link.
5. **Guest enrolments in other readers of enrolments**: statistics, grading-history projection, the
   examiner's protocol list, account export of the claiming user — each tested with a `user_id NULL`
   guest row.

## Tasks

- [ ] **1. Contracts and error codes** — `packages/contracts/src/grading-guest.ts` (public event
      view, application input/response, manage view, application list item, claim item), `isGuest` on
      `GradingEnrolmentSchema`, `SbkId` in the report schema and columns, feature flag code, error
      codes; contract tests round-trip every example.
- [ ] **2. Schema and migration** — `guest_link_token`, `grading_guest_application`; copy policy;
      `db:generate`, `db:migrate`, `info-model:generate`.
- [ ] **3. Report SbkId** — repository join, `toCsv` column, unit + e2e test, admin results page
      column. (Independent of the rest; can ship first.)
- [ ] **4. Repository** — `GradingGuestRepository` (applications, token lookups by hash, approval
      insert in one transaction with the enrolment); spec mocking Drizzle.
- [ ] **5. Guest link and public application** — `GradingGuestService.publicView/apply/confirm/
manage/withdraw`, rate limit, age, scope and rank checks; emails; controller; unit + e2e.
- [ ] **6. Approval** — link on/off/renew (`canManage`), list and approve/decline (event examiners only); abilities spec;
      `snapshotSource` from the application; `reportResult` and `resolveCondition` on guests; e2e
      covering Review Focus 1–2.
- [ ] **7. Result email** — after commit, retry endpoint and button, templates in three locales.
- [ ] **8. Claim** — `me/guest-gradings`, claim with rank history; e2e for Review Focus 3.
- [ ] **9. Web: public pages** — form, confirm, manage; `.test.tsx` and `.api.test.ts`; Playwright
      flow (apply → confirm via the logged mail → approve → report → result mail logged).
- [ ] **10. Web: organiser and dashboard** — link panel, applications list, Guest badge, claim
      card; tests; mobile layout pages; help articles.
- [ ] **11. Docs and gate** — `docs/architecture.md`, Review Focus 5 checks, `ci-verify`.
