import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { textLanguage } from '../lib/explanations.js';

import type {
  ChecklistFormVersion,
  ChecklistItem,
  ChecklistSection,
  ChecklistText,
} from '@repo/contracts/grading-checklists';

import { cn } from '@/shared/lib/utils';

/** Another examiner's mark on a check point. */
export interface ChecklistOverlay {
  /** A colour that carries white text (contrast at least 4.5:1). */
  color: string;
  initials: string;
  name: string;
}

export interface ChecklistGridProps {
  form: ChecklistFormVersion;
  /** Called with a check point's key when it is tapped. */
  onSelect: (checkpointKey: string) => void;
  /** The check point whose explanation is open, if any. */
  selectedKey?: string | null;
  /**
   * `explain` (default): a tap opens a check point's explanation.
   * `record`: a tap marks or clears a fault; the targets are toggle buttons.
   */
  mode?: 'explain' | 'record';
  /** Marked faults: check-point key → points taken. */
  marks?: Readonly<Record<string, number>>;
  /** No tap does anything (a protocol that is done). */
  disabled?: boolean;
  /**
   * Other examiners' marks on each check point, shown as small coloured
   * initials (plan 2026-12-10-grading-protocols §2 "Approval").
   */
  overlays?: Readonly<Record<string, readonly ChecklistOverlay[]>>;
  /** Something to show at the end of a section's header, such as a note button. */
  sectionAction?: (section: ChecklistSection) => React.ReactNode;
  /** Something to show under an item's name, such as a note button. */
  itemAction?: (item: ChecklistItem) => React.ReactNode;
}

/**
 * A grading checklist laid out like the Hon'in form: a card per section, a
 * row per item and a tap target per check point. Each target shows the
 * romaji term and, when it differs, the label in the reader's language.
 * Marked faults show in the error colour, with the points taken when more
 * than one.
 */
export function ChecklistGrid({
  form,
  onSelect,
  selectedKey,
  mode = 'explain',
  marks = {},
  disabled = false,
  overlays = {},
  sectionAction,
  itemAction,
}: ChecklistGridProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const lang = textLanguage(i18n.language);
  const label = (text: ChecklistText) => text[lang] || text.en;
  return (
    <div className="space-y-4" data-testid="checklist-grid">
      {form.sections.map((section) => (
        <section
          key={section.key}
          aria-labelledby={`checklist-${section.key}`}
          className="overflow-hidden rounded-lg border border-outline-variant bg-surface"
        >
          <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 bg-surface-container-high px-4 py-2">
            <h2 id={`checklist-${section.key}`} className="text-base font-semibold">
              {section.numeral} {section.romaji}
            </h2>
            <span className="text-sm text-on-surface-variant">{label(section.label)}</span>
            {section.scoring.kind === 'graded' ? (
              <span className="text-xs text-on-surface-variant sm:ml-auto">
                {t('gradings.checklists.gradedScoring', {
                  max: section.scoring.max,
                  cap: section.scoring.sectionCap,
                })}
              </span>
            ) : null}
            {sectionAction ? (
              <span className={section.scoring.kind === 'graded' ? undefined : 'sm:ml-auto'}>
                {sectionAction(section)}
              </span>
            ) : null}
          </header>
          {section.items.map((item) => (
            <div
              key={item.key}
              className="flex flex-col gap-2 border-t border-outline-variant px-4 py-3 first:border-t-0 xl:flex-row xl:gap-3"
            >
              <div className="xl:w-40 xl:flex-none">
                <h3 className="font-mono text-sm font-medium">{item.romaji}</h3>
                {label(item.label) !== item.romaji ? (
                  <p className="text-xs text-on-surface-variant">{label(item.label)}</p>
                ) : null}
                {itemAction ? <div className="mt-1">{itemAction(item)}</div> : null}
              </div>
              <ul className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {item.checkpoints.map((cp) => {
                  const text = label(cp.label);
                  const selected = cp.key === selectedKey;
                  const points = marks[cp.key] ?? 0;
                  const marked = points > 0;
                  return (
                    <li key={cp.key}>
                      <button
                        type="button"
                        data-checkpoint={cp.key}
                        data-points={marked ? points : undefined}
                        aria-haspopup={mode === 'explain' ? 'dialog' : undefined}
                        aria-pressed={mode === 'record' ? marked : undefined}
                        disabled={disabled}
                        onClick={() => onSelect(cp.key)}
                        className={cn(
                          'relative flex h-full min-h-14 w-full flex-col items-start justify-center rounded-md border px-2.5 py-2 text-left transition-colors hyphens-auto break-words',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                          'disabled:cursor-default',
                          marked
                            ? 'border-error bg-error text-white'
                            : selected
                              ? 'border-primary bg-primary-container text-on-primary-container'
                              : 'border-outline-variant bg-surface enabled:hover:border-primary',
                        )}
                      >
                        {points > 1 ? (
                          <span
                            aria-hidden
                            className="absolute right-1.5 top-1 text-xs font-bold tabular-nums"
                          >
                            −{points}
                          </span>
                        ) : null}
                        <span className="text-sm font-semibold leading-tight">{text}</span>
                        {text !== cp.romaji ? (
                          <span
                            className={cn(
                              'font-mono text-xs leading-tight',
                              selected || marked ? undefined : 'text-on-surface-variant',
                            )}
                          >
                            <span className="sr-only"> – </span>
                            {cp.romaji}
                          </span>
                        ) : null}
                        {marked && mode !== 'record' ? (
                          <span className="sr-only">
                            {' – '}
                            {t('gradings.checklists.markedFault', { count: points })}
                          </span>
                        ) : null}
                        {overlays[cp.key]?.length ? (
                          <span className="mt-1 flex flex-wrap gap-0.5" data-overlays={cp.key}>
                            {overlays[cp.key]!.map((o) => (
                              <span
                                key={o.name}
                                aria-hidden
                                title={o.name}
                                className="inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none text-white ring-1 ring-white"
                                style={{ backgroundColor: o.color }}
                              >
                                {o.initials}
                              </span>
                            ))}
                            <span className="sr-only">
                              {' – '}
                              {t('gradings.checklists.markedBy', {
                                names: overlays[cp.key]!.map((o) => o.name).join(', '),
                              })}
                            </span>
                          </span>
                        ) : null}
                        {points > 1 && mode === 'record' ? (
                          <span className="sr-only">
                            {' – '}
                            {t('gradings.checklists.points', { count: points })}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
