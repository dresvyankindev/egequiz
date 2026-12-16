import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Put,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { AuthenticatedRequest } from '../auth/session.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import { UsersService } from './users.service.js';
import { BrowserOriginGuard } from '../auth/browser-origin.guard.js';
import { UpdateDto } from '../auth/dto/update.dto.js';
import { SessionService } from '../auth/session.service.js';
import {
  AVATAR_FIELD,
  AVATAR_MAX_BYTES,
  assertAvatarImage,
  type UploadedImage,
} from './avatar.js';

@Controller('users')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionService,
  ) {}

  @Get('me')
  @UseGuards(SessionGuard)
  me(@Req() request: AuthenticatedRequest) {
    return this.users.getProfile(request.authUser.id);
  }

  @Patch('me')
  @UseGuards(SessionGuard, BrowserOriginGuard)
  update(@Body() dto: UpdateDto, @Req() request: AuthenticatedRequest) {
    return this.users.changeProfile(
      request.authUser.id,
      dto.firstName,
      dto.lastName,
      dto.grade,
    );
  }

  @Put('me/avatar')
  @UseGuards(SessionGuard, BrowserOriginGuard)
  @UseInterceptors(
    FileInterceptor(AVATAR_FIELD, {
      limits: { fileSize: AVATAR_MAX_BYTES, files: 1, fields: 0 },
    }),
  )
  async uploadAvatar(
    @UploadedFile() file: UploadedImage | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    const image = assertAvatarImage(file);
    await this.sessions.limit('avatar', String(request.authUser.id), 10);
    return this.users.setAvatar(request.authUser.id, image);
  }

  @Delete('me/avatar')
  @UseGuards(SessionGuard, BrowserOriginGuard)
  removeAvatar(@Req() request: AuthenticatedRequest) {
    return this.users.removeAvatar(request.authUser.id);
  }

  @Get(':username')
  @UseGuards(SessionGuard)
  user(@Param('username') username: string) {
    return this.users.getPublicProfile(username);
  }
}
