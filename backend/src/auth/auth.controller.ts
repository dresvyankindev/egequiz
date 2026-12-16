import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthConfig } from './auth.config.js';
import { AuthService } from './auth.service.js';
import { BrowserOriginGuard } from './browser-origin.guard.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { OAuthService } from './oauth.service.js';
import type { AuthenticatedRequest } from './session.guard.js';
import { SessionGuard } from './session.guard.js';
import { SessionService } from './session.service.js';
import { UpdatePasswordDto } from './dto/updatepass.dto.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly oauth: OAuthService,
    private readonly config: AuthConfig,
  ) {}

  @Post('register')
  @UseGuards(BrowserOriginGuard)
  async register(@Body() dto: RegisterDto, @Req() request: Request) {
    await this.sessions.limit('register', request.ip ?? 'unknown', 10);
    const user = await this.auth.register(dto);
    await this.sessions.signIn(request, user.id)
    return user;
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(BrowserOriginGuard)
  async login(@Body() dto: LoginDto, @Req() request: Request) {
    await this.sessions.limit('login', request.ip ?? 'unknown', 10);
    const user = await this.auth.login(dto);
    await this.sessions.signIn(request, user.id);
    return user;
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@Req() request: AuthenticatedRequest) {
    return request.authUser;
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(BrowserOriginGuard)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.sessions.signOut(request, response);
  }

  @Patch('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(SessionGuard, BrowserOriginGuard)
  async update(
    @Body() dto: UpdatePasswordDto,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.sessions.limit(
      'change-password',
      String(request.authUser.id),
      5,
    );
    await this.auth.changePassword(
      request.authUser.id,
      dto.currentPassword,
      dto.newPassword,
    );
    await this.sessions.revokeOtherSessions(
      request.authUser.id,
      request.sessionID,
    );
  }

  @Get(':provider/callback')
  async callback(
    @Param('provider') provider: string,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    const identity = await this.oauth.identify(request, provider);
    const user = await this.auth.loginWithOAuth(identity);
    await this.sessions.signIn(request, user.id);
    response.redirect(HttpStatus.SEE_OTHER, this.config.successUrl.href);
  }

  @Get(':provider')
  async authorize(
    @Param('provider') provider: string,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    response.redirect(await this.oauth.authorize(request, provider));
  }
}
