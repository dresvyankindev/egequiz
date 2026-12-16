import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';
import type { AuthUser } from './auth.service.js';

export interface AuthenticatedRequest extends Request {
  authUser: AuthUser;
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const id = request.session?.userId;
    if (id === undefined)
      throw new UnauthorizedException('Требуется вход в аккаунт.');
    request.authUser = await this.auth.currentUser(id);
    return true;
  }
}
