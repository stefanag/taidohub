import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';

import { UserContextService } from './user-context.service.js';

import type { AuthenticatedUser } from './auth.types.js';
import type { Request } from 'express';

/**
 * Runs the route handler inside the signed-in user's request context, so
 * services can call `AbilityFactory.forCurrentRequest()` (and
 * `UserContextService.getUser()`) anywhere below the controller.
 *
 * Why an interceptor and not the guard: `AsyncLocalStorage.enterWith` in
 * `AuthGuard.canActivate` only reaches the guard's own async continuation.
 * Nest awaits the guard and then calls the handler from its own
 * continuation, where the store is empty again. Every service that read the
 * request-cached ability therefore threw and the route answered 500
 * (organisation create/update/delete, technique and pattern update/delete).
 *
 * `next.handle()` is cold: the handler is only invoked when the returned
 * observable is subscribed. Subscribing inside `run(...)` makes the handler,
 * and every promise it awaits, inherit the bound context.
 *
 * Routes without a user (`@Public()` and the anonymous paths) pass through
 * unchanged.
 */
@Injectable()
export class UserContextInterceptor implements NestInterceptor {
  constructor(private readonly userContext: UserContextService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const user = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>().user;
    if (!user) return next.handle();

    return new Observable((subscriber) =>
      this.userContext.run(user, () => next.handle().subscribe(subscriber)),
    );
  }
}
