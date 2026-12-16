import { describe, expect, it, vi } from 'vitest';

import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';

import { QuotesController } from './quotes.controller.js';
import { type QuotesService } from './quotes.service.js';

import type { Request } from 'express';

describe('QuotesController', () => {
  const user = { id: 'u-1' } as AuthenticatedUser;
  const service = {
    random: vi.fn().mockResolvedValue(null),
    setBackground: vi.fn().mockResolvedValue({ id: 'q-1' }),
    exportFile: vi.fn().mockResolvedValue({ format: 'taidohub-quotes', quotes: [] }),
    importQuotes: vi.fn().mockResolvedValue({ imported: 1, skipped: 0 }),
    settings: vi.fn().mockResolvedValue({ organisationId: 'c', includeSystemQuotes: true }),
    saveSettings: vi.fn().mockResolvedValue({ organisationId: 'c', includeSystemQuotes: false }),
  };
  const controller = new QuotesController(service as unknown as QuotesService);

  it('wraps the random quote, so "none" is an object and not an empty body', async () => {
    await expect(controller.random(user)).resolves.toEqual({ quote: null });
    expect(service.random).toHaveBeenCalledWith(user);
  });

  it('passes the raw upload with its type and name to the service', async () => {
    const req = {
      headers: { 'content-type': 'image/png', 'x-file-name': encodeURIComponent('dojo kväll.png') },
      body: Buffer.from('x'),
    } as unknown as Request;
    await controller.setBackground('q-1', req, user);
    expect(service.setBackground).toHaveBeenCalledWith(user, 'q-1', {
      contentType: 'image/png',
      body: req.body,
      originalName: 'dojo kväll.png',
    });
  });

  it('passes the club and the choice to the settings service', async () => {
    await controller.settings({ organisationId: 'c' }, user);
    expect(service.settings).toHaveBeenCalledWith(user, 'c');
    await controller.saveSettings({ organisationId: 'c' }, { includeSystemQuotes: false }, user);
    expect(service.saveSettings).toHaveBeenCalledWith(user, 'c', false);
  });

  it('passes the scope and the batch to export and import', async () => {
    await controller.exportFile({ scope: 'system' }, user);
    expect(service.exportFile).toHaveBeenCalledWith(user, { scope: 'system' });
    const quotes = [
      { text: { sv: 'a', en: 'b', fi: 'c' }, fallbackBackground: 'gradient' as const },
    ];
    await expect(
      controller.importQuotes({ organisationId: 'c' }, { quotes }, user),
    ).resolves.toEqual({ imported: 1, skipped: 0 });
    expect(service.importQuotes).toHaveBeenCalledWith(user, { organisationId: 'c' }, quotes);
  });
});
