import { Readable } from 'node:stream';

import { StreamableFile } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { type AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';

import { FilesController } from './files.controller.js';
import { type FilesService } from './files.service.js';

import type { Response } from 'express';

describe('FilesController', () => {
  it('opens the file with the user ability and sends it with the stored-file headers', async () => {
    const ability = { can: vi.fn() };
    const files = {
      open: vi.fn().mockResolvedValue({
        file: { contentType: 'image/png', visibility: 'private', originalName: 'å.png' },
        size: 3,
        stream: Readable.from(['abc']),
      }),
    };
    const abilityFactory = { createForUser: vi.fn().mockReturnValue(ability) };
    const res = { set: vi.fn() };
    const controller = new FilesController(
      files as unknown as FilesService,
      abilityFactory as unknown as AbilityFactory,
    );
    const user = { id: 'u1' } as AuthenticatedUser;

    const out = await controller.read('f1', user, res as unknown as Response);

    expect(abilityFactory.createForUser).toHaveBeenCalledWith(user);
    expect(files.open).toHaveBeenCalledWith('f1', ability);
    expect(out).toBeInstanceOf(StreamableFile);
    expect(out.getHeaders()).toMatchObject({
      type: 'image/png',
      length: 3,
      disposition: "inline; filename*=UTF-8''%C3%A5.png",
    });
    expect(res.set).toHaveBeenCalledWith(
      expect.objectContaining({
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      }),
    );
  });
});
