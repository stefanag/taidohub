import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { textLanguage } from '../lib/explanations.js';

import type { ChecklistFormVersion, ChecklistText } from '@repo/contracts/grading-checklists';

import { cn } from '@/shared/lib/utils';

export interface ChecklistGridProps {
  form: ChecklistFormVersion;
  /** Called with a check point's key when it is tapped. */
  onSelect: (checkpointKey: string) => void;
  /** The check point whose explanation is open, if any. */
  selectedKey?: string | null;
}

/**
 * A grading checklist laid out like the Hon'in form: a card per section, a
 * row per item and a tap target per check point. Each target shows the
 * romaji term and, when it differs, the label in the reader's language.
 */
export function ChecklistGrid({
  form,
  onSelect,
  selectedKey,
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
              </div>
              <ul className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {item.checkpoints.map((cp) => {
                  const text = label(cp.label);
                  const selected = cp.key === selectedKey;
                  return (
                    <li key={cp.key}>
                      <button
                        type="button"
                        data-checkpoint={cp.key}
                        aria-haspopup="dialog"
                        onClick={() => onSelect(cp.key)}
                        className={cn(
                          'flex h-full min-h-14 w-full flex-col items-start justify-center rounded-md border px-2.5 py-2 text-left transition-colors hyphens-auto break-words',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                          selected
                            ? 'border-primary bg-primary-container text-on-primary-container'
                            : 'border-outline-variant bg-surface hover:border-primary',
                        )}
                      >
                        <span className="text-sm font-semibold leading-tight">{text}</span>
                        {text !== cp.romaji ? (
                          <span
                            className={cn(
                              'font-mono text-xs leading-tight',
                              selected ? undefined : 'text-on-surface-variant',
                            )}
                          >
                            <span className="sr-only"> – </span>
                            {cp.romaji}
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
