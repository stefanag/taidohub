import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  QuoteFace,
  quoteLangOf,
  quoteSource,
  quoteText,
  randomQuoteQueryOptions,
} from '@/entities/quote';
import { Button } from '@/shared/ui';

/**
 * The dashboard's quote: a random one from the user's club together with the
 * standard quotes (or a standard quote for users without a club), shown in
 * the interface language. A change of language shows the same quote in the
 * new language. Renders nothing while it loads, fails or there is none.
 * "New quote" draws another.
 */
export function QuoteCard({ className }: { className?: string }): React.ReactElement | null {
  const { t, i18n } = useTranslation();
  const lang = quoteLangOf(i18n.resolvedLanguage ?? i18n.language);
  const options = randomQuoteQueryOptions();
  const quote = useQuery(options);
  const queryClient = useQueryClient();

  if (!quote.data) return null;
  const q = quote.data;
  return (
    <section aria-label={t('dashboard.quote.label')} className={className} data-testid="quote-card">
      <QuoteFace
        className="h-full min-h-[22rem]"
        text={quoteText(q, lang)}
        originalText={q.originalText}
        source={quoteSource(q, lang)}
        imageUrl={q.imageUrl}
        fallbackBackground={q.fallbackBackground}
        eyebrow={q.organisationId ? t('dashboard.quote.club') : t('dashboard.quote.system')}
        footer={
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 bg-white/15 text-white hover:bg-white/25 hover:text-white"
              disabled={quote.isFetching}
              onClick={() => void queryClient.refetchQueries({ queryKey: options.queryKey })}
            >
              <RefreshCw aria-hidden />
              {t('dashboard.quote.next')}
            </Button>
          </div>
        }
      />
    </section>
  );
}
