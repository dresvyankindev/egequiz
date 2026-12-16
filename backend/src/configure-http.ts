import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { AuthConfig } from './auth/auth.config.js';
import { SessionService } from './auth/session.service.js';
import { SessionIoAdapter } from './socket/session-io.adapter.js';

export async function configureHttp(app: NestExpressApplication) {
  const config = app.get(AuthConfig);

  if (config.trustProxyHops) app.set('trust proxy', config.trustProxyHops);

  app.enableCors({ origin: config.frontend.origin, credentials: true });
  app.use(
    '/auth',
    (_request: Request, response: Response, next: NextFunction) => {
      response.set({
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      });
      next();
    },
  );
  const sessionMiddleware = await app.get(SessionService).middleware();
  app.use(sessionMiddleware);
  app.useWebSocketAdapter(
    new SessionIoAdapter(app, sessionMiddleware, config.frontend.origin),
  );
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
  );
}
