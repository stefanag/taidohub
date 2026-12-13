import { RefreshCw } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useAppUpdate } from '@/shared/lib/pwa';
import { Button } from '@/shared/ui';

/**
 * Says that a new version of the app is ready and reloads into it when asked.
 * It never reloads by itself, so a protocol in progress is not interrupted.
 */
export function UpdateAvailableBar(): React.ReactElement | null {
  const { t } = useTranslation();
  const apply = useAppUpdate();
  const [reloading, setReloading] = React.useState(false);
  if (!apply) return null;
  return (
    <div
      role="status"
      data-testid="update-available"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 bg-primary-container px-4 py-2 text-sm text-on-primary-container"
    >
      <span>{t('pwa.updateAvailable')}</span>
      <Button
        size="sm"
        variant="secondary"
        disabled={reloading}
        onClick={() => {
          setReloading(true);
          void apply();
        }}
      >
        <RefreshCw aria-hidden />
        {t('pwa.reload')}
      </Button>
    </div>
  );
}
