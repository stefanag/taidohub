import { ImageUp, Trash2 } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { BELT_IMAGE_MAX_BYTES, BELT_IMAGE_TYPES } from '@/entities/belt-rank';
import { Button, FormField, FormMessage, Label } from '@/shared/ui';

/** What to do with the rank's picture when the form is saved. */
export type BeltImageChange = { kind: 'keep' } | { kind: 'set'; file: File } | { kind: 'remove' };

export interface BeltImageFieldProps {
  /** The rank's picture now, if it has one. */
  currentUrl: string | null;
  value: BeltImageChange;
  onChange: (change: BeltImageChange) => void;
}

/**
 * The belt picture in the rank form: shows the picture, lets the admin pick
 * a new one (PNG, JPEG, WebP or SVG, at most 1 MB) or remove it. Nothing is
 * sent until the form is saved.
 */
export function BeltImageField({
  currentUrl,
  value,
  onChange,
}: BeltImageFieldProps): React.ReactElement {
  const { t } = useTranslation();
  const input = React.useRef<HTMLInputElement>(null);
  const [error, setError] = React.useState<string | undefined>();
  // A picked file is shown from memory until it is saved; the URL is freed
  // when the pick changes or the form closes.
  const preview = React.useMemo(
    () => (value.kind === 'set' ? URL.createObjectURL(value.file) : null),
    [value],
  );
  React.useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const shown = value.kind === 'set' ? preview : value.kind === 'remove' ? null : currentUrl;

  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!(BELT_IMAGE_TYPES as readonly string[]).includes(file.type)) {
      setError(t('admin.beltCatalog.image.wrongType'));
      return;
    }
    if (file.size > BELT_IMAGE_MAX_BYTES) {
      setError(t('admin.beltCatalog.image.tooLarge'));
      return;
    }
    setError(undefined);
    onChange({ kind: 'set', file });
  };

  return (
    <FormField>
      <Label htmlFor="br-image">{t('admin.beltCatalog.fields.image')}</Label>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-24 w-40 items-center justify-center overflow-hidden rounded-md border border-outline-variant bg-surface-container-low">
          {shown ? (
            <img
              src={shown}
              alt={t('admin.beltCatalog.image.preview')}
              className="max-h-full max-w-full object-contain"
              data-testid="belt-image-preview"
            />
          ) : (
            <span className="px-2 text-center text-xs text-on-surface-variant">
              {t('admin.beltCatalog.image.none')}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <input
            ref={input}
            id="br-image"
            type="file"
            accept={BELT_IMAGE_TYPES.join(',')}
            className="sr-only"
            onChange={pick}
            aria-describedby="br-image-hint"
          />
          <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
            <ImageUp aria-hidden />
            {shown ? t('admin.beltCatalog.image.replace') : t('admin.beltCatalog.image.choose')}
          </Button>
          {shown ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setError(undefined);
                onChange(currentUrl ? { kind: 'remove' } : { kind: 'keep' });
              }}
            >
              <Trash2 aria-hidden />
              {t('admin.beltCatalog.image.remove')}
            </Button>
          ) : null}
        </div>
      </div>
      <p id="br-image-hint" className="text-xs text-on-surface-variant">
        {t('admin.beltCatalog.image.hint')}
      </p>
      <FormMessage message={error} />
    </FormField>
  );
}
