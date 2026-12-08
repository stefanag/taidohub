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
} from '@/shared/ui';

export interface ReportGradingResultProps {
  enrolment: GradingEnrolment;
}

/**
 * For the grading's examiners: report (or correct) one enrolment's result.
 * A pass registers the rank on the taidoka at once, as verified by the
 * examiner; a fail is kept with the grading only. The dialog says so before
 * the examiner chooses.
 */
export function ReportGradingResult({ enrolment }: ReportGradingResultProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const errorText = useErrorMessage();
  const report = useGradingEventMutation(reportGradingResult);
  const [open, setOpen] = React.useState(false);
  const rank = rankLabel(enrolment.rank, i18n.language);
  const name = enrolment.userName ?? t('gradings.deletedAccount');

  const choose = (result: 'pass' | 'fail') =>
    report.mutate(
      { enrolmentId: enrolment.id, input: { result } },
      { onSuccess: () => setOpen(false) },
    );

  const onOpenChange = (next: boolean) => {
    if (!next) report.reset();
    setOpen(next);
  };

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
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
          {report.isError ? (
            <p role="alert" className="text-sm text-error">
              {errorText(report.error)}
            </p>
          ) : null}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={report.isPending || enrolment.result === 'fail'}
              onClick={() => choose('fail')}
            >
              {t('gradings.results.fail')}
            </Button>
            <Button
              type="button"
              disabled={report.isPending || enrolment.result === 'pass'}
              onClick={() => choose('pass')}
            >
              {t('gradings.results.pass')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
