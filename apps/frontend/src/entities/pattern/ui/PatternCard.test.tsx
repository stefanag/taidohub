import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PatternCard, PatternRow } from './PatternCard.js';

import type { Pattern } from '@repo/contracts/patterns';

const yo = {
  id: '00000000-0000-4000-8000-000000000001',
  nameRomaji: 'yo no hokei',
  nameJa: '陽の法形',
  nameEn: 'Form of yang',
  nameSv: '',
  nameFi: '',
  classificationsByRoot: {
    pattern_type: [{ id: 'c1', code: 'hokei', nameEn: 'Hokei (kata)', nameSv: '', nameFi: '' }],
    hokei_subtype: [{ id: 'c2', code: 'yo', nameEn: 'Yo (yang)', nameSv: '', nameFi: '' }],
  },
} as unknown as Pattern;

describe('<PatternCard> and <PatternRow>', () => {
  it.each([
    [PatternCard, 'pattern-card'],
    [PatternRow, 'pattern-row'],
  ] as const)('shows names, type and subtype', (View, testId) => {
    render(
      <ul>
        <View pattern={yo} actions={<button type="button">Act</button>} />
      </ul>,
    );
    expect(screen.getByTestId(testId)).toBeInTheDocument();
    expect(screen.getByText('yo no hokei')).toBeInTheDocument();
    expect(screen.getByText('陽の法形')).toHaveAttribute('lang', 'ja');
    expect(screen.getByText('Form of yang')).toBeInTheDocument();
    expect(screen.getByText('Hokei (kata)')).toBeInTheDocument();
    expect(screen.getByText('Yo (yang)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Act' })).toBeInTheDocument();
  });
});
