import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { VersionLine } from './VersionLine.js';

describe('<VersionLine>', () => {
  it('shows the version, `dev` for a local build, without a staging mark', () => {
    render(<VersionLine />);
    expect(screen.getByTestId('app-version')).toHaveTextContent('Version dev');
    expect(screen.queryByText('Staging')).not.toBeInTheDocument();
  });
});
