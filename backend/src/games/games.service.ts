import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from '../prisma/prisma.service.js';

export type GameDifficulty = 'EASY' | 'AVERAGE' | 'HARD' | 'EXTREME';

export interface UpdateGameSettingsInput {
  maxPlayers?: number;
  questionsCount?: number;
  allowRetry?: boolean;
  enableChat?: boolean;
  difficulty?: GameDifficulty | null;
  subjectIds?: number[];
  categoryIds?: number[];
}

const VALID_DIFFICULTIES = new Set<GameDifficulty>([
  'EASY',
  'AVERAGE',
  'HARD',
  'EXTREME',
]);

function parseUniquePositiveIntArray(value: unknown, field: string): number[] {
  if (!Array.isArray(value)) {
    throw new BadRequestException(`Поле ${field} должно быть массивом.`);
  }
  const result = new Set<number>();
  for (const item of value) {
    if (typeof item !== 'number' || !Number.isInteger(item) || item <= 0) {
      throw new BadRequestException(
        `Поле ${field} должно содержать целые положительные ID.`,
      );
    }
    result.add(item);
  }
  return [...result];
}

@Injectable()
export class GamesService {
  constructor(private readonly prisma: PrismaService) {}

  async findActiveGameForUser(userId: number) {
    return this.prisma.client.orm.public.Game
      .where((g) => g.status.in(['WAITING', 'IN_PROGRESS']))
      .where((g) =>
        g.players.some((p) => and(p.userId.eq(userId), p.leftAt.isNull())),
      )
      .first();
  }

  async isUserInGame(userId: number, gameId?: number): Promise<boolean> {
    if (gameId !== undefined) {
      const player = await this.prisma.client.orm.public.GamePlayer
        .where((p) => p.gameId.eq(gameId))
        .where((p) => p.userId.eq(userId))
        .where((p) => p.leftAt.isNull())
        .first();
      return player !== null;
    }

    const activeGame = await this.findActiveGameForUser(userId);
    return activeGame !== null;
  }

  generateCode(length = 6) {
    const letters = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ';
    const randomValues = new Uint32Array(length);
    crypto.getRandomValues(randomValues);

    let result = '';
    for (let i = 0; i < length; i++) {
      result += letters[randomValues[i] % letters.length];
    }

    return result;
  }

  async createGame(hostId: number, maxPlayers: number, questionsCount: number) {
    const activeGame = await this.findActiveGameForUser(hostId);
    if (activeGame) {
      throw new ConflictException({
        message: 'Вы уже находитесь в активной игре.',
        code: activeGame.code,
      });
    }

    const code = this.generateCode();
    const game = await this.prisma.client.orm.public.Game.create({
      hostId,
      maxPlayers,
      questionsCount,
      code,
      players: (players) => players.create([{ userId: hostId }]),
    });

    return { id: game.id, code: game.code };
  }

  async getGame(code: string) {
    const game = await this.prisma.client.orm.public.Game
      .where({ code })
      .include('players', (p) => p.where((pl) => pl.leftAt.isNull()).count())
      .first();

    if (!game) throw new NotFoundException('Комната не найдена.');

    return game;
  }

  async getRoomState(rawCode: string) {
    const code = rawCode.trim().toUpperCase();

    const game = await this.prisma.client.orm.public.Game
      .where({ code })
      .include('players', (p) =>
        p
          .where((pl) => pl.leftAt.isNull())
          .orderBy((pl) => pl.joinedAt.asc())
          .include('user', (u) =>
            u.select('id', 'username', 'firstName', 'lastName', 'avatarUrl'),
          ),
      )
      .include('subjects', (gs) =>
        gs.include('subject', (s) => s.select('id', 'slug', 'name')),
      )
      .include('categories', (gc) =>
        gc.include('category', (c) =>
          c.select('id', 'subjectId', 'number', 'name'),
        ),
      )
      .first();

    if (!game) throw new NotFoundException('Комната не найдена.');

    return {
      id: game.id,
      code: game.code,
      status: game.status,
      hostId: game.hostId,
      maxPlayers: game.maxPlayers,
      questionsCount: game.questionsCount,
      allowRetry: game.allowRetry,
      enableChat: game.enableChat,
      difficulty: game.difficulty,
      players: game.players.flatMap((p) =>
        p.user
          ? [
              {
                userId: p.userId,
                username: p.user.username,
                firstName: p.user.firstName,
                lastName: p.user.lastName,
                avatarUrl: p.user.avatarUrl,
                score: p.score,
                correctCount: p.correctCount,
                place: p.place,
                isHost: game.hostId === p.userId,
              },
            ]
          : [],
      ),
      subjects: game.subjects.flatMap((gs) =>
        gs.subject
          ? [
              {
                id: gs.subject.id,
                slug: gs.subject.slug,
                name: gs.subject.name,
              },
            ]
          : [],
      ),
      categories: game.categories.flatMap((gc) =>
        gc.category
          ? [
              {
                id: gc.category.id,
                subjectId: gc.category.subjectId,
                number: gc.category.number,
                name: gc.category.name,
              },
            ]
          : [],
      ),
    };
  }

  async joinGame(userId: number, rawCode: string) {
    const code = rawCode.trim().toUpperCase();

    return this.prisma.client.transaction(async (tx) => {
      const game = await tx.orm.public.Game.where({ code })
        .forUpdate()
        .first();

      if (!game) throw new NotFoundException('Комната не найдена.');

      const alreadyInThisGame = await tx.orm.public.GamePlayer.where((p) =>
        p.gameId.eq(game.id),
      )
        .where((p) => p.userId.eq(userId))
        .where((p) => p.leftAt.isNull())
        .select('id')
        .first();

      if (alreadyInThisGame) {
        return {
          id: game.id,
          code: game.code,
        };
      }

      const otherActiveGame = await tx.orm.public.Game.where((g) =>
        g.status.in(['WAITING', 'IN_PROGRESS']),
      )
        .where((g) =>
          g.players.some((p) => and(p.userId.eq(userId), p.leftAt.isNull())),
        )
        .select('id', 'code')
        .first();

      if (otherActiveGame !== null) {
        throw new ConflictException({
          message: 'Вы уже находитесь в игре!',
          code: otherActiveGame.code,
        });
      }

      if (game.status !== 'WAITING') {
        throw new BadRequestException('Игра уже началась или завершена.');
      }

      const { count: playersCount } = await tx.orm.public.GamePlayer.where(
        (p) => p.gameId.eq(game.id),
      )
        .where((p) => p.leftAt.isNull())
        .aggregate((a) => ({ count: a.count() }));

      if (playersCount >= game.maxPlayers) {
        throw new ConflictException('Комната заполнена.');
      }

      await tx.orm.public.GamePlayer.create({ gameId: game.id, userId });

      return {
        id: game.id,
        code: game.code,
      };
    });
  }

  async leaveGame(userId: number) {
    return this.prisma.client.transaction(async (tx) => {
      const game = await tx.orm.public.Game
        .where((g) => g.status.in(['WAITING', 'IN_PROGRESS']))
        .where((g) =>
          g.players.some((p) => and(p.userId.eq(userId), p.leftAt.isNull())),
        )
        .forUpdate()
        .first();

      if (!game) {
        throw new NotFoundException('Вы не находитесь в активной игре.');
      }

      const player = await tx.orm.public.GamePlayer
        .where((p) => p.gameId.eq(game.id))
        .where((p) => p.userId.eq(userId))
        .where((p) => p.leftAt.isNull())
        .first();

      if (!player) {
        throw new NotFoundException('Вы не состоите в этой комнате.');
      }

      if (game.status === 'WAITING') {
        await tx.orm.public.GamePlayer
          .where((p) => p.id.eq(player.id))
          .delete();
      } else {
        await tx.orm.public.GamePlayer
          .where((p) => p.id.eq(player.id))
          .update({ leftAt: new Date() });
      }

      const nextPlayer = await tx.orm.public.GamePlayer
        .where((p) => p.gameId.eq(game.id))
        .where((p) => p.leftAt.isNull())
        .orderBy((p) => p.joinedAt.asc())
        .first();

      if (!nextPlayer) {
        await tx.orm.public.Game
          .where((g) => g.id.eq(game.id))
          .update({
            status: 'CANCELLED',
            hostId: null,
            finishedAt: new Date(),
          });

        return { code: game.code, cancelled: true, newHostId: null };
      }

      if (game.hostId === userId) {
        await tx.orm.public.Game
          .where((g) => g.id.eq(game.id))
          .update({ hostId: nextPlayer.userId });

        return {
          code: game.code,
          cancelled: false,
          newHostId: nextPlayer.userId,
        };
      }

      return { code: game.code, cancelled: false, newHostId: game.hostId };
    });
  }

  async updateSettings(hostId: number, patch: UpdateGameSettingsInput) {
    if (!patch || typeof patch !== 'object') {
      throw new BadRequestException('Некорректные данные настроек.');
    }

    return this.prisma.client.transaction(async (tx) => {
      const game = await tx.orm.public.Game.where((g) =>
        g.status.eq('WAITING'),
      )
        .where((g) => g.hostId.eq(hostId))
        .forUpdate()
        .first();

      if (!game) {
        throw new ForbiddenException(
          'Менять настройки может только хост в комнате ожидания.',
        );
      }

      const gameUpdate: {
        maxPlayers?: number;
        questionsCount?: number;
        allowRetry?: boolean;
        enableChat?: boolean;
        difficulty?: GameDifficulty | null;
      } = {};

      if (patch.maxPlayers !== undefined) {
        if (
          typeof patch.maxPlayers !== 'number' ||
          !Number.isInteger(patch.maxPlayers) ||
          patch.maxPlayers < 2 ||
          patch.maxPlayers > 35
        ) {
          throw new BadRequestException(
            'Количество игроков должно быть от 2 до 35.',
          );
        }

        const { count: activePlayers } = await tx.orm.public.GamePlayer.where(
          (p) => p.gameId.eq(game.id),
        )
          .where((p) => p.leftAt.isNull())
          .aggregate((a) => ({ count: a.count() }));

        if (patch.maxPlayers < activePlayers) {
          throw new BadRequestException(
            `Нельзя поставить лимит меньше текущего числа игроков (${activePlayers}).`,
          );
        }
        gameUpdate.maxPlayers = patch.maxPlayers;
      }

      if (patch.questionsCount !== undefined) {
        if (
          typeof patch.questionsCount !== 'number' ||
          !Number.isInteger(patch.questionsCount) ||
          patch.questionsCount < 5 ||
          patch.questionsCount > 30
        ) {
          throw new BadRequestException(
            'Количество вопросов должно быть от 5 до 30.',
          );
        }
        gameUpdate.questionsCount = patch.questionsCount;
      }

      if (patch.allowRetry !== undefined) {
        if (typeof patch.allowRetry !== 'boolean') {
          throw new BadRequestException('allowRetry должен быть boolean.');
        }
        gameUpdate.allowRetry = patch.allowRetry;
      }

      if (patch.enableChat !== undefined) {
        if (typeof patch.enableChat !== 'boolean') {
          throw new BadRequestException('enableChat должен быть boolean.');
        }
        gameUpdate.enableChat = patch.enableChat;
      }

      if (patch.difficulty !== undefined) {
        if (
          patch.difficulty !== null &&
          !VALID_DIFFICULTIES.has(patch.difficulty)
        ) {
          throw new BadRequestException('Некорректная сложность заданий.');
        }
        gameUpdate.difficulty = patch.difficulty;
      }

      if (Object.keys(gameUpdate).length > 0) {
        await tx.orm.public.Game.where((g) => g.id.eq(game.id)).update(
          gameUpdate,
        );
      }

      const hasSubjectsPatch = patch.subjectIds !== undefined;
      const hasCategoriesPatch = patch.categoryIds !== undefined;

      if (hasSubjectsPatch || hasCategoriesPatch) {
        let effectiveSubjectIds: number[];

        if (hasSubjectsPatch) {
          const requestedSubjectIds = parseUniquePositiveIntArray(
            patch.subjectIds,
            'subjectIds',
          );

          if (requestedSubjectIds.length > 0) {
            const existingSubjects = await tx.orm.public.Subject.where((s) =>
              and(s.id.in(requestedSubjectIds), s.isActive.eq(true)),
            )
              .select('id')
              .all();

            if (existingSubjects.length !== requestedSubjectIds.length) {
              throw new BadRequestException(
                'Один или несколько выбранных предметов не найдены.',
              );
            }
          }

          await tx.orm.public.GameSubject.where((gs) =>
            gs.gameId.eq(game.id),
          ).deleteAndCount();

          for (const subjectId of requestedSubjectIds) {
            await tx.orm.public.GameSubject.create({
              gameId: game.id,
              subjectId,
            });
          }

          effectiveSubjectIds = requestedSubjectIds;
        } else {
          const currentSubjects = await tx.orm.public.GameSubject.where((gs) =>
            gs.gameId.eq(game.id),
          )
            .select('subjectId')
            .all();
          effectiveSubjectIds = currentSubjects.map((s) => s.subjectId);
        }

        if (effectiveSubjectIds.length === 0) {
          await tx.orm.public.GameCategory.where((gc) =>
            gc.gameId.eq(game.id),
          ).deleteAndCount();
        } else if (hasCategoriesPatch) {
          const requestedCategoryIds = parseUniquePositiveIntArray(
            patch.categoryIds,
            'categoryIds',
          );

          let validCategoryIds: number[] = [];
          if (requestedCategoryIds.length > 0) {
            const validCategories = await tx.orm.public.Category.where((c) =>
              and(
                c.id.in(requestedCategoryIds),
                c.subjectId.in(effectiveSubjectIds),
              ),
            )
              .select('id')
              .all();
            validCategoryIds = validCategories.map((c) => c.id);
          }

          await tx.orm.public.GameCategory.where((gc) =>
            gc.gameId.eq(game.id),
          ).deleteAndCount();

          for (const categoryId of validCategoryIds) {
            await tx.orm.public.GameCategory.create({
              gameId: game.id,
              categoryId,
            });
          }
        } else if (hasSubjectsPatch) {
          const currentCats = await tx.orm.public.GameCategory.where((gc) =>
            gc.gameId.eq(game.id),
          )
            .include('category', (c) => c.select('id', 'subjectId'))
            .all();

          const allowedSubjects = new Set(effectiveSubjectIds);
          const staleIds = currentCats
            .filter(
              (gc) =>
                !gc.category || !allowedSubjects.has(gc.category.subjectId),
            )
            .map((gc) => gc.id);

          if (staleIds.length > 0) {
            await tx.orm.public.GameCategory.where((gc) =>
              gc.id.in(staleIds),
            ).deleteAndCount();
          }
        }
      }

      return { code: game.code };
    });
  }

  async kickPlayer(hostId: number, targetUserId: number) {
    if (
      typeof targetUserId !== 'number' ||
      !Number.isInteger(targetUserId) ||
      targetUserId <= 0
    ) {
      throw new BadRequestException('Некорректный ID игрока.');
    }

    if (hostId === targetUserId) {
      throw new BadRequestException('Нельзя выгнать самого себя.');
    }

    return this.prisma.client.transaction(async (tx) => {
      const game = await tx.orm.public.Game.where((g) =>
        g.status.in(['WAITING', 'IN_PROGRESS']),
      )
        .where((g) => g.hostId.eq(hostId))
        .forUpdate()
        .first();

      if (!game) {
        throw new ForbiddenException(
          'Только хост может выгонять участников из комнаты.',
        );
      }

      const targetPlayer = await tx.orm.public.GamePlayer.where((p) =>
        p.gameId.eq(game.id),
      )
        .where((p) => p.userId.eq(targetUserId))
        .where((p) => p.leftAt.isNull())
        .first();

      if (!targetPlayer) {
        throw new NotFoundException('Игрок не найден в этой комнате.');
      }

      if (game.status === 'WAITING') {
        await tx.orm.public.GamePlayer.where((p) =>
          p.id.eq(targetPlayer.id),
        ).delete();
      } else {
        await tx.orm.public.GamePlayer.where((p) =>
          p.id.eq(targetPlayer.id),
        ).update({ leftAt: new Date() });
      }

      return { code: game.code, kickedUserId: targetUserId };
    });
  }
}
