# Design mockups (history)

> **History.** The visual destination drawn from the design mockups in May 2026, before most of the
> app was built, moved out of [DESIGN.md](../../DESIGN.md) on 2026-12-07. Much of it was never
> built in this form: there is no `/requirements`, `/history` or `/admin/permissions` page, and the
> dashboard and requirement cards named here (GradeCard, ExamCountdownCard, SleepCard, HokeiCard,
> JissenCard, SenseiNote, …) don't exist. DESIGN.md describes the app as it is; this file keeps the
> ideas for later.
>
> The original status note read: **Status: design tokens (§2) and icon system (§7) are descriptive — they document what's actually in the codebase today. Components, routes, and page inventories elsewhere are aspirational** and describe the visual *destination*. The shipping app today renders admin/organisations, admin/audit-log, login, and a dashboard scaffold on top of the FSD layout under [`apps/frontend/src`](../../apps/frontend/src/). If §2 ever drifts from [`apps/frontend/src/app/styles/globals.css`](../../apps/frontend/src/app/styles/globals.css), reconcile by updating the doc — the CSS file is the source of truth for tokens.

## Target icon set (component → Lucide name)

Where a martial-art-specific Material Symbol had no direct Lucide analogue, the table picks the closest neutral equivalent so the abstraction stays readable.

| Location | Lucide component |
|---|---|
| Sidebar nav — Dashboard | `LayoutDashboard` |
| Sidebar nav — Historik | `History` |
| Sidebar nav — Krav (Requirements) | `Award` |
| Sidebar nav — Profil | `User` |
| Sidebar nav — Behörigheter | `ShieldCheck` |
| Sidebar nav — Tekniker / Kihon section | `Dumbbell` |
| Hokei section + general session type | `Activity` |
| Jissen section + session type | `Swords` |
| Kobo section | `Swords` |
| Teknik section | `Accessibility` |
| Unsoku section | `Footprints` |
| Progress card | `TrendingUp` |
| GradeCard background decoration | `Trophy` |
| ExamCountdownCard — date | `CalendarDays` |
| ExamCountdownCard — dojo | `MapPin` |
| ExamCountdownCard — time | `Clock` |
| RecentWorkouts empty state | `Activity` |
| SleepCard | `Moon` (sleeping), `Bed` (logged session) |
| Sleep quality scale | `Frown` → `Meh` → `Smile` |
| HokeiCard | `PlayCircle` |
| TechniqueRow completion | `CheckSquare` (done) / `Square` (todo) |
| LoadingSpinner (animated) | `Loader2` with `animate-spin` |


## Components

The frontend follows Feature-Sliced Design ([`apps/frontend/src/`](../../apps/frontend/src/) — `entities/`, `features/`, `widgets/`, `pages/`, `shared/`). Paths below are target slot locations; the existing `AppSidebar` widget at [`apps/frontend/src/widgets/appsidebar/`](../../apps/frontend/src/widgets/appsidebar/) is the closest implemented analogue of the `Sidebar` row.

### Layout
| Component | Target slot |
|---|---|
| `Sidebar` | `apps/frontend/src/widgets/sidebar/` |

### Shared
| Component | Target slot | Props | Description |
|---|---|---|---|
| `LoadingSpinner` | `apps/frontend/src/shared/ui/` | — | Centered animated `Loader2` (Lucide) with `animate-spin` |
| `ProtectedRoute` | `apps/frontend/src/shared/ui/` | `children`, `requiredPermission?` | Auth guard, redirects to `/login` or `/dashboard` |

### Dashboard (target slot: `apps/frontend/src/widgets/dashboard-*/`)
| Component | Key Props |
|---|---|
| `GreetingHeader` | `greeting`, `dateLabel`, `rank` |
| `GradeCard` | `rank`, `daysAtGrade`, `certifiedAt` |
| `ExamCountdownCard` | `examDate`, `countdown`, `dojo`, `timeStart`, `timeEnd` |
| `StatTile` | `label`, `value`, `sub?` |
| `ActivityChart` | `days` (ISO strings[]), `minutes` (number[]) |
| `SleepCard` | `sleep` (object or null) |
| `RecentWorkouts` | `sessions` (array) |
| `SessionRow` | `icon`, `title`, `instructor`, `duration`, `date`, `status`, `statusMuted` |
| `SenseiNote` | `note` (object or null) |

### Requirements cards (target slot: `apps/frontend/src/widgets/requirements-*/`)
| Component | Key Props |
|---|---|
| `ProgressCard` | `percent`, `mastered`, `total` |
| `RequirementSection` | `number`, `title`, `subtitle`, `icon`, `children` |
| `TechniqueRow` | `japanese`, `romaji`, `completed` |
| `HokeiCard` | `japanese`, `romaji`, `description`, `completed` |
| `JissenCard` | `japanese`, `romaji`, `description`, `tag`, `maxProficiency`, `proficiencyLevel` |

### Component patterns

**Buttons.**
- *Primary:* solid `bg-primary text-white rounded-sm` (Level 1, 2 px). Used for "Logga in", "Lägg till teknik", main CTAs.
- *Secondary:* warm chip on `secondary-container` for status-style chips, never primary actions.
- *Tertiary / ghost:* primary text with hover underline; no fill, no border. Used for "Se alla" links.

**Cards & containers.** Tonal surface variations with Level 1 (2 px) radius. Section separation via vertical gaps and weight-driven typographic hierarchy, not outlines.

**Input fields.** `bg-surface-variant rounded-sm` background, focus ring in primary color. Underline-only style is also acceptable for in-flow form fields — pick one shape per page.

---

## Page inventory

### 9.1 Login (`/login`)

**Layout:** Split two-column full-viewport.

- **Left panel (1/2 width):** Dark hero, `bg-primary`. Contains:
  - White logo text top-left
  - Centered Japanese quote in italic serif (`精神一到何事か成らざらん`) with English translation
  - Attribution text in small uppercase tracking — "Gichin Funakoshi"
  - Decorative horizontal rule above quote
- **Right panel (1/2 width):** White form area, vertically centered:
  - Heading "Välkommen tillbaka" + subtext
  - Email input + Password input — `bg-surface-variant rounded-sm`, focus ring in primary
  - "Logga in" primary button — full width, `bg-primary text-white`
  - Error text in `text-error`
  - Loading state disables button

### 9.2 Dashboard (`/dashboard`)

**Layout:** `max-w-4xl mx-auto space-y-5`.

1. **GreetingHeader.** Left: time-based greeting in large bold headline + Swedish date label. Right: belt color dot (per rank) + rank level text in `text-[10px] uppercase`.
2. **Grade + Exam row** — `grid grid-cols-1 sm:grid-cols-5 gap-4` (asymmetric 3 + 2):
   - **GradeCard** (`col-span-3`): Dark `bg-primary-container text-white`. Japanese rank name large, days at grade, certification date. Faint `award_star` icon as background decoration.
   - **ExamCountdownCard** (`col-span-2`): Lighter card. Countdown number + "dagar" label, exam date, dojo city, time range. Empty state if no exam booked.
3. **Stat tiles row** — `grid grid-cols-3 gap-3` (uniform). Three **StatTile** components: "Pass totalt", "Denna månad", "Denna vecka". Each: large `text-primary font-headline` number, small muted label below, optional `sub` line.
4. **Activity + Sleep row** — `grid grid-cols-1 sm:grid-cols-2 gap-4`:
   - **ActivityChart:** 7 vertical bars (last 7 days), today's bar in `bg-primary`, others in `bg-surface-container-high`. Day labels below in `text-[10px]`. Title "Aktivitet den senaste veckan".
   - **SleepCard:** hours (large number + "tim"), quality badge (icon + label), log date. Empty state with `bedtime` icon.
5. **RecentWorkouts.** Section heading + "Se alla" link. List of **SessionRow** (icon avatar, title, instructor, duration, date, status badge). Empty state with `sports_martial_arts` icon.
6. **SenseiNote.** Separator line above. Author avatar + name + date. Quote block in `bg-surface-container-lowest italic border-l-2 border-primary/20` with curly quote marks.

### 9.3 Requirements (`/requirements`)

**Layout:** `max-w-4xl mx-auto`.

**Hero section** (`mb-16`, flex row on `md+`):
- Left: Eyebrow chip ("Mastery Level SHODAN") in `bg-primary text-white text-[10px]`; large Japanese heading 初段 with smaller subtitle "Svart bälte"; descriptive paragraph in muted text.
- Right: **ProgressCard** — completion percentage, mastered/total count.

**Sections grid** (`grid grid-cols-1 md:grid-cols-12`):

| Section | Grid | Background | Content |
|---|---|---|---|
| 01 Kihon | col-span-8 | `bg-surface-container-low` | Two-column list of **TechniqueRow** |
| Quote image | col-span-4 | Background photo (karate) | Overlay gradient from primary; Japanese quote; attribution |
| 02 Hokei | col-span-12 | `bg-surface-container-low` | 3-col grid of **HokeiCard** |
| 03 Jissen | col-span-12 | `bg-surface-container-low` | 2-col grid of **JissenCard** |
| 04 Kobo | col-span-12 | `bg-surface-container-low` | 2-col grid of **JissenCard** |
| 05 Teknik | col-span-12 | `bg-surface-container-low` | Two-column **TechniqueRow** list |
| 06 Unsoku | col-span-12 | `bg-surface-container-low` | Two-column **TechniqueRow** list |

**`RequirementSection` header pattern.** Large decorative section number (`text-6xl font-extrabold opacity-5`); Japanese title + romaji subtitle side by side; Material icon on right.

**`TechniqueRow`.** Checkbox icon (filled if completed, outline if not); Japanese name (`font-medium`) + romaji below (`text-xs text-on-surface-variant`); bottom border divider.

**`HokeiCard`.** `play_circle` icon top-right; Japanese name bold; romaji in muted small text; description paragraph; left border accent on hover (`border-l-2 border-primary`); slightly different opacity treatment when completed.

**`JissenCard` (used for Jissen + Kobo).** Slate background (`bg-tertiary`); white text; tag badge top-right (`text-[9px] uppercase tracking-widest border border-white/20 px-2 py-0.5`); Japanese name bold; description in smaller muted text; three-dot proficiency indicator at bottom (filled dots up to `proficiency_level`).

### 9.4 Admin — Permissions (`/admin/permissions`)

**Layout:** standard page width.

- Page heading + subtitle.
- **Stats grid** (4 tiles): counts per permission level.
- **User list** grouped by permission level:
  - Section heading with permission label + user count badge.
  - Each row: avatar circle (initials), name + email, permission select dropdown, save indicator.
  - Current user row has self-change protection.
- Permission dropdown options: Standard User → Administrator (5 levels).
- Save indicators: checkmark (saved), spinner (saving), nothing (unchanged).

### 9.5 Admin — Techniques (`/admin/techniques`)

**Layout:** standard page width.

- Page heading + "Lägg till teknik" button (primary).
- **Filter tabs** (horizontal scroll): All, Kihon, Hokei, Jissen, Kobo, Teknik, Unsoku — each with count badge.
- **Technique list:**
  - Each row: Name (Japanese + romaji + Swedish), Type badge, Rank level, Tai category, Attack type.
  - Type badge color-coded by type.
  - Edit link per row → `/admin/techniques/:id/edit`.

### 9.6 Admin — Technique Form (`/admin/techniques/new` and `/:id/edit`)

- Form fields: Type selector, Rank level, Japanese name, Romaji, Swedish name, English description, Swedish description.
- Conditional fields (only if type = kihon or technique):
  - **Tai (Sotai)** select: Sentai, Untai, Hentai, Nentai, Tentai.
  - **Attack type:** kick, punch, block, takedown.
- Save / Cancel buttons.


## Navigation structure

```
/login               — Public, redirects to /dashboard if authed
/dashboard           — All authenticated users
/history             — (stub)
/requirements        — All authenticated users
/profile             — (stub)
/admin/permissions   — All authenticated users (visible in sidebar)
/admin/techniques    — All authenticated users (visible in sidebar)
/admin/techniques/new
/admin/techniques/:id/edit
```

Sidebar nav order:

1. Dashboard (`LayoutDashboard`)
2. Historik (`History`)
3. Krav (`Award`)
4. Profil (`User`)
5. Behörigheter (`ShieldCheck`)
6. Tekniker (`Dumbbell`)

Bottom of sidebar: Settings, Support (smaller, muted).


## Key visual patterns (snippets)

### Eyebrow chip
```
text-[10px] font-bold tracking-[0.2em] uppercase
bg-primary text-white
px-3 py-1 rounded-sm
```

### Section card
```
bg-surface-container-low p-6 lg:p-10 rounded-sm
```

### Dark primary card (GradeCard)
```
bg-primary-container text-white rounded-sm p-6
```

### Slate tertiary card (JissenCard)
```
bg-tertiary text-white rounded-sm p-5
```

### Decorative large number
```
text-6xl font-extrabold opacity-5 select-none
```

### Quote block (SenseiNote)
```
bg-surface-container-lowest p-5
italic text-sm text-on-surface leading-relaxed
border-l-2 border-primary/20
```
