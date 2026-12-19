import { HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import { HealthController } from './health.controller.js';
import type { HealthService } from './health.service.js';

function controllerReturning(status: 'ok' | 'error') {
  const health = {
    check: vi.fn().mockResolvedValue({
      status,
      database: status === 'ok' ? 'ok' : 'unavailable',
      uptime: 1,
      version: 'dev',
      commit: null,
      commitDate: null,
      environment: 'dev',
      deployedAt: null,
    }),
  } as unknown as HealthService;
  return new HealthController(health);
}

describe('HealthController', () => {
  it('answers 200 when the database answers', async () => {
    const res = { status: vi.fn() } as unknown as Response;
    const body = await controllerReturning('ok').check(res);
    expect(body.status).toBe('ok');
    expect(res.status).not.toHaveBeenCalled();
  });

  it('answers 503 with the same body when it does not', async () => {
    const res = { status: vi.fn() } as unknown as Response;
    const body = await controllerReturning('error').check(res);
    expect(body).toMatchObject({ status: 'error', database: 'unavailable' });
    expect(res.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
  });
});
