import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TechniqueCard, TechniqueRow } from './TechniqueCard.js';

import type { Technique } from '@repo/contracts/techniques';

const kick = {
  id: '00000000-0000-4000-8000-000000000001',
  isKihon: true,
  nameRomaji: 'sen geri',
  nameJa: '旋蹴',
  nameEn: 'Spinning kick',
  nameSv: '',
  nameFi: '',
  classificationsByRoot: {
    technique_type: [
      { id: 'c1', code: 'taido', nameEn: 'Taido technique', nameSv: '', nameFi: '' },
    ],
    sotai_category: [{ id: 'c2', code: 'sentai', nameEn: 'Sentai', nameSv: '', nameFi: '' }],
    attack_type: [],
  },
} as unknown as Technique;

describe('<TechniqueCard> and <TechniqueRow>', () => {
  it.each([TechniqueCard, TechniqueRow])('shows names, Kihon and classifications', (View) => {
    render(
      <ul>
        <View technique={kick} actions={<button type="button">Act</button>} />
      </ul>,
    );
    expect(screen.getByText('sen geri')).toBeInTheDocument();
    expect(screen.getByText('旋蹴')).toHaveAttribute('lang', 'ja');
    expect(screen.getByText('Spinning kick')).toBeInTheDocument();
    expect(screen.getByText('Kihon')).toBeInTheDocument();
    expect(screen.getByText('Taido technique')).toBeInTheDocument();
    expect(screen.getByText('Sentai')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Act' })).toBeInTheDocument();
  });

  it('leaves out the local name when it is the romaji', () => {
    render(
      <ul>
        <TechniqueCard technique={{ ...kick, nameEn: '', isKihon: false }} />
      </ul>,
    );
    expect(screen.getAllByText('sen geri')).toHaveLength(1);
    expect(screen.queryByText('Kihon')).not.toBeInTheDocument();
  });
});
