import { QUOTE_ORIGINAL_MAX, QUOTE_SOURCE_MAX, QUOTE_TEXT_MAX } from '@repo/contracts/quotes';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  QUOTE_LANGS,
  QuoteFace,
  useSaveQuote,
  type Quote,
  type QuoteFallbackBackground,
  type QuoteLang,
  type QuoteScopeQuery,
} from '@/entities/quote';
import { useErrorMessage } from '@/shared/api';
import {
  Button,
  FileUploadField,
  FormField,
  FormMessage,
  Input,
  Label,
  type FileChange,
} from '@/shared/ui';

export interface QuoteEditorProps {
  scope: QuoteScopeQuery;
  /** The quote to change; null adds a new one. */
  quote: Quote | null;
  /** The language a new quote starts in (the tab the user is on). */
  defaultLang: QuoteLang;
  onSaved: (quote: Quote) => void;
  onCancel: () => void;
}

const fieldClass =
  'w-full rounded-sm border border-outline-variant/40 bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-secondary';

/**
 * Adds or changes a quote: its language, text, original text and source,
 * an optional background picture (a private file: only signed-in users see
 * it) and what shows without one. A preview shows the card as members will
 * see it.
 */
export function QuoteEditor({
  scope,
  quote,
  defaultLang,
  onSaved,
  onCancel,
}: QuoteEditorProps): React.ReactElement {
  const { t } = useTranslation();
  const toMessage = useErrorMessage();
  const save = useSaveQuote();
  const [lang, setLang] = React.useState<QuoteLang>(quote?.lang ?? defaultLang);
  const [text, setText] = React.useState(quote?.text ?? '');
  const [originalText, setOriginalText] = React.useState(quote?.originalText ?? '');
  const [source, setSource] = React.useState(quote?.source ?? '');
  const [fallback, setFallback] = React.useState<QuoteFallbackBackground>(
    quote?.fallbackBackground ?? 'standard',
  );
  const [image, setImage] = React.useState<FileChange>({ kind: 'keep' });
  const [error, setError] = React.useState<string | undefined>();

  // The picked picture, shown in the preview until it is saved.
  const picked = React.useMemo(
    () => (image.kind === 'set' ? URL.createObjectURL(image.file) : null),
    [image],
  );
  React.useEffect(
    () => () => {
      if (picked) URL.revokeObjectURL(picked);
    },
    [picked],
  );
  const previewImage =
    image.kind === 'set' ? picked : image.kind === 'remove' ? null : (quote?.imageUrl ?? null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!text.trim()) {
      setError(t('quotes.textRequired'));
      return;
    }
    setError(undefined);
    save.mutate(
      {
        id: quote?.id ?? null,
        scope,
        input: { lang, text, originalText, source, fallbackBackground: fallback },
        file: image.kind === 'set' ? image.file : image.kind === 'remove' ? null : undefined,
      },
      {
        onSuccess: (saved) => {
          setImage({ kind: 'keep' });
          onSaved(saved);
        },
        onError: (err) => setError(toMessage(err)),
      },
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <h2 className="m-0 text-lg font-extrabold text-primary">
        {quote ? t('quotes.editor.edit') : t('quotes.editor.new')}
      </h2>

      <FormField>
        <Label htmlFor="quote-lang">{t('quotes.fields.lang')}</Label>
        <select
          id="quote-lang"
          className={fieldClass}
          value={lang}
          onChange={(e) => setLang(e.target.value as QuoteLang)}
        >
          {QUOTE_LANGS.map((l) => (
            <option key={l} value={l}>
              {t(`quotes.languages.${l}`)}
            </option>
          ))}
        </select>
      </FormField>

      <FormField>
        <Label htmlFor="quote-text">{t('quotes.fields.text')}</Label>
        <textarea
          id="quote-text"
          rows={3}
          maxLength={QUOTE_TEXT_MAX}
          className={fieldClass}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={error === t('quotes.textRequired') || undefined}
        />
      </FormField>

      <FormField>
        <Label htmlFor="quote-original">
          {t('quotes.fields.originalText')}{' '}
          <span className="font-normal text-on-surface-variant">{t('quotes.fields.optional')}</span>
        </Label>
        <Input
          id="quote-original"
          lang="ja"
          maxLength={QUOTE_ORIGINAL_MAX}
          value={originalText}
          onChange={(e) => setOriginalText(e.target.value)}
        />
      </FormField>

      <FormField>
        <Label htmlFor="quote-source">
          {t('quotes.fields.source')}{' '}
          <span className="font-normal text-on-surface-variant">{t('quotes.fields.optional')}</span>
        </Label>
        <Input
          id="quote-source"
          maxLength={QUOTE_SOURCE_MAX}
          value={source}
          onChange={(e) => setSource(e.target.value)}
        />
      </FormField>

      <FileUploadField
        id="quote-image"
        label={t('quotes.fields.background')}
        purpose="quote-background"
        kind="image"
        current={quote?.imageUrl ? { url: quote.imageUrl } : null}
        value={image}
        onChange={setImage}
        hint={t('quotes.imageHint')}
        previewAlt={t('quotes.preview')}
      />

      {previewImage === null ? (
        <fieldset className="m-0 flex flex-col gap-1 rounded-md border-0 bg-surface-container-low p-3">
          <legend className="float-left mb-1 p-0 text-sm text-on-surface-variant">
            {t('quotes.fields.fallback')}
          </legend>
          {(['gradient', 'standard'] as const).map((value) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input
                type="radio"
                name="quote-fallback"
                value={value}
                checked={fallback === value}
                onChange={() => setFallback(value)}
                className="size-4"
              />
              {t(`quotes.fallback.${value}`)}
            </label>
          ))}
        </fieldset>
      ) : null}

      <div className="flex flex-col gap-2">
        <p className="m-0 font-label text-[11px] tracking-[0.12em] text-tertiary uppercase">
          {t('quotes.preview')}
        </p>
        <QuoteFace
          size="preview"
          className="h-56"
          text={text || '…'}
          originalText={originalText || null}
          source={source || null}
          imageUrl={previewImage}
          fallbackBackground={fallback}
        />
      </div>

      <FormMessage message={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {t('quotes.save')}
        </Button>
      </div>
    </form>
  );
}
