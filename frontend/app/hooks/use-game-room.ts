'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTransitionRouter } from 'next-transition-router';
import type { Socket } from 'socket.io-client';
import {
  getActiveGame,
  getCurrentAuthUser,
  leaveGameRequest,
  registerActiveLeaveHandler,
  type AuthMeUser,
} from '@/app/lib/games';
import {
  createGameSocket,
  type ChatMessagePayload,
  type CountdownPayload,
  type GameErrorPayload,
  type GameFinishedPayload,
  type GamePhase,
  type LiveRoomSyncPayload,
  type MyAnswerState,
  type PlayerAnsweredPayload,
  type QuestionPhasePayload,
  type RoomState,
  type RoundReviewPayload,
  type SubmitAnswerAck,
  type UpdateGameSettingsPayload,
} from '@/app/lib/socket';

export interface RoomExitInfo {
  reason: 'kicked' | 'cancelled';
  message: string;
}

function rebasePhaseWindow(
  phaseStartedAt: number,
  phaseEndsAt: number,
  serverNow?: number,
): { phaseStartedAt: number; phaseEndsAt: number } {
  if (typeof serverNow !== 'number' || !Number.isFinite(serverNow)) {
    return { phaseStartedAt, phaseEndsAt };
  }
  const offset = serverNow - Date.now();
  return {
    phaseStartedAt: phaseStartedAt - offset,
    phaseEndsAt: phaseEndsAt - offset,
  };
}

export function useGameRoom() {
  const router = useTransitionRouter();
  const routerRef = useRef(router);
  const socketRef = useRef<Socket | null>(null);
  const leavingRef = useRef(false);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const [me, setMe] = useState<AuthMeUser | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [phase, setPhase] = useState<GamePhase>('WAITING');

  const [countdown, setCountdown] = useState<CountdownPayload | null>(null);
  const [question, setQuestion] = useState<QuestionPhasePayload | null>(null);
  const [answeredUserIds, setAnsweredUserIds] = useState<number[]>([]);
  const [myAnswer, setMyAnswer] = useState<MyAnswerState | null>(null);
  const [review, setReview] = useState<RoundReviewPayload | null>(null);
  const [finished, setFinished] = useState<GameFinishedPayload | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessagePayload[]>([]);

  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roomExit, setRoomExit] = useState<RoomExitInfo | null>(null);
  const [connectAttempt, setConnectAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    setIsLoading(true);
    setRoom(null);
    setPhase('WAITING');
    setCountdown(null);
    setQuestion(null);
    setAnsweredUserIds([]);
    setMyAnswer(null);
    setReview(null);
    setFinished(null);
    setChatMessages([]);
    setIsStarting(false);
    setError(null);
    setRoomExit(null);

    const socket = createGameSocket();
    socketRef.current = socket;

    async function connectToLobby() {
      const [meRes, activeRes] = await Promise.all([
        getCurrentAuthUser(),
        getActiveGame(),
      ]);

      if (cancelled) return;

      if (!meRes.ok) {
        if (meRes.status === 401) {
          routerRef.current.replace('/auth/login');
          return;
        }
        setError(meRes.message);
        setIsLoading(false);
        return;
      }

      if (!activeRes.ok) {
        if (activeRes.status === 401) {
          routerRef.current.replace('/auth/login');
          return;
        }
        setError(activeRes.message);
        setIsLoading(false);
        return;
      }

      const activeGame = activeRes.data;
      if (!activeGame?.code) {
        routerRef.current.replace('/');
        return;
      }

      setMe(meRes.data);

      socket.on('connect', () => {
        if (cancelled) return;
        setIsConnected(true);
        setError(null);
        socket.emit('game:join', { code: activeGame.code });
      });

      socket.on('disconnect', () => {
        if (cancelled) return;
        setIsConnected(false);
      });

      socket.on('connect_error', (err) => {
        if (cancelled) return;
        setIsConnected(false);
        setIsLoading(false);
        setError(err.message || 'Не удалось подключиться к серверу.');
      });

      socket.on('game:state', (state: RoomState) => {
        if (cancelled) return;
        setRoom(state);
        if (state.status === 'WAITING') {
          setPhase('WAITING');
          setCountdown(null);
          setQuestion(null);
          setAnsweredUserIds([]);
          setMyAnswer(null);
          setReview(null);
          setFinished(null);
        }
        setError(null);
        setIsLoading(false);
      });

      socket.on('game:countdown', (payload: CountdownPayload) => {
        if (cancelled) return;
        setIsStarting(false);
        setError(null);
        const rebased = rebasePhaseWindow(
          payload.phaseStartedAt,
          payload.phaseEndsAt,
          payload.serverNow,
        );
        setCountdown({
          ...payload,
          phaseStartedAt: rebased.phaseStartedAt,
          phaseEndsAt: rebased.phaseEndsAt,
        });
        setQuestion(null);
        setAnsweredUserIds([]);
        setMyAnswer(null);
        setReview(null);
        setPhase('COUNTDOWN');
      });

      socket.on('game:question', (payload: QuestionPhasePayload) => {
        if (cancelled) return;
        setError(null);
        const rebased = rebasePhaseWindow(
          payload.phaseStartedAt,
          payload.phaseEndsAt,
          payload.serverNow,
        );
        setQuestion({
          ...payload,
          phaseStartedAt: rebased.phaseStartedAt,
          phaseEndsAt: rebased.phaseEndsAt,
        });
        setAnsweredUserIds([]);
        setMyAnswer(null);
        setReview(null);
        setPhase('QUESTION');
      });

      socket.on('game:player_answered', (payload: PlayerAnsweredPayload) => {
        if (cancelled) return;
        setAnsweredUserIds(payload.answeredUserIds);
      });

      socket.on('game:review', (payload: RoundReviewPayload) => {
        if (cancelled) return;
        setError(null);
        const rebased = rebasePhaseWindow(
          payload.phaseStartedAt,
          payload.phaseEndsAt,
          payload.serverNow,
        );
        setReview({
          ...payload,
          phaseStartedAt: rebased.phaseStartedAt,
          phaseEndsAt: rebased.phaseEndsAt,
        });
        setPhase('REVIEW');
      });

      socket.on('game:finished', (payload: GameFinishedPayload) => {
        if (cancelled) return;
        setError(null);
        setFinished(payload);
        setPhase('FINISHED');
      });

      socket.on('game:sync', (sync: LiveRoomSyncPayload) => {
        if (cancelled) return;
        setError(null);
        setIsStarting(false);

        const rebased = rebasePhaseWindow(
          sync.phaseStartedAt,
          sync.phaseEndsAt,
          sync.serverNow,
        );

        if (sync.phase === 'COUNTDOWN' && sync.countdown) {
          setCountdown({
            phase: 'COUNTDOWN',
            roundIndex: sync.roundIndex,
            roundNumber: sync.roundNumber,
            totalRounds: sync.totalRounds,
            phaseStartedAt: rebased.phaseStartedAt,
            phaseEndsAt: rebased.phaseEndsAt,
            subjectName: sync.countdown.subjectName,
            categoryNumber: sync.countdown.categoryNumber,
            categoryName: sync.countdown.categoryName,
          });
          setPhase('COUNTDOWN');
        } else if (sync.phase === 'QUESTION' && sync.question) {
          setQuestion({
            phase: 'QUESTION',
            roundIndex: sync.roundIndex,
            roundNumber: sync.roundNumber,
            totalRounds: sync.totalRounds,
            phaseStartedAt: rebased.phaseStartedAt,
            phaseEndsAt: rebased.phaseEndsAt,
            timeLimitSec: sync.question.timeLimitSec,
            question: {
              exerciseId: sync.question.exerciseId,
              subjectName: sync.question.subjectName,
              categoryNumber: sync.question.categoryNumber,
              categoryName: sync.question.categoryName,
              content: sync.question.content,
              imageUrl: sync.question.imageUrl,
              imageUrls:
                sync.question.imageUrls?.length
                  ? sync.question.imageUrls
                  : sync.question.imageUrl
                    ? [sync.question.imageUrl]
                    : [],
              attachments: sync.question.attachments,
            },
          });
          setAnsweredUserIds(sync.question.answeredUserIds);
          setMyAnswer(
            sync.question.myAnswer
              ? {
                  finished: sync.question.myAnswer.finished,
                  wrongTries: sync.question.myAnswer.wrongTries,
                  cooldownUntil:
                    Date.now() + sync.question.myAnswer.cooldownRemainingMs,
                  isCorrect: sync.question.myAnswer.isCorrect,
                  points: sync.question.myAnswer.points,
                  answerText: sync.question.myAnswer.answerText ?? null,
                }
              : null,
          );
          setPhase('QUESTION');
        } else if (sync.phase === 'REVIEW' && sync.review) {
          const rebasedReview = rebasePhaseWindow(
            sync.review.phaseStartedAt,
            sync.review.phaseEndsAt,
            sync.review.serverNow ?? sync.serverNow,
          );
          setReview({
            ...sync.review,
            phaseStartedAt: rebasedReview.phaseStartedAt,
            phaseEndsAt: rebasedReview.phaseEndsAt,
          });
          setPhase('REVIEW');
        }
      });

      socket.on('chat:history', (history: ChatMessagePayload[]) => {
        if (cancelled) return;
        setChatMessages(history);
      });

      socket.on('chat:message', (message: ChatMessagePayload) => {
        if (cancelled) return;
        setChatMessages((prev) => [...prev.slice(-29), message]);
      });

      socket.on('game:cancelled', () => {
        if (cancelled) return;
        socket.removeAllListeners();
        socket.disconnect();
        socketRef.current = null;
        setIsConnected(false);
        setRoomExit({
          reason: 'cancelled',
          message: 'Комната была закрыта.',
        });
      });

      socket.on('game:kicked', (payload?: { message?: string }) => {
        if (cancelled) return;
        socket.removeAllListeners();
        socket.disconnect();
        socketRef.current = null;
        setIsConnected(false);
        setRoomExit({
          reason: 'kicked',
          message: payload?.message || 'Хост исключил вас из комнаты.',
        });
      });

      socket.on('game:error', (payload: GameErrorPayload) => {
        if (cancelled) return;
        setIsStarting(false);
        setError(payload?.message ?? 'Произошла ошибка.');
        setIsLoading(false);
      });

      socket.connect();
    }

    void connectToLobby();

    return () => {
      cancelled = true;
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [connectAttempt]);

  const retry = useCallback(() => {
    setConnectAttempt((prev) => prev + 1);
  }, []);

  const leave = useCallback(async () => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setIsLeaving(true);

    try {
      const socket = socketRef.current;
      if (phase !== 'FINISHED') {
        if (socket?.connected) {
          await new Promise<void>((resolve) => {
            socket.timeout(3000).emit('game:leave', () => resolve());
          });
        } else {
          await leaveGameRequest().catch(() => null);
        }
      }

      socket?.removeAllListeners();
      socket?.disconnect();
      router.replace('/');
    } finally {
      leavingRef.current = false;
      setIsLeaving(false);
    }
  }, [phase, router]);

  const updateSettings = useCallback((patch: UpdateGameSettingsPayload) => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    socket.emit('game:settings', patch);
  }, []);

  const kickPlayer = useCallback((userId: number) => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    socket.emit('game:kick', { userId });
  }, []);

  const startGame = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected || isStarting) return;
    setIsStarting(true);
    setError(null);
    socket.emit('game:start', (ack?: { ok?: boolean }) => {
      if (!ack?.ok) setIsStarting(false);
    });
  }, [isStarting]);

  const submitAnswer = useCallback(
    (answer: string): Promise<SubmitAnswerAck> => {
      const socket = socketRef.current;
      if (!socket?.connected) return Promise.resolve({ ok: false });

      setError(null);
      return new Promise((resolve) => {
        socket
          .timeout(5000)
          .emit(
            'game:answer',
            { answer },
            (err: Error | null, res?: SubmitAnswerAck) => {
              if (err || !res) {
                resolve({ ok: false });
                return;
              }
              if (res.ok) {
                if (res.accepted) {
                  setMyAnswer((prev) => ({
                    finished: true,
                    wrongTries: prev?.wrongTries ?? 0,
                    cooldownUntil: 0,
                    isCorrect: res.isCorrect,
                    points: res.points,
                    answerText: answer,
                  }));
                } else {
                  setMyAnswer({
                    finished: false,
                    wrongTries: res.wrongTries,
                    cooldownUntil: Date.now() + res.cooldownMs,
                    isCorrect: false,
                    points: 0,
                    answerText: answer,
                  });
                }
              }
              resolve(res);
            },
          );
      });
    },
    [],
  );

  const sendChatMessage = useCallback((text: string) => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    socket.emit('chat:message', { text });
  }, []);

  useEffect(
    () =>
      registerActiveLeaveHandler(leave, {
        requireConfirm: phase !== 'FINISHED' && roomExit === null,
      }),
    [leave, phase, roomExit],
  );

  return {
    me,
    room,
    phase,
    countdown,
    question,
    answeredUserIds,
    myAnswer,
    review,
    finished,
    chatMessages,
    isHost: me !== null && room !== null && room.hostId === me.id,
    isConnected,
    isLoading,
    isLeaving,
    isStarting,
    error,
    roomExit,
    retry,
    leave,
    updateSettings,
    kickPlayer,
    startGame,
    submitAnswer,
    sendChatMessage,
    socketRef,
  };
}
