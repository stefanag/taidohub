import * as React from 'react';

import { cn } from '@/shared/lib/utils';

/**
 * The buttons at the end of a long form. On a phone (below md) they stay at
 * the foot of the screen while the form scrolls past, so Save is always in
 * reach; from md they sit at the end of the form as before. Right-aligned
 * unless `className` says otherwise.
 */
export function FormActions({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>): React.ReactElement {
  return (
    <div
      data-slot="form-actions"
      className={cn(
        'flex flex-wrap items-center justify-end gap-2',
        'max-md:sticky max-md:bottom-0 max-md:z-10 max-md:border-t max-md:border-outline-variant max-md:bg-surface/95 max-md:py-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:backdrop-blur',
        className,
      )}
      {...props}
    />
  );
}
