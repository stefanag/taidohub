import { Link } from '@tanstack/react-router';
import { MonitorDown } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { isInstalled, setInstallPrompt, useInstallPrompt } from '@/shared/lib/pwa';
import { DropdownMenuItem } from '@/shared/ui';

/**
 * "Install the app" in the user menu. Where the browser has its own install
 * prompt (Chrome, Edge, Android) it opens that; elsewhere (Safari on iPhone,
 * iPad and Mac) it opens the help article with the steps. Hidden when the app
 * already runs installed, and when there is neither a prompt nor help.
 */
export function InstallAppMenuItem(): React.ReactElement | null {
  const { t } = useTranslation();
  const prompt = useInstallPrompt();
  const helpEnabled = useFeatureFlag('help');
  if (isInstalled()) return null;

  if (prompt) {
    return (
      <DropdownMenuItem
        data-testid="install-app"
        onSelect={() => {
          void prompt.prompt();
          // A prompt can be shown once; the browser offers a new one later.
          setInstallPrompt(null);
        }}
      >
        <MonitorDown />
        {t('pwa.install')}
      </DropdownMenuItem>
    );
  }
  if (!helpEnabled) return null;
  return (
    <DropdownMenuItem asChild data-testid="install-app">
      <Link to="/help/$slug" params={{ slug: 'install-app' }}>
        <MonitorDown />
        {t('pwa.install')}
      </Link>
    </DropdownMenuItem>
  );
}
