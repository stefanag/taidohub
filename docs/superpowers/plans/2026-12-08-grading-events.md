# Plan: Grading events, examiners and conditional passes

Status: **proposal**, awaiting the decisions in §9. Requested 2026-12-08.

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
  system_id             uuid NOT NULL → belt_systems
  max_rank_level        int NOT NULL                    -- may grade up to this level (§9 D1)
  appointed_by_user_id  text NOT NULL → user
  appointed_at          timestamptz NOT NULL DEFAULT now()
  revoked_at            timestamptz NULL
  UNIQUE (organisation_id, user_id, system_id) WHERE revoked_at IS NULL

grading_event_examiner        -- who examines at an event
  event_id     uuid → grading_event ON DELETE CASCADE
  user_id      text → user
  is_head      boolean NOT NULL DEFAULT false
  PK (event_id, user_id)

grading_enrolment
  id                    uuid PK
  event_id              uuid NOT NULL → grading_event ON DELETE CASCADE
  user_id               text NOT NULL → user ON DELETE CASCADE
  rank_id               uuid NOT NULL → belt_ranks      -- the rank graded to; one of the event's ranks
  enrolled_by_user_id   text NOT NULL → user            -- the taidoka, an instructor or an admin
  enrolled_at           timestamptz NOT NULL DEFAULT now()
  withdrawn_at          timestamptz NULL
  result                enum('fail','pass','conditional_pass') NULL
  result_by_user_id     text NULL → user                -- the examiner who reported
  result_at             timestamptz NULL
  rank_history_id       uuid NULL → rank_history ON DELETE SET NULL
  UNIQUE (event_id, user_id) WHERE withdrawn_at IS NULL
  CHECK result triple: result, result_by_user_id, result_at all set or all NULL

grading_condition             -- the conditions of a conditional pass
  id                         uuid PK
  enrolment_id               uuid NOT NULL UNIQUE → grading_enrolment ON DELETE CASCADE
  description                text NOT NULL            -- what must be shown or redone
  deadline                   date NOT NULL
  responsible_examiner_id    text NOT NULL → user     -- §9 D7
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

Drafts: the organisation's orgadmins and sysadmins.

### Enrolment

- **Self**: a user who sees the event and is a member of an organisation within its scope enrols
  (§9 D3), choosing a target rank among the event's ranks. One active enrolment per event and user.
- **By someone else**: an instructor or orgadmin of the taidoka's club, or an orgadmin of the
  event's organisation, enrols the taidoka.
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

### Examiner register

Orgadmins of a national or international federation, and sysadmins, appoint and revoke the
federation's examiners: user, belt system, and the highest level they may grade to. Revoking
doesn't change results already reported. The register is listed per federation; an examiner sees
their own appointments on their profile.

## 5. Authorization (CASL + service checks)

New subjects: `GradingEvent`, `GradingEnrolment`, `GradingExaminer`, `GradingCondition`, each with an
`@AbilityContributor` in the new module.

- **Controller gates** (CASL):
  - `read GradingEvent` for any signed-in user;
  - `manage GradingEvent` for sysadmins and orgadmins with `{ organisationId }` (§9 D2 if instructors
    should create club events too);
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

| Method and path                                        | Purpose                                                                           |
| ------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `GET /grading-events?from=&organisationId=`            | Events the user can see                                                           |
| `GET /grading-events/next`                             | The dashboard card: the next visible event plus the user's enrolment              |
| `GET /grading-events/:id`                              | One event, its ranks, examiners and, for organisers and examiners, its enrolments |
| `POST /grading-events`, `PATCH /grading-events/:id`    | Create and edit, including the ranks and the publish/cancel status                |
| `PUT /grading-events/:id/examiners`                    | Set the event's examiners                                                         |
| `POST /grading-events/:id/enrolments`                  | Enrol self (no `userId`) or another taidoka (`userId`)                            |
| `DELETE /grading-events/:id/enrolments/:enrolmentId`   | Withdraw                                                                          |
| `PUT /grading-enrolments/:id/result`                   | Report or correct `fail` / `pass` / `conditional_pass` (+ condition)              |
| `GET /grading-conditions?responsible=me&status=active` | The examiner's conditions                                                         |
| `POST /grading-conditions/:id/resolve`                 | `fulfilled` / `not_fulfilled` + note                                              |
| `GET/POST/DELETE /grading-examiners`                   | The federation's examiner register                                                |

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
4. **Later, if wanted** (not in this plan):
   - email to the taidoka on enrolment and result;
   - a reminder to the examiner before a deadline;
   - statistics per event;
   - exporting the enrolment list.

Estimated size: phases 1 and 2 are each comparable to the legal-documents phase 1; phase 3 is
smaller.

## 9. Decisions needed

| #   | Question                                                                | Proposal                                                                                                                                                                                                                                                                                                         |
| --- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | How is an examiner's cap set?                                           | Explicitly per appointment and belt system (`max_rank_level`), set by the federation, prefilled from the examiner's own rank (for example one level below). A rule that derives it automatically from the examiner's rank is possible if the federations have a fixed rule; which?                               |
| D2  | Who creates events, and where does an appointment apply?                | Orgadmins of the organising organisation (and sysadmins). A national appointment covers the federation's own events and its clubs' events; an international one covers everything. Should club instructors also create club events?                                                                              |
| D3  | Who may enrol in a national or international event?                     | National: members of clubs in that federation. International: every member.                                                                                                                                                                                                                                      |
| D4  | Are national events visible to members of other countries' federations? | Yes, as asked ("all members"); enrolment is still limited by D3.                                                                                                                                                                                                                                                 |
| D5  | Which date does a conditionally passed rank get?                        | The grading date; the verification time is when the condition was resolved.                                                                                                                                                                                                                                      |
| D6  | Is a fail written to the grading history?                               | No: stored on the enrolment only, visible to the taidoka, instructors and examiners on the event; `rank_history` keeps passes.                                                                                                                                                                                   |
| D7  | Who may resolve a condition?                                            | The responsible examiner, or another examiner of the same event whose cap covers the rank (if the first is unavailable). The event's orgadmin can change the responsible examiner.                                                                                                                               |
| D8  | Should enrolment close before the grading date?                         | Optional per event (`enrolment_closes_on`); if empty, open until the grading date.                                                                                                                                                                                                                               |
| D9  | Which ladder does a club event use?                                     | The nearest organisation up the ancestor chain with its own ranks, else the global ladder. Today's rule (`ranksForOrganisation`, and the backend's for requirement sets) looks only at the organisation itself, so a club under the Swedish federation would get the global ladder rather than the federation's. |

## 10. Out of scope

- Paying the grading fee.
- Scheduling within the day (time slots, groups).
- Certificates.
- Shogo titles at events: the D1 sketch had a `shogo_title` per enrolment, but nothing in the
  request needs it, so it can be added later.
