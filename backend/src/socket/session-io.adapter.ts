import type { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Server, ServerOptions } from 'socket.io';

type EngineRequest = Request & { _query?: { sid?: string } };

export class SessionIoAdapter extends IoAdapter {
  constructor(
    app: INestApplication,
    private readonly sessionMiddleware: RequestHandler,
    private readonly frontendOrigin: string,
  ) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, {
      ...options,
      cors: {
        origin: this.frontendOrigin,
        credentials: true,
      },
    } as ServerOptions);
    server.engine.use(
      (req: EngineRequest, res: Response, next: NextFunction) => {
        const isHandshake = req._query?.sid === undefined;
        if (isHandshake) {
          this.sessionMiddleware(req, res, next);
        } else {
          next();
        }
      },
    );

    return server;
  }
}
