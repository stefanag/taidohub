# Technique List and Card Views Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

Status: **agreed** 2026-12-17. One PR. Frontend only.

**Goal:** the admin technique catalogue (`/admin/techniques`) and the user's technique page
(`/techniques`) each get two views: a list, as today, and a grid of cards. The user chooses the
view. On the admin page each card has icon buttons to view, edit and delete the technique. On
the user's page each card lets the user change their own progress. The filters show how they
work.

**Design:** https://claude.ai/artifact/Y3ocooEx2fiumnh6d3LL4Z (approved by Stefan, 2026-12-17).

**Architecture:**

- **Filtering.** Both pages load the whole catalogue once (`useTechniquesQuery()` with no ids,
  about 110 rows) and filter in the browser. The filter rule stays as it is today:
  - several choices within one group: any of them matches;
  - choices in different groups: all of them must match;
  - a technique with several classifications in a group matches if any of them is chosen.

  Filtering in the browser is what makes the per-option counts possible: each count is the
  number of techniques the choice would give with the other groups' choices kept.

- **URL state.** Both routes keep the filter state in the URL: `q`, `type`, `sotai`, `attack`
  and `view`, plus `status` on `/techniques`. Each group holds comma-separated codes.
  `/admin/techniques` already does this for `type`, `sotai` and `attack`; `/techniques` kept it in
  local state until now.
- **Remembered view.** The view (`list` or `grid`) is also saved on the device, one entry per
  page. A URL without `view` opens the last view used, and the grid on first use.
- **Changing progress from a card.** A status menu with the four levels saves the new status
  with `useUpsertTechniqueProgressMutation`. It sends the existing `studentNotes` and
  `lastPracticedAt` along with it, because the upsert would otherwise reset them. The notes
  button opens the existing `ProgressEditorDialog`.

**Tech Stack:** React 19, TanStack Router (search params) and Query, Tailwind, Radix dropdown
menu (`shared/ui/dropdown-menu`), Vitest and Testing Library, Playwright. No new dependency, no
backend or contract change.

## Global Constraints

- **FSD.**
  - Presentational card and row: `entities/technique/ui`, with an actions slot.
  - Filter logic and panel: a new feature, `features/technique-filters`.
  - Status menu: part of the techniques page (`pages/techniques/ui/TechniqueProgressMenu.tsx`), its only user;
    a separate feature slice would be flagged by Steiger as insignificant.
  - Layout shared by both pages (search, view switch, filter panel or mobile sheet, cards or rows):
    `widgets/technique-browser`, with each page passing its own buttons.
  - View toggle: `shared/ui`.
  - The view preference hook: `shared/lib`.
  - Pages compose these. No same-layer imports.
- **Strings.** Every string in en, sv and fi. The Finnish uses the established terms.
- **Accessibility.**
  - Icon buttons have an `aria-label` that names the technique.
  - The view toggle and the filter chips use `aria-pressed`.
  - The filter summary is a `role="status"`.
  - Touch targets are at least 44 px (filter chips 36 px, as the design has them).
- **Shared code.** `ClassificationMultiSelect` stays as it is; the forms and the pattern pages
  use it. `TechniqueListItem` is used only by the admin technique list, so it is replaced and
  removed.
- **Existing tests.** The accessibility test that opens the progress editor uses a button named
  `Progress: …`. It is moved to the new notes button, and the dialog is unchanged.

## File Map

- `shared/ui/view-toggle.tsx` (+ test): `ViewToggle` (`list` | `grid`).
- `shared/lib/view-preference/` (+ test): `useViewPreference(storageKey, fromUrl)`.
- `entities/technique/lib/name.ts`: `techniqueName(technique, lang)`, replacing three copies.
- `entities/technique/ui/TechniqueCard.tsx` and `TechniqueRow.tsx` (+ tests).
- `features/technique-filters/`:
  - `lib/filter.ts` (+ test): the match rule, option counts and the plain-language summary;
  - `ui/TechniqueFilters.tsx` (+ test): the panel with groups, counts, summary and "clear all".
- `pages/techniques/ui/TechniqueProgressMenu.tsx` (covered by the page test).
- `widgets/technique-browser/ui/TechniqueBrowser.tsx`.
- `pages/admin/techniques/list/ui/AdminTechniquesListPage.tsx` (+ test): search, view toggle,
  filters, cards or rows with view/edit/delete icon buttons.
- `pages/techniques/ui/TechniquesPage.tsx` (+ test): the same with the status group, the
  progress menu and the notes button.
- `app/router/routes/_app.admin.techniques.index.tsx` and `_app.techniques.tsx`: search params.
- `features/technique-list-item/`: removed.
- i18n en, sv and fi. Help articles for techniques (and the admin catalogue, if they describe the
  list).
- Playwright `tests/techniques.spec.ts` (new):
  - admin: switch view, filter with the summary, the card's view and edit icons;
  - user: change progress from a card, and the status filter.
- Playwright `tests/accessibility.spec.ts`: the progress editor is opened through the notes
  button.

## Tasks

- [x] Design approved.
- [x] Shared: `ViewToggle` and `useViewPreference`.
- [x] Entity: name helper, card, row.
- [x] Feature: filter logic and panel.
- [x] Page: progress menu.
- [x] Widget: technique browser.
- [x] Routes: search params.
- [x] Pages: admin, then user.
- [x] Remove `technique-list-item`.
- [x] i18n and help articles.
- [x] Unit and component tests, then Playwright.
- [x] Full `ci-verify` gate, then the PR.
