import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { GamesService } from './games.service.js';
import { GameEngine } from './game-engine.service.js';
import {
  type AuthenticatedRequest,
  SessionGuard,
} from '../auth/session.guard.js';
import { GameDto } from './dto/gameDto.js';
import { BrowserOriginGuard } from '../auth/browser-origin.guard.js';
import { JoinGameDto } from './dto/joinGameDto.js';

@Controller('games')
export class GamesController {
  constructor(
    private readonly games: GamesService,
    private readonly engine: GameEngine,
  ) {}

  @Post()
  @UseGuards(BrowserOriginGuard, SessionGuard)
  newGame(@Body() dto: GameDto, @Req() req: AuthenticatedRequest) {
    return this.games.createGame(
      req.authUser.id,
      dto.maxPlayers,
      dto.questionsCount,
    );
  }

  @Post('join')
  @HttpCode(HttpStatus.OK)
  @UseGuards(BrowserOriginGuard, SessionGuard)
  joinGame(@Body() dto: JoinGameDto, @Req() req: AuthenticatedRequest) {
    return this.games.joinGame(req.authUser.id, dto.code);
  }

  @Get('active')
  @UseGuards(SessionGuard)
  activeGame(@Req() req: AuthenticatedRequest) {
    return this.games.findActiveGameForUser(req.authUser.id);
  }

  @Post('leave')
  @HttpCode(HttpStatus.OK)
  @UseGuards(BrowserOriginGuard, SessionGuard)
  async leaveGame(@Req() req: AuthenticatedRequest) {
    const result = await this.games.leaveGame(req.authUser.id);
    this.engine.handlePlayerRemoved(
      result.code,
      req.authUser.id,
      result.cancelled,
    );

    if (result.cancelled) {
      this.engine.broadcast(result.code, 'game:cancelled');
    } else {
      const state = await this.games.getRoomState(result.code);
      this.engine.broadcast(result.code, 'game:state', state);
    }

    return result;
  }
}
