# Mobile Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

Status: **agreed** 2026-12-13 (decisions 1–5). Stages 0–4 shipped; stage 3 awaits its trial at a real grading on staging. Next: the proposal for decision 6.

**Goal:** every page usable on a phone: no sideways scrolling at 320 px, tap targets a thumb can
hit, no zoom when a field gets focus, and grading usable at the grading table on a phone or
tablet. The desktop layout stays as it is.

**Architecture:** frontend only. Shared fixes in `shared/ui` first (fields, buttons, dialogs, top
bar), then a shared list component for tables, then the grading pages, then the long forms. No
database, contract or dependency changes.

**Tech Stack:** React 19, Tailwind 4 (`pointer-coarse:` variant, `md` = 768 px), Radix, the
existing `Sheet`, Playwright with axe.

**Spec:** the proposal "Mobilanpassning av TaidoHub – förslag och plan" (Claude doc, in
Swedish, 2026-12-13), with its measurements of every page at 390 px.

## 1. Decisions

1. Narrowest screen: **320 px**, as WCAG 2.1 SC 1.4.10 (Reflow) requires; the tests also run
   at 390 px (iPhone 13).
2. Tap targets: **44 px on touch screens** (`pointer-coarse:`), unchanged with a mouse. WCAG
   2.5.8's 24 px is the floor the tests enforce.
3. Tables on a phone: **a card per row** for lists people act on (users, students, audit log,
   members, feature flags, examiners, my data); **scrolling inside their own frame** for wide
   reference tables (belt systems, ranks, shogo titles, grading report, system documentation).
4. Ambition: **fully mobile** for training, teaching and grading. Admin pages readable and
   usable; heavy editors (techniques, patterns, legal texts, rich text, visuals) may stay
   desktop-first but must not scroll sideways.
5. **No feature flag**: the changes are layout, and a flag would double the code. Each stage is
   its own PR from `main`, checked on staging.
6. Installable app and offline protocols: **not in this plan**. A separate proposal and plan
   follow once stages 1–4 have shipped.

## 2. Global constraints

- Mobile is `< md` (768 px), as the sidebar already uses (`useIsMobile`). Touch sizes key on
  `pointer-coarse:`, not on width.
- Fields, selects and text areas: `text-base md:text-sm` (16 px below `md`, as shadcn does).
- Keep the native date and time inputs: they open the phone's own picker.
- No new dependencies. Dialogs become bottom sheets below `md` inside `shared/ui/dialog.tsx`, so
  the 24 dialogs follow without changes.
- Every new UI string in en/sv/fi.
- Each PR attaches before/after screenshots at 390 px and at desktop width for the pages it
  changes.

## 3. Stages

0. **Measurement and guard**, shipped 2026-12-13:
   - Playwright projects `mobile-390` (iPhone 13 viewport, touch) and `mobile-320` (320 × 640),
     Chromium, after the desktop tests and before the tour.
   - `mobile/pages.ts` lists every page of each role's sidebar, the public pages, and the detail
     pages the data reaches. `mobile-setup` creates a grading with an enrolment, so the grading
     page and the protocol are measured.
   - `fixtures/mobile.ts` checks three things: sideways scrolling (`overflow`), axe
     `target-size` (`target-size`), and fields under 16 px (`input-zoom`).
   - `mobile/known-issues.ts` lists what each page still gets wrong, per width, as CI's data
     shows it. A test fails on a problem not listed, and on a listed problem that is gone. At
     the start it lists 23 pages at 390 px and 26 at 320 px:
     - `overflow`: users, audit log, students, organisations and an organisation's page, admin
       techniques, my data, the grading report, system documentation and the grading page; at
       320 px also techniques, the training log, the belt catalogue and a student's page.
     - `input-zoom`: the public pages, profile, training log, grading report, legal texts, new
       grading, the protocol, users, organisations, technique form, labels and audit log.
     - No page fails axe `target-size`.
1. **The basics in `shared/ui`**, shipped 2026-12-13:
   - **Fields at 16 px.** Text fields, selects and text areas get 16 px below `md` and on touch
     screens. This is done through one rule in `app/styles/globals.css`, outside Tailwind's
     layers, rather than `text-base md:text-sm` in each component: it also covers the
     hand-written fields and text areas that do not use `Input`.
   - **Touch-sized buttons.** On touch screens every `Button` gets `pointer-coarse:min-h-11
     min-w-11`. The dialog and sheet close buttons get a 44 px tap area around their 16 px icon.
   - **Dialogs as bottom sheets.** Below `md` they open full width from the bottom, at most 90 %
     of the screen high, scrolling, with `DialogFooter` fixed at the foot (bottom safe area
     included). From `md` they are centred, at most the screen's height less 2 rem, scrolling.
   - **No top bar change.** The top bar was already sticky. Without `viewport-fit=cover` iOS
     keeps the page inside the camera cut-out, so only the bottom sheets need safe-area
     padding.

   Removed every `input-zoom` entry; no other entry changed.
2. **Lists and tables**, shipped 2026-12-13:
   - **The root cause.** The app layout's `<main>` is a flex child. Without `min-w-0` it grew to
     the widest content that could not break, and took the whole page with it, header rows,
     tabs and filters included. `min-w-0` on it fixed most of the sideways scrolling at once.
   - **`DataList` in `shared/ui`.** It renders a table from `md` and a card per row below it, from
     one set of columns. Only the view that fits is rendered, chosen by `useIsMobile`, so jsdom
     unit tests keep seeing the table. A column is the card's `title`, a `detail` line or
     `hidden`; it supports actions, card-only actions, an expanded detail row and a test id per
     row. `useIsMobile` now reads the media query rather than `innerWidth`, which grows on a
     phone when a page is too wide, and works without `matchMedia`.
   - **Cards** for users, students, the audit log (before/after under the card), organisation
     members, my data (three lists; printing from a computer still gives tables), the examiner
     register and feature flags.
   - **The organisation tree** puts the type and country under the name on a phone, with less
     indent per level and a taller name target.
   - **Scrolling in their own frame:** the belt systems, ranks and shogo titles, the grading
     report, and the belt catalogue's tabs. The system documentation's grid column no longer
     grows with its code blocks, and its inline code and links break.
   - **Page edges.** `container` has 1 rem padding below `sm` (2 rem from `sm`), and pages
     with `p-8` use `p-4 md:p-8`.
   - **Headers that wrap.** Page header rows with a title and a button wrap, including
     `ResourceAdminListPage`, whose New button no longer gets squeezed.

   Removed every `overflow` entry except the grading page.
3. **Grading**, shipped 2026-12-13:
   - **The grading page** lists its enrolments with `DataList`. On a phone each enrolment is a
     card, with Protocol, Report result and Withdraw in a row at its foot. `DataList` gained
     `cardActionsAt="bottom"` for this.
   - **Previous and next taidoka** on the protocol page. They step through the enrolments
     whose protocol the caller can open, in the grading page's order. The links are fixed at
     the foot of a phone screen. Text fields save on blur, so leaving through them loses
     nothing. The view starts afresh for each taidoka.
   - **Tablets** (768–1023 px): the sidebar starts folded to its icons on every page, and its
     button shows in the top bar up to `lg`. The protocol gets about 760 px instead of 460 px
     at 810 px.
   - **Changed from the plan, after measuring the protocol:**
     - **No Save button.** The protocol already saves every mark at once and every text
       field on blur.
     - **No collapsible sections.** They would add taps and hide marks.
     - **No one-column protocol on tablets.** The check points are already at least 56 px
       high, in two columns on a phone and three on a tablet, and the score bar is already
       sticky. The 44 px note buttons come from stage 1.
     - **Checklists page:** it passed at both widths without changes.

   Removed the last entry: `mobile/known-issues.ts` is empty. Still to do: try it at a real
   grading on staging, on a phone and a tablet.
4. **Long forms and the rest**, shipped 2026-12-13:
   - **`FormActions` in `shared/ui`.** These are the buttons at the end of a long form. Below
     `md` they stay at the foot of the screen while the form scrolls (bottom safe area
     included); from `md` they sit at the end of the form as before. Used on the technique and
     pattern forms, the grading form (new and edit), rank requirements, and the legal text
     editor.
   - **Tour card.** On touch screens its buttons and close button are 44 px. The card was
     already `min(22rem, 100vw - 2rem)` wide, so nearly the full width of a phone.
   - **Help panel.** It already filled a phone's width (`w-full sm:max-w-md`), so it needed no
     change.
   - **`/help`.** Its article links fill a 44 px row on touch screens.
   - **Playwright.** `mobile/touch.spec.ts` pins the sticky buttons on a long form and the
     44 px help links.

## 4. Later

- **Installable app and offline protocols** (decision 6): its own proposal and plan, now that
  stages 1–4 have shipped.
- **Nested `main`.** The app layout and several pages each render a `<main>`, so signed-in pages
  have two. This was found while measuring; it is an accessibility fix of its own, outside this
  plan.
