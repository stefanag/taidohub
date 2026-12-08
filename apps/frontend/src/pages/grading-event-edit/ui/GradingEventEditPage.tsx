import { useNavigate, useParams } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useGradingEventQuery } from '@/entities/grading-event';
import { GradingEventForm } from '@/features/grading-event-form';
import { useFeatureFlag } from '@/shared/lib/feature-flags';

/**
 * Create (`/gradings/new`) or edit (`/gradings/$eventId/edit`) a grading.
 * Saving goes to the grading's page; cancelling goes back where the user
 * came from (the list or the grading).
 */
export function GradingEventEditPage(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const enabled = useFeatureFlag('grading-events');
  const { eventId } = useParams({ strict: false }) as { eventId?: string };
  const existing = useGradingEventQuery(eventId ?? '', { enabled: enabled && !!eventId });

  const toEvent = (id: string) =>
    void navigate({ to: '/gradings/$eventId', params: { eventId: id } });
  const onCancel = () => (eventId ? toEvent(eventId) : void navigate({ to: '/gradings' }));

  if (!enabled) {
    return (
      <main className="container py-8">
        <p className="text-on-surface-variant">{t('gradings.unavailable')}</p>
      </main>
    );
  }

  return (
    <main className="container py-8">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">
        {eventId ? t('gradings.editTitle') : t('gradings.newTitle')}
      </h1>
      {!eventId ? (
        <GradingEventForm onSaved={(e) => toEvent(e.id)} onCancel={onCancel} />
      ) : existing.isPending ? (
        <p className="text-on-surface-variant">{t('common.loading')}</p>
      ) : existing.data ? (
        <GradingEventForm
          event={existing.data}
          onSaved={(e) => toEvent(e.id)}
          onCancel={onCancel}
        />
      ) : (
        <p role="alert" className="text-error">
          {t('gradings.notFound')}
        </p>
      )}
    </main>
  );
}
