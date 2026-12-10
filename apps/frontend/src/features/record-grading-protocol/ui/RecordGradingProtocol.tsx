import {
  checklistForm,
  CHECKLIST_FORMS,
  scoreChecklist,
  suggestGradingResult,
  type ChecklistForm,
  type ChecklistItem,
  type ChecklistSection,
  type GradingThresholds,
} from '@repo/contracts/grading-checklists';
import { Pencil } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { ChecklistGrid, ExplanationSheet } from '@/entities/grading-checklist';
import {
  useLockGradingProtocol,
  useMarkCheckpoint,
  usePendingMarks,
  useSetProtocolForm,
  useUpdateGradingProtocol,
  type GradingProtocol,
  type GradingProtocolsResponse,
} from '@/entities/grading-protocol';
import { useErrorMessage } from '@/shared/api';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui';

export interface RecordGradingProtocolProps {
  data: GradingProtocolsResponse;
  /** The caller's own protocol. */
  protocol: GradingProtocol;
  /** The score thresholds behind the suggested result. */
  thresholds: GradingThresholds;
  /** The taidoka may pass two steps (the enrolment has a two-step rank). */
  twoStepsPossible: boolean;
}

const textareaClass =
  'w-full rounded-sm border border-outline-variant/40 bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-secondary disabled:opacity-70';

type NoteTarget = { key: string; title: string };

/**
 * An examiner records their protocol of one enrolment (plan
 * 2026-12-10-grading-protocols §2 "Recording"): a tap marks or clears a
 * fault, and the technical score, the number of faults and the suggested
 * result follow at once. Notes per item and section, good and bad points, a
 * general comment and the written score are saved as they are left. Marking
 * the protocol done locks it.
 */
export function RecordGradingProtocol({
  data,
  protocol,
  thresholds,
  twoStepsPossible,
}: RecordGradingProtocolProps): React.ReactElement {
  const { t } = useTranslation();
  const errorText = useErrorMessage();
  const form = checklistForm(data.form, data.formVersion) ?? checklistForm(data.form)!;
  const marks = Object.fromEntries(protocol.marks.map((m) => [m.checkpointKey, m.points]));
  const score = scoreChecklist(form, marks);
  const suggestion = suggestGradingResult(score.technical, thresholds, twoStepsPossible);
  const editable = protocol.canEdit;

  const mark = useMarkCheckpoint(data.enrolmentId, protocol.id);
  const pending = usePendingMarks(protocol.id);
  const update = useUpdateGradingProtocol(data.enrolmentId, protocol.id);
  const lock = useLockGradingProtocol(data.enrolmentId, protocol.id);
  const setForm = useSetProtocolForm(data.enrolmentId);
  const [explain, setExplain] = React.useState(false);
  const [explained, setExplained] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<NoteTarget | null>(null);
  const [confirmDone, setConfirmDone] = React.useState(false);

  const graded = (key: string) =>
    form.sections.find((s) => s.items.some((i) => i.checkpoints.some((c) => c.key === key)))
      ?.scoring;

  const onTap = (key: string) => {
    if (explain) {
      setExplained(key);
      return;
    }
    if (!editable) return;
    const scoring = graded(key);
    const max = scoring?.kind === 'graded' ? scoring.max : 1;
    const current = marks[key] ?? 0;
    // Tap: mark; on a graded point, tap again for more; past the max, clear.
    mark.mutate({ checkpointKey: key, points: current >= max ? 0 : current + 1 });
  };

  const noteButton = (key: string, title: string) => {
    const has = Boolean(protocol.notes[key]);
    if (!editable && !has) return null;
    return (
      <Button
        type="button"
        variant={has ? 'default' : 'outline'}
        size="sm"
        className="h-7 gap-1 px-2 text-xs"
        onClick={() => setNote({ key, title })}
        aria-label={t('gradings.protocols.noteFor', { name: title })}
        data-note={key}
      >
        <Pencil className="h-3 w-3" aria-hidden />
        {t('gradings.protocols.note')}
      </Button>
    );
  };

  const saveText = (field: 'goodPoints' | 'badPoints' | 'generalComment', value: string) => {
    if ((protocol[field] ?? '') === value.trim()) return;
    update.mutate({ [field]: value });
  };

  return (
    <div className="space-y-4" data-testid="record-protocol">
      <div
        className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-b border-outline-variant bg-surface/95 px-4 py-2 backdrop-blur"
        data-testid="protocol-score-bar"
      >
        <div className="flex items-baseline gap-1.5">
          <span className="text-2xl font-bold tabular-nums" data-testid="protocol-score">
            {score.technical}
          </span>
          <span className="text-xs text-on-surface-variant">
            {t('gradings.protocols.ofHundred')}
          </span>
        </div>
        <span className="rounded-md bg-error px-2 py-1 text-sm font-semibold text-white">
          {t('gradings.protocols.faults', { count: score.faults })}
        </span>
        <span className="text-sm" data-testid="protocol-suggestion" data-suggestion={suggestion}>
          {t('gradings.results.suggested', {
            result: t(`gradings.results.suggestion.${suggestion}`),
          })}
        </span>
        <span className="ml-auto text-xs text-on-surface-variant" role="status">
          {!editable
            ? t('gradings.protocols.done')
            : pending > 0
              ? t('gradings.protocols.saving')
              : mark.isError
                ? ''
                : t('gradings.protocols.saved')}
        </span>
        {mark.isError ? (
          <span role="alert" className="text-xs text-error">
            {t('gradings.protocols.notSaved')}
          </span>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant={explain ? 'default' : 'outline'}
          aria-pressed={explain}
          onClick={() => setExplain(!explain)}
        >
          {t('gradings.protocols.explanations')}
        </Button>
      </div>

      {data.canChangeForm && editable ? (
        <div className="max-w-xs space-y-1">
          <Label htmlFor="protocol-form">{t('gradings.protocols.form')}</Label>
          <Select
            value={data.form}
            onValueChange={(v) => setForm.mutate({ form: v as ChecklistForm })}
          >
            <SelectTrigger id="protocol-form">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CHECKLIST_FORMS.map((f) => (
                <SelectItem key={f} value={f}>
                  {t(`gradings.checklists.form.${f}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-on-surface-variant">{t('gradings.protocols.formHint')}</p>
        </div>
      ) : (
        <p className="text-sm text-on-surface-variant">
          {t('gradings.protocols.formIs', { form: t(`gradings.checklists.form.${data.form}`) })}
        </p>
      )}
      {editable && !explain ? (
        <p className="text-xs text-on-surface-variant">{t('gradings.protocols.tapHint')}</p>
      ) : null}

      <ChecklistGrid
        form={form}
        mode={explain ? 'explain' : 'record'}
        marks={marks}
        disabled={!editable && !explain}
        selectedKey={explain ? explained : null}
        onSelect={onTap}
        sectionAction={(section: ChecklistSection) =>
          noteButton(section.key, `${section.numeral} ${section.romaji}`)
        }
        itemAction={(item: ChecklistItem) => noteButton(item.key, item.romaji)}
      />
      <ExplanationSheet
        form={form}
        checkpointKey={explain ? explained : null}
        onClose={() => setExplained(null)}
      />

      <div className="grid gap-4 md:grid-cols-2">
        <TextField
          key={`good-${protocol.goodPoints ?? ''}`}
          id="protocol-good"
          label={t('gradings.protocols.goodPoints')}
          value={protocol.goodPoints ?? ''}
          disabled={!editable}
          onSave={(v) => saveText('goodPoints', v)}
        />
        <TextField
          key={`bad-${protocol.badPoints ?? ''}`}
          id="protocol-bad"
          label={t('gradings.protocols.badPoints')}
          value={protocol.badPoints ?? ''}
          disabled={!editable}
          onSave={(v) => saveText('badPoints', v)}
        />
        <TextField
          key={`comment-${protocol.generalComment ?? ''}`}
          id="protocol-comment"
          label={t('gradings.protocols.generalComment')}
          value={protocol.generalComment ?? ''}
          disabled={!editable}
          onSave={(v) => saveText('generalComment', v)}
        />
        <WrittenScore
          key={`written-${protocol.writtenScore ?? ''}`}
          value={protocol.writtenScore}
          disabled={!editable}
          onSave={(v) => update.mutate({ writtenScore: v })}
        />
      </div>
      {update.isError ? (
        <p role="alert" className="text-sm text-error">
          {errorText(update.error)}
        </p>
      ) : null}

      {editable ? (
        <div className="flex justify-end">
          <Button type="button" onClick={() => setConfirmDone(true)} disabled={pending > 0}>
            {t('gradings.protocols.markDone')}
          </Button>
        </div>
      ) : null}

      <NoteDialog
        key={note ? `${note.key}-${protocol.notes[note.key] ?? ''}` : 'none'}
        target={note}
        value={note ? (protocol.notes[note.key] ?? '') : ''}
        disabled={!editable}
        onClose={() => setNote(null)}
        onSave={(key, value) =>
          update.mutate({ notes: { [key]: value } }, { onSuccess: () => setNote(null) })
        }
        title={note ? note.title : ''}
      />

      <Dialog open={confirmDone} onOpenChange={setConfirmDone}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('gradings.protocols.markDoneTitle')}</DialogTitle>
            <DialogDescription>
              {t('gradings.protocols.markDoneDescription', { score: score.technical })}
            </DialogDescription>
          </DialogHeader>
          {lock.isError ? (
            <p role="alert" className="text-sm text-error">
              {errorText(lock.error)}
            </p>
          ) : null}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirmDone(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              disabled={lock.isPending}
              onClick={() => lock.mutate(undefined, { onSuccess: () => setConfirmDone(false) })}
            >
              {t('gradings.protocols.markDone')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** A text saved when it is left. Its parent remounts it (a `key`) when the saved text changes. */
function TextField({
  id,
  label,
  value,
  disabled,
  onSave,
}: {
  id: string;
  label: string;
  value: string;
  disabled: boolean;
  onSave: (value: string) => void;
}): React.ReactElement {
  const [draft, setDraft] = React.useState(value);
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <textarea
        id={id}
        className={textareaClass}
        rows={3}
        maxLength={4000}
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => onSave(draft)}
      />
    </div>
  );
}

function WrittenScore({
  value,
  disabled,
  onSave,
}: {
  value: number | null;
  disabled: boolean;
  onSave: (value: number | null) => void;
}): React.ReactElement {
  const { t } = useTranslation();
  const [draft, setDraft] = React.useState(value === null ? '' : String(value));
  const parsed = draft.trim() === '' ? null : Number(draft);
  const valid = parsed === null || (Number.isInteger(parsed) && parsed >= 0 && parsed <= 100);
  return (
    <div className="max-w-40 space-y-1">
      <Label htmlFor="protocol-written">{t('gradings.protocols.writtenScore')}</Label>
      <Input
        id="protocol-written"
        type="number"
        inputMode="numeric"
        min={0}
        max={100}
        step={1}
        value={draft}
        disabled={disabled}
        aria-invalid={!valid}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (valid && parsed !== value) onSave(parsed);
        }}
      />
    </div>
  );
}

function NoteDialog({
  target,
  title,
  value,
  disabled,
  onClose,
  onSave,
}: {
  target: NoteTarget | null;
  title: string;
  value: string;
  disabled: boolean;
  onClose: () => void;
  onSave: (key: string, value: string) => void;
}): React.ReactElement {
  const { t } = useTranslation();
  const [draft, setDraft] = React.useState(value);
  return (
    <Dialog open={target !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('gradings.protocols.noteFor', { name: title })}</DialogTitle>
          <DialogDescription>{t('gradings.protocols.noteDescription')}</DialogDescription>
        </DialogHeader>
        <Label htmlFor="protocol-note" className="sr-only">
          {t('gradings.protocols.note')}
        </Label>
        <textarea
          id="protocol-note"
          className={textareaClass}
          rows={4}
          maxLength={2000}
          value={draft}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
        />
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {disabled ? t('common.close') : t('common.cancel')}
          </Button>
          {disabled ? null : (
            <Button type="button" onClick={() => target && onSave(target.key, draft)}>
              {t('common.save')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
