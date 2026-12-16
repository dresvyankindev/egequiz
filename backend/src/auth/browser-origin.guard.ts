import { ForbiddenException, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { AuthConfig } from './auth.config.js';

@Injectable()
export class BrowserOriginGuard implements CanActivate {
  constructor(private readonly config: AuthConfig) {}

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const origin = request.get('Origin');
    if (
      origin === this.config.frontend.origin ||
      origin === this.config.api.origin
    )
      return true;

    const contentType = request
      .get('Content-Type')
      ?.split(';', 1)[0]
      .trim()
      .toLowerCase();
    if (
      origin === undefined &&
      contentType === 'application/json' &&
      request.get('Sec-Fetch-Site') !== 'cross-site'
    )
      return true;

    throw new ForbiddenException('Недопустимый источник запроса.');
  }
}
