# Plan: Help texts and a guided tour

Status: **agreed** 2026-12-11. Stages 1 and 2 shipped; stages 3–4 later.

## 1. What is asked

- A guided tour of the interface.
- Help texts that everyone can reach.

## 2. Decisions (2026-12-11, Stefan Agnvall, all as proposed)

| #   | Question                      | Decision                                                                   |
| --- | ----------------------------- | -------------------------------------------------------------------------- |
| 1   | New dependency for the tour   | driver.js (MIT), wrapped in one file so it can be replaced.                |
| 2   | Help pages without signing in | Public.                                                                    |
| 3   | Where tour progress is kept   | In the database, so a tour is not offered again on every device.           |
| 4   | Start on first sign-in        | Offered in a dialog; a tour never starts by itself.                        |
| 5   | Who writes the texts          | Claude drafts en/sv/fi; Stefan reviews Swedish, a Finnish speaker Finnish. |
| 6   | Editing help texts in admin   | Later (stage 4).                                                           |

## 3. Stages

1. **Help texts** (flag `help`), shipped 2026-12-11:
   - `entities/help`: one Markdown file per article and language, a catalogue with each article's
     group, pages and review flags, `HelpHint` (the "?" button) and `HelpArticleBody`.
   - `widgets/help-panel`: the Help button in the app's top bar, which opens the article for the
     current page in a side panel.
   - `pages/help`: public `/help`, with articles grouped like the sidebar and a search, and
     `/help/<slug>`.
   - Links from the user menu, the public header and the login page.
   - Ten articles for _My training_: getting started, dashboard, progression, grading history,
     techniques, patterns, training log, self-test, gradings, profile and account.
   - "?" buttons on hokei groups (progression), self-reported gradings (grading history) and
     _My enrolment_ (a grading).
   - English is reviewed. Swedish and Finnish are drafts, shown with the "not reviewed" note until
     approved: set `reviewed.sv` / `reviewed.fi` in `catalog.ts`.
2. **Getting-started tour** (flag `guided-tour`), shipped 2026-12-11:
   - driver.js 1.14 (MIT), imported only in `features/guided-tour/lib/run-tour.ts`.
   - `user_tour` (one row per user and tour: version, completed or dismissed) behind
     `GET /api/me/tours` and `PUT /api/me/tours/<tour>`; self-scoped like the training goal, so no
     CASL subject. Classified `keep` in the copy policy.
   - `TourOffer` in the app layout offers the tour once per version and never while
     impersonating; "Tour" in the user menu starts it again.
   - Eight steps: welcome, the menu, dashboard, progression, gradings (if `grading-events` is on),
     help (if `help` is on), the user menu, done. Sidebar steps become centred cards on small
     screens.
   - Accessibility:
     - focus moves to the card's button on each step;
     - the arrow keys and Esc work;
     - animation is off with reduced motion;
     - driver.js's opener attributes are removed from headings and containers (axe
       `aria-allowed-attr`).
   - Tests: unit tests check that every step has texts in all three languages and an anchor that
     exists. The Playwright project `tour` runs after the other tests, because the flag offers the
     tour to everyone; it walks the tour, checks it is recorded and restarts it from the menu.
3. **Role tours**: instructor and examiner, club, federation, system, each with its articles.
   After stage 2 is in use.
4. **Editing help texts in admin**: later, when the texts have settled.

## 4. Rules for help texts

- A new article has a Markdown file in all three languages and an entry in `catalog.ts`. The tests
  fail otherwise, and fail on a file the catalogue does not list.
- No raw HTML in articles (the renderer skips it), and the first line is `# <title>`.
- "?" texts are UI strings: `help.hints.<key>` in all three locale files.
- The "?" opens on click, tap or Enter, never on hover alone (WCAG 2.2 SC 1.4.13).
