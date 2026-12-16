import { describe, expect, it } from 'vitest';

import { quoteLangOf } from './lang.js';

describe('quoteLangOf', () => {
  it('maps the interface language to a quote language', () => {
    expect(quoteLangOf('fi')).toBe('fi');
    expect(quoteLangOf('en-GB')).toBe('en');
    expect(quoteLangOf('de')).toBe('sv');
    expect(quoteLangOf(undefined)).toBe('sv');
  });
});
