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
  };
  const controller = new QuotesController(service as unknown as QuotesService);

  it('wraps the random quote, so "none" is an object and not an empty body', async () => {
    await expect(controller.random({ lang: 'fi' }, user)).resolves.toEqual({ quote: null });
    expect(service.random).toHaveBeenCalledWith(user, 'fi');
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
});
