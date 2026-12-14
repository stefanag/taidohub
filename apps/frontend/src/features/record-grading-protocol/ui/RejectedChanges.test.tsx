import { checklistForm } from '@/entities/grading-checklist';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

import { RejectedChanges } from './RejectedChanges.js';

import {
  forgetRejected,
  recordRejected,
  useRejectedChanges,
  type ProtocolChange,
} from '@/entities/grading-protocol';
import i18n from '@/i18n';
import { HttpError } from '@/shared/api';

const P = '22222222-2222-4222-8222-222222222222';
const form = checklistForm('tai_in')!;
const mark: ProtocolChange = {
  kind: 'mark',
  eventId: 'e1',
  enrolmentId: 'n1',
  protocolId: P,
  checkpointKey: 'kiso.rei.shui',
  points: 1,
};

function Harness(): React.ReactElement {
  const rejected = useRejectedChanges(P);
  return <RejectedChanges rejected={rejected} form={form} />;
}

function renderIt() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <Harness />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
});

afterEach(() => {
  act(() => forgetRejected());
});

describe('<RejectedChanges>', () => {
  it('shows nothing when nothing was refused', () => {
    renderIt();
    expect(screen.queryByTestId('rejected-changes')).toBeNull();
  });

  it('shows a refused change with why, and discards it on request', async () => {
    act(() =>
      recordRejected(mark, new HttpError(409, { code: 'PROTOCOL_LOCKED', message: 'locked' })),
    );
    renderIt();
    expect(screen.getByText('1 change was refused by the server')).toBeInTheDocument();
    expect(screen.getByTestId('rejected-change')).toHaveTextContent(/^Mark at /);
    expect(screen.queryByRole('link', { name: 'Sign in again' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByTestId('rejected-changes')).toBeNull();
  });

  it('offers to sign in again when the session was refused', () => {
    act(() =>
      recordRejected(
        {
          kind: 'update',
          eventId: 'e1',
          enrolmentId: 'n1',
          protocolId: P,
          input: { goodPoints: 'x' },
        },
        new HttpError(401, { code: 'UNAUTHORIZED', message: 'no' }),
      ),
    );
    renderIt();
    expect(screen.getByTestId('rejected-change')).toHaveTextContent(/^Good points/);
    expect(screen.getByRole('link', { name: 'Sign in again' })).toHaveAttribute('href', '/login');
  });
});
