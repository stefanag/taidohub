import { checklistForm, type ChecklistFormVersion } from '@repo/contracts/grading-checklists';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { ChecklistGrid, ExplanationSheet } from '@/entities/grading-checklist';
import { type GradingProtocol, type GradingProtocolsResponse } from '@/entities/grading-protocol';
import { Badge } from '@/shared/ui';

/**
 * A protocol to read (plan 2026-12-10-grading-protocols §2 "Reading with
 * explanations"): the checklist with its faults marked, where a tap on any
 * check point opens its explanation, and the examiner's notes, good and bad
 * points and comment.
 */
export function ProtocolReadView({
  data,
  protocol,
}: {
  data: GradingProtocolsResponse;
  protocol: GradingProtocol;
}): React.ReactElement {
  const { t, i18n } = useTranslation();
  const form: ChecklistFormVersion =
    checklistForm(data.form, data.formVersion) ?? checklistForm(data.form)!;
  const [selected, setSelected] = React.useState<string | null>(null);
  const marks = Object.fromEntries(protocol.marks.map((m) => [m.checkpointKey, m.points]));
  const names = new Map(
    form.sections.flatMap((s) => [
      [s.key, `${s.numeral} ${s.romaji}`] as const,
      ...s.items.map((i) => [i.key, i.romaji] as const),
    ]),
  );
  const notes = Object.entries(protocol.notes);
  const date = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date(iso));

  return (
    <section className="space-y-4" aria-labelledby="protocol-read" data-testid="protocol-read">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="protocol-read" className="text-lg font-semibold">
          {t('gradings.protocols.byExaminer', { name: protocol.examinerName })}
        </h2>
        {protocol.approvedAt ? (
          <Badge>{t('gradings.protocols.approvedOn', { date: date(protocol.approvedAt) })}</Badge>
        ) : protocol.lockedAt ? (
          <Badge variant="outline">{t('gradings.protocols.done')}</Badge>
        ) : (
          <Badge variant="outline">{t('gradings.protocols.draft')}</Badge>
        )}
      </div>
      <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm" data-testid="protocol-read-scores">
        <div>
          <dt className="text-on-surface-variant">{t('gradings.protocols.technicalScore')}</dt>
          <dd className="text-2xl font-bold tabular-nums">{protocol.score.technical}</dd>
        </div>
        <div>
          <dt className="text-on-surface-variant">{t('gradings.protocols.faultCount')}</dt>
          <dd className="text-2xl font-bold tabular-nums">{protocol.score.faults}</dd>
        </div>
        {protocol.writtenScore !== null ? (
          <div>
            <dt className="text-on-surface-variant">{t('gradings.protocols.writtenScore')}</dt>
            <dd className="text-2xl font-bold tabular-nums">{protocol.writtenScore}</dd>
          </div>
        ) : null}
      </dl>
      <p className="text-xs text-on-surface-variant">{t('gradings.protocols.readHint')}</p>
      <ChecklistGrid form={form} marks={marks} onSelect={setSelected} selectedKey={selected} />
      <ExplanationSheet form={form} checkpointKey={selected} onClose={() => setSelected(null)} />
      <div className="grid gap-4 text-sm md:grid-cols-2">
        {(
          [
            ['goodPoints', protocol.goodPoints],
            ['badPoints', protocol.badPoints],
            ['generalComment', protocol.generalComment],
          ] as const
        ).map(([key, value]) =>
          value ? (
            <div key={key} className="space-y-1">
              <h3 className="font-semibold">{t(`gradings.protocols.${key}`)}</h3>
              <p className="whitespace-pre-line">{value}</p>
            </div>
          ) : null,
        )}
        {notes.length > 0 ? (
          <div className="space-y-1 md:col-span-2">
            <h3 className="font-semibold">{t('gradings.protocols.notes')}</h3>
            <ul className="space-y-1">
              {notes.map(([key, note]) => (
                <li key={key}>
                  <span className="font-mono text-xs">{names.get(key) ?? key}</span>: {note}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
