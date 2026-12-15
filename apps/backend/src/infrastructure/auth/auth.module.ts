import { Global, Module, type Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';

import { type Env } from '../../config/env.schema.js';
import { DRIZZLE, type DrizzleDb } from '../database/client.js';
import { EMAIL_SERVICE, type EmailService } from '../email/email.types.js';

import { AuthUserCache } from './auth-user.cache.js';
import { AuthHooksRegistry } from './auth-hooks.registry.js';
import { AuthGuard } from './auth.guard.js';
import { BETTER_AUTH, buildBetterAuth } from './better-auth.js';
import { UserContextInterceptor } from './user-context.interceptor.js';
import { UserContextService } from './user-context.service.js';
import { VerificationTokenService } from './verification-token.service.js';

const betterAuthProvider: Provider = {
  provide: BETTER_AUTH,
  inject: [ConfigService, EMAIL_SERVICE, DRIZZLE, AuthHooksRegistry],
  useFactory: (
    config: ConfigService<Env, true>,
    emailService: EmailService,
    db: DrizzleDb,
    hooks: AuthHooksRegistry,
  ) => {
    const backendUrl = config.get('BACKEND_URL', { infer: true });
    const googleClientId = config.get('GOOGLE_CLIENT_ID', { infer: true });
    const googleClientSecret = config.get('GOOGLE_CLIENT_SECRET', { infer: true });
    const enableSwagger = config.get('ENABLE_SWAGGER', { infer: true });
    const env: Env = {
      NODE_ENV: config.get('NODE_ENV', { infer: true }),
      PORT: config.get('PORT', { infer: true }),
      WEB_ORIGIN: config.get('WEB_ORIGIN', { infer: true }),
      WEB_APP_URL: config.get('WEB_APP_URL', { infer: true }),
      DATABASE_URL: config.get('DATABASE_URL', { infer: true }),
      DIRECT_URL: config.get('DIRECT_URL', { infer: true }),
      BETTER_AUTH_SECRET: config.get('BETTER_AUTH_SECRET', { infer: true }),
      BETTER_AUTH_URL: config.get('BETTER_AUTH_URL', { infer: true }),
      SMTP_PORT: config.get('SMTP_PORT', { infer: true }),
      EMAIL_FROM: config.get('EMAIL_FROM', { infer: true }),
      UPLOAD_DIR: config.get('UPLOAD_DIR', { infer: true }),
      SYSADMIN_EMAIL: config.get('SYSADMIN_EMAIL', { infer: true }),
      SYSADMIN_PASSWORD: config.get('SYSADMIN_PASSWORD', { infer: true }),
      INVITE_TOKEN_TTL_HOURS: config.get('INVITE_TOKEN_TTL_HOURS', { infer: true }),
      RESET_TOKEN_TTL_HOURS: config.get('RESET_TOKEN_TTL_HOURS', { infer: true }),
      ...(backendUrl !== undefined ? { BACKEND_URL: backendUrl } : {}),
      ...(enableSwagger !== undefined ? { ENABLE_SWAGGER: enableSwagger } : {}),
      ...(googleClientId !== undefined ? { GOOGLE_CLIENT_ID: googleClientId } : {}),
      ...(googleClientSecret !== undefined ? { GOOGLE_CLIENT_SECRET: googleClientSecret } : {}),
    };
    return buildBetterAuth(db, env, emailService, hooks);
  },
};

/**
 * Global auth module.
 *
 * The actual `/api/auth/*` HTTP routes are mounted as an Express
 * sub-application in `main.ts` (via `toNodeHandler(auth)`) **before** Nest's
 * router is installed. This module is responsible for:
 *   1. Exposing the `Auth` instance to the rest of the app via the
 *      `BETTER_AUTH` DI token.
 *   2. Registering `AuthGuard` as a global guard so every non-`@Public()`
 *      route requires a valid session cookie.
 *   3. Registering `UserContextInterceptor` globally so each handler runs
 *      inside the signed-in user's request context.
 */
@Global()
@Module({
  providers: [
    AuthHooksRegistry,
    betterAuthProvider,
    AuthGuard,
    AuthUserCache,
    UserContextService,
    VerificationTokenService,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: UserContextInterceptor },
  ],
  exports: [
    AuthHooksRegistry,
    betterAuthProvider,
    AuthGuard,
    AuthUserCache,
    UserContextService,
    VerificationTokenService,
  ],
})
export class InfraAuthModule {}
