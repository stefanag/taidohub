import { NotebookPen } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui';

export interface ProgressNotesButtonProps {
  /** Names the technique or pattern for screen readers. */
  contentName: string;
  onClick: () => void;
}

/** Opens the user's notes on a technique or pattern (the progress dialog). */
export function ProgressNotesButton({
  contentName,
  onClick,
}: ProgressNotesButtonProps): React.ReactElement {
  const { t } = useTranslation();
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-11 shrink-0"
      aria-label={t('progress.notesFor', { name: contentName })}
      onClick={onClick}
    >
      <NotebookPen className="size-5" aria-hidden />
    </Button>
  );
}
