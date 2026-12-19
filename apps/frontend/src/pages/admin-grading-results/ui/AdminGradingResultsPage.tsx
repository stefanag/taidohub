import { Download } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  downloadGradingReportCsv,
  localName,
  useGradingReportOrganisationsQuery,
  useGradingReportQuery,
  type GradingReportFilter,
} from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import {
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui';

const COLUMNS = [
  'FirstName',
  'LastName',
  'DateOfBirth',
  'Sex',
  'AppliedGrade',
  'Score',
  'ResultGrade',
  'Club',
  'Location',
  'Date',
] as const;

/**
 * The grading report for the national and international federations (plan
 * 2026-12-08 §4, phase 4): every passed grading at the chosen organisation's
 * gradings (and, by default, those below it) in a period, in the federations'
 * columns, shown as a table and downloadable as CSV.
 */
export function AdminGradingResultsPage(): React.ReactElement {
  const { t, i18n } = useTranslation();
  const errorText = useErrorMessage();
  const enabled = useFeatureFlag('grading-events');
  const organisations = useGradingReportOrganisationsQuery({ enabled });
  const year = new Date().getFullYear();
  const [chosenId, setChosenId] = React.useState('');
  const [from, setFrom] = React.useState(`${year}-01-01`);
  const [to, setTo] = React.useState(`${year}-12-31`);
  const [includeDescendants, setIncludeDescendants] = React.useState(true);
  const [download, setDownload] = React.useState<'idle' | 'busy' | 'error'>('idle');
  const list = organisations.data ?? [];
  const organisationId = chosenId || list[0]?.id || '';
  const validPeriod = from !== '' && to !== '' && from <= to;
  const filter: GradingReportFilter = { organisationId, from, to, includeDescendants };
  const report = useGradingReportQuery(filter, { enabled: enabled && validPeriod });

  if (!enabled) {
    return (
      <main className="container py-8">
        <p className="text-on-surface-variant">{t('gradings.unavailable')}</p>
      </main>
    );
  }

  const onDownload = async () => {
    setDownload('busy');
    try {
      await downloadGradingReportCsv(filter);
      setDownload('idle');
    } catch {
      setDownload('error');
    }
  };

  return (
    <main className="container space-y-6 py-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight" data-tour="page-grading-report">
          {t('gradings.report.title')}
        </h1>
        <p className="text-sm text-on-surface-variant">{t('gradings.report.description')}</p>
      </div>
      {organisations.isPending ? (
        <p className="text-on-surface-variant">{t('common.loading')}</p>
      ) : list.length === 0 ? (
        <p className="text-on-surface-variant" data-testid="report-no-organisation">
          {t('gradings.report.noOrganisation')}
        </p>
      ) : (
        <>
          <Card>
            <CardContent className="flex flex-wrap items-end gap-4 pt-6">
              <div className="min-w-56 space-y-1">
                <Label htmlFor="report-organisation">{t('gradings.report.organisation')}</Label>
                <Select value={organisationId} onValueChange={setChosenId}>
                  <SelectTrigger id="report-organisation">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {list.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {localName(o, i18n.language)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="report-from">{t('gradings.report.from')}</Label>
                <Input
                  id="report-from"
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="report-to">{t('gradings.report.to')}</Label>
                <Input
                  id="report-to"
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </div>
              <label className="flex items-center gap-2 pb-2 text-sm">
                <input
                  type="checkbox"
                  checked={includeDescendants}
                  onChange={(e) => setIncludeDescendants(e.target.checked)}
                />
                {t('gradings.report.includeDescendants')}
              </label>
              <Button
                type="button"
                onClick={() => void onDownload()}
                disabled={!validPeriod || download === 'busy'}
              >
                <Download aria-hidden="true" />
                {t('gradings.report.download')}
              </Button>
            </CardContent>
          </Card>
          {!validPeriod ? (
            <p role="alert" className="text-sm text-error">
              {t('validation.periodOrder')}
            </p>
          ) : null}
          {download === 'error' ? (
            <p role="alert" className="text-sm text-error">
              {t('common.unknownError')}
            </p>
          ) : null}
          {report.isError ? (
            <p role="alert" className="text-sm text-error">
              {errorText(report.error)}
            </p>
          ) : report.isPending ? (
            validPeriod ? (
              <p className="text-on-surface-variant">{t('common.loading')}</p>
            ) : null
          ) : report.data.length === 0 ? (
            <p className="text-on-surface-variant" data-testid="report-empty">
              {t('gradings.report.empty')}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <p className="mb-2 text-sm text-on-surface-variant">
                {t('gradings.report.count', { count: report.data.length })}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm" data-testid="report-table">
                  <thead>
                    <tr className="border-b border-outline-variant/40">
                      {COLUMNS.map((c) => (
                        <th key={c} scope="col" className="whitespace-nowrap py-2 pr-3 font-medium">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.data.map((r) => (
                      <tr key={r.enrolmentId} className="border-b border-outline-variant/20">
                        <td className="py-2 pr-3">{r.firstName ?? ''}</td>
                        <td className="py-2 pr-3">{r.lastName ?? ''}</td>
                        <td className="whitespace-nowrap py-2 pr-3">{r.dateOfBirth ?? ''}</td>
                        <td className="py-2 pr-3">{r.sex ?? ''}</td>
                        <td className="whitespace-nowrap py-2 pr-3">{r.appliedGrade ?? ''}</td>
                        <td className="py-2 pr-3">{r.score ?? ''}</td>
                        <td className="whitespace-nowrap py-2 pr-3">{r.resultGrade}</td>
                        <td className="py-2 pr-3">{r.club ?? ''}</td>
                        <td className="whitespace-nowrap py-2 pr-3">{r.sbkId ?? ''}</td>
                        <td className="py-2 pr-3">{r.location ?? ''}</td>
                        <td className="whitespace-nowrap py-2 pr-3">{r.date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
}
