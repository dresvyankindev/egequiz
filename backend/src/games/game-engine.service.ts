import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
} from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';
import type { Server } from 'socket.io';
import { PrismaService } from '../prisma/prisma.service.js';
import { calculatePoints, checkShortAnswer } from './answers.service.js';

export type ActivePhase = 'COUNTDOWN' | 'QUESTION' | 'REVIEW';

const COUNTDOWN_DURATION_MS = 3_000;
const REVIEW_DURATION_MS = 15_000;
const RETRY_COOLDOWN_MS = 1_500;

export interface RoundExerciseData {
  roundId: number;
  order: number;
  exerciseId: number;
  subjectId: number;
  categoryId: number;
  subjectName: string;
  categoryNumber: number;
  categoryName: string;
  content: string;
  imageUrl: string | null;
  imageUrls: string[];
  attachments: { fileName: string; url: string; sizeBytes: number | null }[];
  acceptedAnswers: string[];
  explanation: string | null;
  timeLimitSec: number;
}

export interface PlayerRoundState {
  wrongTries: number;
  lastAttemptAt: number;
  finished: boolean;
  isCorrect: boolean;
  points: number;
  answerText: string | null;
  answerTimeMs: number;
}

export interface LeaderboardEntry {
  userId: number;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  score: number;
  correctCount: number;
  deltaPoints: number;
  place: number;
  left: boolean;
}

export interface RoundPlayerOutcome {
  userId: number;
  answered: boolean;
  isCorrect: boolean;
  points: number;
  answerText: string | null;
  answerTimeMs: number | null;
  wrongTries: number;
}

export interface RoundReviewPayload {
  phase: 'REVIEW';
  exerciseId: number;
  roundIndex: number;
  roundNumber: number;
  totalRounds: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
  serverNow?: number;
  isLastRound: boolean;
  correctAnswers: string[];
  explanation: string | null;
  results: RoundPlayerOutcome[];
  leaderboard: LeaderboardEntry[];
}

export interface GameAward {
  key: 'fastest' | 'accurate' | 'persistent';
  title: string;
  description: string;
  userId: number;
  username: string;
  firstName: string | null;
  avatarUrl: string | null;
  value: string;
}

export interface GameFinishedPayload {
  phase: 'FINISHED';
  code: string;
  totalRounds: number;
  podium: LeaderboardEntry[];
  leaderboard: LeaderboardEntry[];
  awards: GameAward[];
}

export interface PublicQuestionPayload {
  exerciseId: number;
  subjectName: string;
  categoryNumber: number;
  categoryName: string;
  content: string;
  imageUrl: string | null;
  imageUrls: string[];
  attachments: { fileName: string; url: string; sizeBytes: number | null }[];
}

export interface LiveRoomState {
  phase: ActivePhase;
  roundIndex: number;
  roundNumber: number;
  totalRounds: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
  serverNow: number;
  allowRetry: boolean;
  enableChat: boolean;
  countdown?: {
    subjectName: string;
    categoryNumber: number;
    categoryName: string;
  };
  question?: PublicQuestionPayload & {
    timeLimitSec: number;
    answeredUserIds: number[];
    answeredCount: number;
    totalPlayers: number;
    myAnswer: {
      finished: boolean;
      wrongTries: number;
      cooldownRemainingMs: number;
      isCorrect?: boolean;
      points?: number;
      answerText?: string | null;
    } | null;
  };
  review?: RoundReviewPayload | null;
}

export interface ActiveRoom {
  gameId: number;
  code: string;
  allowRetry: boolean;
  enableChat: boolean;

  phase: ActivePhase;
  roundIndex: number;
  rounds: RoundExerciseData[];

  phaseStartedAt: number;
  phaseEndsAt: number;
  timer: NodeJS.Timeout | null;
  isTransitioning: boolean;

  activePlayerIds: Set<number>;
  answers: Map<number, PlayerRoundState>;
  lastReview: RoundReviewPayload | null;
}

export type SubmitAnswerResult =
  | { accepted: true; isCorrect?: boolean; canRetry?: false; points?: number }
  | {
      accepted: false;
      isCorrect: false;
      canRetry: true;
      wrongTries: number;
      cooldownMs: number;
    };

@Injectable()
export class GameEngine implements OnModuleDestroy {
  private readonly logger = new Logger(GameEngine.name);
  private readonly rooms = new Map<string, ActiveRoom>();
  private broadcaster: Server | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onModuleDestroy() {
    for (const room of this.rooms.values()) {
      if (room.timer) clearTimeout(room.timer);
    }
    this.rooms.clear();
  }

  setBroadcaster(server: Server) {
    this.broadcaster = server;
  }

  broadcast(code: string, event: string, payload?: unknown) {
    this.broadcaster?.to(code).emit(event, payload);
  }

  getActiveRoom(rawCode: string): ActiveRoom | undefined {
    return this.rooms.get(rawCode.trim().toUpperCase());
  }

  private findRoomByPlayerId(playerId: number): ActiveRoom | undefined {
    for (const room of this.rooms.values()) {
      if (room.activePlayerIds.has(playerId)) return room;
    }
    return undefined;
  }

  private getFinishedUserIds(room: ActiveRoom): number[] {
    const ids: number[] = [];
    for (const [userId, state] of room.answers.entries()) {
      if (state.finished && room.activePlayerIds.has(userId)) {
        ids.push(userId);
      }
    }
    return ids;
  }

  private areAllPlayersFinished(room: ActiveRoom): boolean {
    if (room.activePlayerIds.size === 0) return true;
    for (const userId of room.activePlayerIds) {
      if (!room.answers.get(userId)?.finished) return false;
    }
    return true;
  }

  private clearRoomTimer(room: ActiveRoom) {
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
  }

  private toPublicQuestion(round: RoundExerciseData): PublicQuestionPayload {
    return {
      exerciseId: round.exerciseId,
      subjectName: round.subjectName,
      categoryNumber: round.categoryNumber,
      categoryName: round.categoryName,
      content: round.content,
      imageUrl: round.imageUrl,
      imageUrls: round.imageUrls,
      attachments: round.attachments,
    };
  }

  private rankPlayers<
    T extends { score: number; correctCount: number; userId: number },
  >(rows: T[]): Array<T & { place: number }> {
    const sorted = [...rows].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.correctCount !== a.correctCount) {
        return b.correctCount - a.correctCount;
      }
      return a.userId - b.userId;
    });

    let currentPlace = 1;
    return sorted.map((row, idx) => {
      if (idx > 0) {
        const prev = sorted[idx - 1];
        if (
          row.score !== prev.score ||
          row.correctCount !== prev.correctCount
        ) {
          currentPlace = idx + 1;
        }
      }
      return { ...row, place: currentPlace };
    });
  }

  async startGame(hostId: number) {
    const started = await this.prisma.client.transaction(async (tx) => {
      const game = await tx.orm.public.Game.where((g) => g.status.eq('WAITING'))
        .where((g) => g.hostId.eq(hostId))
        .forUpdate()
        .first();

      if (!game) {
        throw new ForbiddenException(
          'Запустить игру может только хост в комнате ожидания.',
        );
      }

      if (this.rooms.has(game.code)) {
        throw new ConflictException('Игра уже запущена.');
      }

      const activePlayers = await tx.orm.public.GamePlayer.where((p) =>
        p.gameId.eq(game.id),
      )
        .where((p) => p.leftAt.isNull())
        .select('userId')
        .all();

      if (activePlayers.length < 2) {
        throw new BadRequestException('Нужно минимум 2 игрока.');
      }

      const [gameSubjects, gameCategories] = await Promise.all([
        tx.orm.public.GameSubject.where((gs) => gs.gameId.eq(game.id))
          .select('subjectId')
          .all(),
        tx.orm.public.GameCategory.where((gc) => gc.gameId.eq(game.id))
          .include('category', (c) => c.select('id', 'subjectId'))
          .all(),
      ]);

      const subjectIds = gameSubjects.map((i) => i.subjectId);
      const categoryIds = gameCategories.map((i) => i.categoryId);

      const subjectsWithCategories = new Set(
        gameCategories
          .map((gc) => gc.category?.subjectId)
          .filter((id): id is number => id !== undefined),
      );

      const wholeSubjectIds = subjectIds.filter(
        (id) => !subjectsWithCategories.has(id),
      );

      let query = tx.orm.public.Exercise.where((e) => e.isActive.eq(true));

      if (game.difficulty !== null) {
        const diff = game.difficulty;
        query = query.where((e) => e.difficulty.eq(diff));
      }

      if (categoryIds.length > 0 && wholeSubjectIds.length > 0) {
        query = query.where((e) =>
          or(e.categoryId.in(categoryIds), e.subjectId.in(wholeSubjectIds)),
        );
      } else if (categoryIds.length > 0) {
        query = query.where((e) => e.categoryId.in(categoryIds));
      } else if (subjectIds.length > 0) {
        query = query.where((e) => e.subjectId.in(subjectIds));
      }

      const exercises = await query
        .include('subject', (s) => s.select('name'))
        .include('category', (c) => c.select('number', 'name'))
        .include('attachments', (a) => a.select('fileName', 'url', 'sizeBytes'))
        .all();

      if (exercises.length === 0) {
        throw new BadRequestException(
          'По выбранным настройкам в базе пока нет заданий. Измените фильтры.',
        );
      }

      const shuffled = [...exercises];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }

      const picked = shuffled.slice(
        0,
        Math.min(game.questionsCount, shuffled.length),
      );

      await tx.orm.public.Game.where((g) => g.id.eq(game.id)).update({
        status: 'IN_PROGRESS',
        startedAt: new Date(),
        questionsCount: picked.length,
      });

      const rounds: RoundExerciseData[] = [];
      for (let i = 0; i < picked.length; i++) {
        const ex = picked[i];
        const createdRound = await tx.orm.public.GameRound.select(
          'id',
          'order',
        ).create({
          gameId: game.id,
          exerciseId: ex.id,
          order: i + 1,
        });

        const imageUrls =
          ex.imageUrls.length > 0
            ? [...ex.imageUrls]
            : ex.imageUrl
              ? [ex.imageUrl]
              : [];

        rounds.push({
          roundId: createdRound.id,
          order: createdRound.order,
          exerciseId: ex.id,
          subjectId: ex.subjectId,
          categoryId: ex.categoryId,
          subjectName: ex.subject?.name ?? '',
          categoryNumber: ex.category?.number ?? 0,
          categoryName: ex.category?.name ?? '',
          content: ex.content,
          imageUrl: imageUrls[0] ?? null,
          imageUrls,
          attachments: ex.attachments.map((a) => ({
            fileName: a.fileName,
            url: a.url,
            sizeBytes: a.sizeBytes,
          })),
          acceptedAnswers: [...ex.acceptedAnswers],
          explanation: ex.explanation,
          timeLimitSec: ex.timeLimitSec,
        });
      }

      return {
        game,
        rounds,
        activePlayerIds: activePlayers.map((p) => p.userId),
      };
    });

    // Записываем запущенную комнату в Map ТОЛЬКО после успешного COMMIT транзакции
    const now = Date.now();
    const room: ActiveRoom = {
      gameId: started.game.id,
      code: started.game.code,
      allowRetry: started.game.allowRetry,
      enableChat: started.game.enableChat,
      phase: 'COUNTDOWN',
      roundIndex: 0,
      rounds: started.rounds,
      phaseStartedAt: now,
      phaseEndsAt: now + COUNTDOWN_DURATION_MS,
      timer: null,
      isTransitioning: false,
      activePlayerIds: new Set(started.activePlayerIds),
      answers: new Map(),
      lastReview: null,
    };

    this.rooms.set(room.code, room);

    this.startCountdown(room.code);

    return {
      code: room.code,
      phase: room.phase,
      phaseEndsAt: room.phaseEndsAt,
      totalRounds: room.rounds.length,
    };
  }

  async submitAnswer(
    playerId: number,
    rawAnswer: string,
  ): Promise<SubmitAnswerResult> {
    if (typeof rawAnswer !== 'string' || rawAnswer.trim().length === 0) {
      throw new BadRequestException('Введите ответ.');
    }

    const room = this.findRoomByPlayerId(playerId);
    if (!room) {
      throw new NotFoundException('Вы не участвуете в активной игре.');
    }

    if (room.phase !== 'QUESTION' || room.isTransitioning) {
      throw new BadRequestException('Сейчас нельзя отправить ответ.');
    }

    const now = Date.now();
    if (now > room.phaseEndsAt) {
      throw new BadRequestException('Время на ответ уже вышло.');
    }

    const round = room.rounds[room.roundIndex];
    if (!round) {
      throw new BadRequestException('Активный раунд не найден.');
    }

    const prev = room.answers.get(playerId);
    if (prev?.finished) {
      throw new ConflictException('Вы уже ответили на этот вопрос.');
    }

    if (
      room.allowRetry &&
      prev &&
      now - prev.lastAttemptAt < RETRY_COOLDOWN_MS
    ) {
      throw new BadRequestException(
        'Подождите немного перед следующей попыткой.',
      );
    }

    const answerText = rawAnswer.trim();
    const answerTimeMs = Math.max(0, now - room.phaseStartedAt);
    const wrongTriesBefore = prev?.wrongTries ?? 0;
    const isCorrect = checkShortAnswer(answerText, round.acceptedAnswers);
    const points = isCorrect
      ? calculatePoints(
          answerTimeMs,
          round.timeLimitSec * 1000,
          wrongTriesBefore,
        )
      : 0;

    if (!room.allowRetry) {
      room.answers.set(playerId, {
        wrongTries: isCorrect ? 0 : 1,
        lastAttemptAt: now,
        finished: true,
        isCorrect,
        points,
        answerText,
        answerTimeMs,
      });

      const answeredUserIds = this.getFinishedUserIds(room);
      this.broadcast(room.code, 'game:player_answered', {
        userId: playerId,
        answeredUserIds,
        answeredCount: answeredUserIds.length,
        totalPlayers: room.activePlayerIds.size,
      });

      if (this.areAllPlayersFinished(room)) {
        void this.endQuestion(room.code);
      }

      return { accepted: true };
    }

    if (!isCorrect) {
      const nextWrongTries = wrongTriesBefore + 1;
      room.answers.set(playerId, {
        wrongTries: nextWrongTries,
        lastAttemptAt: now,
        finished: false,
        isCorrect: false,
        points: 0,
        answerText,
        answerTimeMs,
      });

      return {
        accepted: false,
        isCorrect: false,
        canRetry: true,
        wrongTries: nextWrongTries,
        cooldownMs: RETRY_COOLDOWN_MS,
      };
    }

    room.answers.set(playerId, {
      wrongTries: wrongTriesBefore,
      lastAttemptAt: now,
      finished: true,
      isCorrect: true,
      points,
      answerText,
      answerTimeMs,
    });

    const answeredUserIds = this.getFinishedUserIds(room);
    this.broadcast(room.code, 'game:player_answered', {
      userId: playerId,
      answeredUserIds,
      answeredCount: answeredUserIds.length,
      totalPlayers: room.activePlayerIds.size,
    });

    if (this.areAllPlayersFinished(room)) {
      void this.endQuestion(room.code);
    }

    return {
      accepted: true,
      isCorrect: true,
      canRetry: false,
      points,
    };
  }

  startCountdown(code: string) {
    const room = this.getActiveRoom(code);
    if (!room) return;

    const round = room.rounds[room.roundIndex];
    if (!round) {
      void this.finishGame(room.code);
      return;
    }

    this.clearRoomTimer(room);

    const now = Date.now();
    room.phase = 'COUNTDOWN';
    room.phaseStartedAt = now;
    room.phaseEndsAt = now + COUNTDOWN_DURATION_MS;
    room.isTransitioning = false;
    room.lastReview = null;

    this.broadcast(room.code, 'game:countdown', {
      phase: room.phase,
      roundIndex: room.roundIndex,
      roundNumber: round.order,
      totalRounds: room.rounds.length,
      phaseStartedAt: room.phaseStartedAt,
      phaseEndsAt: room.phaseEndsAt,
      serverNow: now,
      subjectName: round.subjectName,
      categoryNumber: round.categoryNumber,
      categoryName: round.categoryName,
    });

    room.timer = setTimeout(() => {
      void this.startQuestion(room.code);
    }, COUNTDOWN_DURATION_MS);
  }

  async startQuestion(code: string) {
    const room = this.getActiveRoom(code);
    if (!room) return;

    const round = room.rounds[room.roundIndex];
    if (!round) {
      await this.finishGame(room.code);
      return;
    }

    this.clearRoomTimer(room);

    room.answers.clear();
    room.lastReview = null;
    room.isTransitioning = false;

    try {
      await this.prisma.client.orm.public.GameRound.where((r) =>
        r.id.eq(round.roundId),
      ).update({ startedAt: new Date() });
    } catch (error) {
      this.logger.error(
        `Не удалось записать startedAt для раунда ${round.roundId} (${room.code})`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    if (!this.rooms.has(room.code)) return;

    const now = Date.now();
    const durationMs = round.timeLimitSec * 1000;
    room.phase = 'QUESTION';
    room.phaseStartedAt = now;
    room.phaseEndsAt = now + durationMs;

    this.broadcast(room.code, 'game:question', {
      phase: room.phase,
      roundIndex: room.roundIndex,
      roundNumber: round.order,
      totalRounds: room.rounds.length,
      phaseStartedAt: room.phaseStartedAt,
      phaseEndsAt: room.phaseEndsAt,
      serverNow: now,
      timeLimitSec: round.timeLimitSec,
      question: this.toPublicQuestion(round),
    });

    room.timer = setTimeout(() => {
      void this.endQuestion(room.code);
    }, durationMs);
  }

  async endQuestion(code: string) {
    const room = this.getActiveRoom(code);
    if (!room) return;

    // Защита от двойного вызова (таймер + последний ответ в одну миллисекунду)
    if (room.phase !== 'QUESTION' || room.isTransitioning) return;
    room.isTransitioning = true;
    this.clearRoomTimer(room);

    const round = room.rounds[room.roundIndex];
    if (!round) {
      room.isTransitioning = false;
      await this.finishGame(room.code);
      return;
    }

    const maxTimeMs = round.timeLimitSec * 1000;
    const participantIds = new Set<number>([
      ...room.activePlayerIds,
      ...room.answers.keys(),
    ]);

    const outcomes: RoundPlayerOutcome[] = [];
    const deltaByUser = new Map<
      number,
      { points: number; isCorrect: boolean }
    >();

    for (const userId of participantIds) {
      const st = room.answers.get(userId);
      if (st && st.finished) {
        outcomes.push({
          userId,
          answered: true,
          isCorrect: st.isCorrect,
          points: st.points,
          answerText: st.answerText,
          answerTimeMs: st.answerTimeMs,
          wrongTries: st.wrongTries,
        });
        deltaByUser.set(userId, { points: st.points, isCorrect: st.isCorrect });
      } else if (st) {
        outcomes.push({
          userId,
          answered: true,
          isCorrect: false,
          points: 0,
          answerText: st.answerText,
          answerTimeMs: maxTimeMs,
          wrongTries: st.wrongTries,
        });
        deltaByUser.set(userId, { points: 0, isCorrect: false });
      } else {
        outcomes.push({
          userId,
          answered: false,
          isCorrect: false,
          points: 0,
          answerText: null,
          answerTimeMs: null,
          wrongTries: 0,
        });
        deltaByUser.set(userId, { points: 0, isCorrect: false });
      }
    }

    let leaderboard: LeaderboardEntry[] = [];

    try {
      leaderboard = await this.prisma.client.transaction(async (tx) => {
        await tx.orm.public.GameRound.where((r) =>
          r.id.eq(round.roundId),
        ).update({ endedAt: new Date() });

        for (const item of outcomes) {
          await tx.orm.public.Attempt.create({
            userId: item.userId,
            exerciseId: round.exerciseId,
            subjectId: round.subjectId,
            categoryId: round.categoryId,
            gameId: room.gameId,
            roundId: round.roundId,
            isCorrect: item.isCorrect,
            answerText: item.answerText,
            selectedOptionIds: [],
            answerTimeMs: item.answerTimeMs ?? maxTimeMs,
            points: item.points,
          });
        }

        const players = await tx.orm.public.GamePlayer.where((p) =>
          p.gameId.eq(room.gameId),
        )
          .include('user', (u) =>
            u.select('id', 'username', 'firstName', 'lastName', 'avatarUrl'),
          )
          .all();

        const updatedRows: Array<Omit<LeaderboardEntry, 'place'>> = [];

        for (const player of players) {
          const delta = deltaByUser.get(player.userId);
          const deltaPoints = delta?.points ?? 0;
          const deltaCorrect = delta?.isCorrect ? 1 : 0;

          const nextScore = player.score + deltaPoints;
          const nextCorrect = player.correctCount + deltaCorrect;

          if (deltaPoints > 0 || deltaCorrect > 0) {
            await tx.orm.public.GamePlayer.where((p) =>
              p.id.eq(player.id),
            ).update({
              score: nextScore,
              correctCount: nextCorrect,
            });
          }

          if (player.user) {
            updatedRows.push({
              userId: player.userId,
              username: player.user.username,
              firstName: player.user.firstName,
              lastName: player.user.lastName,
              avatarUrl: player.user.avatarUrl,
              score: nextScore,
              correctCount: nextCorrect,
              deltaPoints,
              left: player.leftAt !== null,
            });
          }
        }

        return this.rankPlayers(updatedRows);
      });
    } catch (error) {
      room.isTransitioning = false;
      this.logger.error(
        `Ошибка при завершении раунда ${round.roundId} (${room.code})`,
        error instanceof Error ? error.stack : String(error),
      );
      return;
    }

    if (!this.rooms.has(room.code)) return;

    const now = Date.now();
    const isLastRound = room.roundIndex + 1 >= room.rounds.length;

    const reviewPayload: RoundReviewPayload = {
      phase: 'REVIEW',
      exerciseId: round.exerciseId,
      roundIndex: room.roundIndex,
      roundNumber: round.order,
      totalRounds: room.rounds.length,
      phaseStartedAt: now,
      phaseEndsAt: now + REVIEW_DURATION_MS,
      serverNow: now,
      isLastRound,
      correctAnswers: round.acceptedAnswers,
      explanation: round.explanation,
      results: outcomes,
      leaderboard,
    };

    room.phase = 'REVIEW';
    room.phaseStartedAt = now;
    room.phaseEndsAt = now + REVIEW_DURATION_MS;
    room.lastReview = reviewPayload;
    room.isTransitioning = false;

    this.broadcast(room.code, 'game:review', reviewPayload);

    room.timer = setTimeout(() => {
      if (!this.rooms.has(room.code)) return;
      if (room.roundIndex + 1 < room.rounds.length) {
        room.roundIndex += 1;
        this.startCountdown(room.code);
      } else {
        void this.finishGame(room.code);
      }
    }, REVIEW_DURATION_MS);
  }

  async finishGame(code: string) {
    const room = this.getActiveRoom(code);
    if (!room) return;

    if (room.isTransitioning) return;
    room.isTransitioning = true;
    this.clearRoomTimer(room);

    try {
      const { leaderboard, awards } = await this.prisma.client.transaction(
        async (tx) => {
          const [players, attempts] = await Promise.all([
            tx.orm.public.GamePlayer.where((p) => p.gameId.eq(room.gameId))
              .include('user', (u) =>
                u.select(
                  'id',
                  'username',
                  'firstName',
                  'lastName',
                  'avatarUrl',
                ),
              )
              .all(),
            tx.orm.public.Attempt.where((a) => a.gameId.eq(room.gameId))
              .select('userId', 'isCorrect', 'answerText', 'answerTimeMs')
              .all(),
          ]);

          const rows = players.flatMap((p) =>
            p.user
              ? [
                  {
                    playerId: p.id,
                    userId: p.userId,
                    username: p.user.username,
                    firstName: p.user.firstName,
                    lastName: p.user.lastName,
                    avatarUrl: p.user.avatarUrl,
                    score: p.score,
                    correctCount: p.correctCount,
                    deltaPoints: 0,
                    left: p.leftAt !== null,
                  },
                ]
              : [],
          );

          const ranked = this.rankPlayers(rows);

          for (const entry of ranked) {
            await tx.orm.public.GamePlayer.where((p) =>
              p.id.eq(entry.playerId),
            ).update({ place: entry.place });
          }

          await tx.orm.public.Game.where((g) => g.id.eq(room.gameId)).update({
            status: 'FINISHED',
            finishedAt: new Date(),
          });

          const cleanLeaderboard: LeaderboardEntry[] = ranked.map(
            ({ playerId: _playerId, ...entry }) => entry,
          );

          const computedAwards = this.buildPositiveAwards(
            cleanLeaderboard,
            attempts,
            room.rounds.length,
          );

          return { leaderboard: cleanLeaderboard, awards: computedAwards };
        },
      );

      this.rooms.delete(room.code);

      const finishedPayload: GameFinishedPayload = {
        phase: 'FINISHED',
        code: room.code,
        totalRounds: room.rounds.length,
        podium: leaderboard.slice(0, 3),
        leaderboard,
        awards,
      };

      this.broadcast(room.code, 'game:finished', finishedPayload);
    } catch (error) {
      room.isTransitioning = false;
      this.logger.error(
        `Ошибка при завершении игры ${room.code}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private buildPositiveAwards(
    leaderboard: LeaderboardEntry[],
    attempts: ReadonlyArray<{
      userId: number;
      isCorrect: boolean;
      answerText: string | null;
      answerTimeMs: number;
    }>,
    totalRounds: number,
  ): GameAward[] {
    const byUser = new Map<
      number,
      { correctCount: number; correctTimeSum: number; answeredCount: number }
    >();

    for (const a of attempts) {
      const agg = byUser.get(a.userId) ?? {
        correctCount: 0,
        correctTimeSum: 0,
        answeredCount: 0,
      };
      if (a.answerText !== null) agg.answeredCount += 1;
      if (a.isCorrect) {
        agg.correctCount += 1;
        agg.correctTimeSum += a.answerTimeMs;
      }
      byUser.set(a.userId, agg);
    }

    const userMap = new Map(leaderboard.map((u) => [u.userId, u]));
    const awards: GameAward[] = [];

    let fastestUser: LeaderboardEntry | null = null;
    let fastestAvgMs = Infinity;
    for (const [userId, agg] of byUser.entries()) {
      if (agg.correctCount === 0) continue;
      const avg = agg.correctTimeSum / agg.correctCount;
      const info = userMap.get(userId);
      if (info && avg < fastestAvgMs) {
        fastestAvgMs = avg;
        fastestUser = info;
      }
    }
    if (fastestUser) {
      awards.push({
        key: 'fastest',
        title: 'Молния',
        description: 'Самые быстрые верные ответы',
        userId: fastestUser.userId,
        username: fastestUser.username,
        firstName: fastestUser.firstName,
        avatarUrl: fastestUser.avatarUrl,
        value: `${(fastestAvgMs / 1000).toFixed(1)} сек`,
      });
    }

    let accurateUser: LeaderboardEntry | null = null;
    let bestAccuracy = 0;
    for (const [userId, agg] of byUser.entries()) {
      if (agg.correctCount === 0 || totalRounds === 0) continue;
      const acc = agg.correctCount / totalRounds;
      const info = userMap.get(userId);
      if (info && acc > bestAccuracy) {
        bestAccuracy = acc;
        accurateUser = info;
      }
    }
    if (accurateUser) {
      awards.push({
        key: 'accurate',
        title: 'Снайпер',
        description: 'Максимальная точность ответов',
        userId: accurateUser.userId,
        username: accurateUser.username,
        firstName: accurateUser.firstName,
        avatarUrl: accurateUser.avatarUrl,
        value: `${Math.round(bestAccuracy * 100)}%`,
      });
    }

    let persistentUser: LeaderboardEntry | null = null;
    let maxAnswered = 0;
    for (const [userId, agg] of byUser.entries()) {
      const info = userMap.get(userId);
      if (info && agg.answeredCount > maxAnswered) {
        maxAnswered = agg.answeredCount;
        persistentUser = info;
      }
    }
    if (persistentUser && maxAnswered > 0) {
      awards.push({
        key: 'persistent',
        title: 'До конца',
        description: 'Не пропускает ни одного задания',
        userId: persistentUser.userId,
        username: persistentUser.username,
        firstName: persistentUser.firstName,
        avatarUrl: persistentUser.avatarUrl,
        value: `${maxAnswered}/${totalRounds}`,
      });
    }

    return awards;
  }

  handlePlayerRemoved(rawCode: string, userId: number, cancelled: boolean) {
    const room = this.getActiveRoom(rawCode);
    if (!room) return;

    room.activePlayerIds.delete(userId);

    if (cancelled || room.activePlayerIds.size === 0) {
      this.clearRoomTimer(room);
      this.rooms.delete(room.code);
      return;
    }

    if (room.phase === 'QUESTION' && !room.isTransitioning) {
      const answeredUserIds = this.getFinishedUserIds(room);
      this.broadcast(room.code, 'game:player_answered', {
        userId,
        answeredUserIds,
        answeredCount: answeredUserIds.length,
        totalPlayers: room.activePlayerIds.size,
      });

      if (this.areAllPlayersFinished(room)) {
        void this.endQuestion(room.code);
      }
    }
  }

  getLiveState(rawCode: string, userId?: number): LiveRoomState | null {
    const room = this.getActiveRoom(rawCode);
    if (!room) return null;

    const round = room.rounds[room.roundIndex];
    if (!round) return null;

    const now = Date.now();

    const base: LiveRoomState = {
      phase: room.phase,
      roundIndex: room.roundIndex,
      roundNumber: round.order,
      totalRounds: room.rounds.length,
      phaseStartedAt: room.phaseStartedAt,
      phaseEndsAt: room.phaseEndsAt,
      serverNow: now,
      allowRetry: room.allowRetry,
      enableChat: room.enableChat,
    };

    if (room.phase === 'COUNTDOWN') {
      return {
        ...base,
        countdown: {
          subjectName: round.subjectName,
          categoryNumber: round.categoryNumber,
          categoryName: round.categoryName,
        },
      };
    }

    if (room.phase === 'QUESTION') {
      const answeredUserIds = this.getFinishedUserIds(room);
      const st = userId !== undefined ? room.answers.get(userId) : undefined;

      return {
        ...base,
        question: {
          ...this.toPublicQuestion(round),
          timeLimitSec: round.timeLimitSec,
          answeredUserIds,
          answeredCount: answeredUserIds.length,
          totalPlayers: room.activePlayerIds.size,
          myAnswer: st
            ? {
                finished: st.finished,
                wrongTries: st.wrongTries,
                cooldownRemainingMs:
                  room.allowRetry && !st.finished
                    ? Math.max(0, RETRY_COOLDOWN_MS - (now - st.lastAttemptAt))
                    : 0,
                answerText: st.answerText,
                ...(room.allowRetry && st.finished
                  ? { isCorrect: st.isCorrect, points: st.points }
                  : {}),
              }
            : null,
        },
      };
    }

    return {
      ...base,
      review: room.lastReview
        ? { ...room.lastReview, serverNow: now }
        : null,
    };
  }
}
