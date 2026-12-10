import {
  GradingThresholdsSchema,
  STF_GRADING_THRESHOLDS,
  type GradingThresholds,
} from '@repo/contracts/grading-checklists';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useUpdateOrganisation, type Organisation } from '@/entities/organisation';
import { useErrorMessage } from '@/shared/api';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { Button, FormMessage, Input, Label } from '@/shared/ui';

type Draft = Record<'conditionalFrom' | 'passFrom' | 'doubleFrom', string> & {
  doubleKyuOnly: boolean;
};

const toDraft = (t: GradingThresholds): Draft => ({
  conditionalFrom: t.conditionalFrom === null ? '' : String(t.conditionalFrom),
  passFrom: String(t.passFrom),
  doubleFrom: t.doubleFrom === null ? '' : String(t.doubleFrom),
  doubleKyuOnly: t.doubleKyuOnly,
});

const num = (v: string): number | null => (v.trim() === '' ? null : Number(v));

/**
 * For a federation's orgadmin: the score thresholds behind the suggested
 * result when an examiner reports a grading in the federation or under it.
 * Unset, the nearest federation above decides, else Svenska Taidoförbundet's
 * (81 pass, 91 two steps within the same colour for kyu grades). Renders
 * nothing for clubs, or while gradings are off.
 */
export function GradingThresholdsSetting({
  organisation,
}: {
  organisation: Organisation;
}): React.ReactElement | null {
  const { t } = useTranslation();
  const enabled = useFeatureFlag('grading-events');
  const errorText = useErrorMessage();
  const update = useUpdateOrganisation();
  const saved = organisation.gradingThresholds;
  const [draft, setDraft] = React.useState<Draft>(toDraft(saved ?? STF_GRADING_THRESHOLDS));
  const [status, setStatus] = React.useState<'idle' | 'saved'>('idle');

  if (!enabled || organisation.type === 'club') return null;

  const parsed = GradingThresholdsSchema.safeParse({
    conditionalFrom: num(draft.conditionalFrom),
    passFrom: num(draft.passFrom),
    doubleFrom: num(draft.doubleFrom),
    doubleKyuOnly: draft.doubleKyuOnly,
  });
  const issue = parsed.success ? undefined : parsed.error.issues[0];
  const issueField = issue?.path[0];
  const id = (field: string) => `thresholds-${field}-${organisation.id}`;

  const save = (value: GradingThresholds | null) => {
    setStatus('idle');
    update.mutate(
      { id: organisation.id, input: { gradingThresholds: value } },
      {
        onSuccess: () => {
          setStatus('saved');
          setDraft(toDraft(value ?? STF_GRADING_THRESHOLDS));
        },
      },
    );
  };

  const field = (key: 'conditionalFrom' | 'passFrom' | 'doubleFrom') => (
    <div className="space-y-1">
      <Label htmlFor={id(key)}>{t(`gradingThresholds.${key}`)}</Label>
      <Input
        id={id(key)}
        type="number"
        inputMode="numeric"
        min={0}
        max={100}
        step={1}
        value={draft[key]}
        placeholder={key === 'passFrom' ? undefined : t('gradingThresholds.none')}
        aria-invalid={issueField === key}
        aria-describedby={issueField === key ? `${id(key)}-error` : undefined}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
      />
      {issueField === key ? <FormMessage id={`${id(key)}-error`} message={issue?.message} /> : null}
    </div>
  );

  return (
    <section
      className="mt-8 space-y-3"
      aria-labelledby={`grading-thresholds-${organisation.id}`}
      data-testid="grading-thresholds-setting"
    >
      <h2
        id={`grading-thresholds-${organisation.id}`}
        className="text-lg font-semibold tracking-tight"
      >
        {t('gradingThresholds.title')}
      </h2>
      <p className="max-w-2xl text-sm text-on-surface-variant">{t('gradingThresholds.intro')}</p>
      <p className="text-sm" data-testid="grading-thresholds-source">
        {saved ? t('gradingThresholds.own') : t('gradingThresholds.inherited')}
      </p>
      <div className="grid max-w-2xl gap-3 sm:grid-cols-3">
        {field('passFrom')}
        {field('conditionalFrom')}
        {field('doubleFrom')}
      </div>
      <label className="inline-flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.doubleKyuOnly}
          onChange={(e) => setDraft({ ...draft, doubleKyuOnly: e.target.checked })}
        />
        {t('gradingThresholds.doubleKyuOnly')}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          size="sm"
          disabled={update.isPending || !parsed.success}
          onClick={() => parsed.success && save(parsed.data)}
        >
          {t('common.save')}
        </Button>
        {saved ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={update.isPending}
            onClick={() => save(null)}
          >
            {t('gradingThresholds.reset')}
          </Button>
        ) : null}
        {status === 'saved' ? (
          <span className="text-sm text-on-surface-variant">{t('gradingThresholds.saved')}</span>
        ) : null}
        {update.isError ? (
          <span role="alert" className="text-sm text-destructive">
            {errorText(update.error)}
          </span>
        ) : null}
      </div>
    </section>
  );
}
