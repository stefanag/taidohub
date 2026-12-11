import { Link, useRouterState } from '@tanstack/react-router';
import { CircleHelp } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { articleForPath, HelpArticleBody, useHelpArticle } from '@/entities/help';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/shared/ui';

/**
 * The "Help" button in the app's top bar. It opens a panel with the help
 * article for the page the user is on, or the getting-started article where
 * a page has none of its own. Hidden while the `help` feature flag is off.
 */
export function HelpPanel(): React.ReactElement | null {
  const { t, i18n } = useTranslation();
  const enabled = useFeatureFlag('help');
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = React.useState(false);
  const meta = articleForPath(pathname);
  const {
    data: article,
    isPending,
    isError,
  } = useHelpArticle(enabled && open ? meta.slug : undefined, i18n.language);
  if (!enabled) return null;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="sm" data-testid="help-panel-open" data-tour="help-button">
          <CircleHelp aria-hidden />
          {t('help.button')}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md" data-testid="help-panel">
        <SheetHeader className="text-left">
          <SheetDescription>{t('help.panelDescription')}</SheetDescription>
          <SheetTitle>{article?.title ?? t('help.title')}</SheetTitle>
        </SheetHeader>
        <div className="pb-6 text-sm">
          {article ? (
            <HelpArticleBody article={article} />
          ) : isError ? (
            <p>{t('help.loadFailed')}</p>
          ) : isPending ? (
            <p>{t('common.loading')}</p>
          ) : null}
          <Link
            to="/help"
            className="mt-6 inline-block text-primary underline"
            onClick={() => setOpen(false)}
          >
            {t('help.allArticles')}
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}
