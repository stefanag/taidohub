import { SbkIdSchema } from '@repo/contracts/organisations';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useSetSbkIdMutation, type Organisation } from '@/entities/organisation';
import { useErrorMessage } from '@/shared/api';
import { Button, Input, Label } from '@/shared/ui';

export interface SbkIdEditorProps {
  club: Organisation;
  /** The field's visible label; a club's name in a federation's list. */
  label: string;
}

/**
 * Edits one Swedish club's SB&K number: 1–6 digits, empty to remove it.
 * Saves on "Save" (or Enter) and says when it was saved or why not.
 */
export function SbkIdEditor({ club, label }: SbkIdEditorProps): React.ReactElement {
  const { t } = useTranslation();
  const toMessage = useErrorMessage();
  const save = useSetSbkIdMutation();
  const current = club.sbkId ?? '';
  const [value, setValue] = React.useState(current);
  const [status, setStatus] = React.useState<'idle' | 'saved'>('idle');
  const [error, setError] = React.useState<string | null>(null);
  const id = React.useId();

  // When the saved number changes (after a save, or another admin's), show it.
  const [shown, setShown] = React.useState(current);
  if (shown !== current) {
    setShown(current);
    setValue(current);
  }

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('idle');
    setError(null);
    const trimmed = value.trim();
    let next: string | null = null;
    if (trimmed !== '') {
      const parsed = SbkIdSchema.safeParse(trimmed);
      if (!parsed.success) {
        setError(t('validation.sbkIdFormat'));
        return;
      }
      next = parsed.data;
    }
    save.mutate(
      { id: club.id, sbkId: next },
      {
        onSuccess: () => setStatus('saved'),
        onError: (err) => setError(toMessage(err)),
      },
    );
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3" noValidate>
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setStatus('idle');
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="w-32"
        />
      </div>
      <Button
        type="submit"
        size="sm"
        variant="outline"
        disabled={save.isPending || value.trim() === current}
      >
        {t('common.save')}
      </Button>
      {status === 'saved' ? (
        <span role="status" className="pb-2 text-sm text-on-surface-variant">
          {t('sbkId.saved')}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-error`} role="alert" className="basis-full text-sm text-destructive">
          {error}
        </span>
      ) : null}
    </form>
  );
}
