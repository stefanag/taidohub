import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { QuoteBackground } from './QuoteBackground.js';

const kind = () =>
  screen.getByTestId('quote-background').firstElementChild?.getAttribute('data-kind');

describe('<QuoteBackground>', () => {
  it('shows the picture when there is one', () => {
    render(<QuoteBackground imageUrl="http://api/files/f" fallback="gradient" />);
    expect(kind()).toBe('image');
  });

  it('shows the chosen fallback without a picture', () => {
    const { rerender } = render(<QuoteBackground imageUrl={null} fallback="gradient" />);
    expect(kind()).toBe('gradient');
    rerender(<QuoteBackground imageUrl={null} fallback="standard" />);
    expect(kind()).toBe('standard');
  });

  it('falls back when the picture cannot be loaded', () => {
    render(<QuoteBackground imageUrl="http://api/files/gone" fallback="standard" />);
    fireEvent.error(screen.getByTestId('quote-background').querySelector('img')!);
    expect(kind()).toBe('standard');
  });
});
