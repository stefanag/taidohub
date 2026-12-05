import { defer, firstValueFrom, type Observable } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { UserContextInterceptor } from './user-context.interceptor.js';
import { UserContextService } from './user-context.service.js';

import type { AuthenticatedUser } from './auth.types.js';
import type { CallHandler, ExecutionContext } from '@nestjs/common';

const user: AuthenticatedUser = {
  id: 'u-1',
  email: 'u-1@example.com',
  emailVerified: true,
  name: null,
  image: null,
  role: 'user',
  locale: 'en',
  deactivatedAt: null,
  memberships: [],
};

function httpContext(reqUser: AuthenticatedUser | undefined): ExecutionContext {
  return {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => ({ user: reqUser }) }),
  } as unknown as ExecutionContext;
}

/** A handler like Nest's: invoked on subscribe, awaiting before it reads the context. */
function handler(read: () => string): CallHandler {
  return {
    handle: (): Observable<string> =>
      defer(async () => {
        await new Promise((resolve) => setTimeout(resolve, 1));
        return read();
      }),
  };
}

describe('UserContextInterceptor', () => {
  it('runs the handler, across awaits, with the signed-in user bound', async () => {
    const ctx = new UserContextService();
    const interceptor = new UserContextInterceptor(ctx);

    const result = await firstValueFrom(
      interceptor.intercept(
        httpContext(user),
        handler(() => ctx.getUser().id),
      ),
    );

    expect(result).toBe('u-1');
  });

  it('leaves routes without a user unbound', async () => {
    const ctx = new UserContextService();
    const interceptor = new UserContextInterceptor(ctx);

    await expect(
      firstValueFrom(
        interceptor.intercept(
          httpContext(undefined),
          handler(() => ctx.getUser().id),
        ),
      ),
    ).rejects.toThrow(/No request context bound/);
  });

  it('keeps concurrent requests apart', async () => {
    const ctx = new UserContextService();
    const interceptor = new UserContextInterceptor(ctx);
    const other = { ...user, id: 'u-2' };

    const [a, b] = await Promise.all([
      firstValueFrom(
        interceptor.intercept(
          httpContext(user),
          handler(() => ctx.getUser().id),
        ),
      ),
      firstValueFrom(
        interceptor.intercept(
          httpContext(other),
          handler(() => ctx.getUser().id),
        ),
      ),
    ]);

    expect([a, b]).toEqual(['u-1', 'u-2']);
  });
});
