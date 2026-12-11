import { Link } from '@tanstack/react-router';
import { CircleHelp } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui';

export interface HelpHintProps {
  /** The hint text: `help.hints.<hint>` in the locale files. */
  hint: string;
  /** What the hint is about, for the button's accessible name ("Help: <topic>"). */
  topic: string;
  /** A help article to read more in. */
  article?: string;
}

/**
 * A "?" button next to a term that needs explaining. It opens on click,
 * tap or Enter and closes with Esc, never on hover alone, so it works with
 * a keyboard, on touch screens and with screen readers (WCAG 1.4.13).
 * Hidden while the `help` feature flag is off.
 */
export function HelpHint({ hint, topic, article }: HelpHintProps): React.ReactElement | null {
  const { t } = useTranslation();
  const enabled = useFeatureFlag('help');
  if (!enabled) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex size-6 items-center justify-center rounded-full align-middle text-on-surface-variant hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
          aria-label={t('help.hintLabel', { topic })}
        >
          <CircleHelp className="size-4" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 text-sm" data-testid="help-hint">
        <p>{t(`help.hints.${hint}`)}</p>
        {article ? (
          <Link
            to="/help/$slug"
            params={{ slug: article }}
            className="mt-2 inline-block text-primary underline"
          >
            {t('help.readMore')}
          </Link>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
