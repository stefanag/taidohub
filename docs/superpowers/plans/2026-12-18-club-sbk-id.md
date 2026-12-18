# Club SB&K ID Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

**Status:** agreed (Stefan, 2026-12-17). The number is Svenska Budo & Kampsportsförbundet's (SB&K)
club number; every signed-in user who can see the club may see it.

**Goal:** Swedish clubs carry their SB&K number. A club's own admins, the admins of any federation
above it, and sysadmin can set or remove it.

**Architecture:**

- `organisations.sbk_id` (text, nullable, unique index). Format 1–6 digits (`SbkIdSchema`, trimmed).
  Only for `type = 'club'` with `country = 'SWE'` (`SBK_ID_NOT_APPLICABLE` otherwise); a number
  another club holds is `SBK_ID_TAKEN` (409, `params.club`), also when a concurrent write hits the
  unique index.
- Not in `CreateOrganisationSchema` / `UpdateOrganisationSchema`: set only through
  `PUT /api/admin/organisations/:id/sbk-id` (`SetSbkIdSchema`), which is audited as an `update`.
- `GET /api/admin/organisations/:id/clubs`: the clubs anywhere below an organisation (recursive CTE
  `OrganisationsRepository.listClubsBelow`), for that organisation's admins and sysadmin.
- Authorization: `OrganisationsAbilityRules` adds, per `orgadmin` membership,
  `can('update', 'Organisation', ['sbkId'], { ancestorIds: <org> })`. `OrganisationsService.setSbkId`
  attaches the club's `ancestorIds` before `throwUnlessCan('update', …, 'sbkId')`; other checks carry
  no `ancestorIds`, so the rule grants nothing else. Club admins pass through their existing
  `manage` on the club.
- Web: `features/club-sbk-id` — `ClubSbkIdSetting` (My club), `FederationClubsSbkIds` (My
  federation: one editable row per Swedish club below). For sysadmin the number is a field of
  `OrganisationForm` on the club's edit page (saved through the same endpoint after the update) and
  a read-only row on the club's view page.

## Global Constraints

- `copy-policy.ts`: `sbk_id` is `keep` (not personal data).
- Migration `0064` from `drizzle-kit generate`; info model and OpenAPI regenerated.
- Strings in en/sv/fi, including `validation.sbkIdFormat` and `errors.api.SBK_ID_*`.

## Tasks

- [x] Schema, migration, copy policy, contract, error codes.
- [x] Ability rule, repository, service, controller; unit and HTTP e2e tests.
- [x] Entity API and hooks (+ `.api.test.ts`), feature, pages, help (en/sv/fi), Playwright spec.
- [x] `ci-verify` gate and PR.
