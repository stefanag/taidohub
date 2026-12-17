# Pattern Views Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

**Status:** agreed (Stefan, 2026-12-17: "gör nu samma omdesign för sidorna för hokei och sekvenser").

**Goal:** Give `/patterns` and `/admin/patterns` the same list/card views, filters and buttons as the
technique pages (see `2026-12-17-technique-views.md`).

**Architecture:** The technique-specific pieces become catalogue-wide, so both catalogues share one
implementation:

- `features/technique-filters` → `features/catalogue-filters`. Filter groups (classification roots,
  plus `status`) and their URL params are passed in by the page; the filter is
  `{ q, chosen: Record<group, codes> }`. `useCatalogueUrlState` keeps filter and view in the URL, and
  `validateCatalogueSearch` is every route's `validateSearch`.
- `widgets/technique-browser` → `widgets/catalogue-browser`, generic over the entry type; pages pass
  the groups, the texts (search label, result and count words) and card/row renderers.
- `shared/ui/catalogue-entry.tsx`: `CatalogueCard`, `CatalogueRow`, `CatalogueBadge`,
  `CatalogueAdminActions`. `entities/technique` and `entities/pattern` wrap them
  (`TechniqueCard/Row`, `PatternCard/Row`).
- `features/progress-menu`: `ProgressMenu` (technique or pattern) and `ProgressNotesButton`,
  moved from `pages/techniques`.
- `shared/lib/catalogue`: names in the user's language and the remembered view (grouped so
  `shared/lib` stays within Steiger's 15-module limit).
- Filter URL params live with each entity: `TECHNIQUE_FILTER_PARAMS`, `PATTERN_FILTER_PARAMS`
  (`type`, `subtype`, `status`).

## Global Constraints

- The hokei-subtype group is always shown (it was hidden until "hokei" was chosen). With counts per
  choice and "all groups must match", choosing a subtype simply narrows to hokei of that subtype.
- Generic strings move to `catalogue.filters.*`, `progress.menu.*` and `progress.notesFor`;
  catalogue-specific words (result, count unit, search label) stay per catalogue.
- `features/pattern-list-item` is removed.

## Tasks

- [x] Shared card/row, names and view helpers.
- [x] Generic filters, URL state and browser widget; technique pages moved onto them.
- [x] Pattern card/row, routes and both pattern pages.
- [x] Progress menu as a feature for both catalogues.
- [x] i18n (en/sv/fi) and the patterns and catalogue help articles.
- [x] Unit tests and `tests/patterns.spec.ts`.
- [x] Full `ci-verify` gate, then the PR.
