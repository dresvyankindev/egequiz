import { Global, Module } from '@nestjs/common';
import { GameGateway } from './game.gateway.js';
import { GamesModule } from '../games/games.module.js';
import { GameEngine } from '../games/game-engine.service.js';

@Global()
@Module({
  imports: [GamesModule],
  providers: [GameGateway, GameEngine],
  exports: [GameGateway],
})
export class SocketModule {}
