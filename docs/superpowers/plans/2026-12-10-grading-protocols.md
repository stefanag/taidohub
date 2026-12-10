# Plan: Digital grading protocols (checklists)

Status: **proposal** 2026-12-10, waiting for the decisions in §9. Requested 2026-12-10.

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

**Goal:** examiners fill in the Taido Hon'in grading checklist on a tablet or phone during a
grading. They tap a fault and the score updates at once. They can add notes, good points, bad
points and a general comment. The protocol is stored with the enrolment. The taidoka it concerns,
the event's examiners and its organisers can read it. Each protocol also has a read-only version
where tapping a check point opens its explanation. All protocol text exists in English, Swedish
and Finnish.

**Architecture:** this builds on grading events (plan 2026-12-08), inside the `grading-events`
module:

- The checklist itself (sections, items, check points and their labels) is versioned reference
  data in `@repo/contracts`, shared by backend and frontend.
- Two new tables hold one protocol per enrolment and examiner, and the check points marked on it.
- The score is computed from the marks on every change, by one pure function used by both
  backend and frontend.

**Tech stack:** NestJS + Drizzle + CASL contributor (backend); React + TanStack Query + FSD
(frontend); Zod contracts; i18n en/sv/fi.

**Spec:** three sources.

- The user's request.
- _Grading checklists_ (Taido Hon'in Grading Committee, pp. 55–57): three forms, for -tai/-in,
  -sei and -mei hokei.
- _Explanation of the Grading Checklist_ (pp. 35–54): text and about 150 photos and figures.

The user also built a standalone HTML prototype of the -tai/-in form (Claude Design export). It
keeps state in `localStorage`, addresses boxes by array index, takes the examinee's details as
free text, and passes at 85 and gives two steps at 90.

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
| -tai / -in | IV Sōtai gihō                           | 4 items × 5 check points (continuity & deployment, ma-ai & targeting, angle & targeting, kimegi & effect)                                                                                   |
| -sei       | V Seihō go tai (Seigyo gotai)           | 4 items × 5: shugi uke go tai, sokugi uke go tai, hijigi gohō ate, understanding of hokei. Each check point is a technique or concept (age uke … rendō), judged on position, part and angle |
| -mei       | VI Taiki kyūhō (nine breathing methods) | 10 points (nine methods + understanding of hokei). Each gives 1–2 minus points, at most −20 in total (explanation p. 53)                                                                    |

**Footer.** Good points, bad points, technical score, written exam score.

**Explanations.** The explanation PDF has a paragraph per check point (I–IV), per technique (V)
and per breathing method (VI), most with photos marked "Good" or "X: <fault>".

## 2. Proposal: what the examiner and the taidoka see

### Recording (examiner, during the grading)

- **Opening a protocol.** Open the grading → the enrolment row → **Protocol**. The header is
  filled in from the enrolment and is not typed: name, date of birth and age, club, grade held,
  grade applied for, grading date. The examiner picks the form (-tai/-in, -sei or -mei), with a
  default per §9 Q5.
- **Layout.** Like the prototype, one card per section with a row per item. Each row shows five
  large tap targets with the romaji term and a translation in the user's language.
  - Tap: mark the fault.
  - Tap again: clear it, so there is no double-tap.
  - On -mei breathing points, a second tap gives −2 and a third clears.
- **Live score.** A sticky bar shows the technical score (100 − points), the number of faults
  and a suggested result per the federation's thresholds (§9 Q2). Every tap is saved immediately
  and the score comes back from the server. The UI updates optimistically, so a slow hall network
  doesn't block the examiner. Taps that failed are retried, and the bar shows "not saved" until
  they succeed.
- **Comments.**
  - A note per item and per section, through the pencil button as in the prototype.
  - Good points (positive), bad points (negative) and a general comment.
  - The written exam score, when the grading has a written exam.
- **Finishing.** **Submit protocol** locks it for the taidoka to read. The examiner then reports
  the result as today, with the score and the suggested result prefilled from the protocol. The
  examiner still decides the result, as the STF rules say (§5.1).

### Reading with explanations (taidoka, examiners, organisers)

- **The protocol page.** It shows the same layout, read-only, with the marked faults highlighted,
  all notes, and good and bad points.
- **Explanations.** Tapping any check point, marked or not, opens a side sheet. It holds the
  explanation in the reader's language, the photos and figures with their "Good" and "X: …"
  captions, and the Japanese term.
- **Blank checklists.** `/gradings/checklists/<form>` shows a blank checklist in the same
  explanation mode. Taidokas can study it before a grading, with no protocol needed.

### Who sees what

- **Event examiners:** create and edit their own protocol for any enrolment at the event, until
  they submit it. A submitted protocol is edited by its examiner or a sysadmin. Correcting it after
  the result is reported doesn't change the result.
- **Event organisers** (`canManage`): read all protocols of the event.
- **The taidoka:** reads their own **submitted** protocols, never drafts. They are listed on the
  grading page and in "My data". The account export includes them.
- **Federation admins:** no special access in v1. The report (phase 4 of the earlier plan) keeps
  the score.

## 3. Data model

### Checklist definitions: code, not tables (§9 Q8)

`packages/contracts/src/grading-checklists/`:

- `checkpoints.ts`: one entry per check point. Each has a stable key (e.g. `kiso.rei.shui`), its
  romaji term (as in the explanation PDF, e.g. _Shui_, _Wanchō_) and labels `{ en, sv, fi }`.
- `forms.ts`: the three forms, each an ordered list of sections → items → check-point keys. Each
  form has a `version` (e.g. `honin-2024.1`) and a per-section scoring rule:
  - `{ kind: 'fault' }`: 1 point each.
  - `{ kind: 'graded', max: 2, sectionCap: 20 }`: for VI.
- `score.ts`: `scoreProtocol(form, marks)` returns `{ technical, faults, bySection }`, used by both
  the backend and the frontend.

The protocol stores its `form` and `version`. Old protocols are always read with the version they
were written with: the definitions keep old versions and never change a key.

Explanation texts (long, en/sv/fi) and images live only in the frontend:

- `apps/frontend/src/entities/grading-checklist/explanations/{en,sv,fi}/<form-section>.json`,
  loaded lazily.
- `apps/frontend/public/checklists/*.webp`: about 150 images extracted from the PDF, resized to
  about 600 px.

They are not UI strings, so they stay out of `locales/*.json`. A test checks that every check-point
key has an explanation in all three languages.

### Tables (new, in `schema/grading-events.ts`)

```
grading_protocol
  id                  uuid PK
  enrolment_id        uuid NOT NULL → grading_enrolment ON DELETE RESTRICT
  examiner_user_id    text NULL → user ON DELETE SET NULL      -- kept after account deletion
  examiner_name       text NULL                                -- snapshot, as on results
  form                text NOT NULL  ('tai_in' | 'sei' | 'mei')
  form_version        text NOT NULL
  technical_score     integer NOT NULL                         -- recomputed on every change
  written_score       integer NULL  CHECK 0..100
  good_points         text NULL
  bad_points          text NULL
  general_comment     text NULL
  notes               jsonb NOT NULL DEFAULT '{}'              -- { "<item or section key>": "text" }
  submitted_at        timestamptz NULL
  created_at, updated_at
  UNIQUE (enrolment_id, examiner_user_id)                      -- §9 Q1

grading_protocol_mark
  protocol_id         uuid → grading_protocol ON DELETE CASCADE
  checkpoint_key      text NOT NULL
  points              smallint NOT NULL DEFAULT 1  CHECK 1..2
  marked_at           timestamptz NOT NULL DEFAULT now()
  PRIMARY KEY (protocol_id, checkpoint_key)
```

- The service validates `checkpoint_key` against the protocol's form and version, so it needs no
  foreign key.
- `technical_score` is stored so the report and lists don't recompute it. It is always written by
  the same `scoreProtocol`.

## 4. API (contracts first)

| Method | Path                                          | Who                                | Does                                                                              |
| ------ | --------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------- |
| GET    | `/grading-enrolments/:id/protocols`           | examiners, organisers, the taidoka | Protocols the caller may read (taidoka: submitted only)                           |
| POST   | `/grading-enrolments/:id/protocols`           | an examiner of the event           | Create the caller's protocol `{ form }`; returns the existing one if there is one |
| GET    | `/grading-protocols/:id`                      | as above                           | Protocol with marks, notes and score                                              |
| PUT    | `/grading-protocols/:id/marks/:checkpointKey` | its examiner, until submitted      | `{ points: 1 \| 2 }`; returns `{ technical, faults, bySection }`                  |
| DELETE | `/grading-protocols/:id/marks/:checkpointKey` | as above                           | Clear the mark; returns the score                                                 |
| PATCH  | `/grading-protocols/:id`                      | as above                           | Notes, good/bad points, comment, written score, form (only while no marks)        |
| POST   | `/grading-protocols/:id/submit`               | its examiner                       | Lock the protocol and show it to the taidoka                                      |

- **Access rules.** A new CASL subject `GradingProtocol`. Every user gets `read`/`create`/`update`
  on the gate, and the service checks the concrete rows, with the same pattern as
  `GradingEnrolment`. Event examiners are identified through `grading_event_examiner`. The rule
  that an examiner never grades themselves applies.
- **Error codes** (in `ErrorCodes`, with `errors.api.*` in en/sv/fi): `PROTOCOL_SUBMITTED`,
  `UNKNOWN_CHECKPOINT`, `PROTOCOL_FORM_LOCKED`.
- **Result dialog.** When the caller has a protocol, the dialog prefills the score with
  `technical_score` and suggests the result from §9 Q2.

## 5. Frontend (FSD)

- **`entities/grading-checklist`.** Form definitions re-exported from contracts, the
  `scoreProtocol` hook, the lazy explanation loader, and `CheckpointButton` and `ExplanationSheet`
  (read-only).
- **`entities/grading-event`.** Protocol API and hooks, with an optimistic mark mutation and a
  retry queue.
- **`features/record-grading-protocol`.** The recording grid, score bar, notes dialog, and good
  points, bad points and comment fields.
- **`pages/grading-protocol`.** `/gradings/$eventId/protocols/$protocolId`. It shows the
  recording mode for its examiner while not submitted, and the explanation mode otherwise.
- **`pages/grading-checklist`.** `/gradings/checklists/$form`, a blank checklist in explanation
  mode.
- **Entry points.** A "Protocol" button on enrolment rows for examiners, and "Show protocol" for
  the taidoka and organisers.
- **Layout.** Tablet-first: five targets per row on wide screens, wrapping to three or two on
  phones. Tap targets are at least 44 px, and contrast meets the existing axe checks.
- **Strings.** UI strings are in en/sv/fi. Check-point labels come from contracts, explanations
  from the JSON files.

## 6. Translations

- **English.** The Hon'in texts as they are, labels and explanations.
- **Swedish.**
  - Labels: start from the prototype, but keep the PDF's romaji as the canonical term. The
    prototype writes _Udecho_, the PDF _Wanchō_.
  - Explanations: a draft translation from English.
- **Finnish.** A draft translation of labels and explanations.
- **Review.** All drafts are marked unreviewed in the JSON (`"reviewed": false`) until someone
  from each federation has gone through them (§9 Q7). Review never changes keys.

## 7. Phases (each its own PR on `main`, all behind `grading-events`)

1. **Checklists and explanations, read-only.**
   - Form definitions and `scoreProtocol` in contracts, with tests.
   - Explanation JSON, English first, and the extracted images.
   - The blank checklist page with the explanation sheet.
   - It is useful on its own for taidokas preparing for a grading.
2. **Recording.**
   - Tables and migration, repository, service, CASL rules, controller.
   - Unit and e2e tests.
   - The recording page with live score, notes and comments.
   - A Playwright flow: an examiner marks faults, the score updates, they reload and the faults
     are still there.
3. **Submit, read and result.**
   - Submit.
   - The taidoka's view with explanations.
   - The result dialog prefilled from the protocol.
   - Protocols in the account export and "My data".
   - A Playwright flow from the taidoka's side.
4. **Swedish and Finnish explanations.** The drafts in, flagged for review, and the test that
   every key exists in all three languages turned on. Labels are in all three languages from
   phase 1.

## 8. Global constraints (adaptations from the prototype and the PDFs)

- **Stable keys.** Check points have stable string keys, never array positions as in the
  prototype (`"2-3-4"`). A changed form gets a new `form_version`.
- **Database storage.** State lives in the database, not in `localStorage`. Every tap is saved.
- **Header data.** The header comes from the enrolment and the result snapshot (name, date of
  birth, club, grades), not from free text. The signature is the examiner's identity and
  `submitted_at`.
- **Thresholds.** The prototype's thresholds (85/90) differ from STF's rules (§5.2: 0–80 fail,
  81–90 pass, 91–100 two steps within one colour, kyu only). The suggested result follows the
  decision in §9 Q2. The examiner decides the result either way.
- **Romaji.** The PDF's romaji are canonical. The prototype's variants (_Udecho_, _Kihatsu
  seiken_ …) are not used as terms.
- **Database conventions.** uuid PKs; Drizzle only in repositories; migrations from
  `drizzle-kit generate`; info model regenerated.
- **Results unchanged.** No new result semantics: pass, fail, conditional pass and the snapshot
  are as in plan 2026-12-08. The protocol only adds detail and a prefilled score.

## 9. Decisions needed

| #   | Question                                                                                    | Proposal                                                                                                                                                                                                      |
| --- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | With several examiners at a grading: one protocol each, or one shared?                      | **One each**, all readable by the taidoka. The prefilled score is the reporting examiner's own.                                                                                                               |
| Q2  | Which thresholds does the suggested result use: STF's 81/91 or the prototype's 85/90?       | **STF's §5.2: 81 pass, 91 two steps (kyu only)**, unless the federation has changed them.                                                                                                                     |
| Q3  | How do -sei section V points score: 1 point per marked technique, like faults?              | **1 point each**, like sections I–IV.                                                                                                                                                                         |
| Q4  | Can the same fault count more than once (e.g. three times in one hokei)?                    | **No**, one mark per check point, as on paper. Only -mei breathing points take 1 or 2.                                                                                                                        |
| Q5  | Which form does a protocol use?                                                             | The examiner picks it. The default is -tai/-in for kyu grades and dan grades up to 3 dan, and -sei/-mei per the hokei applied for. If the rank's requirements name the hokei, that can set the default later. |
| Q6  | May the Hon'in explanation texts and photos be published in the app (signed-in users only)? | Needs permission from the Hon'in Grading Committee or WTF. Without it, ship our own short explanations without photos.                                                                                        |
| Q7  | Who reviews the Swedish and Finnish texts?                                                  | One person per federation. Drafts are visible but marked until reviewed.                                                                                                                                      |
| Q8  | Checklists in code (versioned) or editable by admins in the app?                            | **Code** in v1: they change rarely, and versioning keeps old protocols readable. Admin editing can come later.                                                                                                |
| Q9  | Does the taidoka see a protocol before the result is reported?                              | **Only after submit**, and submit comes before the result.                                                                                                                                                    |
