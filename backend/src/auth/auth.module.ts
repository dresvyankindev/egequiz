import { Global, Module } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { PasswordService } from './password.service.js';
import { AuthController } from './auth.controller.js';
import { AuthConfig } from './auth.config.js';
import { BrowserOriginGuard } from './browser-origin.guard.js';
import { OAuthService } from './oauth.service.js';
import { RolesGuard } from './roles.guard.js';
import { SessionGuard } from './session.guard.js';
import { SessionService } from './session.service.js';

@Global()
@Module({
  providers: [
    AuthConfig,
    AuthService,
    BrowserOriginGuard,
    OAuthService,
    PasswordService,
    RolesGuard,
    SessionGuard,
    SessionService,
  ],
  exports: [
    AuthConfig,
    AuthService,
    BrowserOriginGuard,
    PasswordService,
    RolesGuard,
    SessionGuard,
    SessionService,
  ],
  controllers: [AuthController],
})
export class AuthModule {}
