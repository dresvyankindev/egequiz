import { Global, Module } from '@nestjs/common';
import { GamesService } from './games.service.js';
import { GamesController } from './games.controller.js';
import { GameEngine } from './game-engine.service.js';

@Global()
@Module({
  providers: [GamesService, GameEngine],
  controllers: [GamesController],
  exports: [GamesService, GameEngine],
})

export class GamesModule {}