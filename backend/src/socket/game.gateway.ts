import type { Socket, Server } from 'socket.io';
import { AuthService, AuthUser } from '../auth/auth.service.js';
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  GamesService,
  type UpdateGameSettingsInput,
} from '../games/games.service.js';
import type { Request } from 'express';
import { GameEngine } from '../games/game-engine.service.js';

const CHAT_MAX_LENGTH = 200;
const CHAT_COOLDOWN_MS = 1_500;
const CHAT_HISTORY_LIMIT = 30;
const CHAT_ALLOWED_REGEX =
  /^[А-Яа-яЁёA-Za-z0-9 .,!?:;()\-—–+*=/"'«»№%@#&_~[\]\p{Extended_Pictographic}\uFE0F]+$/u;

export interface ChatMessagePayload {
  id: string;
  userId: number;
  username: string;
  firstName: string | null;
  avatarUrl: string | null;
  text: string;
  createdAt: number;
}

type AuthSocket = Socket & {
  data: {
    user?: AuthUser;
    gameCode?: string;
  };
};

@WebSocketGateway()
export class GameGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  private server!: Server;

  private readonly logger = new Logger(GameGateway.name);
  private readonly roomMessages = new Map<string, ChatMessagePayload[]>();
  private readonly lastChatAt = new Map<number, number>();

  constructor(
    private readonly auth: AuthService,
    private readonly games: GamesService,
    private readonly engine: GameEngine
  ) {}

  afterInit(server: Server) {
    this.engine.setBroadcaster(server);

    server.use(async (socket, next) => {
      const client = socket as AuthSocket;
      const req = client.request as Request;
      const userId = req.session?.userId;

      if (userId === undefined) {
        next(new Error('Требуется вход в аккаунт.'));
        return;
      }

      try {
        client.data.user = await this.auth.currentUser(userId);
        next();
      } catch {
        next(new Error('Сессия недействительна.'));
      }
    });
  }

  handleConnection(client: AuthSocket) {
    if (client.data.user) {
      this.logger.log(
        `Присоеденен: ${client.data.user.username} (${client.id})`,
      );
    }
  }

  handleDisconnect(client: AuthSocket) {
    if (client.data.user) {
      this.logger.log(
        `Отключился: ${client.data.user.username} (${client.id})`,
      );
    }
  }

  @SubscribeMessage('game:join')
  async onJoin(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() payload: { code?: string },
  ) {
    const user = client.data.user;
    if (!user || typeof payload?.code !== 'string') return;

    try {
      const { code } = await this.games.joinGame(user.id, payload.code);

      await client.join(code);
      client.data.gameCode = code;

      const state = await this.games.getRoomState(code);
      this.server.to(code).emit('game:state', state);

      const liveState = this.engine.getLiveState(code, user.id);
      if (liveState) {
        client.emit('game:sync', liveState);
      }

      if (state.enableChat) {
        client.emit('chat:history', this.roomMessages.get(code) ?? []);
      }
    } catch (e) {
      this.emitError(client, e);
    }
  }

  @SubscribeMessage('game:leave')
  async onLeave(@ConnectedSocket() client: AuthSocket) {
    const user = client.data.user;
    if (!user) return;

    try {
      const result = await this.games.leaveGame(user.id);
      this.engine.handlePlayerRemoved(result.code, user.id, result.cancelled);
      await client.leave(result.code);
      delete client.data.gameCode;

      if (result.cancelled) {
        this.roomMessages.delete(result.code);
        this.server.to(result.code).emit('game:cancelled');
      } else {
        const state = await this.games.getRoomState(result.code);
        this.server.to(result.code).emit('game:state', state);
      }

      return { ok: true };
    } catch (e) {
      this.emitError(client, e);
      return { ok: false };
    }
  }

  private emitError(client: AuthSocket, error: unknown) {
    if (!(error instanceof HttpException)) {
      this.logger.error(
        `WS error (${client.data.user?.username ?? client.id})`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    const message =
      error instanceof HttpException
        ? error.message
        : 'Не удалось выполнить действие.';
    client.emit('game:error', { message });
  }

  @SubscribeMessage('game:settings')
  async updateSettings(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() payload: UpdateGameSettingsInput,
  ) {
    const user = client.data.user;
    if (!user) return { ok: false };

    try {
      const { code } = await this.games.updateSettings(user.id, payload);
      const state = await this.games.getRoomState(code);
      this.server.to(code).emit('game:state', state);
      return { ok: true };
    } catch (e) {
      this.emitError(client, e);
      return { ok: false };
    }
  }

  @SubscribeMessage('game:kick')
  async kickPlayer(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() payload: { userId?: number },
  ) {
    const user = client.data.user;
    if (!user) return { ok: false };

    try {
      const { code, kickedUserId } = await this.games.kickPlayer(
        user.id,
        payload?.userId as number,
      );
      this.engine.handlePlayerRemoved(code, kickedUserId, false);

      const roomSockets = await this.server.in(code).fetchSockets();
      for (const remoteSocket of roomSockets) {
        const socketUser = (remoteSocket.data as AuthSocket['data']).user;
        if (socketUser?.id === kickedUserId) {
          remoteSocket.emit('game:kicked', {
            message: 'Хост исключил вас из комнаты.',
          });
          remoteSocket.leave(code);
          delete (remoteSocket.data as AuthSocket['data']).gameCode;
        }
      }

      const state = await this.games.getRoomState(code);
      this.server.to(code).emit('game:state', state);
      return { ok: true };
    } catch (e) {
      this.emitError(client, e);
      return { ok: false };
    }
  }

  @SubscribeMessage('game:start')
  async gameStart(@ConnectedSocket() client: AuthSocket) {
    const user = client.data.user;
    if (!user) return { ok: false };

    try {
      const result = await this.engine.startGame(user.id);
      const state = await this.games.getRoomState(result.code);
      this.server.to(result.code).emit('game:state', state);
      return { ok: true, ...result };
    } catch (e) {
      this.emitError(client, e);
      return { ok: false };
    }
  }

  @SubscribeMessage('game:answer')
  async gameAnswer(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() payload: { answer?: string } | string,
  ) {
    const user = client.data.user;
    if (!user) return { ok: false };

    const answer = typeof payload === 'string' ? payload : payload?.answer;
    try {
      const result = await this.engine.submitAnswer(user.id, answer as string);
      return { ok: true, ...result };
    } catch (e) {
      this.emitError(client, e);
      return { ok: false };
    }
  }

  @SubscribeMessage('chat:message')
  async chatMessage(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() payload: { text?: string } | string,
  ) {
    const user = client.data.user;
    if (!user) return { ok: false };

    try {
      const code = client.data.gameCode;
      if (!code) {
        throw new BadRequestException('Вы не находитесь в комнате.');
      }

      const rawText = typeof payload === 'string' ? payload : payload?.text;
      if (typeof rawText !== 'string') {
        throw new BadRequestException('Сообщение не может быть пустым.');
      }
      
      const text = rawText.replace(/\s+/g, ' ').trim();
      if (text.length === 0) {
        throw new BadRequestException('Сообщение не может быть пустым.');
      }
      if (text.length > CHAT_MAX_LENGTH) {
        throw new BadRequestException(
          `Сообщение не должно быть длиннее ${CHAT_MAX_LENGTH} символов.`,
        );
      }
      if (!CHAT_ALLOWED_REGEX.test(text)) {
        throw new BadRequestException(
          'Сообщение содержит недопустимые символы.',
        );
      }
      
      const now = Date.now();
      const prevSentAt = this.lastChatAt.get(user.id) ?? 0;
      if (now - prevSentAt < CHAT_COOLDOWN_MS) {
        throw new BadRequestException('Не пишите так часто — подождите секунду.');
      }

      const activeRoom = this.engine.getActiveRoom(code);
      if (activeRoom) {
        if (!activeRoom.activePlayerIds.has(user.id)) {
          throw new ForbiddenException('Вы не состоите в этой комнате.');
        }
        if (!activeRoom.enableChat) {
          throw new ForbiddenException('Чат отключён в настройках комнаты.');
        }
        if (activeRoom.phase === 'QUESTION') {
          throw new BadRequestException(
            'Чат временно закрыт во время вопроса, чтобы не подсказывать ответы.',
          );
        }
      } else {
        const game = await this.games.getGame(code);
        if (!game.enableChat) {
          throw new ForbiddenException('Чат отключён в настройках комнаты.');
        }
      }

      this.lastChatAt.set(user.id, now);

      const message: ChatMessagePayload = {
        id: randomUUID(),
        userId: user.id,
        username: user.username,
        firstName: user.firstName,
        avatarUrl: user.avatarUrl,
        text,
        createdAt: now,
      };

      const history = this.roomMessages.get(code) ?? [];
      history.push(message);
      if (history.length > CHAT_HISTORY_LIMIT) {
        history.splice(0, history.length - CHAT_HISTORY_LIMIT);
      }
      this.roomMessages.set(code, history);

      this.server.to(code).emit('chat:message', message);
      return { ok: true, message };
    } catch (e) {
      this.emitError(client, e);
      return { ok: false };
    }
  }
}
