# TaidoHub — Design Specification

> Reference document for reviewing and maintaining the visual design of the Taidohub webapp.

> **Status:** describes the app as built (checked 2026-12-07). [`apps/frontend/src/app/styles/globals.css`](apps/frontend/src/app/styles/globals.css) is the source of truth for tokens: if §2 drifts from it, update this file. The earlier mockup-based target designs (dashboard cards, a requirements page, a permissions page) are kept in [`docs/history/design-mockups.md`](docs/history/design-mockups.md).

---

## 1. Brand & Creative Principles

Taidohub is a digital training companion for a Japanese martial-art federation. The visual language is built on two ideas in tension:

- **Stillness** — disciplined grid, minimal ornament, generous whitespace (the *Maai* of intentional space).
- **Motion** — bold typography, deliberate asymmetry on hero rows, intentional sizing that drives focus.

Concrete principles flowing from this:

1. **Minimalist & disciplined.** No decorative clutter. No effects for their own sake.
2. **Japanese aesthetic.** Kanji displayed prominently. Serif italic for quote passages. Generous line-height on Japanese passages.
3. **Readable hierarchy.** Large headlines, muted secondary text, clear section numbering, weight-driven separation rather than dividers.
4. **Three-voice palette.** Deep navy primary ("The Authority"), bright gold secondary ("The Energy"), slate-blue tertiary ("The Atmosphere"). Surfaces are navy-tinted neutrals so the system reads cohesive.
5. **Sharp by default, restrained roundedness when softening.** 4 px base radius (cards, chips, buttons); 6–8 px when a container is elevated or modal; full pill only for chips and avatars. Never sloppy, oversized corners.
6. **Tonal layering over outlines.** Section boundaries come from background-color shifts and whitespace first; borders are reserved for accent and accessibility fallback (see §4 and §5).
7. **Asymmetric where it matters.** Hero rows and feature blocks use intentional column ratios (3+2, 8+4) over uniform grids. Repeating content cards may use uniform grids (3+3+3) — the rule is *intentional sizing*, not "no grids".

---

## 2. Color Tokens

All colors come from [`apps/frontend/src/app/styles/globals.css`](apps/frontend/src/app/styles/globals.css) via the Tailwind `@theme` directive. The hex values below mirror what's declared in that file — if you change a token, update both. Every CSS token is also a Tailwind utility: `--color-primary` → `bg-primary`, `text-primary`, `border-primary`, etc.

### Surface scale (light → dark)
Navy-tinted neutrals — never raw grays.

| Token | Hex | Usage |
|---|---|---|
| `surface-container-lowest` | `#ffffff` | Innermost card backgrounds (sensei note) |
| `surface-container-low` | `#eef2f9` | Section card backgrounds (Requirements, Admin) |
| `surface-container` | `#e4eaf4` | Mid-level containers |
| `surface-container-high` | `#dbe3f0` | Elevated surfaces |
| `surface` / `background` | `#f5f7fb` | Page background |
| `surface-dim` | `#c8d5e8` | Dividers, disabled |
| `surface-variant` | `#dce4f0` | Input backgrounds, chips |

### Primary scale — "The Authority" (deep navy)
| Token | Hex | Usage |
|---|---|---|
| `primary` | `#2D5FA2` | Brand color — nav, headings, CTA buttons, accents |
| `primary-container` | `#1b3a6b` | The sidebar and other dark, high-contrast surfaces |
| `primary-strong` | `#26508c` | Primary darkened so gold text on it meets WCAG AA — the sidebar's active item (`--sidebar-accent`) |
| `primary-foreground` | `#f5f8fa` | shadcn-style foreground pair for `bg-primary` |
| `on-primary` | `#ffffff` | Text/icons on primary bg |
| `on-primary-container` | `#a8c8ff` | Muted text on dark navy card |
| `inverse-primary` | `#a8c8ff` | Light primary tint for very dark backgrounds |

### Secondary scale — "The Energy" (gold)
| Token | Hex | Usage |
|---|---|---|
| `secondary` | `#FEC922` | Bright gold accent — chips, status flags, decorative highlights |
| `secondary-container` | `#FEC922` | Same swatch — chip background paired with `on-secondary-container` |
| `secondary-foreground` | `#0f172a` | shadcn-style dark foreground for `bg-secondary` |
| `on-secondary` | `#3a2e00` | Dark brown text on gold |
| `on-secondary-container` | `#3a2e00` | Text in gold chips |

### Tertiary scale — "The Atmosphere" (slate / soft blue)
| Token | Hex | Usage |
|---|---|---|
| `tertiary` | `#3b475c` | Slate dark surface — quiet card backgrounds, atmospheric panels |
| `tertiary-container` | `#CDDAF4` | Soft pastel-blue chip / illustration background |
| `on-tertiary` | `#ffffff` | Text on the slate surface |
| `on-tertiary-container` | `#1a2740` | Dark text on the pastel container |

### Text
| Token | Hex | Usage |
|---|---|---|
| `on-surface` | `#0d1b2e` | Body text — navy-tinted near-black, never pure `#000` |
| `on-surface-variant` | `#3b4559` | Secondary/muted text |
| `on-background` | `#0d1b2e` | Same as on-surface |

### Semantic
| Token | Hex | Usage |
|---|---|---|
| `error` | `#ba1a1a` | Error messages |
| `error-container` | `#ffdad6` | Error backgrounds |
| `outline` | `#6b7a94` | Borders |
| `outline-variant` | `#bcc5d4` | Subtle dividers / "ghost border" fallback |

### Rules

- **No pure black.** All "blacks" in the system are navy-tinted near-blacks (`#0d1b2e`, `#1b3a6b`, `#3b475c`). When picking a new dark token, tint it with the primary navy seed — never use `#000000`.
- **All grays are tinted.** Picking a generic Tailwind gray (`gray-500`) is a smell; prefer the surface/outline tokens above so the palette stays cohesive.
- **Shadcn HSL pairs.** [`globals.css`](apps/frontend/src/app/styles/globals.css) also declares a parallel block of HSL tokens (`--color-border`, `--color-input`, `--color-ring`, `--color-destructive`, `--color-muted`, `--color-accent`, `--color-popover`, `--color-card`) that the shadcn primitives consume. They aren't part of the brand palette above — they're there so dropped-in shadcn components don't render unstyled. Reach for the MD3 tokens above for first-party styling.

---

## 3. Typography

### Font families
| Variable | Stack | Usage |
|---|---|---|
| `font-headline` | Manrope + Noto Sans JP | Headings, card titles, nav branding |
| `font-body` | Manrope + Noto Sans JP | Body text, descriptions, form labels |
| `font-label` | Space Grotesk | Compact labels, badges, stat tiles, technical/metadata strings |

Japanese characters render in **Noto Sans JP** wherever the stack falls back to it (i.e. `font-headline` and `font-body`). Pure-label surfaces (`font-label`) intentionally stay Latin-only — they're not where Japanese text belongs.

### Type scale (Tailwind classes in use)
| Class | Usage |
|---|---|
| `text-2xl font-semibold tracking-tight` | Page title (`h1`) |
| `text-lg font-semibold` | Section headings (`h2`) |
| `text-sm font-semibold` | Card titles, table headers |
| `text-sm` / `text-xs text-on-surface-variant` | Body in dense views / muted descriptions |
| `japanese-text text-6xl font-bold` | The kanji quote on the login page |
| `font-headline text-5xl` | Rank name on the public rank page |

### Japanese text utility
```css
.japanese-text {
  font-family: 'Noto Sans JP', sans-serif;
  line-height: 1.6;
}
```
Applied on large kanji headings and quote passages.

### Three voices, one rule

Manrope is the humanist anchor (headlines + body); Space Grotesk is the technical foil for labels, overlines, and stat-tile units; Noto Sans JP carries Japanese passages. The split exists so editorial contrast comes from typographic *role* — when you reach for `font-label`, the type immediately reads as metadata, not as continuation of body copy.

---

## 4. Spacing, Radius, Layout

### Border radius scale
| Level | Variable | Value | Usage |
|---|---|---|---|
| 0 | (no variable) | 0 px | Extra-crisp surfaces; rare |
| 1 | `--radius-xs` / `--radius-sm` | 4 px | Default — cards, chips, buttons, inputs, eyebrows |
| 2 | `--radius-md` | 6 px | Slightly elevated containers |
| 3 | `--radius-lg` | 8 px | Modal-type containers |
| 4 | `--radius-xl` | 12 px | Larger modals, content cards |
| Pill | `--radius-full` | 9999 px | Pills, avatars, fully-rounded toggles |

The design deliberately avoids large rounded corners. Default is Level 1 (Tailwind's `rounded-xs` / `rounded-sm` both resolve to 4 px); reach for higher only when softening matters. Pill is for fully-circular shapes only.

### Spacing & layout

- **Page width.** Pages are `<main className="container py-8">`; forms and reading pages narrow it with `max-w-3xl` (or `max-w-2xl`). Sign-in style pages centre a card on the screen.
- **Vertical rhythm.** `space-y-5` for stacked sections; `gap-4` / `gap-8` for grid gaps.
- **Asymmetric hero rows.** When the page has a feature row, prefer ratios like `grid-cols-5` split as `col-span-3` + `col-span-2`, or 8+4 — not uniform 6+6. Repeating content cards (stat tiles) use uniform grids; that's fine.
- **Sidebar.** Built on shadcn's `<SidebarProvider>` + `<Sidebar>` primitives ([`shared/ui/sidebar.tsx`](apps/frontend/src/shared/ui/sidebar.tsx), composed in [`widgets/appsidebar/`](apps/frontend/src/widgets/appsidebar/)). Width is driven by the `--sidebar-width` CSS variable (22 rem expanded, 3 rem icon rail). The provider lays itself out beside the main content via CSS grid — no manual `ml-*` offset on the content area.
- **"Ma" rule.** When a section feels crowded, prioritise whitespace over dividers.

### Sidebar specifics

- **Width.** `SIDEBAR_WIDTH` in [`shared/ui/sidebar.tsx`](apps/frontend/src/shared/ui/sidebar.tsx) is the single source of truth; mobile (`SIDEBAR_WIDTH_MOBILE`) and the collapsed rail (`SIDEBAR_WIDTH_ICON`) are tuned independently.
- **Logo.** `<SidebarHeader>` carries the `Logo` wordmark (`shared/ui/brand`), and `LogoMark` in the collapsed rail.
- **Nav.** Items render via shadcn's `<SidebarMenuButton>` with `isActive` driven from the current route. Active/inactive styling comes from the primitive — don't reach in with bespoke classes for these states.
- **Admin group.** Shown when `ability.can('manage', 'Organisation')` or the user can manage requirement sets; each entry has its own ability check (§11).
- **Footer.** `<SidebarFooter>` holds `NavUser`: the signed-in user's name or email, opening a menu with settings, language and sign out.
- **Rail.** `<SidebarRail>` is included so the collapse/expand affordance is always reachable.

---

## 5. Surfaces & Elevation

Depth is achieved through **tonal layering** rather than drop shadows. Treat the UI as physical layers of fine paper — contrast in brightness creates "lift" without visual clutter.

### Layering principle

1. **Base layer:** `surface` / `background` for the page itself.
2. **Elevated content:** `surface-container-low` and friends — separation through tonal lift, not shadow.
3. **Sunken content:** search-bar-style utilities use deeper neutral tints.
4. **Dark accent surfaces:** `primary-container` (deep navy, the sidebar's `--sidebar`) and `tertiary` (slate) for high-contrast moments. `tertiary-container` is the *light* pastel blue — use it for chips and illustration backgrounds, not for dark accent.

### Borders & dividers — when, when not

The hard rule "no 1 px borders ever" was rejected during reconciliation because the codebase does use accent borders (`border-l-2 border-primary` on hover, `border-b` between list rows) and they read as ornament, not section division. Working rules:

- **For section boundaries:** prefer background-color shifts (tonal lift between containers) and whitespace. Don't reach for `border` first.
- **For accents and ornament:** thin borders are permitted — a `border-l-2` accent, per-row `border-b` for list dividers, `border-outline-variant` on tables.
- **Accessibility fallback:** if a real border is needed for clarity, use `outline-variant` at low opacity as a "ghost border".
- **Never:** an opaque 1 px outline drawn around a card to "hold it together". That kills the editorial feel.

### Shadows

Avoid dropshadows by default. When a floating element genuinely requires elevation:

- Use an extra-diffused shadow tinted with the primary neutral, never pure black.
- Reserve shadows for things actually floating over content — popovers, tooltips. Static cards don't need them.

---

## 6. Effects (opt-in)

Two effects are documented as available but not currently in production. They land when a specific use case justifies them — don't apply broadly.

### Taido Gradient

For primary CTAs or hero backgrounds: a subtle linear gradient transitioning from `primary` to `primary-container`. Treats the dark surface like a developed photo print rather than a flat solid. Currently unused in the live UI.

### Glassmorphism

Reserved for floating navigation, dropdowns, or full-screen overlays:

```css
background: color-mix(in srgb, var(--color-surface) 80%, transparent);
backdrop-filter: blur(24px);
```

Maintains the "Motion" feel without losing legibility. Currently unused; would be appropriate for a future floating quick-action menu or impersonation banner.

### Kinetic imagery

When using photographic imagery (athletic action, etc.), images don't have to be perfectly rectangular — image masks and subjects "breaking" the container can add depth.

---

## 7. Icons

All icons use **Lucide** via `lucide-react`. Icons are React components, not glyph fonts — import per icon and size with the `size` prop (defaults to 24 px, matching Material Symbols' default optical size). Stroke width defaults to 2; nudge to 1.5 for small UI (badges, inline indicators) when it feels too heavy.

```tsx
import { LayoutDashboard } from 'lucide-react';
<LayoutDashboard className="size-4" aria-hidden />
```

Pair Lucide with the surrounding text colour (`text-on-surface`, `text-primary`, etc.) rather than fixed greys. For decorative icons set `aria-hidden`; for icon-only buttons provide an `aria-label`.

### Icons in the navigation

| Sidebar entry | Lucide component |
|---|---|
| Dashboard | `LayoutDashboard` |
| Profile | `UserRound` |
| Progression | `TrendingUp` |
| Grading history | `ScrollText` |
| Techniques | `Swords` |
| Patterns | `BookOpen` |
| Training log | `Dumbbell` |
| Self-test | `BrainCircuit` |
| Students | `GraduationCap` |
| Pending operations | `Bot` |
| My organisation, Admin → Organisations | `Building2` |
| Admin → Users | `Users` |
| Admin → Terms and privacy | `Scale` |
| Admin → Audit log | `History` |
| Admin → Belt catalog | `Award` |
| Admin → Labels | `Tag` |
| Admin → Techniques | `Wrench` |
| Admin → Patterns | `LibraryBig` |
| Admin → Feature flags | `Flag` |
| Admin → Statistics | `BarChart3` |
| Admin → System documentation | `FileText` |
| Admin → Requirement sets | `ClipboardList` |
| Admin → Rank requirements | `ClipboardCheck` |

Loading spinners use `Loader2` with `animate-spin`.

---

## 8. Components

The frontend follows Feature-Sliced Design (see [`docs/architecture.md`](docs/architecture.md) §5). Visual building blocks:

| Where | What |
|---|---|
| [`shared/ui/`](apps/frontend/src/shared/ui/) | shadcn/ui primitives restyled with the tokens: `button`, `input`, `label`, `select`, `dialog`, `sheet`, `popover`, `dropdown-menu`, `tabs`, `tooltip`, `card`, `badge`, `avatar`, `separator`, `skeleton`, `progress`, `calendar` and `date-picker`, `form` (react-hook-form + Zod), `sidebar` |
| `shared/ui/` (TaidoHub-specific) | `belt-badge` and `belt-graphic` (rank visuals from the belt tokens, §10), `rich-text` (Quill editor and viewer), `progress-pill`, `classification-multi-select`, `resource-admin` (the admin list shell), `brand` (`Logo`, `LogoMark`) |
| [`widgets/`](apps/frontend/src/widgets/) | `appsidebar`, `header`, `impersonation-banner`, `organisation-tree`, `club-card`, `feedback-badge`, the audit-log and users tables and their filters |
| [`features/`](apps/frontend/src/features/) | forms and dialogs per resource, editors (progress, rank requirements, legal documents), `stat-tile`, `rank-breakdown`, `trend-sparkline`, `coverage-meter`, `next-rank-card`, `grading-timeline`, `locale-switcher` |

### Component patterns

**Buttons.** shadcn `Button` variants: `default` (solid `bg-primary`, the main action), `outline` and `secondary` for secondary actions, `ghost` and `link` for low-emphasis actions, `destructive` (the `error` red) for deleting.

**Cards & containers.** Tonal surface variations with small radii (§4). Section separation via vertical gaps and weight-driven typographic hierarchy, not outlines.

**Forms.** shadcn `Form` with react-hook-form and the `@repo/contracts` Zod schema; field errors come from `FormMessage`, translated (`validation.*`). One `<Label htmlFor>` per control (§15).

---

## 9. Page Inventory

Routes live in `apps/frontend/src/app/router/routes/`; each mounts one page slice from `pages/`.

| Audience | Pages |
|---|---|
| Signed out | `/` (start), `/login`, `/register`, `/forgot-password`, `/reset-password`, `/set-password` (from an invitation), `/verify-email`, `/legal/$owner/$kind` (published terms), `/ranks/$slug` (public rank page), `/oauth/consent` (AI-client consent) |
| Every signed-in user | `/dashboard`, `/profile`, `/progression`, `/grading-history`, `/techniques`, `/patterns`, `/training`, `/self-test`, `/settings` (and `/settings/labels`), `/my-data` |
| Instructors | `/students`, `/students/$userId` |
| Organisation admins | `/my-organisation`, `/organisation/$id/statistics`, `/pending-operations` |
| Sysadmins (Admin group) | `/admin/users`, `/admin/organisations` (list, new, view, edit), `/admin/legal-documents`, `/admin/audit-log`, `/admin/belt-catalog`, `/admin/labels`, `/admin/techniques` and `/admin/patterns` (list, new, view, edit), `/admin/feature-flags`, `/admin/statistics`, `/admin/system-docs`, `/admin/requirement-sets`, `/admin/rank-requirements` |

Some pages sit behind feature flags (training log, self-test, grading history and others; README §14), and some admin pages are open to organisation admins for their own organisations (terms and privacy, requirement sets, rank requirements). Admin CRUD pages follow [`docs/admin-page-pattern.md`](docs/admin-page-pattern.md).

---

## 10. Belt Color Mapping

Belt swatches are identity colours: they represent ranks, not brand voice, and intentionally sit outside the three-voice palette in §2. Defined as tokens in [`globals.css`](apps/frontend/src/app/styles/globals.css) so consumers reference them by name (`bg-belt-yellow`, `text-belt-blue`, …) rather than re-typing the hex. Note that `BeltGraphic` (`shared/ui/belt-graphic/`), which draws ranks in the app, still carries its own hex gradients, and some differ from these tokens (green `#209920`, brown `#AF6F09`, black `#333333 → #111111`). Moving it onto the tokens is open work.

**Do not** reuse these tokens for general accents — gold for "highlight," brown for "warmth", etc. — that's what `secondary` and friends are for.

### Solid belt colours

| Belt | Token | Hex |
|---|---|---|
| yellow | `--color-belt-yellow` | `#FFDF00` |
| orange | `--color-belt-orange` | `#FF8C00` |
| purple | `--color-belt-purple` | `#800080` |
| magenta | `--color-belt-magenta` | `#AC92EC` |
| green | `--color-belt-green` | `#228B22` |
| blue | `--color-belt-blue` | `#1E3A8A` |
| brown | `--color-belt-brown` | `#8B4513` |
| black | `--color-belt-black` | `#111827` |
| white | `--color-belt-white` | `#FEFEFE` |
| _(default)_ | `--color-belt-default` | aliases `--color-belt-white` |

### Belt gradients

Six belts ship with a paired start/end pair and a composed `linear-gradient(to bottom, start, end)` token. Use the gradient form when a rank visual benefits from a subtle vertical fade (large swatches, hero indicators); flat fills (the solid tokens above) are fine elsewhere. Orange, purple, and blue are intentionally solid-only at the moment — add a gradient set if/when a use case appears.

| Belt | Gradient token | Stops |
|---|---|---|
| yellow | `--color-gradient-belt-yellow` | `--color-belt-yellow` (#FFDF00) → `#FFBF00` |
| magenta | `--color-gradient-belt-magenta` | `--color-belt-magenta` (#AC92EC) → `#967ADC` |
| green | `--color-gradient-belt-green` | `--color-belt-green` (#228B22) → `#1B601C` |
| brown | `--color-gradient-belt-brown` | `--color-belt-brown` (#8B4513) → `#704A07` |
| black | `--color-gradient-belt-black` | `--color-belt-black` (#111827) → `#2F4F4F` |
| white | `--color-gradient-belt-white` | `--color-belt-white` (#FEFEFE) → `#FDFDFD` |

Each gradient exposes its stops as `--color-gradient-{name}-start` and `--color-gradient-{name}-end` separately, so a consumer can build a custom angle or shape (`linear-gradient(45deg, …)`, `radial-gradient(…)`) without re-typing the hex.

---

## 11. Navigation Structure

The sidebar ([`widgets/appsidebar/`](apps/frontend/src/widgets/appsidebar/)) has two groups:

1. **Main**, for everyone: Dashboard, Profile, Progression, Grading history, Techniques, Patterns; then Training log and Self-test when their flags are on; Students for instructors; Pending operations and My organisation for organisation admins.
2. **Admin** (`admin.title`), shown when the user can manage organisations or requirement sets; each entry is shown only to those whose CASL ability allows it (§7 lists them).

The footer holds the user menu (`NavUser`: name or email, settings, language, sign out). `/login` redirects signed-in users to `/dashboard`; admin routes redirect everyone else there too.

---

## 12. Interaction Patterns

- **Hover states.** Most interactive elements use `hover:opacity-70` or `hover:bg-surface-container`. Cards with accent borders use `hover:border-l-2 border-primary` to add a kinetic edge cue.
- **Focus states.** Inputs show a primary-color ring on focus.
- **Loading.** A one-line muted `Loading…` text (`common.loading`) while data loads; never an empty form.
- **Error state.** A `text-error` message, worded from the API's error code (`errorMessage()`), replaces the content on fetch failure.
- **Empty states.** A muted description, optionally with a Lucide icon that matches the entity, not a generic "no data".
- **Phones and touch screens.** No page scrolls sideways at 320 px; only a wide table may scroll, inside its own frame. Below `md` (768 px) the sidebar is a slide-out panel and dialogs open as bottom sheets with the buttons fixed at the foot; on a tablet (768–1023 px) the sidebar starts folded to its icons, with its button in the top bar. On a touch screen (`pointer-coarse:`) every `Button`, and the close button of dialogs and sheets, is at least 44 × 44 px, and every text field, select and text area has 16 px text, so iOS does not zoom in (a global rule in `app/styles/globals.css`, which covers hand-written fields too). The desktop sizes stay as they are. A list of records people act on is a `DataList` (`shared/ui`): a table from `md`, a card per row below it; a wide reference table scrolls inside an `overflow-x-auto` frame instead. Page header rows with a title and buttons use `flex-wrap`. The buttons at the end of a long form go in `FormActions` (`shared/ui`), which keeps them at the foot of a phone screen while the form scrolls. The `mobile-390` and `mobile-320` Playwright projects check this; see [the mobile plan](docs/superpowers/plans/2026-12-13-mobile-layout.md).

---

## 13. Key Visual Patterns

The class snippets from the mockups (eyebrow chip, section card, dark primary card, slate tertiary card, decorative large number, quote block) are in [`docs/history/design-mockups.md`](docs/history/design-mockups.md); no component uses them as a whole today. Reuse the primitives in §8 instead.

---

## 14. Do's and Don'ts (reconciled)

### Do
- **Embrace asymmetry on hero rows.** Align text left while letting decorative elements bleed off the edge. Use 3+2 / 8+4 over uniform halves.
- **Use "Ma" (intentional space).** If a section feels crowded, prioritise whitespace over dividers.
- **Tint your neutrals.** All grays and surfaces are tinted with the primary navy seed — never raw Tailwind grays.
- **Lead with tonal surface shifts.** When marking off a section, change the surface tone before reaching for a border.
- **Match icons to the domain.** Use the Lucide catalogue sparingly and consistently per the §7 table.

### Don't
- **No pure black.** Use the navy-tinted near-blacks (`#0d1b2e` body text, `#1b3a6b` primary-container, `#3b475c` tertiary) for text and dark surfaces.
- **No opaque outlines holding cards together.** A 1 px solid border around a content card is a smell — move to tonal lift instead. Accent borders (`border-l-2`) are fine.
- **No standard-grid laziness.** Generic 6+6 splits on hero rows feel templated. Use intentional sizing. (Repeating content cards may use uniform grids — this rule is about *hero* compositions.)
- **No drop shadows for stationary cards.** Static cards earn their depth through tone, not shadow. Reserve shadows for popovers / tooltips that genuinely float.
- **No large rounded corners.** The system caps at Level 4 (12 px) for pills and avatars; cards stay at Level 1–2.

---

## 15. Accessibility Notes

- The warm secondary palette has limited contrast against light backgrounds; use `secondary` for text only against `secondary-container`, not against `surface`.
- The error palette (`error` `#ba1a1a` on `error-container` `#ffdad6`) meets WCAG AA for body text.
- Gold (`secondary`) text on `primary` is 4.2:1, below AA; where gold text sits on a blue highlight (the sidebar's active item) the highlight is `primary-strong` (5.2:1).
- `destructive` is the `error` red (`#ba1a1a`, 6.2:1 behind light text); shadcn's default red is too light.
- A field's name comes from its `<Label htmlFor>`; don't also give the control an `aria-label` that differs from its visible text (a date picker showing "Jan 15, 2000" labelled only "Date of birth" fails WCAG 2.5.3, label in name).
- `muted-foreground` is `hsl(215.4 16.3% 42%)`, at least 4.5:1 on `surface` and `surface-container-low`; don't lighten it.
- The `LocaleSwitcher` `onDark` variant (gold text) is only for dark panels; on a light surface use the default variant.
- `apps/web-e2e/tests/accessibility.spec.ts` runs axe (WCAG 2.1 A/AA) on the main pages in CI and fails on serious or critical findings.
- Focus rings use the primary color and must remain visible at all zoom levels.
- The "ghost border" `outline-variant` at low opacity is the accessibility fallback when a real border is needed (e.g., to disambiguate stacked cards on the same surface tone).
- Japanese passages set `lang="ja"` on the wrapping element so screen readers and font fallbacks behave correctly.

---

## 16. Glossary

- **Maai** (間合い) — *interval*, the intentional space between subject and ground; informs the "use whitespace before dividers" rule.
- **Stillness / Motion** — the two-pole framing for the brand voice: disciplined grid + bold typography.
- **Tonal layering** — depth through brightness contrast between surface containers, not drop shadows.
- **Ghost border** — a low-opacity `outline-variant` border used only as accessibility fallback; never the primary boundary cue.
- **Kinetic imagery** — photographic treatment where subjects are masked or break the container; opt-in for hero compositions.
