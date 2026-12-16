import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { QuoteEditor } from './QuoteEditor.js';

import {
  QuoteBackground,
  quoteSettingsQueryOptions,
  quoteSource,
  quoteText,
  quotesQueryOptions,
  useDeleteQuote,
  useSaveQuoteSettings,
  type Quote,
  type QuoteLang,
  type QuoteScopeQuery,
} from '@/entities/quote';
import { useErrorMessage } from '@/shared/api';
import { cn } from '@/shared/lib/utils';
import { Button, FormMessage } from '@/shared/ui';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog.js';

export interface QuoteManagerProps {
  scope: QuoteScopeQuery;
  /** The language the list and the preview show the quotes in (the user's own). */
  lang: QuoteLang;
}

function backgroundKind(q: Quote): 'image' | 'gradient' | 'standard' {
  return q.imageUrl ? 'image' : q.fallbackBackground;
}

/**
 * A club's quotes, or the system standard quotes, each in Swedish, English
 * and Finnish: the list (in the user's language), an editor beside it, and
 * delete with confirmation. For a club, also whether its members see the
 * system standard quotes too. Who may do this is decided by the backend
 * (`manage Quote`); the page only offers it to those it applies to.
 */
export function QuoteManager({ scope, lang }: QuoteManagerProps): React.ReactElement {
  const { t } = useTranslation();
  const toMessage = useErrorMessage();
  const quotes = useQuery(quotesQueryOptions(scope));
  const remove = useDeleteQuote();
  // null = nothing open; 'new' = a new quote; else the id being changed.
  const [editing, setEditing] = React.useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<Quote | null>(null);
  const [saved, setSaved] = React.useState(false);

  const shown = quotes.data ?? [];
  const current =
    editing && editing !== 'new' ? (shown.find((q) => q.id === editing) ?? null) : null;
  const system = scope.scope === 'system';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {scope.organisationId ? (
          <SystemQuotesSetting organisationId={scope.organisationId} />
        ) : (
          <span />
        )}
        <Button
          onClick={() => {
            setSaved(false);
            setEditing('new');
          }}
        >
          <Plus aria-hidden />
          {t('quotes.add')}
        </Button>
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <section
          aria-label={t('quotes.listLabel')}
          className="flex min-w-0 flex-[3_1_480px] flex-col gap-3"
        >
          {quotes.isLoading ? (
            <p className="text-sm text-on-surface-variant">{t('common.loading')}</p>
          ) : quotes.isError ? (
            <p className="text-sm text-error">{toMessage(quotes.error)}</p>
          ) : shown.length === 0 ? (
            <p className="m-0 rounded-lg bg-surface-container-lowest p-6 text-sm text-on-surface-variant">
              {t(system ? 'quotes.empty.system' : 'quotes.empty.club')}
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {shown.map((q) => (
                <li
                  key={q.id}
                  className={cn(
                    'flex items-center gap-4 rounded-lg bg-surface-container-lowest p-4 shadow-sm',
                    editing === q.id && 'ring-2 ring-primary',
                  )}
                  data-testid="quote-row"
                >
                  <div className="relative size-16 flex-none overflow-hidden rounded-md sm:size-20">
                    <QuoteBackground imageUrl={q.imageUrl} fallback={q.fallbackBackground} />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    {q.originalText ? (
                      <p lang="ja" className="japanese-text m-0 text-sm font-bold text-primary">
                        {q.originalText}
                      </p>
                    ) : null}
                    <p className="m-0 font-serif text-base italic">”{quoteText(q, lang)}”</p>
                    <p className="m-0 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                      {quoteSource(q, lang) ? <span>— {quoteSource(q, lang)}</span> : null}
                      <span className="rounded-full bg-surface-container-low px-2 py-0.5 font-label text-tertiary">
                        {t(`quotes.background.${backgroundKind(q)}`)}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-none gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('quotes.edit')}
                      onClick={() => {
                        setSaved(false);
                        setEditing(q.id);
                      }}
                    >
                      <Pencil aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('quotes.delete')}
                      onClick={() => setPendingDelete(q)}
                      className="text-error"
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {saved ? (
            <p role="status" className="m-0 text-sm text-on-surface-variant">
              {t('quotes.saved')}
            </p>
          ) : null}
        </section>

        {editing ? (
          <section
            aria-label={editing === 'new' ? t('quotes.editor.new') : t('quotes.editor.edit')}
            className="min-w-0 flex-[2_1_360px] rounded-lg bg-surface-container-lowest p-6 shadow-sm"
          >
            <QuoteEditor
              key={editing}
              scope={scope}
              quote={current}
              lang={lang}
              onSaved={() => {
                setEditing(null);
                setSaved(true);
              }}
              onCancel={() => setEditing(null)}
            />
          </section>
        ) : null}
      </div>

      <Dialog open={pendingDelete !== null} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('quotes.confirmDelete.title')}</DialogTitle>
            <DialogDescription>{t('quotes.confirmDelete.body')}</DialogDescription>
          </DialogHeader>
          <FormMessage message={remove.isError ? toMessage(remove.error) : undefined} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDelete(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => {
                if (!pendingDelete) return;
                remove.mutate(pendingDelete.id, {
                  onSuccess: () => {
                    if (editing === pendingDelete.id) setEditing(null);
                    setPendingDelete(null);
                  },
                });
              }}
            >
              {t('quotes.delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * Whether the club's members see the system standard quotes together with
 * the club's own. Saved as soon as it is changed.
 */
function SystemQuotesSetting({ organisationId }: { organisationId: string }): React.ReactElement {
  const { t } = useTranslation();
  const toMessage = useErrorMessage();
  const settings = useQuery(quoteSettingsQueryOptions(organisationId));
  const save = useSaveQuoteSettings();
  // The choice just made, shown at once until the saved settings are in the
  // cache; the mutation's own state arrives a moment later.
  const [choice, setChoice] = React.useState<boolean | null>(null);
  const checked = choice ?? settings.data?.includeSystemQuotes ?? true;
  return (
    <div className="flex max-w-xl flex-col gap-1">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
        <input
          type="checkbox"
          className="size-4"
          checked={checked}
          disabled={!settings.data || save.isPending || choice !== null}
          onChange={(e) => {
            setChoice(e.target.checked);
            save.mutate(
              { organisationId, includeSystemQuotes: e.target.checked },
              { onSettled: () => setChoice(null) },
            );
          }}
        />
        {t('quotes.settings.includeSystem')}
      </label>
      <p className="m-0 text-xs text-on-surface-variant">{t('quotes.settings.hint')}</p>
      <FormMessage message={save.isError ? toMessage(save.error) : undefined} />
    </div>
  );
}
