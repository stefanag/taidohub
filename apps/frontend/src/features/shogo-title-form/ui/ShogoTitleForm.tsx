import { zodResolver } from '@hookform/resolvers/zod';
import { type BeltVisuals } from '@repo/contracts/ranks';
import {
  CreateShogoTitleSchema,
  type ShogoTitle,
} from '@repo/contracts/shogo-titles';
import { useQuery } from '@tanstack/react-query';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { z } from 'zod';

import { listBeltRanksQueryOptions } from '@/entities/belt-rank';
import {
  useCreateShogoTitle,
  useSetShogoTitleImage,
  useUpdateShogoTitle,
} from '@/entities/shogo-title';
import { HttpError, errorMessage } from '@/shared/api';
import { rankLabel } from '@/shared/lib/rank-label';
import {
  Button,
  FileUploadField,
  FormField,
  FormMessage,
  Input,
  Label,
  type FileChange,
} from '@/shared/ui';
import { BeltGraphic } from '@/shared/ui/belt-graphic';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select.js';
import { VisualsEditor } from '@/shared/ui/visuals-editor';

/** Use the schema's input type so RHF sees optional/defaulted fields correctly. */
type ShogoTitleFormValues = z.input<typeof CreateShogoTitleSchema>;

export interface ShogoTitleFormProps {
  shogo?: ShogoTitle;
  onSaved?: () => void;
  onCancel?: () => void;
}

export function ShogoTitleForm({
  shogo,
  onSaved,
  onCancel,
}: ShogoTitleFormProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const ranksQuery = useQuery(listBeltRanksQueryOptions());

  const form = useForm<ShogoTitleFormValues>({
    resolver: zodResolver(CreateShogoTitleSchema),
    defaultValues: {
      code: shogo?.code ?? '',
      nameEn: shogo?.nameEn ?? '',
      nameSv: shogo?.nameSv ?? '',
      nameFi: shogo?.nameFi ?? '',
      nameJa: shogo?.nameJa ?? '',
      minRankId: shogo?.minRankId ?? '',
      sortOrder: shogo?.sortOrder ?? 0,
      visuals: shogo?.visuals ?? { gradient: 'black' },
    },
  });

  // react-hook-form's `form.watch(...)` returns non-stable references that
  // React Compiler can't memoize; the rule warns, behaviour is fine.
  // eslint-disable-next-line react-hooks/incompatible-library
  const visuals = (form.watch('visuals') as BeltVisuals | undefined) ?? { gradient: 'black' };

  const create = useCreateShogoTitle();
  const update = useUpdateShogoTitle();
  const setImage = useSetShogoTitleImage();
  const [image, setImageChange] = React.useState<FileChange>({ kind: 'keep' });
  const [submitError, setSubmitError] = React.useState<string | undefined>();

  const onSubmit = form.handleSubmit(async (values) => {
    setSubmitError(undefined);
    const parsed = CreateShogoTitleSchema.parse(values);
    try {
      const saved = shogo
        ? await update.mutateAsync({ code: shogo.code, input: parsed })
        : await create.mutateAsync(parsed);
      // The picture goes up once the title exists.
      if (image.kind !== 'keep') {
        await setImage.mutateAsync({
          code: saved.code,
          file: image.kind === 'set' ? image.file : null,
        });
      }
      onSaved?.();
    } catch (err) {
      setSubmitError(
        errorMessage(t, err),
      );
    }
  });

  const pending = create.isPending || update.isPending || setImage.isPending;
  const ranks = ranksQuery.data ?? [];
  const editing = Boolean(shogo);

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="rounded border border-outline-variant p-3">
        <div className="mb-2 text-xs uppercase text-on-surface-variant">
          {t('admin.beltCatalog.preview')}
        </div>
        <BeltGraphic {...visuals} className="w-full max-w-xs" />
      </div>

      <VisualsEditor
        value={visuals}
        onChange={(next) => form.setValue('visuals', next, { shouldDirty: true })}
      />

      <FormField>
        <Label htmlFor="sh-code">{t('admin.beltCatalog.fields.code')}</Label>
        <Input id="sh-code" disabled={editing} {...form.register('code')} />
        <FormMessage message={form.formState.errors.code?.message} />
      </FormField>

      <FormField>
        <Label htmlFor="sh-en">{t('admin.beltCatalog.fields.nameEn')}</Label>
        <Input id="sh-en" {...form.register('nameEn')} />
      </FormField>
      <FormField>
        <Label htmlFor="sh-sv">{t('admin.beltCatalog.fields.nameSv')}</Label>
        <Input id="sh-sv" {...form.register('nameSv')} />
      </FormField>
      <FormField>
        <Label htmlFor="sh-fi">{t('admin.beltCatalog.fields.nameFi')}</Label>
        <Input id="sh-fi" {...form.register('nameFi')} />
      </FormField>
      <FormField>
        <Label htmlFor="sh-ja">{t('admin.beltCatalog.fields.nameJa')}</Label>
        <Input id="sh-ja" {...form.register('nameJa')} />
      </FormField>

      <FileUploadField
        id="sh-image"
        label={t('admin.beltCatalog.fields.image')}
        purpose="belt-image"
        kind="image"
        current={shogo?.imageUrl ? { url: shogo.imageUrl } : null}
        value={image}
        onChange={setImageChange}
        hint={t('admin.beltCatalog.image.hintShogo')}
        previewAlt={t('admin.beltCatalog.image.preview')}
      />

      <FormField>
        <Label htmlFor="sh-rank">{t('admin.beltCatalog.fields.minRank')}</Label>
        <Select
          value={form.watch('minRankId') || ''}
          onValueChange={(v) => form.setValue('minRankId', v)}
        >
          <SelectTrigger id="sh-rank">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {/* Shogo titles are federation-wide, so their minimum rank comes
                from the global ladder; a stored choice outside it still shows. */}
            {ranks
              .filter(
                (r) => r.organisationId === null || r.id === form.getValues('minRankId'),
              )
              .map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {rankLabel(r, i18n.language)}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
        <FormMessage message={form.formState.errors.minRankId?.message} />
      </FormField>

      <FormField>
        <Label htmlFor="sh-sort">{t('admin.beltCatalog.fields.sortOrder')}</Label>
        <Input
          id="sh-sort"
          type="number"
          {...form.register('sortOrder', { valueAsNumber: true })}
        />
      </FormField>

      <FormMessage message={submitError} />

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {t('common.save')}
        </Button>
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
            {t('common.cancel')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
