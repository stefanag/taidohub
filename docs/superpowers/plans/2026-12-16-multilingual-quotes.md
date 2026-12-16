# Multilingual Quotes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

Status: **implemented** 2026-12-16 (decisions 1–9). One PR.

**Goal:** change how dashboard quotes are stored and chosen.

- A quote is one quote in three languages, not three separate quotes. It has a Swedish, English
  and Finnish text, and a source in the same three languages. It has one background for all of
  them.
- Members of a club see a random quote drawn from their club's own quotes _together with_ the
  system standard quotes.
- Everyone else sees a random system standard quote: members of an international or national
  federation, and users without any organisation.

This replaces decisions 3 and 7 of
[2026-12-16-dashboard-and-quotes.md](2026-12-16-dashboard-and-quotes.md). Decisions 1, 2, 4, 5, 8
and 11 still hold.

**Architecture:**

- **Table.** The `quotes` table keeps one row per quote. The columns `lang`, `text` and `source`
  are replaced by:
  - `text_sv`, `text_en`, `text_fi` (required);
  - `source_sv`, `source_en`, `source_fi` (optional).

  The columns `original_text` (Japanese), `background_file_id` and `fallback_background` stay as
  they are, shared by all three languages. The naming follows the per-language columns the belt
  catalog already uses (`name_sv`, `name_en`, `name_fi`).

- **Random quote.** `GET /api/quotes/random` loses its `lang` parameter. It returns the whole
  quote, and the web app shows the text in the interface language. Switching language therefore
  changes the text of the quote on screen, not the quote itself.
- **Picking the quote.** The service picks the club as it does today (decision 8 of the
  dashboard plan).
  - For a club member, one quote is drawn uniformly from the club's own quotes together with the
    system quotes. If the club has turned the system quotes off, the draw uses the club's own
    quotes only.
  - For anyone else, the quote is drawn from the system quotes only.
- **Club setting.** The per-club setting lives in a new `quote_settings` table in the `quotes`
  module (`organisation_id` primary key, `include_system_quotes` boolean). This keeps the quotes
  feature self-contained and leaves the `organisations` module untouched. A club without a row
  uses the default (on).

**Tech Stack:** NestJS 11, Drizzle, CASL, `@repo/contracts` (Zod), React 19, TanStack Query,
Playwright. No new dependency.

## 1. Decisions (from the request, 2026-12-16)

1. **Every quote has all three languages.** Swedish, English and Finnish text are all required.
2. **The source has three language versions too** (`source_sv`, `source_en`, `source_fi`).
3. **One background per quote**, shared by its three languages: its own picture, or the
   gradient or standard enso picture.
4. **System quotes are shown to everyone.** This covers members of international federations,
   national federations and clubs.
5. **Clubs can also have their own quotes.** These are drawn at random _together with_ the system
   quotes, not instead of them.

## 2. Decisions on the open questions (agreed 2026-12-16)

6. **The source is optional per language.** Each language's source is saved only if it is
   filled in. The card shows the source in the user's language; when that one is missing, it
   falls back to the English source, then to any other.
7. **Existing club quotes are deleted.** A club quote in production today is in one language
   only. The data migration deletes these quotes and their background files. The three system
   quotes are merged by their fixed ids from 0059.
8. **Club and system quotes have an equal chance per quote, and a club can turn the system
   quotes off.**
   - By default a club member gets one uniform draw over the club's own quotes and the system
     quotes together.
   - A club setting, "show the system standard quotes" (on by default), lets the club's
     orgadmins and instructors turn the system quotes off. They are the same people who manage
     the club's quotes.
   - With the setting off, only the club's own quotes are drawn. If the club then has none, the
     system quotes are shown anyway, so the card is never empty because of the setting.
9. **Federations only see the system quotes.** Only clubs, plus sysadmin for the system quotes,
   have their own quotes and the setting. International and national federations do not.

## 3. Global constraints

- **Migrations** come only from `drizzle-kit`, in three steps, so that no data is lost:
  1. `db:generate` adds the new columns, nullable at first.
  2. `db:generate --custom --name multilingual_quotes` moves the data:
     - it merges the system quotes by their fixed ids from 0059 into the three ids for Swedish;
     - it deletes the club quotes (decision 7) and the merged system rows.

     It also deletes the `stored_files` rows of those quotes' backgrounds. See the task in §5.

  3. `db:generate` removes `lang`, `text` and `source`, and makes `text_*` required.

  The migrations run on staging and production only through `deploy.sh`. The migrations that
  have already shipped (0058, 0059) are left unchanged.

- **Copy policy.** In `copy-policy.ts`, the new columns are classified as `keep` (club content,
  not personal data), and the removed ones are taken out. After the change,
  `info-model:generate` is run and the result committed.
- **CASL is unchanged.** `manage Quote` stays per organisation, and the service still requires
  the organisation to be a club (or null for the system quotes). Reading and changing the club
  setting use the same `manage Quote` check for the club.
- **Copy policy for the new table.** `quote_settings` is classified in `copy-policy.ts` as well
  (`keep`), and its schema file is added to `info-model/areas.ts`.
- **The contract change is breaking.** `Quote` and `SaveQuoteInput` get the per-language fields,
  and `RandomQuoteQuery` is removed. The only client is the web app, which ships together with the
  backend. The offline cache key for the random quote drops `lang`. A persisted entry in the old
  shape fails contract parsing and is simply fetched again.
- **Strings.** Every new UI string is added in en, sv and fi. Finnish uses the established terms
  (seura, liitto).

## 4. File map

### Contracts (`packages/contracts`)

- `src/quotes.ts`:
  - `QuoteSchema`: `text: { sv, en, fi }` and `source: { sv, en, fi }`, each value nullable. The
    proposal uses nested objects in the API, mapped from the flat columns.
  - Remove `lang`.
  - `SaveQuoteSchema`: three required texts, and an optional source per language
    (decision 6).
  - New `QuoteSettingsSchema` (`includeSystemQuotes`) and `SaveQuoteSettingsSchema`, with the
    route `QuotesRoutes.settings`. The routes are `GET` and `PUT /api/quotes/settings`, with
    `?organisationId`.
  - Remove `RandomQuoteQuerySchema`, and update the meta descriptions and examples.
  - `QUOTE_LANGS` stays; it lists the keys of the objects.
- `src/__tests__/quotes.test.ts`, then rebuild, then regenerate `openapi/*`.

### Backend (`apps/backend`)

- `src/infrastructure/database/schema/quotes.ts`: the new columns, and an index on
  `organisation_id` only. A new `quote_settings` table, added to `info-model/areas.ts`.
- `drizzle/00NN_*.sql` ×3 (see §3), plus `copy-policy.ts` and `docs/information-model/*`.
- `modules/quotes/quotes.repository.ts`:
  - `findRandom(organisationId | null, includeSystem)` draws from the club's quotes together with
    the system quotes (`organisation_id = $1 OR organisation_id IS NULL`), or from the club's
    quotes alone, or from the system quotes alone. The `lang` filter is removed.
  - `getSettings` and `saveSettings` for `quote_settings`.
- `modules/quotes/quotes.service.ts`:
  - `random(actor)` without `lang`, following decision 8 (with the fallback to system quotes
    when the club has none);
  - `settings` and `saveSettings`, behind the same `manage Quote` check on a club;
  - deleting a quote removes its background file, as today;
  - field mapping for create, update and the API shape.
- `modules/quotes/quotes.controller.ts`: `random` takes no query parameters. New `GET` and
  `PUT settings` routes.
- Specs: `quotes.repository.spec.ts`, `quotes.service.spec.ts` and
  `quotes.controller.spec.ts`.
- `test/e2e/quotes.e2e.spec.ts`:
  - a club member gets club quotes as well as system quotes over repeated draws;
  - with the club's setting off, the member gets only club quotes, and gets system quotes when
    the club has none;
  - only the club's orgadmins and instructors may read or change the setting;
  - a federation member and a user without a club get only system quotes;
  - saving refuses a quote with a missing language;
  - the migrated system quotes are three, each in three languages.

### Frontend (`apps/frontend/src`)

- `entities/quote`:
  - `api/quote.api.ts`: `getRandomQuote()` without `lang`.
  - `lib/hooks.ts`: `quoteKeys.random` without `lang`.
  - `lib/lang.ts`: `quoteText(quote, lang)` and `quoteSource(quote, lang)`, with the fallback
    from decision 6.
  - `QuoteFace` stays.
- `features/quote-card`: picks the text and source for the interface language, and does not
  refetch when the language changes.
- `features/quote-manager`:
  - the language filter is removed, and the list shows the quote in the interface language;
  - `QuoteEditor` gets three text fields and three source fields, grouped per language and
    labelled with the language. The original text and the background are shared.
  - On the club page, a switch: "Visa systemets standardcitat" ("Show the system standard
    quotes"). It is not shown on the system page.
- `pages/club-quotes` and `pages/admin-quotes`: the copy now says that system quotes are mixed in
  with the club's own.
- i18n: field labels per language, in en, sv and fi.
- Help article `quotes.md` (sv, en, fi), and the quote paragraph of `dashboard.md`.
- Tests: `quote.api.test.ts`, `lang.test.ts`, `QuoteCard.test.tsx` and `QuoteManager.test.tsx`.

### Web tests (`apps/web-e2e`)

- `tests/quotes.spec.ts`:
  - create a club quote in three languages and see it in the list;
  - turn the club's system quotes off and back on.

  The text changing with the interface language is covered by `QuoteCard.test.tsx` instead. The
  interface language is saved on the user, and changing it for a shared test user would affect
  other tests.

- `tests/dashboard.spec.ts`: unchanged, except that a club member may now see either label
  ("From your club" or "Quote of the day").

## 5. Tasks

- [x] Contracts: new `Quote` and `SaveQuoteInput`, remove `RandomQuoteQuery`, tests, build.
- [x] Schema, then migration 1 (add columns).
- [x] Migration 2 (custom data migration). Test it on a local copy that has a club quote in one
      language (with a background) and the 0059 system quotes.
- [x] Background files of the deleted club quotes. The files module has no cleanup of
      unreferenced files, so migration 2 also deletes their `stored_files` rows. The bytes stay
      on the file area as unreferenced files, which are private and few (at most one per deleted
      quote). Say so in the PR.
- [x] Migration 3 (drop the old columns, make the texts required). Then `copy-policy.ts`,
      `info-model:generate` and `db:migrate` locally.
- [x] The `quote_settings` table, in the same generated migration as the new columns.
- [x] Repository, service and controller (settings included), with their specs.
- [x] Backend e2e.
- [x] OpenAPI regeneration.
- [x] `entities/quote`, `features/quote-card` and `features/quote-manager`, with their tests.
- [x] i18n (en, sv, fi), help articles, and `docs/architecture.md` if the quote description there
      changes.
- [x] Playwright: `quotes.spec.ts` and `dashboard.spec.ts`.
- [x] Full `ci-verify` gate (desktop, mobile, tour and offline included), then the PR.

## 6. Risks

- **The data migration is the only irreversible step.** It deletes the existing club quotes
  (decision 7). It runs before the new app starts (`deploy.sh`), and the nightly backup is the
  way back. It is tested locally against the shape production can hold: system quotes by their
  fixed ids, plus club quotes in one language.
- **Staging copies.** A pseudonymised copy from production after the change keeps the quote
  texts (`keep`). As before, it does not keep the private backgrounds.
