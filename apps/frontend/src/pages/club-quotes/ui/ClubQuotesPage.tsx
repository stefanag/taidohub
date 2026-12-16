import { useQuery } from '@tanstack/react-query';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { quoteClubsQueryOptions, quoteLangOf, type QuoteClub } from '@/entities/quote';
import { QuoteManager } from '@/features/quote-manager';
import { useErrorMessage } from '@/shared/api';
import { FormField, Label } from '@/shared/ui';

function clubName(club: QuoteClub, language: string): string {
  if (language.startsWith('fi')) return club.nameFi;
  if (language.startsWith('en')) return club.nameEn;
  return club.nameSv;
}

/**
 * `/club/quotes`: the dashboard quotes of the clubs the user administers or
 * teaches at. With several clubs, a choice of club comes first.
 */
export function ClubQuotesPage(): React.ReactElement {
  const { t, i18n } = useTranslation();
  const toMessage = useErrorMessage();
  const language = i18n.resolvedLanguage ?? i18n.language ?? 'sv';
  const clubs = useQuery(quoteClubsQueryOptions());
  const [chosen, setChosen] = React.useState<string | null>(null);
  const club = clubs.data?.find((c) => c.id === chosen) ?? clubs.data?.[0] ?? null;

  return (
    <main className="mx-auto max-w-[1200px] space-y-6 p-4 md:p-8">
      <header className="space-y-2">
        {club ? (
          <p className="m-0 font-label text-xs tracking-[0.14em] text-tertiary uppercase">
            {clubName(club, language)}
          </p>
        ) : null}
        <h1 className="m-0 font-headline text-3xl font-extrabold tracking-tight text-primary">
          {t('quotes.title.club')}
        </h1>
        <p className="m-0 max-w-[680px] text-on-surface-variant">{t('quotes.intro.club')}</p>
      </header>

      {clubs.isLoading ? (
        <p className="text-sm text-on-surface-variant">{t('common.loading')}</p>
      ) : clubs.isError ? (
        <p className="text-sm text-error">{toMessage(clubs.error)}</p>
      ) : !club ? (
        <p className="text-on-surface-variant">{t('quotes.noClubs')}</p>
      ) : (
        <>
          {clubs.data!.length > 1 ? (
            <FormField className="max-w-sm">
              <Label htmlFor="quote-club">{t('quotes.club')}</Label>
              <select
                id="quote-club"
                className="w-full rounded-sm border border-outline-variant/40 bg-surface px-3 py-2 text-sm"
                value={club.id}
                onChange={(e) => setChosen(e.target.value)}
              >
                {clubs.data!.map((c) => (
                  <option key={c.id} value={c.id}>
                    {clubName(c, language)}
                  </option>
                ))}
              </select>
            </FormField>
          ) : null}
          <QuoteManager
            key={club.id}
            scope={{ organisationId: club.id }}
            initialLang={quoteLangOf(language)}
          />
        </>
      )}
    </main>
  );
}
