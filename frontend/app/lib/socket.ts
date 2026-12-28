import { io, type Socket } from 'socket.io-client';
import { apiUrl } from './constants';

export interface RoomPlayer {
  userId: number;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  score: number;
  correctCount: number;
  place: number | null;
  isHost: boolean;
}

export interface RoomSubject {
  id: number;
  slug: string;
  name: string;
}

export interface RoomCategory {
  id: number;
  subjectId: number;
  number: number;
  name: string;
}

export type GameDifficulty = 'EASY' | 'AVERAGE' | 'HARD' | 'EXTREME';

export type GamePhase =
  | 'WAITING'
  | 'COUNTDOWN'
  | 'QUESTION'
  | 'REVIEW'
  | 'FINISHED';

export interface RoomState {
  id: number;
  code: string;
  status: 'WAITING' | 'IN_PROGRESS' | 'FINISHED' | 'CANCELLED';
  hostId: number | null;
  maxPlayers: number;
  questionsCount: number;
  allowRetry: boolean;
  enableChat: boolean;
  difficulty: GameDifficulty | null;
  players: RoomPlayer[];
  subjects: RoomSubject[];
  categories: RoomCategory[];
}

export interface UpdateGameSettingsPayload {
  maxPlayers?: number;
  questionsCount?: number;
  allowRetry?: boolean;
  enableChat?: boolean;
  difficulty?: GameDifficulty | null;
  subjectIds?: number[];
  categoryIds?: number[];
}

export interface GameErrorPayload {
  message?: string;
}

export interface QuestionAttachment {
  fileName: string;
  url: string;
  sizeBytes: number | null;
}

export interface PublicQuestionPayload {
  exerciseId: number;
  subjectName: string;
  categoryNumber: number;
  categoryName: string;
  content: string;
  imageUrl: string | null;
  imageUrls: string[];
  attachments: QuestionAttachment[];
}

export interface CountdownPayload {
  phase: 'COUNTDOWN';
  roundIndex: number;
  roundNumber: number;
  totalRounds: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
  serverNow?: number;
  subjectName: string;
  categoryNumber: number;
  categoryName: string;
}

export interface QuestionPhasePayload {
  phase: 'QUESTION';
  roundIndex: number;
  roundNumber: number;
  totalRounds: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
  serverNow?: number;
  timeLimitSec: number;
  question: PublicQuestionPayload;
}

export interface PlayerAnsweredPayload {
  userId: number;
  answeredUserIds: number[];
  answeredCount: number;
  totalPlayers: number;
}

export interface MyAnswerState {
  finished: boolean;
  wrongTries: number;
  cooldownUntil: number;
  isCorrect?: boolean;
  points?: number;
  answerText?: string | null;
}

export type SubmitAnswerAck =
  | {
      ok: true;
      accepted: true;
      isCorrect?: boolean;
      canRetry?: false;
      points?: number;
    }
  | {
      ok: true;
      accepted: false;
      isCorrect: false;
      canRetry: true;
      wrongTries: number;
      cooldownMs: number;
    }
  | { ok: false };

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

export interface LiveRoomSyncPayload {
  phase: 'COUNTDOWN' | 'QUESTION' | 'REVIEW';
  roundIndex: number;
  roundNumber: number;
  totalRounds: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
  serverNow?: number;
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

export interface ChatMessagePayload {
  id: string;
  userId: number;
  username: string;
  firstName: string | null;
  avatarUrl: string | null;
  text: string;
  createdAt: number;
}

export function createGameSocket(): Socket {
  return io(apiUrl.replace(/\/$/, ''), {
    withCredentials: true,
    autoConnect: false,
  });
}
