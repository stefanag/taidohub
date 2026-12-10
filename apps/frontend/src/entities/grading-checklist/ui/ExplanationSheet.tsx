import {
  findCheckpoint,
  type ChecklistFormVersion,
  type ChecklistSectionKey,
} from '@repo/contracts/grading-checklists';
import { Check, X } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  explanationImageUrl,
  pickText,
  textLanguage,
  useSectionExplanations,
  type ExplanationImage,
} from '../lib/explanations.js';

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui';

export interface ExplanationSheetProps {
  form: ChecklistFormVersion;
  /** The check point to explain; null closes the sheet. */
  checkpointKey: string | null;
  onClose: () => void;
}

/**
 * The Hon'in explanation of one check point, with its photos and figures,
 * in the reader's language (English until a translation exists).
 */
export function ExplanationSheet({
  form,
  checkpointKey,
  onClose,
}: ExplanationSheetProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const lang = textLanguage(i18n.language);
  const located = checkpointKey ? findCheckpoint(form, checkpointKey) : undefined;
  const sectionKey = located?.section.key as ChecklistSectionKey | undefined;
  const { data, isPending, isError } = useSectionExplanations(sectionKey);

  const explanation = located && data ? data.checkpoints[located.checkpoint.key] : undefined;
  const text = explanation ? pickText(explanation.text, i18n.language) : undefined;
  const unreviewed =
    text !== undefined && !text.fallback && lang !== 'en' && data?.reviewed[lang] === false;
  const label = located ? located.checkpoint.label[lang] || located.checkpoint.label.en : '';

  return (
    <Sheet open={located !== undefined} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg" data-testid="explanation-sheet">
        {located ? (
          <>
            <SheetHeader className="text-left">
              <p className="text-xs text-on-surface-variant">
                {located.section.numeral} {located.section.romaji} · {located.item.romaji}
              </p>
              <SheetTitle>
                {located.checkpoint.romaji}
                {label !== located.checkpoint.romaji ? (
                  <span className="font-normal text-on-surface-variant"> · {label}</span>
                ) : null}
              </SheetTitle>
              <SheetDescription className="sr-only">
                {t('gradings.checklists.explanation')}
              </SheetDescription>
            </SheetHeader>
            <div className="mt-4 space-y-4">
              {isPending ? <p className="text-on-surface-variant">{t('common.loading')}</p> : null}
              {isError ? (
                <p role="alert" className="text-error">
                  {t('common.unknownError')}
                </p>
              ) : null}
              {text?.fallback ? (
                <p className="rounded-md bg-surface-container px-3 py-2 text-xs text-on-surface-variant">
                  {t('gradings.checklists.englishOnly')}
                </p>
              ) : null}
              {unreviewed ? (
                <p className="rounded-md bg-surface-container px-3 py-2 text-xs text-on-surface-variant">
                  {t('gradings.checklists.unreviewed')}
                </p>
              ) : null}
              {text ? (
                <div className="space-y-3 text-sm leading-relaxed" data-testid="explanation-text">
                  {text.value.split('\n\n').map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              ) : null}
              {explanation && explanation.images.length > 0 ? (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {explanation.images.map((image) => (
                    <li key={image.id}>
                      <ExplanationFigure image={image} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function ExplanationFigure({ image }: { image: ExplanationImage }): React.ReactElement {
  const { t, i18n } = useTranslation();
  const name = t(
    image.kind === 'photo' ? 'gradings.checklists.photo' : 'gradings.checklists.figure',
    {
      number: image.number,
    },
  );
  const caption = image.caption ? pickText(image.caption, i18n.language).value : '';
  const verdict =
    image.verdict === 'good'
      ? t('gradings.checklists.good')
      : image.verdict === 'fault'
        ? t('gradings.checklists.fault')
        : '';
  const alt = [name, verdict, caption].filter(Boolean).join(' – ');
  return (
    <figure className="space-y-1" data-verdict={image.verdict ?? undefined}>
      <img
        src={explanationImageUrl(image)}
        width={image.width}
        height={image.height}
        alt={alt}
        loading="lazy"
        className="h-auto max-h-72 w-full rounded-md border border-outline-variant bg-white object-contain"
      />
      <figcaption className="text-xs leading-tight">
        <span className="text-on-surface-variant">{name}</span>
        {image.verdict ? (
          <span
            className={
              image.verdict === 'good'
                ? 'ml-1 inline-flex items-center gap-0.5 font-medium text-primary'
                : 'ml-1 inline-flex items-center gap-0.5 font-medium text-error'
            }
          >
            {image.verdict === 'good' ? (
              <Check className="h-3 w-3" aria-hidden />
            ) : (
              <X className="h-3 w-3" aria-hidden />
            )}
            {verdict}
          </span>
        ) : null}
        {caption ? <span className="block">{caption}</span> : null}
      </figcaption>
    </figure>
  );
}
