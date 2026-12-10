import { suggestGradingResult, type GradingThresholds } from '@repo/contracts/grading-checklists';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  reportGradingResult,
  useGradingEventMutation,
  type GradingEnrolment,
} from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';
import { rankLabel } from '@/shared/lib/rank-label';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from '@/shared/ui';

export interface ReportGradingResultProps {
  enrolment: GradingEnrolment;
  /** The grading day, the earliest deadline for a condition. */
  gradingDate: string;
  /** The score thresholds behind the suggested result. */
  thresholds: GradingThresholds;
}

const textareaClass =
  'w-full rounded-sm border border-outline-variant/40 bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-secondary';

/**
 * For the grading's examiners: report (or correct) one enrolment's result.
 * A pass registers the rank on the taidoka at once, as verified by the
 * examiner; a fail is kept with the grading only; a pass with conditions
 * asks what must still be shown or redone and by when, and registers the rank
 * once the condition is resolved as fulfilled. The dialog says so before the
 * examiner chooses. With a score, it suggests the result the federation's
 * thresholds give; the examiner still decides. When the score reaches the
 * two-step threshold and the taidoka may pass two steps, the examiner can
 * pass them two steps, registering the next rank too.
 */
export function ReportGradingResult({
  enrolment,
  gradingDate,
  thresholds,
}: ReportGradingResultProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const errorText = useErrorMessage();
  const report = useGradingEventMutation(reportGradingResult);
  const [open, setOpen] = React.useState(false);
  const [withConditions, setWithConditions] = React.useState(false);
  const [description, setDescription] = React.useState('');
  const [deadline, setDeadline] = React.useState('');
  const [score, setScore] = React.useState('');
  const scoreValue = score.trim() === '' ? null : Number(score);
  const scoreValid =
    scoreValue === null || (Number.isInteger(scoreValue) && scoreValue >= 0 && scoreValue <= 100);
  const suggestion =
    scoreValue !== null && scoreValid
      ? suggestGradingResult(scoreValue, thresholds, enrolment.twoStepRank !== null)
      : null;
  const rank = rankLabel(enrolment.rank, i18n.language);
  const name = enrolment.userName ?? t('gradings.deletedAccount');

  const close = () => setOpen(false);
  const onOpenChange = (next: boolean) => {
    if (next) {
      report.reset();
      setWithConditions(enrolment.result === 'conditional_pass');
      setDescription(enrolment.condition?.description ?? '');
      setDeadline(enrolment.condition?.deadline ?? '');
      // A reported score stays; otherwise the approved protocol's score is the start.
      const start = enrolment.score ?? enrolment.approvedProtocol?.technicalScore ?? null;
      setScore(start === null ? '' : String(start));
    }
    setOpen(next);
  };

  const choose = (result: 'pass' | 'fail', twoSteps = false) =>
    report.mutate(
      {
        enrolmentId: enrolment.id,
        input: twoSteps ? { result, score: scoreValue, twoSteps } : { result, score: scoreValue },
      },
      { onSuccess: close },
    );
  const twoStepRank = enrolment.twoStepRank ? rankLabel(enrolment.twoStepRank, i18n.language) : '';

  const onSubmitConditional = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || !deadline) return;
    report.mutate(
      {
        enrolmentId: enrolment.id,
        input: {
          result: 'conditional_pass',
          score: scoreValue,
          condition: { description, deadline },
        },
      },
      { onSuccess: close },
    );
  };

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(true)}>
        {enrolment.result ? t('gradings.results.correct') : t('gradings.results.report')}
      </Button>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('gradings.results.dialogTitle', { name })}</DialogTitle>
            <DialogDescription>
              {t('gradings.results.dialogDescription', { name, rank })}
            </DialogDescription>
          </DialogHeader>
          <div className="max-w-40 space-y-1">
            <Label htmlFor={`result-score-${enrolment.id}`}>{t('gradings.results.score')}</Label>
            <Input
              id={`result-score-${enrolment.id}`}
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              step={1}
              value={score}
              onChange={(e) => setScore(e.target.value)}
              aria-invalid={!scoreValid}
              aria-describedby={suggestion ? `result-suggestion-${enrolment.id}` : undefined}
            />
          </div>
          {enrolment.approvedProtocol && enrolment.score === null ? (
            <p className="text-xs text-on-surface-variant" data-testid="score-from-protocol">
              {t('gradings.results.scoreFromProtocol')}
            </p>
          ) : null}
          {suggestion ? (
            <p
              id={`result-suggestion-${enrolment.id}`}
              role="status"
              data-suggestion={suggestion}
              className="text-sm text-on-surface-variant"
            >
              {t('gradings.results.suggested', {
                result: t(`gradings.results.suggestion.${suggestion}`),
              })}
            </p>
          ) : null}
          {withConditions ? (
            <form onSubmit={onSubmitConditional} className="space-y-4" noValidate>
              <div className="space-y-1">
                <Label htmlFor="condition-description">
                  {t('gradings.conditions.description')}
                </Label>
                <textarea
                  id="condition-description"
                  className={textareaClass}
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="condition-deadline">{t('gradings.conditions.deadline')}</Label>
                <Input
                  id="condition-deadline"
                  type="date"
                  min={gradingDate}
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  required
                />
              </div>
              {report.isError ? (
                <p role="alert" className="text-sm text-error">
                  {errorText(report.error)}
                </p>
              ) : null}
              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" onClick={() => setWithConditions(false)}>
                  {t('gradings.conditions.back')}
                </Button>
                <Button
                  type="submit"
                  disabled={report.isPending || !scoreValid || !description.trim() || !deadline}
                >
                  {t('gradings.results.conditional_pass')}
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <>
              {report.isError ? (
                <p role="alert" className="text-sm text-error">
                  {errorText(report.error)}
                </p>
              ) : null}
              <DialogFooter className="flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={close}>
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    report.isPending ||
                    !scoreValid ||
                    (enrolment.result === 'fail' && enrolment.score === scoreValue)
                  }
                  onClick={() => choose('fail')}
                >
                  {t('gradings.results.fail')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={report.isPending}
                  onClick={() => setWithConditions(true)}
                >
                  {t('gradings.results.withConditions')}
                </Button>
                <Button
                  type="button"
                  disabled={
                    report.isPending ||
                    !scoreValid ||
                    (enrolment.result === 'pass' &&
                      !enrolment.twoSteps &&
                      enrolment.score === scoreValue)
                  }
                  onClick={() => choose('pass')}
                >
                  {t('gradings.results.pass')}
                </Button>
                {suggestion === 'double' ? (
                  <Button
                    type="button"
                    disabled={
                      report.isPending ||
                      (enrolment.result === 'pass' &&
                        enrolment.twoSteps &&
                        enrolment.score === scoreValue)
                    }
                    onClick={() => choose('pass', true)}
                  >
                    {t('gradings.results.passTwoSteps', { rank: twoStepRank })}
                  </Button>
                ) : null}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
