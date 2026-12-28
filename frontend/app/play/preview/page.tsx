'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { notFound } from 'next/navigation';
import type { AuthMeUser } from '@/app/lib/games';
import type {
  ChatMessagePayload,
  CountdownPayload,
  GameFinishedPayload,
  GamePhase,
  MyAnswerState,
  QuestionPhasePayload,
  RoomState,
  RoundReviewPayload,
  SubmitAnswerAck,
  UpdateGameSettingsPayload,
} from '@/app/lib/socket';
import { GameClient } from '../_components/game-client';

const PHASES: GamePhase[] = [
  'WAITING',
  'COUNTDOWN',
  'QUESTION',
  'REVIEW',
  'FINISHED',
];

const MOCK_ME: AuthMeUser = {
  id: 1,
  username: 'denis',
  firstName: 'Денис',
  lastName: 'Дресвянкин',
  grade: 10,
  role: 'ADMIN',
  provider: 'CREDENTIALS',
};

const INITIAL_ROOM: RoomState = {
  id: 999,
  code: 'ПРЕВЬЮ',
  status: 'WAITING',
  hostId: 1,
  maxPlayers: 8,
  questionsCount: 10,
  allowRetry: true,
  enableChat: true,
  difficulty: null,
  players: [
    {
      userId: 1,
      username: 'denis',
      firstName: 'Денис',
      lastName: 'Дресвянкин',
      avatarUrl: null,
      score: 480,
      correctCount: 5,
      place: 1,
      isHost: true,
    },
    {
      userId: 2,
      username: 'alina_k',
      firstName: 'Алина',
      lastName: 'Ковалёва',
      avatarUrl: null,
      score: 435,
      correctCount: 5,
      place: 2,
      isHost: false,
    },
    {
      userId: 3,
      username: 'maxim09',
      firstName: 'Максим',
      lastName: 'Орлов',
      avatarUrl: null,
      score: 390,
      correctCount: 4,
      place: 3,
      isHost: false,
    },
    {
      userId: 4,
      username: 'sofia_m',
      firstName: 'София',
      lastName: 'Морозова',
      avatarUrl: null,
      score: 310,
      correctCount: 3,
      place: 4,
      isHost: false,
    },
    {
      userId: 5,
      username: 'artem_v',
      firstName: 'Артём',
      lastName: 'Волков',
      avatarUrl: null,
      score: 265,
      correctCount: 3,
      place: 5,
      isHost: false,
    },
    {
      userId: 6,
      username: 'dasha_p',
      firstName: 'Дарья',
      lastName: 'Петрова',
      avatarUrl: null,
      score: 180,
      correctCount: 2,
      place: 6,
      isHost: false,
    },
  ],
  subjects: [
    { id: 1, slug: 'math-prof', name: 'Математика (проф.)' },
    { id: 2, slug: 'informatics', name: 'Информатика' },
  ],
  categories: [],
};

const INITIAL_CHAT: ChatMessagePayload[] = [
  {
    id: 'm1',
    userId: 2,
    username: 'alina_k',
    firstName: 'Алина',
    avatarUrl: null,
    text: 'Всем удачи! Надеюсь, попадётся лёгкая планиметрия 😅',
    createdAt: Date.now() - 120_000,
  },
  {
    id: 'm2',
    userId: 3,
    username: 'maxim09',
    firstName: 'Максим',
    avatarUrl: null,
    text: 'Готовы начинать?',
    createdAt: Date.now() - 60_000,
  },
  {
    id: 'm3',
    userId: 1,
    username: 'denis',
    firstName: 'Денис',
    avatarUrl: null,
    text: 'Да, запускаю через секунду!',
    createdAt: Date.now() - 20_000,
  },
];

export default function PlayPreviewPage() {
  if (process.env.NODE_ENV !== 'development') {
    notFound();
  }

  const [phase, setPhase] = useState<GamePhase>('QUESTION');
  const [isHost, setIsHost] = useState(true);
  const [isConnected, setIsConnected] = useState(true);
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const [freezeTimer, setFreezeTimer] = useState(true);
  const [timerSeed, setTimerSeed] = useState(() => Date.now());
  const [roundIndex, setRoundIndex] = useState(2);

  const [room, setRoom] = useState<RoomState>(INITIAL_ROOM);
  const [answeredUserIds, setAnsweredUserIds] = useState<number[]>([2, 3]);
  const [myAnswer, setMyAnswer] = useState<MyAnswerState | null>(null);
  const [chatMessages, setChatMessages] =
    useState<ChatMessagePayload[]>(INITIAL_CHAT);

  useEffect(() => {
    if (!freezeTimer) return;
    const id = setInterval(() => setTimerSeed(Date.now()), 500);
    return () => clearInterval(id);
  }, [freezeTimer]);

  const countdown: CountdownPayload = useMemo(() => {
    const start = timerSeed;
    const end = start + 3_000;
    return {
      phase: 'COUNTDOWN',
      roundIndex,
      roundNumber: roundIndex + 1,
      totalRounds: room.questionsCount,
      phaseStartedAt: start,
      phaseEndsAt: end,
      subjectName: 'Математика (проф.)',
      categoryNumber: 6,
      categoryName: 'Простейшие уравнения',
    };
  }, [timerSeed, roundIndex, room.questionsCount]);

  const question: QuestionPhasePayload = useMemo(() => {
    const start = freezeTimer ? timerSeed - 18_000 : timerSeed;
    const end = freezeTimer ? timerSeed + 42_000 : timerSeed + 60_000;
    return {
      phase: 'QUESTION',
      roundIndex,
      roundNumber: roundIndex + 1,
      totalRounds: room.questionsCount,
      phaseStartedAt: start,
      phaseEndsAt: end,
      timeLimitSec: 60,
      question: {
        exerciseId: 100 + roundIndex,
        subjectName: 'Математика (проф.)',
        categoryNumber: 6,
        categoryName: 'Простейшие уравнения',
        content: [
          'Найдите корень уравнения:',
          '',
          '$$\\log_2(4x - 2) = 3$$',
          '',
          'Если уравнение имеет более одного корня, в ответе укажите **меньший** из них.',
        ].join('\n'),
        imageUrl: null,
        imageUrls: [],
        attachments: [],
      },
    };
  }, [timerSeed, freezeTimer, roundIndex, room.questionsCount]);

  const review: RoundReviewPayload = useMemo(() => {
    const start = timerSeed;
    const end = start + 15_000;
    const leaderboard = room.players.map((p, idx) => ({
      userId: p.userId,
      username: p.username,
      firstName: p.firstName,
      lastName: p.lastName,
      avatarUrl: p.avatarUrl,
      score: p.score,
      correctCount: p.correctCount,
      deltaPoints: idx === 0 ? 92 : idx === 1 ? 84 : idx === 2 ? 71 : 0,
      place: idx + 1,
      left: false,
    }));

    return {
      phase: 'REVIEW',
      exerciseId: 100 + roundIndex,
      roundIndex,
      roundNumber: roundIndex + 1,
      totalRounds: room.questionsCount,
      phaseStartedAt: start,
      phaseEndsAt: end,
      isLastRound: roundIndex + 1 >= room.questionsCount,
      correctAnswers: ['2,5', '2.5'],
      explanation: [
        '1. По определению логарифма: $4x - 2 = 2^3 = 8$.',
        '2. Переносим $-2$ вправо: $4x = 10$.',
        '3. Делим на $4$: $x = \\frac{10}{4} = 2{,}5$.',
      ].join('\n\n'),
      results: [
        {
          userId: 1,
          answered: true,
          isCorrect: true,
          points: 92,
          answerText: '2,5',
          answerTimeMs: 9_400,
          wrongTries: 0,
        },
        {
          userId: 2,
          answered: true,
          isCorrect: true,
          points: 84,
          answerText: '2,5',
          answerTimeMs: 14_200,
          wrongTries: 0,
        },
        {
          userId: 3,
          answered: true,
          isCorrect: true,
          points: 71,
          answerText: '2.5',
          answerTimeMs: 21_500,
          wrongTries: 0,
        },
        {
          userId: 4,
          answered: true,
          isCorrect: true,
          points: 63,
          answerText: '2,5',
          answerTimeMs: 27_800,
          wrongTries: 0,
        },
        {
          userId: 5,
          answered: true,
          isCorrect: true,
          points: 54,
          answerText: '2,5',
          answerTimeMs: 36_100,
          wrongTries: 1,
        },
        {
          userId: 6,
          answered: true,
          isCorrect: false,
          points: 0,
          answerText: '3',
          answerTimeMs: 18_000,
          wrongTries: 1,
        },
      ],
      leaderboard,
    };
  }, [timerSeed, freezeTimer, roundIndex, room.questionsCount, room.players]);

  const finished: GameFinishedPayload = useMemo(() => {
    const leaderboard = room.players.map((p, idx) => ({
      userId: p.userId,
      username: p.username,
      firstName: p.firstName,
      lastName: p.lastName,
      avatarUrl: p.avatarUrl,
      score: p.score,
      correctCount: p.correctCount,
      deltaPoints: 0,
      place: idx + 1,
      left: false,
    }));

    return {
      phase: 'FINISHED',
      code: room.code,
      totalRounds: room.questionsCount,
      podium: leaderboard.slice(0, 3),
      leaderboard,
      awards: [
        {
          key: 'fastest',
          title: 'Молния',
          description: 'Самые быстрые верные ответы',
          userId: 1,
          username: 'denis',
          firstName: 'Денис',
          avatarUrl: null,
          value: '4.8 сек',
        },
        {
          key: 'accurate',
          title: 'Снайпер',
          description: 'Максимальная точность ответов',
          userId: 2,
          username: 'alina_k',
          firstName: 'Алина',
          avatarUrl: null,
          value: '90%',
        },
        {
          key: 'persistent',
          title: 'До конца',
          description: 'Не пропускает ни одного задания',
          userId: 3,
          username: 'maxim09',
          firstName: 'Максим',
          avatarUrl: null,
          value: '10/10',
        },
      ],
    };
  }, [room.code, room.questionsCount, room.players]);

  function switchPhase(next: GamePhase) {
    setTimerSeed(Date.now());
    setPhase(next);
  }

  function handleUpdateSettings(patch: UpdateGameSettingsPayload) {
    setRoom((prev) => ({
      ...prev,
      maxPlayers: patch.maxPlayers ?? prev.maxPlayers,
      questionsCount: patch.questionsCount ?? prev.questionsCount,
      allowRetry: patch.allowRetry ?? prev.allowRetry,
      enableChat: patch.enableChat ?? prev.enableChat,
      difficulty:
        patch.difficulty !== undefined ? patch.difficulty : prev.difficulty,
    }));
  }

  async function handleSubmitAnswer(answer: string): Promise<SubmitAnswerAck> {
    const normalized = answer.trim().replace(',', '.');
    const isCorrect = normalized === '2.5';

    if (!room.allowRetry || isCorrect) {
      const points = isCorrect ? 92 : 0;
      setMyAnswer({
        finished: true,
        wrongTries: myAnswer?.wrongTries ?? 0,
        cooldownUntil: 0,
        isCorrect: room.allowRetry ? isCorrect : undefined,
        points: room.allowRetry ? points : undefined,
        answerText: answer,
      });
      setAnsweredUserIds((prev) => (prev.includes(1) ? prev : [...prev, 1]));
      return {
        ok: true,
        accepted: true,
        ...(room.allowRetry ? { isCorrect, points } : {}),
      };
    }

    const nextWrong = (myAnswer?.wrongTries ?? 0) + 1;
    setMyAnswer({
      finished: false,
      wrongTries: nextWrong,
      cooldownUntil: Date.now() + 1_500,
      isCorrect: false,
      points: 0,
      answerText: answer,
    });
    return {
      ok: true,
      accepted: false,
      isCorrect: false,
      canRetry: true,
      wrongTries: nextWrong,
      cooldownMs: 1_500,
    };
  }

  function handleSendChat(text: string) {
    setChatMessages((prev) => [
      ...prev,
      {
        id: `preview-${Date.now()}`,
        userId: MOCK_ME.id,
        username: MOCK_ME.username,
        firstName: MOCK_ME.firstName,
        avatarUrl: null,
        text,
        createdAt: Date.now(),
      },
    ]);
  }

  return (
    <>
      <GameClient
        room={{
          ...room,
          hostId: isHost ? 1 : 2,
          players: room.players.map((p) => ({
            ...p,
            isHost: p.userId === (isHost ? 1 : 2),
          })),
        }}
        me={MOCK_ME}
        phase={phase}
        countdown={countdown}
        question={question}
        answeredUserIds={answeredUserIds}
        myAnswer={myAnswer}
        review={review}
        finished={finished}
        chatMessages={chatMessages}
        isHost={isHost}
        isConnected={isConnected}
        isLeaving={false}
        isStarting={false}
        error={null}
        onLeave={() => switchPhase('WAITING')}
        onStartGame={() => switchPhase('COUNTDOWN')}
        onUpdateSettings={handleUpdateSettings}
        onKickPlayer={(userId) =>
          setRoom((prev) => ({
            ...prev,
            players: prev.players.filter((p) => p.userId !== userId),
          }))
        }
        onSubmitAnswer={handleSubmitAnswer}
        onSendChatMessage={handleSendChat}
      />

      <div className="fixed bottom-3 left-3 z-50 flex flex-col items-start gap-2">
        {isPanelOpen ? (
          <div className="bg-bg-ascend/90 backdrop-blur-xl border border-border rounded-2xl p-3 shadow-lg flex flex-col gap-2.5 max-w-[92vw]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-code font-semibold text-fg-muted">
                PLAY PREVIEW (DEV)
              </span>
              <button
                type="button"
                onClick={() => setIsPanelOpen(false)}
                className="text-xs text-fg-muted hover:text-fg cursor-pointer"
              >
                Скрыть
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PHASES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => switchPhase(p)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-code font-medium transition-colors cursor-pointer ${
                    phase === p
                      ? 'bg-accent text-accent-foreground'
                      : 'bg-bg-raised text-fg hover:bg-bg-subtle'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border text-xs">
              <button
                type="button"
                onClick={() => setIsHost((prev) => !prev)}
                className="px-2 py-1 rounded-lg bg-bg-raised hover:bg-bg-subtle text-fg cursor-pointer"
              >
                Роль: {isHost ? 'Хост' : 'Игрок'}
              </button>

              <button
                type="button"
                onClick={() => setIsConnected((prev) => !prev)}
                className="px-2 py-1 rounded-lg bg-bg-raised hover:bg-bg-subtle text-fg cursor-pointer"
              >
                Сеть: {isConnected ? 'Онлайн' : 'Реконнект'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setFreezeTimer((prev) => !prev);
                  setTimerSeed(Date.now());
                }}
                className="px-2 py-1 rounded-lg bg-bg-raised hover:bg-bg-subtle text-fg cursor-pointer"
              >
                Таймер: {freezeTimer ? 'Заморожен' : 'Идёт'}
              </button>

              {phase === 'QUESTION' && (
                <>
                  <button
                    type="button"
                    onClick={() => setMyAnswer(null)}
                    className="px-2 py-1 rounded-lg bg-bg-raised hover:bg-bg-subtle text-fg cursor-pointer"
                  >
                    Сбросить ответ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRoundIndex((i) => (i + 1) % room.questionsCount);
                      setMyAnswer(null);
                      setTimerSeed(Date.now());
                    }}
                    className="px-2 py-1 rounded-lg bg-bg-raised hover:bg-bg-subtle text-fg cursor-pointer"
                  >
                    След. раунд
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsPanelOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-bg-ascend/90 backdrop-blur-xl border border-border text-xs font-code font-semibold text-fg shadow-md hover:bg-bg-raised cursor-pointer"
          >
            DEV · {phase}
          </button>
        )}
      </div>
    </>
  );
}
