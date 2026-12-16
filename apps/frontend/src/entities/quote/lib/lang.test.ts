import { describe, expect, it } from 'vitest';

import { quoteLangOf, quoteSource, quoteText } from './lang.js';

describe('quoteLangOf', () => {
  it('maps the interface language to a quote language', () => {
    expect(quoteLangOf('fi')).toBe('fi');
    expect(quoteLangOf('en-GB')).toBe('en');
    expect(quoteLangOf('de')).toBe('sv');
    expect(quoteLangOf(undefined)).toBe('sv');
  });
});

describe('quoteText and quoteSource', () => {
  const quote = {
    text: { sv: 'Fall sju gånger.', en: 'Fall seven times.', fi: 'Kaadu seitsemän kertaa.' },
    source: { sv: null, en: 'Japanese proverb', fi: 'Japanilainen sananlasku' },
  };

  it('gives the text in the language', () => {
    expect(quoteText(quote, 'fi')).toBe('Kaadu seitsemän kertaa.');
  });

  it('gives the source in the language, else the English one, else any', () => {
    expect(quoteSource(quote, 'fi')).toBe('Japanilainen sananlasku');
    expect(quoteSource(quote, 'sv')).toBe('Japanese proverb');
    expect(quoteSource({ source: { sv: null, en: null, fi: 'Joku' } }, 'sv')).toBe('Joku');
    expect(quoteSource({ source: { sv: null, en: null, fi: null } }, 'en')).toBeNull();
  });
});
