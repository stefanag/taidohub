import {
  checkFileForPurpose,
  FILE_PURPOSES,
  type FilePurpose,
  type FilePurposePolicy,
} from '@repo/contracts/files';
import { FileUp, ImageUp, Trash2 } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from './button.js';
import { FormField, FormMessage } from './form.js';
import { Label } from './label.js';

/** What to do with the field's file when the form is saved. */
export type FileChange = { kind: 'keep' } | { kind: 'set'; file: File } | { kind: 'remove' };

export interface FileUploadFieldProps {
  /** Id of the hidden file input, for the label and for tests. */
  id: string;
  label: string;
  /** What the file is for: decides the allowed types and size (`FILE_PURPOSES`). */
  purpose: FilePurpose;
  /** `image` shows the picture; `file` shows the file's name and a link to it. */
  kind?: 'image' | 'file';
  /** The file saved now, if any: its URL (made absolute by the caller) and name. */
  current: { url: string; name?: string | null } | null;
  value: FileChange;
  onChange: (change: FileChange) => void;
  /** Help under the field; defaults to the allowed types and size. */
  hint?: string;
  /** Alt text for the picture (`kind="image"`). */
  previewAlt?: string;
}

const TYPE_LABELS: Record<string, string> = {
  'image/png': 'PNG',
  'image/jpeg': 'JPEG',
  'image/webp': 'WebP',
  'image/svg+xml': 'SVG',
  'application/pdf': 'PDF',
};

/** The allowed types as words, e.g. "PNG, JPEG, WebP or SVG". */
export function fileTypesText(types: readonly string[], language: string): string {
  const labels = types.map((t) => TYPE_LABELS[t] ?? t.split('/').pop()!.toUpperCase());
  return new Intl.ListFormat(language, { type: 'disjunction' }).format(labels);
}

/** A size in bytes as words, e.g. "1 MB" or "250 kB". */
export function fileSizeText(bytes: number, language: string): string {
  const [unit, value] =
    bytes >= 1024 * 1024
      ? (['megabyte', bytes / (1024 * 1024)] as const)
      : bytes >= 1024
        ? (['kilobyte', bytes / 1024] as const)
        : (['byte', bytes] as const);
  return new Intl.NumberFormat(language, {
    style: 'unit',
    unit,
    maximumFractionDigits: 1,
  }).format(value);
}

/**
 * A form field for one uploaded file: shows the file saved now (a picture,
 * or the file's name), lets the user pick another or remove it, and refuses
 * a file of the wrong type or size for its purpose before anything is sent.
 * Nothing is uploaded here: the form sends `value` when it is saved, with
 * `uploadFile` from `shared/api` to the owner's endpoint.
 */
export function FileUploadField({
  id,
  label,
  purpose,
  kind = 'file',
  current,
  value,
  onChange,
  hint,
  previewAlt,
}: FileUploadFieldProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language ?? 'en';
  const policy: FilePurposePolicy = FILE_PURPOSES[purpose];
  const input = React.useRef<HTMLInputElement>(null);
  const [error, setError] = React.useState<string | undefined>();
  const image = kind === 'image';
  const types = fileTypesText(policy.types, language);
  const size = fileSizeText(policy.maxBytes, language);

  // A picked picture is shown from memory until it is saved; the URL is
  // freed when the pick changes or the form closes.
  const preview = React.useMemo(
    () => (image && value.kind === 'set' ? URL.createObjectURL(value.file) : null),
    [image, value],
  );
  React.useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const shown: { url: string | null; name: string | null } | null =
    value.kind === 'set'
      ? { url: preview, name: value.file.name }
      : value.kind === 'remove' || !current
        ? null
        : { url: current.url, name: current.name ?? null };

  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const verdict = checkFileForPurpose(purpose, file);
    if (verdict === 'wrongType') {
      setError(t('files.wrongType', { types }));
      return;
    }
    if (verdict === 'tooLarge') {
      setError(t('files.tooLarge', { size }));
      return;
    }
    setError(undefined);
    onChange({ kind: 'set', file });
  };

  const hintId = `${id}-hint`;
  return (
    <FormField>
      <Label htmlFor={id}>{label}</Label>
      <div className="flex flex-wrap items-center gap-4">
        {image ? (
          <div className="flex h-24 w-40 items-center justify-center overflow-hidden rounded-md border border-outline-variant bg-surface-container-low">
            {shown?.url ? (
              <img
                src={shown.url}
                alt={previewAlt ?? t('files.preview')}
                className="max-h-full max-w-full object-contain"
                data-testid={`${id}-preview`}
              />
            ) : (
              <span className="px-2 text-center text-xs text-on-surface-variant">
                {t('files.noneImage')}
              </span>
            )}
          </div>
        ) : (
          <div className="min-w-0 text-sm" data-testid={`${id}-current`}>
            {shown ? (
              shown.url ? (
                <a href={shown.url} target="_blank" rel="noreferrer" className="underline">
                  {shown.name ?? t('files.open')}
                </a>
              ) : (
                <span>{shown.name}</span>
              )
            ) : (
              <span className="text-on-surface-variant">{t('files.none')}</span>
            )}
          </div>
        )}
        <div className="flex flex-col gap-2">
          <input
            ref={input}
            id={id}
            type="file"
            accept={policy.types.join(',')}
            className="sr-only"
            onChange={pick}
            aria-describedby={hintId}
          />
          <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
            {image ? <ImageUp aria-hidden /> : <FileUp aria-hidden />}
            {shown
              ? t(image ? 'files.replaceImage' : 'files.replace')
              : t(image ? 'files.chooseImage' : 'files.choose')}
          </Button>
          {shown ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setError(undefined);
                onChange(current ? { kind: 'remove' } : { kind: 'keep' });
              }}
            >
              <Trash2 aria-hidden />
              {t(image ? 'files.removeImage' : 'files.remove')}
            </Button>
          ) : null}
        </div>
      </div>
      <p id={hintId} className="text-xs text-on-surface-variant">
        {hint ?? t('files.hint', { types, size })}
      </p>
      <FormMessage message={error} />
    </FormField>
  );
}
