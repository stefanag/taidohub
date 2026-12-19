import { GUEST_ENROLMENT_MIN_AGE } from '@repo/contracts/grading-events';
import { ageOn } from '@repo/contracts/registration';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { GuestPage } from './GuestPage.js';

import {
  applyAsGuest,
  getGuestForm,
  GradingEventSummary,
  localName,
  type GradingGuestForm,
} from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';
import { rankLabel } from '@/shared/lib/rank-label';
import { Button, FormField, FormMessage, Input, Label } from '@/shared/ui';

type Locale = 'sv' | 'en' | 'fi';
const toLocale = (lang: string): Locale => {
  const l = lang.split('-')[0];
  return l === 'sv' || l === 'fi' ? l : 'en';
};

/**
 * The page a grading's shared link opens (plan 2026-12-19-guest-grading-enrolment):
 * a taidoka enrols without an account, with what the federation report needs,
 * or creates an account instead. Ends with "check your email".
 */
export function GradingGuestEnrolmentPage({ token }: { token: string }): React.ReactElement {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const form = useQuery({
    queryKey: ['grading-guest', 'form', token, locale],
    queryFn: () => getGuestForm(token, locale),
    retry: false,
  });

  return (
    <GuestPage title={t('gradingGuest.title')}>
      {form.isPending ? (
        <p className="text-sm text-on-surface-variant">{t('common.loading')}</p>
      ) : form.isError ? (
        <p role="alert" className="text-sm">
          {t('errors.api.GUEST_LINK_INVALID')}
        </p>
      ) : (
        <GuestForm token={token} form={form.data} locale={locale} language={i18n.language} />
      )}
    </GuestPage>
  );
}

function GuestForm({
  token,
  form,
  locale,
  language,
}: {
  token: string;
  form: GradingGuestForm;
  locale: Locale;
  language: string;
}): React.ReactElement {
  const { t } = useTranslation();
  const errorText = useErrorMessage();
  const [v, setV] = React.useState({
    firstName: '',
    lastName: '',
    birthDate: '',
    sex: '',
    clubId: '',
    heldRankId: '',
    rankId: form.ranks.length === 1 ? form.ranks[0]!.id : '',
    email: '',
  });
  const [readPrivacy, setReadPrivacy] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  const apply = useMutation({ mutationFn: applyAsGuest });
  const set =
    (key: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setV((prev) => ({ ...prev, [key]: e.target.value }));

  if (apply.isSuccess) {
    return (
      <p role="status" className="text-sm">
        {t('gradingGuest.checkEmail', { email: v.email.trim() })}
      </p>
    );
  }

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const missing =
      !v.firstName.trim() ||
      !v.lastName.trim() ||
      !v.birthDate ||
      !v.sex ||
      !v.clubId ||
      !v.rankId ||
      !v.email.trim();
    if (missing) return setProblem(t('gradingGuest.fillAll'));
    const today = new Date().toISOString().slice(0, 10);
    if (ageOn(v.birthDate, today) < GUEST_ENROLMENT_MIN_AGE) {
      return setProblem(t('gradingGuest.tooYoung', { minAge: GUEST_ENROLMENT_MIN_AGE }));
    }
    if (form.privacy && !readPrivacy) return setProblem(t('gradingGuest.readPrivacyFirst'));
    setProblem(null);
    apply.mutate({
      token,
      input: {
        firstName: v.firstName.trim(),
        lastName: v.lastName.trim(),
        birthDate: v.birthDate,
        sex: v.sex as 'F' | 'M' | 'X',
        clubId: v.clubId,
        heldRankId: v.heldRankId || null,
        rankId: v.rankId,
        email: v.email.trim(),
        locale,
        privacyVersionId: form.privacy?.versionId ?? null,
      },
    });
  };

  const selectClass = 'w-full rounded-md border bg-background px-2 py-2 text-sm';
  return (
    <div className="space-y-6">
      <GradingEventSummary event={{ ...form.event, organisation: form.event.organiser }} />
      <p className="text-sm text-on-surface-variant">
        {t('gradingGuest.intro')}{' '}
        <Link to="/register" className="text-primary underline">
          {t('gradingGuest.registerInstead')}
        </Link>
      </p>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField>
            <Label htmlFor="guest-first-name">{t('profile.fields.firstName')}</Label>
            <Input
              id="guest-first-name"
              value={v.firstName}
              onChange={set('firstName')}
              autoComplete="given-name"
            />
          </FormField>
          <FormField>
            <Label htmlFor="guest-last-name">{t('profile.fields.lastName')}</Label>
            <Input
              id="guest-last-name"
              value={v.lastName}
              onChange={set('lastName')}
              autoComplete="family-name"
            />
          </FormField>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField>
            <Label htmlFor="guest-birth-date">{t('register.dateOfBirth')}</Label>
            <Input
              id="guest-birth-date"
              type="date"
              value={v.birthDate}
              onChange={set('birthDate')}
            />
          </FormField>
          <FormField>
            <Label htmlFor="guest-sex">{t('profile.fields.sex')}</Label>
            <select id="guest-sex" className={selectClass} value={v.sex} onChange={set('sex')}>
              <option value="">{t('gradingGuest.choose')}</option>
              {(['F', 'M', 'X'] as const).map((s) => (
                <option key={s} value={s}>
                  {t(`profile.sex.${s}`)}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <FormField>
          <Label htmlFor="guest-club">{t('gradingGuest.club')}</Label>
          <select id="guest-club" className={selectClass} value={v.clubId} onChange={set('clubId')}>
            <option value="">{t('gradingGuest.choose')}</option>
            {form.clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {localName(c, language)}
              </option>
            ))}
          </select>
          <p className="text-xs text-on-surface-variant">{t('gradingGuest.clubHelp')}</p>
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField>
            <Label htmlFor="guest-held-rank">{t('gradingGuest.heldRank')}</Label>
            <select
              id="guest-held-rank"
              className={selectClass}
              value={v.heldRankId}
              onChange={set('heldRankId')}
            >
              <option value="">{t('gradingGuest.noRank')}</option>
              {form.ladder.map((r) => (
                <option key={r.id} value={r.id}>
                  {rankLabel(r, language)}
                </option>
              ))}
            </select>
          </FormField>
          <FormField>
            <Label htmlFor="guest-rank">{t('gradingGuest.rank')}</Label>
            <select
              id="guest-rank"
              className={selectClass}
              value={v.rankId}
              onChange={set('rankId')}
            >
              <option value="">{t('gradingGuest.choose')}</option>
              {form.ranks.map((r) => (
                <option key={r.id} value={r.id}>
                  {rankLabel(r, language)}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <FormField>
          <Label htmlFor="guest-email">{t('register.email')}</Label>
          <Input
            id="guest-email"
            type="email"
            value={v.email}
            onChange={set('email')}
            autoComplete="email"
          />
          <p className="text-xs text-on-surface-variant">{t('gradingGuest.emailHelp')}</p>
        </FormField>
        {form.privacy ? (
          <div className="flex items-start gap-2">
            <input
              id="guest-privacy"
              type="checkbox"
              className="mt-1"
              checked={readPrivacy}
              onChange={(e) => setReadPrivacy(e.target.checked)}
            />
            <Label htmlFor="guest-privacy" className="font-normal">
              {t('legal.readPrivacy')}{' '}
              <a
                href={`/legal/platform/privacy?audience=self_registered`}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                {form.privacy.translation.title}
              </a>
            </Label>
          </div>
        ) : null}
        <FormMessage message={problem ?? (apply.isError ? errorText(apply.error) : undefined)} />
        <Button type="submit" className="w-full" disabled={apply.isPending}>
          {t('gradingGuest.submit')}
        </Button>
      </form>
    </div>
  );
}
