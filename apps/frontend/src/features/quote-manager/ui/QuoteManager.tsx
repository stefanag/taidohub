import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { QuoteEditor } from './QuoteEditor.js';

import {
  QUOTE_LANGS,
  QuoteBackground,
  quotesQueryOptions,
  useDeleteQuote,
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
  /** The language tab to start on (the user's own). */
  initialLang: QuoteLang;
}

function backgroundKind(q: Quote): 'image' | 'gradient' | 'standard' {
  return q.imageUrl ? 'image' : q.fallbackBackground;
}

/**
 * A club's quotes, or the system standard quotes: one tab per language with
 * the quotes in it, an editor beside them, and delete with confirmation.
 * Who may do this is decided by the backend (`manage Quote`); the page only
 * offers it to those it applies to.
 */
export function QuoteManager({ scope, initialLang }: QuoteManagerProps): React.ReactElement {
  const { t } = useTranslation();
  const toMessage = useErrorMessage();
  const quotes = useQuery(quotesQueryOptions(scope));
  const remove = useDeleteQuote();
  const [lang, setLang] = React.useState<QuoteLang>(initialLang);
  // null = nothing open; 'new' = a new quote; else the id being changed.
  const [editing, setEditing] = React.useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<Quote | null>(null);
  const [saved, setSaved] = React.useState(false);

  const all = quotes.data ?? [];
  const shown = all.filter((q) => q.lang === lang);
  const current = editing && editing !== 'new' ? (all.find((q) => q.id === editing) ?? null) : null;
  const system = scope.scope === 'system';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={t('quotes.fields.lang')} className="flex flex-wrap gap-2">
          {QUOTE_LANGS.map((l) => {
            const count = all.filter((q) => q.lang === l).length;
            const active = l === lang;
            return (
              <button
                key={l}
                type="button"
                aria-pressed={active}
                onClick={() => setLang(l)}
                className={cn(
                  'inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold pointer-coarse:min-h-11',
                  active ? 'bg-primary-container text-white' : 'bg-surface-container text-primary',
                )}
              >
                {t(`quotes.languages.${l}`)}
                <span className="font-label text-xs opacity-80">{count}</span>
              </button>
            );
          })}
        </div>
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
      <p className="m-0 -mt-3 text-sm text-on-surface-variant">{t('quotes.langNote')}</p>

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
                    <p className="m-0 font-serif text-base italic">”{q.text}”</p>
                    <p className="m-0 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                      {q.source ? <span>— {q.source}</span> : null}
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
              defaultLang={lang}
              onSaved={(quote) => {
                setLang(quote.lang);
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
