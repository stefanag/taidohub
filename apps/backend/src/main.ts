import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { BELT_IMAGE_MAX_BYTES, BELT_IMAGE_TYPES } from '@repo/contracts/ranks';
import { toNodeHandler } from 'better-auth/node';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';


import { AppModule } from './app.module.js';
import { type Env } from './config/env.schema.js';
import { BETTER_AUTH, type Auth } from './infrastructure/auth/better-auth.js';
import { McpHttpService } from './modules/mcp/mcp-http.handler.js';
import { setupSwagger } from './openapi/swagger.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  const logger = new Logger('Bootstrap');

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const port = config.get('PORT', { infer: true });
  const webOrigin = config.get('WEB_ORIGIN', { infer: true });
  const origins = webOrigin.split(',').map((s) => s.trim()).filter(Boolean);

  // --- Express-level middleware ------------------------------------------
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(compression());
  app.use(cookieParser());
  // Belt pictures are uploaded as the picture itself (PUT /api/ranks/:id/image),
  // so their types are read as raw bytes, up to the limit the contract sets.
  app.useBodyParser('raw', { type: [...BELT_IMAGE_TYPES], limit: BELT_IMAGE_MAX_BYTES });

  app.enableCors({
    origin: origins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // --- better-auth handler ------------------------------------------------
  // MUST be installed via `app.use` (Express layer) BEFORE we set Nest's
  // global prefix wires up the controller router, so that better-auth wins
  // routing for /api/auth/* and the documentation-only `AuthController`
  // never actually executes.
  const auth = app.get<Auth>(BETTER_AUTH);
  // Prefix mount — Express 5's path-to-regexp 8 no longer accepts the bare
  // `/api/auth/*` glob. Using the prefix alone is equivalent: middleware
  // attached with `app.use(prefix, ...)` matches every path that starts
  // with `prefix`, so all of better-auth's sub-routes still flow through.
  app.use('/api/auth', toNodeHandler(auth));
  // OAuth discovery for MCP clients (RFC 8414 authorization server metadata
  // and RFC 9728 protected resource metadata). They must sit at the origin's
  // root, outside /api/auth, and are answered by better-auth's MCP plugin.
  app.use('/.well-known/oauth-authorization-server', toNodeHandler(auth));
  app.use('/.well-known/oauth-protected-resource', toNodeHandler(auth));
  // MCP server for AI clients. Mounted beside better-auth, outside the Nest
  // router: it authenticates with a bearer access token, not the session
  // cookie the global AuthGuard reads. See McpHttpService.
  app.use('/api/mcp', app.get(McpHttpService).nodeHandler());

  // --- Nest pipeline ------------------------------------------------------
  app.setGlobalPrefix('api');
  // NOTE: the `AuthController` declares routes under `/api/auth/*` so they
  // appear in Swagger, but at runtime the `app.use('/api/auth/*', …)` above
  // intercepts those requests via the Express middleware chain *before* Nest's
  // router runs — meaning the controller methods are never invoked.

  // ZodValidationPipe / AllExceptionsFilter / LoggingInterceptor are wired
  // as APP_PIPE / APP_FILTER / APP_INTERCEPTOR providers in `AppModule`.

  // --- Swagger ------------------------------------------------------------
  setupSwagger(app, config);

  await app.listen(port);
  logger.log(`Backend listening on http://localhost:${port}/api`);
}

bootstrap().catch((err: unknown) => {
  console.error('[bootstrap] fatal error:', err);
  process.exit(1);
});
