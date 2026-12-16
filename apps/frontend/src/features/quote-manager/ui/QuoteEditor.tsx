import { QUOTE_ORIGINAL_MAX, QUOTE_SOURCE_MAX, QUOTE_TEXT_MAX } from '@repo/contracts/quotes';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  QUOTE_LANGS,
  QuoteFace,
  quoteSource,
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
  /** The language the preview shows (the user's own). */
  lang: QuoteLang;
  onSaved: (quote: Quote) => void;
  onCancel: () => void;
}

const fieldClass =
  'w-full rounded-sm border border-outline-variant/40 bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-secondary';

type PerLang = Record<QuoteLang, string>;

const empty: PerLang = { sv: '', en: '', fi: '' };

/**
 * Adds or changes a quote: its text in Swedish, English and Finnish (all
 * required), its source in each (optional), its original text, an optional
 * background picture (a private file: only signed-in users see it, the same
 * for every language) and what shows without one. A preview shows the card
 * as members will see it in the user's language.
 */
export function QuoteEditor({
  scope,
  quote,
  lang,
  onSaved,
  onCancel,
}: QuoteEditorProps): React.ReactElement {
  const { t } = useTranslation();
  const toMessage = useErrorMessage();
  const save = useSaveQuote();
  const [text, setText] = React.useState<PerLang>(quote ? { ...quote.text } : empty);
  const [originalText, setOriginalText] = React.useState(quote?.originalText ?? '');
  const [source, setSource] = React.useState<PerLang>({
    sv: quote?.source.sv ?? '',
    en: quote?.source.en ?? '',
    fi: quote?.source.fi ?? '',
  });
  const [missing, setMissing] = React.useState<QuoteLang[]>([]);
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
    const blank = QUOTE_LANGS.filter((l) => !text[l].trim());
    setMissing(blank);
    if (blank.length > 0) {
      setError(t('quotes.textRequired'));
      return;
    }
    setError(undefined);
    save.mutate(
      {
        id: quote?.id ?? null,
        scope,
        input: { text, originalText, source, fallbackBackground: fallback },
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

      {QUOTE_LANGS.map((l) => (
        <fieldset
          key={l}
          className="m-0 flex flex-col gap-3 rounded-md border-0 bg-surface-container-low p-3"
        >
          <legend className="float-left mb-1 p-0 text-sm font-semibold text-primary">
            {t(`quotes.languages.${l}`)}
          </legend>
          <FormField>
            <Label htmlFor={`quote-text-${l}`}>{t(`quotes.fields.textIn.${l}`)}</Label>
            <textarea
              id={`quote-text-${l}`}
              lang={l}
              rows={3}
              maxLength={QUOTE_TEXT_MAX}
              className={fieldClass}
              value={text[l]}
              onChange={(e) => setText({ ...text, [l]: e.target.value })}
              aria-invalid={missing.includes(l) || undefined}
            />
          </FormField>
          <FormField>
            <Label htmlFor={`quote-source-${l}`}>
              {t(`quotes.fields.sourceIn.${l}`)}{' '}
              <span className="font-normal text-on-surface-variant">
                {t('quotes.fields.optional')}
              </span>
            </Label>
            <Input
              id={`quote-source-${l}`}
              lang={l}
              maxLength={QUOTE_SOURCE_MAX}
              value={source[l]}
              onChange={(e) => setSource({ ...source, [l]: e.target.value })}
            />
          </FormField>
        </fieldset>
      ))}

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
          text={text[lang] || '…'}
          originalText={originalText || null}
          source={quoteSource({ source: { ...source } }, lang)}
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
