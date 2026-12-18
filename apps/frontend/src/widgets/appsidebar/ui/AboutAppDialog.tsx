import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useServerBuildQuery } from '../api/server-build.api.js';

import type { BuildEnvironment } from '@repo/contracts/health';

import { formatDate } from '@/i18n/formatters';
import { displayVersion, WEB_BUILD } from '@/shared/config';
import { useAppUpdate } from '@/shared/lib/pwa';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui';

export interface AboutAppDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const ENV_KEY: Record<BuildEnvironment, string> = {
  production: 'about.environments.production',
  staging: 'about.environments.staging',
  dev: 'about.environments.dev',
};

/**
 * "About TaidoHub": which build the app and the server run, the
 * environment and when it was deployed, with a button to copy it for a
 * bug report. When the app is older than the server (an installed app that
 * has not reloaded), it says so and offers to reload.
 */
export function AboutAppDialog({ open, onOpenChange }: AboutAppDialogProps): React.ReactElement {
  const { t } = useTranslation();
  const server = useServerBuildQuery(open);
  const applyUpdate = useAppUpdate();
  const [copied, setCopied] = React.useState(false);

  const appVersion = displayVersion(WEB_BUILD);
  const serverVersion = server.data ? displayVersion(server.data) : null;
  const environment = server.data?.environment ?? WEB_BUILD.environment;
  const differs =
    server.data !== undefined &&
    WEB_BUILD.commit !== null &&
    server.data.commit !== null &&
    server.data.commit !== WEB_BUILD.commit;

  const summary = [
    `TaidoHub ${t(ENV_KEY[environment])}`,
    `${t('about.app')}: ${appVersion}`,
    `${t('about.server')}: ${serverVersion ?? t('about.unavailable')}`,
    server.data?.deployedAt ? `${t('about.deployedAt')}: ${server.data.deployedAt}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const copy = () => {
    void navigator.clipboard?.writeText(summary).then(() => setCopied(true));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setCopied(false);
        onOpenChange(next);
      }}
    >
      <DialogContent data-testid="about-app">
        <DialogHeader>
          <DialogTitle>{t('about.title')}</DialogTitle>
          <DialogDescription>{t('about.intro')}</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-on-surface-variant">{t('about.app')}</dt>
          <dd data-testid="about-app-version">{appVersion}</dd>
          <dt className="text-on-surface-variant">{t('about.server')}</dt>
          <dd data-testid="about-server-version">
            {serverVersion ?? (server.isPending ? t('common.loading') : t('about.unavailable'))}
          </dd>
          <dt className="text-on-surface-variant">{t('about.environment')}</dt>
          <dd>{t(ENV_KEY[environment])}</dd>
          {server.data?.deployedAt ? (
            <>
              <dt className="text-on-surface-variant">{t('about.deployedAt')}</dt>
              <dd>
                {formatDate(server.data.deployedAt, { dateStyle: 'medium', timeStyle: 'short' })}
              </dd>
            </>
          ) : null}
        </dl>
        {differs ? (
          <div
            role="status"
            className="flex flex-wrap items-center gap-3 rounded-md bg-tertiary-container p-3 text-sm text-on-tertiary-container"
          >
            <p className="m-0 min-w-0 flex-[1_1_220px]">{t('about.differs')}</p>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                if (applyUpdate) void applyUpdate();
                else window.location.reload();
              }}
            >
              {t('about.reload')}
            </Button>
          </div>
        ) : null}
        <DialogFooter className="gap-2">
          <span role="status" className="self-center text-sm text-on-surface-variant">
            {copied ? t('about.copied') : null}
          </span>
          <Button type="button" variant="outline" onClick={copy}>
            {t('about.copy')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
