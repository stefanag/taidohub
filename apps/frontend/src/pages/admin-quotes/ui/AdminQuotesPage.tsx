import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { quoteLangOf } from '@/entities/quote';
import { QuoteManager } from '@/features/quote-manager';

/**
 * `/admin/quotes` (sysadmin): the system standard quotes, shown to everyone:
 * to club members together with their club's own quotes (unless the club
 * turned them off), and to everyone else on their own.
 */
export function AdminQuotesPage(): React.ReactElement {
  const { t, i18n } = useTranslation();
  const lang = quoteLangOf(i18n.resolvedLanguage ?? i18n.language);
  return (
    <main className="mx-auto max-w-[1200px] space-y-6 p-4 md:p-8">
      <header className="space-y-2">
        <h1 className="m-0 font-headline text-3xl font-extrabold tracking-tight text-primary">
          {t('quotes.title.system')}
        </h1>
        <p className="m-0 max-w-[680px] text-on-surface-variant">{t('quotes.intro.system')}</p>
      </header>
      <QuoteManager scope={{ scope: 'system' }} lang={lang} />
    </main>
  );
}
