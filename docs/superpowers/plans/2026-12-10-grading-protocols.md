# Plan: Digital grading protocols (checklists)

Status: **agreed** 2026-12-10 (decisions in §9). Requested 2026-12-10. Phase 1 shipped 2026-12-10;
phase 2 adds two-step passes (§9 Q11).

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

**Goal:** examiners can fill in the Taido Hon'in grading checklist on a tablet or phone during a
grading. They tap a fault and the score updates at once. They can add notes, good points, bad
points and a general comment. Each examiner keeps their own protocol. The head examiner adjusts
their protocol in an approval view that shows every examiner's faults in that examiner's own
colour, then approves it as the basis for the result. The taidoka reads the approved protocol. A
read-only version lets anyone tap a check point and read its explanation, with photos. All
protocol text exists in English, Swedish and Finnish.

Protocols are **optional**. A result can still be reported as today, with only the score and the
result.

**Architecture:** this builds on grading events (plan 2026-12-08), inside the `grading-events`
module.

- **Checklists.** The checklist (sections, items, check points, labels) and the explanations are
  versioned data in code in v1, shaped so a later version can move them into admin-editable tables
  (§8).
- **Protocols.** Two new tables hold one protocol per enrolment and examiner, and the check points
  marked on it.
- **Scoring.** One pure function scores the marks and is used by both the backend and the frontend.
- **Settings.**
  - Result thresholds are a federation-level setting.
  - The default form is a per-rank setting.

**Tech stack:** NestJS + Drizzle + CASL contributor (backend); React + TanStack Query + FSD
(frontend); Zod contracts; i18n en/sv/fi.

**Spec:** three sources, all different in shape from this stack:

- the user's request and decisions (§9);
- _Grading checklists_ (Taido Hon'in Grading Committee, pp. 55–57): three forms, for -tai/-in,
  -sei and -mei hokei;
- _Explanation of the Grading Checklist_ (pp. 35–54): text and about 150 photos and figures. **The
  federation has permission to use the texts and photos in the app.**

The user's standalone HTML prototype of the -tai/-in form shows the intended interaction. It
keeps state in `localStorage`, addresses boxes by array index, takes the examinee's details as free
text, and passes at 85 and grades two steps at 90. STF's rules (§5.2) say 0–80 fail, 81–90 pass,
91–100 two steps within one colour (kyu only).

## 1. What the forms contain

All three forms share a header and sections I–III. They differ only in their last section.

**Header.** Name, date of birth (age), affiliation, registration no., grade held, grade applied
for, result, grading date, examiner's signature.

**Sections I–III.** Each item has five fault check points:

| Section                          | Items                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| I Kiso dōsa (Basic movements)    | Rei & carriage · Kamae hands · The eight basic stances · Unsoku happō                      |
| II Kihon gihō (Basic techniques) | Sentai · Untai · Hentai · Nentai · Tentai · Tsuki · Keri                                   |
| III Hōkei no shosa (Carriage)    | Posture & kamae · Fastness/slowness & breathing · Hardness/softness · Kiai · Look & target |

**The last section, per form:**

| Form       | Section                                 | Content                                                                                                                                                                                     |
| ---------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| -tai / -in | IV Sōtai gihō                           | 4 items × 5 check points: continuity & deployment, ma-ai & targeting, angle & targeting, kimegi & effect                                                                                    |
| -sei       | V Seihō go tai (Seigyo gotai)           | 4 items × 5: shugi uke go tai, sokugi uke go tai, hijigi gohō ate, understanding of hokei. Each check point is a technique or concept (age uke … rendō), judged on position, part and angle |
| -mei       | VI Taiki kyūhō (nine breathing methods) | 10 points: the nine methods and understanding of hokei. Each gives 1–2 minus points, at most −20 in total (explanation p. 53)                                                               |

**Footer.** Good points, bad points, technical score, written exam score.

**Explanations.** The explanation PDF has a paragraph for each check point (I–IV), each technique
(V) and each breathing method (VI). Most also have photos marked "Good" or "X: <fault>".

## 2. How it works

### Two ways to report a result

1. **As today.** The result dialog has a score and a result. Nothing in this plan makes a protocol
   required.
2. **With protocols.** Examiners record their protocols. The head examiner approves theirs. The
   result dialog then opens with the approved protocol's score and the suggested result filled in.
   The head examiner can still change both before saving.

A result reported without a protocol stays valid if a protocol is approved later; the protocol
does not change it.

### Recording (each examiner, during the grading)

- **Opening a protocol.** Open the grading → the enrolment row → **Protocol**. The header is filled
  in from the enrolment, not typed: name, date of birth and age, club, grade held, grade applied
  for, grading date.
- **Form choice.** The form comes from the enrolment:
  - it starts from the applied-for rank's default form (§3.3);
  - the head examiner can change it until the first mark is recorded at that enrolment;
  - every examiner's protocol for that enrolment uses the same form, so their protocols can be
    compared.
- **Layout.** Like the prototype: one card per section, a row per item, and five large tap targets
  per row. Each target shows the romaji term and a translation in the reader's language.
  - Tap: mark the fault.
  - Tap again: clear it, so there is no double-tap.
  - On the -mei breathing points, a second tap gives −2 and a third clears the mark.
- **Live score.** A sticky bar shows:
  - the technical score (100 − points);
  - the number of faults;
  - the suggested result from the federation's thresholds (§3.2).

  Every tap is saved at once. The UI updates optimistically, and a tap that fails is retried. The
  bar shows "not saved" until every tap has reached the server.

- **Comments.**
  - A note per item and per section, through the pencil button as in the prototype.
  - Good points, bad points and a general comment.
  - The written exam score, when the grading has a written exam.

### Approval (head examiner)

- **Approval view.** It shows one checklist for the enrolment:
  - every examiner's marks, each examiner in their own colour, with a colour legend;
  - every examiner's notes, good points and bad points, beside the head examiner's;
  - the score of each protocol, and the score of the head examiner's protocol as it is now.
- **Adjusting.** The head examiner adjusts their own protocol in the same view. Tapping a check
  point toggles their own mark, and the other examiners' marks stay visible as dots. They can
  also take a single fault over from another examiner.
- **Approving.** **Approve** locks the head examiner's protocol. This is the protocol submitted as
  the basis for the result. Approving opens the result dialog prefilled (see above).
- **One examiner.** When the head examiner is the only one who recorded digitally, the approval
  view is just their own protocol with an **Approve** button.
- **Other examiners' protocols.**
  - Each examiner's protocol is locked when they mark it done.
  - At the latest, every protocol at the enrolment is locked when the head protocol is approved.
  - These protocols are kept, not merged.

### Reading with explanations (taidoka, examiners, organisers)

- **The protocol page.** It shows the same layout, read-only, with the marked faults highlighted,
  all notes, and good and bad points.
- **Explanations.** Tapping any check point, marked or not, opens a side sheet. It holds:
  - the explanation in the reader's language;
  - the photos and figures, with their "Good" and "X: …" captions;
  - the Japanese term.
- **Blank checklists.** `/gradings/checklists/<form>` shows a blank checklist in the same mode, so
  taidokas can study it before a grading.

### Who sees what

| Who                            | Sees                                                                                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Each examiner at the event     | Create and edit their own protocol until it is locked. Read the other examiners' protocols at the same enrolment.                        |
| The head examiner              | As above, plus the approval view, the form choice and approval.                                                                          |
| Event organisers (`canManage`) | Read every protocol at the event.                                                                                                        |
| The taidoka                    | Their **approved** protocol only, never a draft (§9 Q9). Shown on the grading page and in "My data", and included in the account export. |
| Sysadmin                       | Correct an approved protocol. A correction never changes a reported result.                                                              |

## 3. Data model

### 3.1 Checklist definitions and explanations: in code, admin-ready

- **`packages/contracts/src/grading-checklists/`**
  - `checkpoints.ts`: one entry per check point. Each has a stable key (e.g. `kiso.rei.shui`), its
    romaji term (as in the explanation PDF, e.g. _Shui_, _Wanchō_) and labels `{ en, sv, fi }`.
  - `forms.ts`: the three forms. Each is an ordered list of sections → items → check-point keys,
    with a `version` (e.g. `honin-2024.1`) and a scoring rule per section:
    - `{ kind: 'fault' }`: 1 point per mark. This covers -sei section V (§9 Q3).
    - `{ kind: 'graded', max: 2, sectionCap: 20 }`: section VI.
  - `score.ts`: `scoreProtocol(form, marks)` → `{ technical, faults, bySection }`.
  - `suggestResult(score, thresholds, rankStep)` → `fail | conditional | pass | double`.
- **Versions.** A protocol stores its `form` and `form_version`, and is always read against that
  version. Old versions are kept, and a key is never reused for something else (§9 Q4: one mark
  per check point).
- **Explanations.**
  - Texts: `apps/frontend/src/entities/grading-checklist/explanations/<form-section>.json`, with
    `{ en, sv, fi, reviewed: { sv, fi } }` per check point, loaded lazily.
  - Images: `apps/frontend/public/checklists/<checkpoint-key>-<n>.webp`, about 150 of them,
    extracted from the PDF and resized to about 600 px. Each entry in the JSON has its own caption
    `{ en, sv, fi }` and a `verdict` (`good` or `fault`).
  - A test checks that every check-point key has an explanation and captions in all three
    languages.
- **Admin-ready (§9 Q8).** The definitions, explanation JSON and image manifest follow one Zod
  schema, which a later table-backed version reuses as-is. Keys, versions and image ids are what
  the tables will key on. Nothing in the protocol tables refers to a position in a file.

### 3.2 Federation thresholds (setting)

A new nullable `grading_thresholds` jsonb column on `organisations`, set on a federation (national
or international). It follows the same precedent as `grading_age_basis`: a field on the
organisation, edited through the organisation update (phase 2 took this instead of separate
endpoints).

```
{ conditionalFrom: number | null,  // null: no conditional band
  passFrom: number,                // STF default 81
  doubleFrom: number | null }      // STF default 91; null: never two steps
```

- **Resolution.** An event uses the nearest federation in its organiser's ancestry that has the
  setting, found with `getAncestorIds()`. Failing that, the STF defaults: no conditional band, 81, 91.
- **Validation.**
  - The values must be ordered: `conditionalFrom < passFrom < doubleFrom ≤ 100`.
  - Who may pass two steps is a fixed rule, not a threshold (§9 Q11).
- **Editing.** Federation admins edit the setting on the organisation's settings page. Editing it
  never changes earlier results or snapshots.

### 3.3 Default form per rank (setting)

A new nullable `default_protocol_form` column on `belt_ranks`, one of `tai_in`, `sei` or `mei`.
It is edited in the belt catalogue, and `NULL` means `tai_in`. The value at enrolment time
initialises the enrolment's form.

### 3.4 Tables

```
grading_enrolment  (new columns)
  protocol_form       text NULL  ('tai_in' | 'sei' | 'mei')  -- set by default; head may change until first mark
  protocol_form_version text NULL

grading_protocol
  id                  uuid PK
  enrolment_id        uuid NOT NULL → grading_enrolment ON DELETE RESTRICT
  examiner_user_id    text NULL → user ON DELETE SET NULL   -- kept after account deletion
  examiner_name       text NOT NULL                         -- snapshot, as on results
  is_head             boolean NOT NULL                      -- snapshot of grading_event_examiner.is_head
  technical_score     integer NOT NULL                      -- recomputed on every change
  written_score       integer NULL  CHECK 0..100
  good_points, bad_points, general_comment  text NULL
  notes               jsonb NOT NULL DEFAULT '{}'           -- { "<item or section key>": "text" }
  locked_at           timestamptz NULL                      -- marked done (any examiner)
  approved_at         timestamptz NULL                      -- head only; the submitted protocol
  created_at, updated_at
  UNIQUE (enrolment_id, examiner_user_id)
  UNIQUE (enrolment_id) WHERE approved_at IS NOT NULL       -- one approved protocol per enrolment

grading_protocol_mark
  protocol_id         uuid → grading_protocol ON DELETE CASCADE
  checkpoint_key      text NOT NULL
  points              smallint NOT NULL DEFAULT 1  CHECK 1..2
  copied_from_protocol_id uuid NULL                         -- head took it over from another examiner
  marked_at           timestamptz NOT NULL DEFAULT now()
  PRIMARY KEY (protocol_id, checkpoint_key)
```

- **Check-point keys.** The service validates `checkpoint_key` against the enrolment's form and
  version, so the table needs no foreign key.
- **Stored score.** `technical_score` is stored so lists and the federation report don't
  recompute it. It is always written through the same `scoreProtocol`.
- **Examiner colours.** These are not stored. The view assigns them in a fixed order (head first,
  then by name) from a palette that passes contrast checks in light and dark mode.

## 4. API (contracts first)

| Method | Path                                          | Who                                 | Does                                                                                   |
| ------ | --------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------- |
| GET    | `/grading-enrolments/:id/protocols`           | examiners, organisers, the taidoka  | Protocols the caller may read (the taidoka: the approved one only)                     |
| POST   | `/grading-enrolments/:id/protocols`           | an examiner of the event            | Create the caller's protocol, or return the existing one                               |
| PUT    | `/grading-enrolments/:id/protocol-form`       | head examiner                       | `{ form }`, only while no protocol at the enrolment has marks                          |
| GET    | `/grading-protocols/:id`                      | as for the list                     | The protocol with its marks, notes and score                                           |
| PUT    | `/grading-protocols/:id/marks/:checkpointKey` | its examiner, while not locked      | `{ points: 1 \| 2, copiedFrom? }`; returns `{ technical, faults, bySection }`          |
| DELETE | `/grading-protocols/:id/marks/:checkpointKey` | as above                            | Clear the mark; returns the score                                                      |
| PATCH  | `/grading-protocols/:id`                      | as above                            | Notes, good and bad points, comment, written score                                     |
| POST   | `/grading-protocols/:id/lock`                 | its examiner                        | Mark it done                                                                           |
| POST   | `/grading-protocols/:id/approve`              | head examiner, own protocol         | Approve it, lock all protocols at the enrolment, return the score and suggested result |
| GET    | `/grading-enrolments/:id/protocol-review`     | head examiner, organisers           | Every protocol at the enrolment with its marks, for the approval view                  |
| GET    | `/organisations/:id/grading-thresholds`       | any user                            | The resolved thresholds                                                                |
| PUT    | `/organisations/:id/grading-thresholds`       | sysadmin, admins of that federation | Set or clear the setting                                                               |

- **Results.** The result endpoint is unchanged. It still accepts a score and a result with or
  without a protocol. When an approved protocol exists, the dialog prefills from it, and the
  result row records `protocol_id`, a nullable column added to `grading_enrolment`.
- **Access rules.**
  - A new CASL subject `GradingProtocol`. The controller gate is open to every user, and the
    service checks the concrete rows, as for `GradingEnrolment`.
  - Event examiners and the head are identified through `grading_event_examiner`. The existing
    rule that an examiner never grades themselves applies.
  - Thresholds use the organisation subject's `update` rule.
- **Error codes** (in `ErrorCodes`, with `errors.api.*` in en/sv/fi):
  - `PROTOCOL_LOCKED`
  - `UNKNOWN_CHECKPOINT`
  - `PROTOCOL_FORM_LOCKED`
  - `NOT_HEAD_EXAMINER`
  - `PROTOCOL_ALREADY_APPROVED`
  - `INVALID_GRADING_THRESHOLDS`

## 5. Frontend (FSD)

**Entities**

- `entities/grading-checklist`:
  - form definitions, re-exported from contracts;
  - the `scoreProtocol` and `suggestResult` helpers;
  - the lazy explanation loader;
  - `CheckpointButton` (with a multi-examiner dots variant) and `ExplanationSheet`.
- `entities/grading-event`: protocol API and hooks, with an optimistic mark mutation and a retry
  queue.

**Features**

- `features/record-grading-protocol`: recording grid, score bar, notes dialog, good and bad points.
- `features/approve-grading-protocol`: the approval view with colour legend, take-over and
  approve.
- `features/edit-grading-thresholds` (organisation settings) and the form default field in the
  belt-catalogue form.

**Pages**

- `pages/grading-protocol`: `/gradings/$eventId/enrolments/$enrolmentId/protocol`. It picks the
  mode (record, approve or read) from the caller's role and the protocol's state.
- `pages/grading-checklist`: `/gradings/checklists/$form`.

**Elsewhere**

- **Entry points.** On enrolment rows: **Protocol** for examiners, **Approve protocol** for the
  head, **Show protocol** for the taidoka and organisers.
- **Result dialog.** Prefilled when an approved protocol exists. Otherwise unchanged.
- **Layout.** Tablet first: five targets per row, wrapping to three or two on phones, targets at
  least 44 px. Examiner colours are paired with initials, so colour is never the only cue (axe,
  WCAG 1.4.1).
- **Strings.**
  - UI strings in en/sv/fi.
  - Check-point labels from contracts.
  - Explanations from the JSON files.

## 6. Translations

- **English.** The Hon'in texts as they stand.
- **Swedish.** Labels start from the prototype, but the PDF's romaji is always the canonical term:
  the prototype writes _Udecho_, the PDF _Wanchō_. Explanations are translated from English.
- **Finnish.** Labels and explanations are translated from English.
- **Review.** Stefan Agnvall approves the Swedish and Finnish texts (§9 Q7). Until then they are
  shown with a small "unreviewed translation" note (`reviewed: false`). Approval happens in the
  phase 4 PR review and flips the flags.

## 7. Phases (each its own PR on `main`, all behind `grading-events`)

1. **Checklists and explanations, read-only.**
   - Form definitions, `scoreProtocol` and `suggestResult` in contracts, with tests.
   - Explanations in English, with the extracted images and captions.
   - The blank checklist page with the explanation sheet.
2. **Settings.**
   - `grading_thresholds` on organisations, with resolution, editing UI and tests.
   - `default_protocol_form` on ranks, in the belt catalogue.
   - The result dialog's suggested result uses the thresholds, with or without protocols.
3. **Recording.**
   - Tables and migration, repository, service, CASL rules, controller.
   - Unit and e2e tests.
   - The recording page with live score, notes and comments.
   - A Playwright flow: an examiner marks faults, the score updates, and the faults are still there
     after a reload.
   - Shipped 2026-12-10, with these adaptations:
     - The protocol API and hooks are their own entity, `entities/grading-protocol`, beside
       `grading-checklist` and `grading-event`, so the recording feature composes the three.
     - Recording follows the result rules (examiner of the event, appointment reaching the rank, not
       the taidoka, from the grading date), except that another examiner's reported result does not
       stop it.
     - A grading without a head examiner lets any of its examiners choose the checklist.
     - The header shows the club, the grade held, the grade graded for and the date; not the date of
       birth.
     - Taps on a protocol run in order (one mutation scope per protocol) and are retried before the
       protocol is reloaded; the score bar says when a change is not saved.
4. **Approval and reading.**
   - The approval view with examiner colours and take-over, and approve.
   - The result dialog prefilled from the protocol.
   - The taidoka's read view with explanations, "My data" and the account export.
   - Playwright flows for two examiners → head approves → taidoka reads, and for a result reported
     without a protocol.
   - Shipped 2026-12-10, with these adaptations:
     - The approval view is the head examiner's recording view: the other examiners' marks show
       on the checklist as coloured initials (a toggle hides them), their notes and points are
       listed below, and _Approve protocol_ sits at the end. A tap on a fault another examiner
       marked takes it over (`copied_from_protocol_id`).
     - There is no separate review endpoint: the protocol list already gives examiners and
       organisers every protocol with its marks, and now also `isHead`, `canApprove` and
       `approvedProtocolId`.
     - The result row records the approved protocol (`grading_enrolment.protocol_id`, migration 0052) whenever one exists when the result is reported.
     - The account export carries the approved protocol on each grading result; "My data" links
       to it.
     - Not yet: a sysadmin correcting an approved protocol (§2 "Who sees what").
5. **Swedish and Finnish explanations.** Drafts for review by Stefan, and the three-language
   explanation test turned on. Labels are in all three languages from phase 1.
   - Shipped 2026-12-10 as drafts, with these choices:
     - Every explanation, item introduction and image caption has Swedish and Finnish text;
       `reviewed` stays `{ en: true, sv: false, fi: false }` in every section, so the sheet shows
       the "unreviewed translation" note until Stefan approves a language and the flag flips.
     - Japanese terms stay in the romaji the English text uses (_unsoku_, _maai_, _kyojitsu_, ...);
       only the surrounding prose is translated.
     - The explanation test now requires `sv` and `fi` text for every check point and item and for
       every caption, and that the review flags stay off until approval.
     - Swedish approved by Stefan Agnvall on 2026-12-10 (`reviewed.sv: true`). **Finnish is not
       reviewed yet**: `reviewed.fi` stays `false` and the sheet keeps the note until it is.

## 8. Later: admin-editable checklists (not in this plan)

A later version moves checklists, explanations and images into tables that sysadmins edit.

- Tables: `checklist_form_version`, `checklist_checkpoint`, `checklist_explanation` and
  `checklist_image`, with images in the existing upload storage. They are seeded from the v1 code
  data with the same keys.
- Publishing an edit creates a new `form_version`. Protocols keep pointing at the version they were
  written with.
- The read side switches from bundled JSON to an API behind the same entity hooks, so the pages do
  not change.

## 9. Decisions (2026-12-10)

| #   | Question                            | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Several examiners                   | Each has their own protocol. The head examiner's protocol is submitted as the basis for the result. When several record digitally, the head adjusts theirs in an approval view that shows every examiner's faults in its own colour, then approves.                                                                                                                                                                                                   |
| Q2  | Thresholds                          | STF's by default (81 pass, 91 two steps, kyu only). Fail, conditional pass, pass and two-step thresholds are a federation-level setting.                                                                                                                                                                                                                                                                                                              |
| Q3  | -sei section V scoring              | 1 point per marked technique.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Q4  | The same fault several times        | No: one mark per check point.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Q5  | Which form                          | A default per rank, as a setting. The head examiner can change it at the grading.                                                                                                                                                                                                                                                                                                                                                                     |
| Q6  | Hon'in texts and photos             | Permission granted; use both.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Q7  | Review of Swedish and Finnish texts | Stefan Agnvall approves them.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Q8  | Checklists in code or admin-edited  | In code first, built so a later version can be admin-edited, explanations and images included (§8).                                                                                                                                                                                                                                                                                                                                                   |
| Q9  | When the taidoka sees it            | Only the approved protocol.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Q10 | Protocols required?                 | No. A result can be reported with digital protocols **or** with only a score and a result, as before.                                                                                                                                                                                                                                                                                                                                                 |
| Q11 | Two steps                           | A score reaching the two-step threshold lets the examiner pass the taidoka two steps: both ranks are registered on the grading date. Only mon and kyu grades, and only a taidoka holding at most 3 kyu before the grading (never from 2 kyu or higher). Each mon grade and kyu grade up to 3 kyu has a setting saying whether a taidoka holding it may pass two steps; the colour of the belts does not matter. Fixed rule, not a federation setting. |

**Assumptions taken while writing this up** (open for correction before the phase that needs
them):

- The taidoka sees only the head examiner's approved protocol, not the other examiners'.
- The STF default has no conditional-pass band. A federation that wants one sets
  `conditionalFrom`.
- Results already reported stay as they are when thresholds change later.

## 10. Global constraints (adaptations from the prototype and the PDFs)

- **Stable keys.** Check points have stable string keys, never array positions as in the
  prototype (`"2-3-4"`). A changed form gets a new `form_version`.
- **State.** Protocol state lives in the database, not `localStorage`. Every tap is saved.
- **Header data.** The header comes from the enrolment and result snapshot, not from free text.
  The signature is the approving examiner's identity and `approved_at`.
- **Thresholds.** The prototype's hard-coded thresholds (85/90) are not used. Suggested results
  come from the resolved federation setting, with STF defaults.
- **Romaji.** The PDF's romaji are the canonical terms. The prototype's variants (_Udecho_,
  _Kihatsu seiken_ …) are not used as terms.
- **Database conventions.**
  - uuid PKs; Drizzle only in repositories.
  - Migrations from `drizzle-kit generate`; the info model regenerated.
  - New settings follow `organisations.grading_age_basis`.
- **Result semantics.**
  - Pass, fail, conditional pass and the result snapshot are as in plan 2026-12-08.
  - A protocol only adds detail, a prefilled score and a suggested result.
  - The examiner decides the result (STF §5.1).
