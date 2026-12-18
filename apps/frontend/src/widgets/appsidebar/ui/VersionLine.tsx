import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { displayVersion, WEB_BUILD } from '@/shared/config';
import { cn } from '@/shared/lib/utils';

/**
 * The app's version as a small line, for everyone: `Version 2026-12-18 ·
 * 3f9a1c2`. On staging also a "Staging" mark, so the environments are not
 * mixed up.
 */
export function VersionLine({ className }: { className?: string }): React.ReactElement {
  const { t } = useTranslation();
  return (
    <p
      className={cn('m-0 flex items-center gap-2 px-2 text-xs text-sidebar-foreground', className)}
      data-testid="app-version"
    >
      <span>{t('about.version', { version: displayVersion(WEB_BUILD) })}</span>
      {WEB_BUILD.environment === 'staging' ? (
        <span className="rounded-sm bg-secondary px-1.5 py-0.5 font-label text-[11px] font-bold text-[#241a00] uppercase">
          {t('about.environments.staging')}
        </span>
      ) : null}
    </p>
  );
}
