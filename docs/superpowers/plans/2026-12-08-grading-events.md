# Plan: Grading events, examiners and conditional passes

Status: **agreed** 2026-12-08 (decisions in §9). Phases 1–4 shipped 2026-12-08.
Requested 2026-12-08.

## 1. What is asked

- A club, a national federation or the international federation sets a **grading date** (a grading
  event).
- A taidoka **enrols themselves**, or an **instructor or administrator** enrols them.
- **Visibility**: international and national gradings are visible to all members; a club's gradings
  only to that club's members.
- The **dashboard** shows the next grading as a card, with a button to enrol; if already enrolled,
  it says so and offers no enrolment.
- Each grading is run by **one or more examiners** (graderingsförrättare), who report the result.
  **Official examiners are administered at federation level.** An examiner may only grade **up to a
  certain rank**, depending on their own grade.
- Each grading event states **which ranks can be graded to** there.
- A result is **fail**, **pass** or **pass with conditions** (godkänd med förbehåll). A condition
  says what the taidoka must still show or redo, with a **deadline**. It stays active until an
  examiner reports it fulfilled or not.
- Examiners see the **active conditions they are responsible for**, how long is left until each
  deadline, and clearly when a deadline has passed.
- A **pass is registered on the user at once**: the new rank is verified, with the examiner as the
  verifier.
- **Every result is kept**, fails included, because the results are the basis for reports to the
  national and international federations (added 2026-12-08).

## 2. What already exists

This was foreseen when the grading history was built
([belt-rank spec](../specs/2026-05-24-belt-rank-and-rank-history-design.md), followups D1 and D3 in
the [dependency tracker](../specs/2026-05-24-belt-rank-followup-dependencies.md)):

- `rank_history` already has `source = 'event' | 'external'` and an `event_id` column without a
  foreign key, a CHECK tying them together, and a partial unique index on `(event_id, user_id)`.
- Event rows are already immutable through the rank-history API (`canEdit`/`canVerify` return false
  for `source = 'event'`), and the grading-history projection has an empty hydration branch for
  them (examiner and organisation name).
- Verification snapshots which requirement set and age group a grading was judged against
  (`judged_*` columns, `toJudgedAgainst`); an event pass should take the same snapshot.
- Organisations have a `type`: `international_federation`, `national_federation` or `club`;
  memberships carry `orgadmin`, `instructor` or `student`.
- Ladders: ranks belong to a global ladder or an organisation's own ladder; `ranksForOrganisation()`
  picks an organisation's own ranks, else the global ones.

What is new: the events, the examiner register, enrolments, results and conditions. The D1/D3
sketches are the starting point, adapted below to what is asked now (per-result registration rather
than at closing, an examiner cap per federation, conditional passes).

## 3. Data model

Six new tables in a new schema file `grading-events.ts` (information-model area: a new
"Gradings" area in `areas.ts`). All ids are uuid; user ids are `text` (better-auth).

```
grading_event
  id                  uuid PK
  organisation_id     uuid NOT NULL → organisations   -- club, national or international federation
  date                date NOT NULL
  starts_at           time NULL
  location            text NULL
  title               text NULL                        -- optional, e.g. "Spring grading"
  notes               text NULL                        -- rich text, shown to everyone who can see it
  enrolment_closes_on date NULL                        -- §9 D8; NULL = until the grading date
  status              enum('draft','published','cancelled') NOT NULL DEFAULT 'draft'
  created_by_user_id  text NOT NULL → user
  created_at, updated_at

grading_event_rank            -- the ranks that can be graded to at this event
  event_id  uuid → grading_event ON DELETE CASCADE
  rank_id   uuid → belt_ranks ON DELETE RESTRICT
  PK (event_id, rank_id)

grading_examiner              -- the federation's register of official examiners
  id                    uuid PK
  organisation_id       uuid NOT NULL → organisations   -- a national or international federation
  user_id               text NOT NULL → user
  max_rank_id           uuid NOT NULL → belt_ranks      -- may grade up to this rank (§9 D1, D10)
  appointed_by_user_id  text NULL → user ON DELETE SET NULL
  appointed_at          timestamptz NOT NULL DEFAULT now()
  revoked_at            timestamptz NULL
  revoked_by_user_id    text NULL → user ON DELETE SET NULL
  UNIQUE (organisation_id, user_id) WHERE revoked_at IS NULL

grading_event_examiner        -- who examines at an event
  event_id     uuid → grading_event ON DELETE CASCADE
  user_id      text → user
  is_head      boolean NOT NULL DEFAULT false
  PK (event_id, user_id)

grading_enrolment
  id                    uuid PK
  event_id              uuid NOT NULL → grading_event ON DELETE RESTRICT  -- see "Results are kept"
  user_id               text NULL → user ON DELETE SET NULL               -- the row outlives the account
  rank_id               uuid NOT NULL → belt_ranks      -- the rank graded to; one of the event's ranks
  enrolled_by_user_id   text NOT NULL → user            -- the taidoka, an instructor or an admin
  enrolled_at           timestamptz NOT NULL DEFAULT now()
  withdrawn_at          timestamptz NULL
  result                enum('fail','pass','conditional_pass') NULL
  result_by_user_id     text NULL → user                -- the examiner who reported
  result_at             timestamptz NULL
  rank_history_id       uuid NULL → rank_history ON DELETE SET NULL
  -- snapshot taken when the result is reported, for the federation reports (§4)
  taidoka_name          text NULL
  taidoka_birth_date    date NULL
  club_organisation_id  uuid NULL → organisations ON DELETE SET NULL
  club_name             text NULL
  rank_name             text NULL
  rank_level            int NULL
  belt_system_name      text NULL
  examiner_name         text NULL
  UNIQUE (event_id, user_id) WHERE withdrawn_at IS NULL
  CHECK result triple: result, result_by_user_id, result_at all set or all NULL

grading_condition             -- the conditions of a conditional pass
  id                         uuid PK
  enrolment_id               uuid NOT NULL UNIQUE → grading_enrolment ON DELETE RESTRICT
  description                text NOT NULL            -- what must be shown or redone
  deadline                   date NOT NULL
  responsible_examiner_id    text NULL → user ON DELETE SET NULL  -- §9 D7
  status                     enum('active','fulfilled','not_fulfilled') NOT NULL DEFAULT 'active'
  resolved_by_user_id        text NULL → user
  resolved_at                timestamptz NULL
  resolution_note            text NULL
```

And one change to an existing table: `rank_history.event_id` gets its foreign key to
`grading_event` (`ON DELETE RESTRICT`: a grading whose results are registered can be cancelled but
not deleted). The column has never been filled, which the migration asserts before adding the key.

Why a separate `grading_condition` table rather than columns on the enrolment: a condition has its
own life cycle, owner and resolution, and the examiner's "my active conditions" list is one indexed
query on it (`(responsible_examiner_id, status)`).

### Results are kept

A result, once reported, is never deleted: fails stay on the enrolment (they are not copied to the
taidoka's grading history, §9 D6), and a corrected result keeps its history in the audit log. An
event with results can be cancelled but not deleted, and its enrolments and conditions can't be
deleted either (`ON DELETE RESTRICT`). If the taidoka's account is deleted, `user_id` becomes NULL
and the snapshot (name, birth date, club, rank, examiner) still describes the result. Keeping
results after an account is deleted needs a basis in the privacy notice (the federations'
reporting); to be confirmed against the platform's privacy text before phase 2 ships.

### Ranks that can be graded to

When an event is created, its organisation's ladder is offered (§9 D9: the nearest organisation up
the ancestor chain with its own ranks, else the global ladder). The organiser ticks the ranks to
grade to. An enrolment must target one of them; the target defaults to the rank after the
taidoka's highest verified rank (`next_rank_id`, else the next level), when that rank is offered.

## 4. Behaviour

### Life cycle of an event

`draft` (only the organiser sees it) → `published` (visible, enrolment open until
`enrolment_closes_on` or the grading date) → results reported from the grading date on.
`cancelled` hides it from enrolment and the dashboard; a cancelled event with registered results is
refused. There is no separate "closed" state: what is reported, is registered.

### Visibility

| Event organisation       | Who sees it (published)                                                 |
| ------------------------ | ----------------------------------------------------------------------- |
| International federation | every signed-in user                                                    |
| National federation      | every signed-in user (§9 D4)                                            |
| Club                     | members of the club (any role), orgadmins of its federations, sysadmins |

Drafts: those who may manage the event (orgadmins and instructors of the organisation, §9 D2) and
sysadmins.

### Enrolment

- **Self**: a member of an organisation within the event's scope enrols, choosing a target rank
  among the event's ranks. The scope (§9 D3): a club event, the club's members; a national event,
  members of the federation's clubs; an international event, every member. One active enrolment per
  event and user.
- **By someone else**: an instructor or orgadmin of the taidoka's club, or an instructor or
  orgadmin of the event's organisation, enrols a taidoka within the scope.
- **Withdrawal**: the taidoka, or whoever may enrol them, withdraws until a result is reported.

### Dashboard card

A new `next-grading-card` on the dashboard shows the next published event the user can see whose
date is today or later:

- date, time, place, organiser and the user's suggested target rank;
- **Enrol** when enrolment is open and the user is not enrolled;
- **Enrolled (rank)** with a link to the event when they are;
- nothing when there is no upcoming event.

The card is behind the feature flag.

### Results

- Reported per enrolment, from the grading date on, by an **examiner of that event** whose active
  appointment covers the event and whose `max_rank_level` is at least the target rank's level in
  that rank's system. An examiner never reports their own result.
- An appointment covers an event when the appointing federation is the event's organisation or one
  of its ancestors (§9 D2). An international appointment covers every event.
- **Pass**: in the same transaction, a `rank_history` row is written:
  - `source = 'event'`, `event_id`, the target rank, `date` = the grading date, `result = 'pass'`;
  - `recorded_by = verified_by =` the examiner, `verified_at` = now;
  - the requirement snapshot (`toJudgedAgainst`), as when verifying by hand.

  The enrolment points at the row. The rank is the user's verified rank at once.

- **Fail**: stored on the enrolment; whether it is also written to `rank_history` as a fail is
  §9 D6.
- **Conditional pass**: the examiner enters what must be shown or redone and a deadline. A
  `grading_condition` row is created, `active`, with the reporting examiner responsible. No rank is
  registered yet.
- **Correcting a result**: the reporting examiner or a sysadmin may change it. A registered rank row
  is then removed or replaced in the same transaction, and the audit log records it.

### Conditions

- **"My conditions"**: an examiner's list of active conditions they are responsible for, with the
  taidoka, rank, event and deadline. It shows days left; when the deadline has passed it shows
  "N days overdue" in the error colour, and the condition stays active until resolved. The list is
  sorted by deadline, overdue first.
- **Resolving**: the responsible examiner (or another examiner of the event with sufficient cap,
  §9 D7) reports _fulfilled_ or _not fulfilled_, with an optional note.
  - _Fulfilled_: registers the rank exactly as a pass does. The date is the grading date (§9 D5),
    and the verifier is the examiner who resolved it.
  - _Not fulfilled_: the result becomes fail.
- The taidoka sees their own active condition (text and deadline) on the event and in their
  grading history.

### Reports to the federations

All results are the basis for reports to the national and international federations. A report is
a list of results filtered by:

- period (grading dates from–to);
- organiser, or a federation together with all its clubs;
- rank system and result.

Each row has:

- the grading date and the organiser;
- the taidoka's name, birth date and club;
- the rank graded to and the result, a conditional pass with its outcome;
- the examiner(s).

Shown as a table and downloadable as CSV, generated by the backend without a new dependency.
Orgadmins of a federation see their own federation and its clubs; sysadmins see everything. The
exact columns each federation wants are to be confirmed before phase 4.

### Examiner register

Orgadmins of a national or international federation, and sysadmins, appoint and revoke the
federation's examiners: user, belt system, and the highest level they may grade to. The level is
individual (§9 D1): the form prefills the examiner's own highest verified level in that system, and
the federation sets it. Revoking doesn't change results already reported. The register is listed
per federation; an examiner sees their own appointments on their profile.

## 5. Authorization (CASL + service checks)

New subjects: `GradingEvent`, `GradingEnrolment`, `GradingExaminer`, `GradingCondition`, each with an
`@AbilityContributor` in the new module.

- **Controller gates** (CASL):
  - `read GradingEvent` for any signed-in user;
  - `manage GradingEvent` for sysadmins, and for orgadmins and instructors with
    `{ organisationId }` of the organising organisation (§9 D2);
  - `manage GradingExaminer` for federation orgadmins and sysadmins;
  - `create GradingEnrolment` and `update GradingEnrolment` for any signed-in user.
- **Service checks** on the concrete rows, which CASL can't express:
  - visibility by organisation type and membership;
  - who may enrol whom;
  - examiner assignment, appointment coverage and the rank cap;
  - never reporting one's own result;
  - result only from the grading date on.

  The examiner checks follow the pattern of `RankHistoryAuthService`: load the actor's role context
  once per request, then check each row synchronously.

- Event `rank_history` rows stay immutable through `/rank-history`; only this module writes or
  removes them.

## 6. API (new module `grading-events`, contracts `@repo/contracts/grading-events`)

| Method and path                                                                 | Purpose                                                                           |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `GET /grading-events?from=&organisationId=`                                     | Events the user can see                                                           |
| `GET /grading-events/next`                                                      | The dashboard card: the next visible event plus the user's enrolment              |
| `GET /grading-events/:id`                                                       | One event, its ranks, examiners and, for organisers and examiners, its enrolments |
| `POST /grading-events`, `PATCH /grading-events/:id`                             | Create and edit, including the ranks and the publish/cancel status                |
| `PUT /grading-events/:id/examiners`                                             | Set the event's examiners                                                         |
| `POST /grading-events/:id/enrolments`                                           | Enrol self (no `userId`) or another taidoka (`userId`)                            |
| `DELETE /grading-events/:id/enrolments/:enrolmentId`                            | Withdraw                                                                          |
| `PUT /grading-enrolments/:id/result`                                            | Report or correct `fail` / `pass` / `conditional_pass` (+ condition)              |
| `GET /grading-conditions?responsible=me&status=active`                          | The examiner's conditions                                                         |
| `POST /grading-conditions/:id/resolve`                                          | `fulfilled` / `not_fulfilled` + note                                              |
| `GET/POST/DELETE /grading-examiners`                                            | The federation's examiner register                                                |
| `GET /grading-results?from=&to=&organisationId=&includeDescendants=&format=csv` | The report basis (§4 "Reports to the federations")                                |

New error codes go into `ErrorCodes` and get `errors.api.*` texts in en, sv and fi. Examples:
`ENROLMENT_CLOSED`, `ALREADY_ENROLLED`, `RANK_NOT_OFFERED`, `NOT_EVENT_EXAMINER`,
`EXAMINER_CAP_TOO_LOW`, `CANNOT_GRADE_SELF`, `RESULT_BEFORE_GRADING_DATE`, `EVENT_HAS_RESULTS`.

`GradingHistoryService` fills its event branch: the examiner's name and the event organisation's
name for `source = 'event'` rows.

## 7. Frontend

- **`entities/grading-event`**: fetchers, queries, and a `visibleTo` helper for labels.
- **Features**:
  - `grading-event-form` (date, time, place, ranks, status);
  - `enrol-in-grading` (button, and a dialog for choosing the rank);
  - `enrol-taidoka-dialog`;
  - `report-grading-result` (dialog with the condition fields);
  - `resolve-grading-condition`;
  - `grading-examiner-form`.
- **Widgets**:
  - `next-grading-card`, on the dashboard after `NextRankCard`;
  - `grading-enrolments-table`;
  - `examiner-conditions-list`, whose deadline badge shows days left or "N days overdue" in
    `text-error`.
- **Pages and routes**:
  - `/gradings` (upcoming and past events);
  - `/gradings/$eventId` (the event, enrolment, and results for examiners);
  - `/gradings/conditions` (the examiner's conditions);
  - `/admin/grading-examiners` (the register; federation orgadmins and sysadmins).

  Sidebar: "Gradings" for everyone; "My conditions" for examiners.

- All strings in en, sv and fi. Dates use the existing locale-aware formatters. Days to a deadline
  use `Intl.RelativeTimeFormat`.

## 8. Phases

Each phase ships behind a feature flag `grading-events` (one migration adds it), with backend specs,
an e2e spec, frontend tests and a Playwright flow with axe.

1. **Events and enrolment.**
   - Tables `grading_event`, `grading_event_rank` and `grading_enrolment` (without results).
   - Create, edit, publish and cancel events, with their ranks.
   - Visibility rules.
   - Self-enrolment and enrolment by instructors and admins.
   - `/gradings` and the event page, and the dashboard card.
2. **Examiners and results.**
   - `grading_examiner` and `grading_event_examiner`, and the examiner register.
   - Assigning examiners to events, and reporting pass or fail with the cap check.
   - Automatic, verified rank registration.
   - The `rank_history.event_id` FK, the projection's event branch, and correcting results.
3. **Conditional passes.**
   - `grading_condition`, and reporting a conditional pass.
   - "My conditions" with countdown and overdue.
   - Resolving a condition, which registers the rank or fails it.
   - The taidoka's view of their own condition.
4. **Reports to the federations.**
   - The results table, filtered by period, organisation (with its clubs), system and result.
   - The CSV download.
   - A page under Admin for federation orgadmins and sysadmins.
5. **Later, if wanted** (not in this plan):
   - email to the taidoka on enrolment and result;
   - a reminder to the examiner before a deadline;
   - statistics per event;
   - exporting the enrolment list;
   - a report format in a federation's own template.

Estimated size: phases 1 and 2 are each comparable to the legal-documents phase 1; phase 3 is
smaller.

## 9. Decisions (2026-12-08)

| #   | Question                                                     | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | How is an examiner's cap set?                                | Individually per examiner and belt system (`max_rank_level`), often based on the examiner's own rank: the form prefills it, the federation sets it.                                                                                                                                                                                                                                                                                                                                                     |
| D2  | Who creates events, and where does an appointment apply?     | Orgadmins **and instructors** of the organising organisation, and sysadmins. A national appointment covers the federation's events and its clubs' events; an international one covers everything.                                                                                                                                                                                                                                                                                                       |
| D3  | Who may enrol in a national event?                           | Members of the federation's clubs. International: every member.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| D4  | Are national events visible to members of other federations? | Yes, as asked ("all members"); enrolment is limited by D3.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| D5  | Which date does a conditionally passed rank get?             | The grading date; the verification time is when the condition was resolved.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| D6  | Is a fail written to the grading history?                    | No. A fail is kept only in the grading's results and is not copied to the taidoka; all results are kept for the federation reports.                                                                                                                                                                                                                                                                                                                                                                     |
| D7  | Who may resolve a condition?                                 | The responsible examiner, or another examiner of the same event whose cap covers the rank. The event's organisers can change the responsible examiner. (Proposal; not discussed.)                                                                                                                                                                                                                                                                                                                       |
| D8  | Should enrolment close before the grading date?              | Optional per event (`enrolment_closes_on`); if empty, open until the grading date. (Proposal; not discussed.)                                                                                                                                                                                                                                                                                                                                                                                           |
| D9  | Which ladder does a club event use?                          | The nearest organisation up the ancestor chain with its own ranks, else the global ladder.                                                                                                                                                                                                                                                                                                                                                                                                              |
| D10 | How is the cap compared with a rank? (phase 2)               | The cap is a rank, not a level: `level` runs downwards in the kyu system (1st kyu is the highest), so a rank is within the cap when the cap is reached along the ladder's "next rank" chain (`next_rank_id`). One appointment per federation and examiner, covering kyu and dan.                                                                                                                                                                                                                        |
| D11 | What does the federation report hold? (phase 4)              | The federations' columns, in order: FirstName, LastName, DateOfBirth (`YYYY-MM-DD`), Sex, AppliedGrade (grade before), Score, ResultGrade (grade after), Club, Location, Date. Only passed gradings (a pass, or a fulfilled condition). Grades written "5 Kyu" (level and system; "Mukyu" for level 0). Sex is a new optional profile field (F, M, X); Score an optional 0–100 the examiner gives with the result. Names, birth date, sex, club and grades are snapshotted when the result is reported. |

## 10. Out of scope

- Paying the grading fee.
- Scheduling within the day (time slots, groups).
- Certificates.
- Shogo titles at events: the D1 sketch had a `shogo_title` per enrolment, but nothing in the
  request needs it, so it can be added later.
