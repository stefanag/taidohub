import * as React from 'react';

/** The frame of the public guest pages: a single card, as the sign-in pages. */
export function GuestPage({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <main className="flex min-h-[70vh] items-start justify-center p-4 sm:items-center">
      <div className="w-full max-w-xl space-y-6 rounded-xl border bg-surface p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {children}
      </div>
    </main>
  );
}
