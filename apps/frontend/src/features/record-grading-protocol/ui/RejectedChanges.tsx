import { type ChecklistFormVersion } from '@repo/contracts/grading-checklists';
import { Link } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  rejectedError,
  removeRejected,
  useResendRejected,
  type RejectedChange,
} from '@/entities/grading-protocol';
import { useErrorMessage } from '@/shared/api';
import { useOnline } from '@/shared/lib/pwa';
import { Button, buttonVariants } from '@/shared/ui';

/**
 * Changes of this protocol the server refused (offline plan, stage 3): each
 * with what it was and why, to send again or discard. They stay until the
 * examiner decides; a refused session gets a way to sign in again first.
 */
export function RejectedChanges({
  rejected,
  form,
}: {
  rejected: readonly RejectedChange[];
  form: ChecklistFormVersion;
}): React.ReactElement | null {
  const { t } = useTranslation();
  const errorText = useErrorMessage();
  const resend = useResendRejected();
  const online = useOnline();
  if (rejected.length === 0) return null;

  const itemName = (key: string) =>
    form.sections
      .flatMap((s) => s.items)
      .find((i) => i.key === key || i.checkpoints.some((c) => c.key === key))?.romaji ?? key;

  const describe = (r: RejectedChange): string => {
    const { change } = r;
    if (change.kind === 'mark') {
      return change.points > 0
        ? t('gradings.protocols.rejected.mark', { item: itemName(change.checkpointKey) })
        : t('gradings.protocols.rejected.clear', { item: itemName(change.checkpointKey) });
    }
    const { input } = change;
    if (input.notes) {
      return t('gradings.protocols.rejected.note', {
        item: Object.keys(input.notes).map(itemName).join(', '),
      });
    }
    const field =
      input.goodPoints !== undefined
        ? 'goodPoints'
        : input.badPoints !== undefined
          ? 'badPoints'
          : input.generalComment !== undefined
            ? 'generalComment'
            : 'writtenScore';
    return t('gradings.protocols.rejected.text', { field: t(`gradings.protocols.${field}`) });
  };

  const signedOut = rejected.some((r) => r.status === 401);

  return (
    <section
      className="space-y-2 rounded-lg border border-error p-3"
      aria-labelledby="rejected-changes"
      data-testid="rejected-changes"
    >
      <h2 id="rejected-changes" className="text-sm font-semibold text-error">
        {t('gradings.protocols.rejected.title', { count: rejected.length })}
      </h2>
      <p className="text-sm text-on-surface-variant">{t('gradings.protocols.rejected.intro')}</p>
      {signedOut ? (
        <Link to="/login" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          {t('gradings.protocols.rejected.signIn')}
        </Link>
      ) : null}
      <ul className="space-y-2">
        {rejected.map((r) => (
          <li
            key={r.id}
            className="flex flex-wrap items-center gap-2 text-sm"
            data-testid="rejected-change"
          >
            <span className="font-medium">{describe(r)}</span>
            <span className="text-error">{errorText(rejectedError(r))}</span>
            <span className="ml-auto flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!online}
                onClick={() => resend(r)}
              >
                {t('gradings.protocols.rejected.resend')}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => removeRejected(r.id)}>
                {t('gradings.protocols.rejected.discard')}
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
