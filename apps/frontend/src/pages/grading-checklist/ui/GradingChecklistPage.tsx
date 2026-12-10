import { Link, useParams } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  CHECKLIST_FORMS,
  ChecklistGrid,
  checklistForm,
  ExplanationSheet,
  type ChecklistForm,
} from '@/entities/grading-checklist';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { cn } from '@/shared/lib/utils';

const isForm = (value: string): value is ChecklistForm =>
  (CHECKLIST_FORMS as readonly string[]).includes(value);

/**
 * `/gradings/checklists/$form`: a blank Hon'in grading checklist where a
 * tap on any check point opens its explanation, for taidokas preparing for
 * a grading and for examiners.
 */
export function GradingChecklistPage(): React.ReactElement {
  const { t } = useTranslation();
  const enabled = useFeatureFlag('grading-events');
  const { form: param } = useParams({ strict: false }) as { form?: string };
  const [selected, setSelected] = React.useState<string | null>(null);
  const form = param && isForm(param) ? checklistForm(param) : undefined;

  if (!enabled) {
    return (
      <main className="container py-8">
        <p className="text-on-surface-variant">{t('gradings.unavailable')}</p>
      </main>
    );
  }

  return (
    <main className="container max-w-5xl space-y-6 py-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('gradings.checklists.title')}</h1>
        <p className="text-sm text-on-surface-variant">{t('gradings.checklists.description')}</p>
      </div>
      <nav aria-label={t('gradings.checklists.forms')} className="flex flex-wrap gap-2">
        {CHECKLIST_FORMS.map((f) => (
          <Link
            key={f}
            to="/gradings/checklists/$form"
            params={{ form: f }}
            aria-current={f === param ? 'page' : undefined}
            onClick={() => setSelected(null)}
            className={cn(
              'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
              f === param
                ? 'border-primary bg-primary text-on-primary'
                : 'border-outline-variant hover:border-primary',
            )}
          >
            {t(`gradings.checklists.form.${f}`)}
          </Link>
        ))}
      </nav>
      {form ? (
        <>
          <ChecklistGrid form={form} onSelect={setSelected} selectedKey={selected} />
          <ExplanationSheet
            form={form}
            checkpointKey={selected}
            onClose={() => setSelected(null)}
          />
        </>
      ) : (
        <p className="text-on-surface-variant" role="alert">
          {t('gradings.checklists.unknownForm')}
        </p>
      )}
    </main>
  );
}
