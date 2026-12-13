import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  createGradingEvent,
  localName,
  updateGradingEvent,
  useGradingEventMutation,
  useGradingOrganisersQuery,
  type GradingEventDetail,
  type GradingEventStatus,
  type SaveGradingEventInput,
} from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';
import { rankLabel } from '@/shared/lib/rank-label';
import {
  Button,
  FormActions,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui';

export interface GradingEventFormProps {
  /** The event to edit; omit to create one. */
  event?: GradingEventDetail;
  onSaved: (event: GradingEventDetail) => void;
  onCancel: () => void;
}

const STATUSES: GradingEventStatus[] = ['draft', 'published', 'cancelled'];
const textareaClass =
  'w-full rounded-sm border border-outline-variant/40 bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-secondary';

/**
 * Create or edit a grading event: the organising club or federation (those
 * the user organises for), date and time, place, title, notes, when
 * enrolment closes, its status, and the ranks that can be graded to, from
 * the organisation's ladder.
 */
export function GradingEventForm({
  event,
  onSaved,
  onCancel,
}: GradingEventFormProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const errorText = useErrorMessage();
  const organisers = useGradingOrganisersQuery();
  const create = useGradingEventMutation(createGradingEvent);
  const update = useGradingEventMutation(updateGradingEvent);
  const saving = create.isPending || update.isPending;
  const error = create.error ?? update.error;

  const [chosenOrgId, setOrganisationId] = React.useState(event?.organisation.id ?? '');
  const [date, setDate] = React.useState(event?.date ?? '');
  const [startsAt, setStartsAt] = React.useState(event?.startsAt ?? '');
  const [location, setLocation] = React.useState(event?.location ?? '');
  const [title, setTitle] = React.useState(event?.title ?? '');
  const [notes, setNotes] = React.useState(event?.notes ?? '');
  const [closesOn, setClosesOn] = React.useState(event?.enrolmentClosesOn ?? '');
  const [status, setStatus] = React.useState<GradingEventStatus>(event?.status ?? 'draft');
  const [rankIds, setRankIds] = React.useState<string[]>(event?.ranks.map((r) => r.id) ?? []);
  const [missing, setMissing] = React.useState(false);

  const options = organisers.data ?? [];
  // A user who organises for exactly one club or federation gets it preselected.
  const organisationId = chosenOrgId || (options.length === 1 ? options[0]!.id : '');
  // Editing: the current organiser stays selectable even if the user can't create for it.
  const selected = options.find((o) => o.id === organisationId);
  const ladder = selected?.ranks ?? event?.ranks ?? [];

  const toggleRank = (id: string, on: boolean) =>
    setRankIds((ids) => (on ? [...new Set([...ids, id])] : ids.filter((r) => r !== id)));

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const kept = rankIds.filter((id) => ladder.some((r) => r.id === id));
    if (!organisationId || !date || kept.length === 0) {
      setMissing(true);
      return;
    }
    setMissing(false);
    const input: SaveGradingEventInput = {
      organisationId,
      date,
      startsAt: startsAt || null,
      location: location.trim() || null,
      title: title.trim() || null,
      notes: notes.trim() || null,
      enrolmentClosesOn: closesOn || null,
      status,
      rankIds: kept,
    };
    if (event) update.mutate({ id: event.id, input }, { onSuccess: onSaved });
    else create.mutate(input, { onSuccess: onSaved });
  };

  return (
    <form onSubmit={onSubmit} className="max-w-3xl space-y-5" noValidate>
      <div className="space-y-1">
        <Label htmlFor="grading-organisation">{t('gradings.form.organisation')}</Label>
        <Select value={organisationId} onValueChange={setOrganisationId}>
          <SelectTrigger id="grading-organisation">
            <SelectValue placeholder={t('gradings.form.chooseOrganisation')} />
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {localName(o, i18n.language)}
              </SelectItem>
            ))}
            {event && !selected ? (
              <SelectItem value={event.organisation.id}>
                {localName(event.organisation, i18n.language)}
              </SelectItem>
            ) : null}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="grading-date">{t('gradings.form.date')}</Label>
          <Input
            id="grading-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="grading-time">{t('gradings.form.startsAt')}</Label>
          <Input
            id="grading-time"
            type="time"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="grading-location">{t('gradings.form.location')}</Label>
          <Input
            id="grading-location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="grading-title">{t('gradings.form.title')}</Label>
          <Input id="grading-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="grading-closes">{t('gradings.form.enrolmentClosesOn')}</Label>
          <Input
            id="grading-closes"
            type="date"
            value={closesOn}
            onChange={(e) => setClosesOn(e.target.value)}
          />
          <p className="text-xs text-on-surface-variant">
            {t('gradings.form.enrolmentClosesHint')}
          </p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="grading-status">{t('gradings.form.status')}</Label>
          <Select value={status} onValueChange={(v) => setStatus(v as GradingEventStatus)}>
            <SelectTrigger id="grading-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`gradings.status.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="grading-notes">{t('gradings.form.notes')}</Label>
        <textarea
          id="grading-notes"
          className={textareaClass}
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t('gradings.form.ranks')}</legend>
        {ladder.length === 0 ? (
          <p className="text-sm text-on-surface-variant">
            {t('gradings.form.chooseOrganisationFirst')}
          </p>
        ) : (
          <div className="grid gap-1 sm:grid-cols-2">
            {ladder.map((r) => (
              <label key={r.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={rankIds.includes(r.id)}
                  onChange={(e) => toggleRank(r.id, e.target.checked)}
                />
                {rankLabel(r, i18n.language)}
              </label>
            ))}
          </div>
        )}
      </fieldset>

      {missing ? (
        <p role="alert" className="text-sm text-error">
          {t('gradings.form.missing')}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-error">
          {errorText(error)}
        </p>
      ) : null}

      <FormActions className="justify-start gap-3">
        <Button type="submit" disabled={saving}>
          {t('common.save')}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </FormActions>
    </form>
  );
}
