'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { animate, motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { Button, Tooltip } from '@heroui/react';
import {
  FaBolt,
  FaBullseye,
  FaCheck,
  FaCrown,
  FaFire,
  FaFlag,
  FaHouse,
  FaXmark,
} from 'react-icons/fa6';
import type {
  GameFinishedPayload,
  LeaderboardEntry,
  RoundReviewPayload,
} from '../lib/socket';
import { getInitials } from '../lib/utils/getInitials';

interface RoundReviewViewProps {
  review: RoundReviewPayload;
  myUserId: number | null;
  isReported?: boolean;
  onReport?: (userAnswer?: string | null) => void;
}

interface CorrectRoundPlayer {
  userId: number;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  points: number;
  answerTimeMs: number | null;
  rank: number;
}

interface AnimatedPointsProps {
  value: number;
  delay?: number;
  duration?: number;
  prefix?: string;
}

const AnimatedPoints: React.FC<AnimatedPointsProps> = ({
  value,
  delay = 0,
  duration = 0.7,
  prefix = '+',
}) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    setDisplay(0);
    if (value <= 0) return;

    const controls = animate(0, value, {
      duration,
      delay,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });

    return () => controls.stop();
  }, [value, delay, duration]);

  return (
    <span className="tabular-nums">
      {prefix}
      {display}
    </span>
  );
};

const FitAnswerText: React.FC<{ text: string }> = React.memo(({ text }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const el = textRef.current;
    if (!container || !el) return;

    const fit = () => {
      const available = container.clientWidth;
      if (available <= 0) return;

      const isDesktop = window.matchMedia('(min-width: 640px)').matches;
      const maxPx = isDesktop ? 60 : 36;
      const minPx = isDesktop ? 22 : 18;

      el.style.whiteSpace = 'nowrap';
      el.style.fontSize = `${maxPx}px`;

      const naturalWidth = el.scrollWidth;
      if (naturalWidth <= available) {
        return;
      }

      const scaled = Math.floor((maxPx * (available - 2)) / naturalWidth);
      if (scaled >= minPx) {
        el.style.fontSize = `${scaled}px`;
      } else {
        el.style.fontSize = `${minPx}px`;
        el.style.whiteSpace = 'normal';
      }
    };

    fit();

    const observer = new ResizeObserver(fit);
    observer.observe(container);

    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) fit();
      });
    }

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [text]);

  return (
    <div ref={containerRef} className="w-full min-w-0 flex justify-center">
      <h1
        ref={textRef}
        className="max-w-full text-4xl sm:text-6xl font-title font-bold tracking-wide text-fg drop-shadow-xs mt-0.5 leading-tight text-center [overflow-wrap:anywhere]"
      >
        {text}
      </h1>
    </div>
  );
});
FitAnswerText.displayName = 'FitAnswerText';

export const RoundReviewView: React.FC<RoundReviewViewProps> = ({
  review,
  myUserId,
  isReported = false,
  onReport,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(1, Math.ceil((review.phaseEndsAt - Date.now()) / 1000)),
  );

  useEffect(() => {
    const id = setInterval(() => {
      setSecondsLeft(
        Math.max(0, Math.ceil((review.phaseEndsAt - Date.now()) / 1000)),
      );
    }, 100);
    return () => clearInterval(id);
  }, [review.phaseEndsAt]);

  const myOutcome = review.results.find((r) => r.userId === myUserId);

  const correctPlayers = useMemo<CorrectRoundPlayer[]>(() => {
    const infoById = new Map<number, LeaderboardEntry>(
      review.leaderboard.map((entry) => [entry.userId, entry]),
    );

    return review.results
      .filter((r) => r.isCorrect)
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        const timeA = a.answerTimeMs ?? Number.MAX_SAFE_INTEGER;
        const timeB = b.answerTimeMs ?? Number.MAX_SAFE_INTEGER;
        if (timeA !== timeB) return timeA - timeB;
        return a.userId - b.userId;
      })
      .map((r, idx) => {
        const info = infoById.get(r.userId);
        return {
          userId: r.userId,
          username: info?.username ?? `Игрок #${r.userId}`,
          firstName: info?.firstName ?? null,
          lastName: info?.lastName ?? null,
          avatarUrl: info?.avatarUrl ?? null,
          points: r.points,
          answerTimeMs: r.answerTimeMs,
          rank: idx + 1,
        };
      });
  }, [review.results, review.leaderboard]);

  const podiumOrder = useMemo(() => {
    const first = correctPlayers[0];
    const second = correctPlayers[1];
    const third = correctPlayers[2];
    const slots: CorrectRoundPlayer[] = [];
    if (second) slots.push(second);
    if (first) slots.push(first);
    if (third) slots.push(third);
    return slots;
  }, [correctPlayers]);

  const extraCorrectPlayers =
    correctPlayers.length >= 4 ? correctPlayers.slice(3) : [];

  return (
    <div className="min-h-screen flex items-center justify-center max-sm:items-start px-4 sm:px-6 pt-24 pb-12">
      <div className="mx-auto w-full max-w-3xl flex flex-col items-center gap-4">
        <div className="w-full grid grid-cols-2 sm:grid-cols-[7.5rem_minmax(0,1fr)_7.5rem] items-center gap-x-3 gap-y-2 sm:gap-6 text-center">
          <div className="order-1 flex flex-col items-center min-w-0">
            <span className="text-xs sm:text-base text-fg/80 drop-shadow-xs whitespace-nowrap">
              Раунд
            </span>
            <span className="text-xl sm:text-2xl font-title tabular-nums whitespace-nowrap drop-shadow-xs">
              {review.roundNumber} / {review.totalRounds}
            </span>
          </div>

          <div className="order-3 col-span-2 sm:order-2 sm:col-span-1 flex flex-col items-center w-full min-w-0 px-1 sm:px-2">
            <span className="text-xs sm:text-lg text-fg/80 drop-shadow-xs whitespace-nowrap">
              Правильный ответ
            </span>
            <FitAnswerText text={review.correctAnswers[0] ?? '—'} />
          </div>

          <div className="order-2 sm:order-3 flex flex-col items-center min-w-0">
            <span className="text-xs sm:text-base text-fg/80 drop-shadow-xs whitespace-nowrap">
              {review.isLastRound ? 'Финал' : 'Следующий'}
            </span>
            <span className="text-xl sm:text-2xl font-title tabular-nums whitespace-nowrap drop-shadow-xs">
              {secondsLeft} сек
            </span>
          </div>
        </div>

        {podiumOrder.length > 0 ? (
          <div className="w-full flex flex-row items-end sm:items-center justify-center gap-2 sm:gap-3 pt-1">
            {podiumOrder.map((player) => {
              const isFirst = player.rank === 1;
              const isMe = player.userId === myUserId;
              const displayName = player.firstName || player.username;

              const cardDelay =
                player.rank === 3 ? 0.1 : player.rank === 2 ? 0.25 : 0.4;
              const pointsDelay =
                player.rank === 3 ? 0.25 : player.rank === 2 ? 0.55 : 0.9;
              const pointsDuration =
                player.rank === 3 ? 0.65 : player.rank === 2 ? 0.7 : 0.8;

              return (
                <motion.div
                  key={player.userId}
                  initial={{ opacity: 0, y: 20, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    duration: 0.4,
                    delay: cardDelay,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className={`flex flex-col sm:flex-row items-center gap-2 sm:gap-3 rounded-2xl bg-bg-ascend/55 backdrop-blur-xl border shadow-sm min-w-0 ${isFirst
                    ? 'flex-[1.2] max-w-[264px] px-3 py-3.5 sm:px-5 sm:py-4 border-amber-400/35'
                    : 'flex-1 max-w-[220px] px-2.5 py-2.5 sm:px-4 sm:py-3 border-fg/10'
                    } ${isMe ? 'ring-1 ring-fg/25' : ''}`}
                >
                  <span
                    className={`rounded-full bg-bg-raised overflow-hidden flex items-center justify-center shrink-0 ${isFirst ? 'size-11 sm:size-12' : 'size-9 sm:size-10'
                      }`}
                  >
                    {player.avatarUrl ? (
                      <img
                        src={player.avatarUrl}
                        alt={displayName}
                        className="size-full object-cover rounded-full"
                      />
                    ) : (
                      <span
                        className={`font-title font-semibold text-fg select-none ${isFirst ? 'text-base' : 'text-xs sm:text-sm'
                          }`}
                      >
                        {getInitials(
                          player.firstName,
                          player.lastName,
                          player.username,
                        )}
                      </span>
                    )}
                  </span>

                  <div className="flex flex-col w-full sm:w-auto min-w-0 sm:flex-1 text-center sm:text-left">
                    <span
                      className={`font-medium text-fg truncate ${isFirst ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
                        }`}
                    >
                      {displayName}
                      {isMe ? ' (Вы)' : ''}
                    </span>
                    <span
                      className={`font-code font-bold text-status-success leading-tight ${isFirst ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
                        }`}
                    >
                      <AnimatedPoints
                        key={`${review.roundIndex}-${player.userId}`}
                        value={player.points}
                        delay={pointsDelay}
                        duration={pointsDuration}
                      />
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <div className="px-4 py-2.5 rounded-2xl bg-bg-ascend/50 backdrop-blur-xl border border-fg/10 text-sm text-fg-muted">
            Никто не дал правильный ответ в этом раунде
          </div>
        )}

        {extraCorrectPlayers.length > 0 && (
          <div className="flex justify-center gap-2 flex-wrap w-full">
            {extraCorrectPlayers.map((player) => {
              const isMe = player.userId === myUserId;
              const displayName = player.firstName || player.username;

              return (
                <div
                  key={player.userId}
                  className={`p-1.5 pe-3.5 h-max flex items-center gap-2 rounded-full backdrop-blur-md text-sm text-fg ${isMe
                    ? 'bg-bg-ascend/80 ring-1 ring-fg/25'
                    : 'bg-bg-ascend/55'
                    }`}
                >
                  <span className="size-6 relative overflow-hidden rounded-full bg-bg-raised flex items-center justify-center shrink-0">
                    {player.avatarUrl ? (
                      <img
                        src={player.avatarUrl}
                        alt={displayName}
                        width={24}
                        height={24}
                        className="size-6 object-cover rounded-full"
                      />
                    ) : (
                      <span className="font-title text-xs font-semibold text-fg select-none">
                        {getInitials(
                          player.firstName,
                          player.lastName,
                          player.username,
                        )}
                      </span>
                    )}
                  </span>
                  <span className="max-w-32 truncate">
                    {displayName}
                    {isMe ? ' (Вы)' : ''}
                  </span>
                  <span className="text-xs font-code font-semibold text-status-success">
                    +{player.points}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {myOutcome && (
          <div
            className={`w-full max-w-md flex items-center justify-between gap-3 px-4 py-3 rounded-2xl backdrop-blur-xl border shadow-xs ${myOutcome.isCorrect
              ? 'bg-bg-ascend/65 border-status-success/35'
              : 'bg-bg-ascend/65 border-status-danger/35'
              }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`size-7 rounded-xl flex items-center justify-center shrink-0 ${myOutcome.isCorrect
                  ? 'bg-status-success-bg text-status-success'
                  : 'bg-status-danger-bg text-status-danger'
                  }`}
              >
                {myOutcome.isCorrect ? (
                  <FaCheck className="size-3.5" />
                ) : (
                  <FaXmark className="size-3.5" />
                )}
              </span>
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] text-fg-muted leading-tight">
                  Ваш ответ
                </span>
                <span className="text-sm font-medium text-fg truncate">
                  {myOutcome.answered
                    ? (myOutcome.answerText ?? '—')
                    : 'Не отправлен'}
                </span>
              </div>
            </div>

            <span
              className={`font-code text-sm sm:text-base font-bold px-2.5 py-1 rounded-xl shrink-0 tabular-nums ${myOutcome.isCorrect
                ? 'bg-status-success-bg text-status-success'
                : 'bg-status-danger-bg text-status-danger'
                }`}
            >
              {myOutcome.isCorrect ? (
                <AnimatedPoints
                  key={`me-${review.roundIndex}`}
                  value={myOutcome.points}
                  delay={0.15}
                  duration={0.75}
                />
              ) : (
                '0'
              )}
            </span>
          </div>
        )}

        {review.explanation && (
          <div className="w-full bg-bg-ascend/50 backdrop-blur-xl border border-fg/10 rounded-3xl px-5 sm:px-6 py-4 sm:py-5 shadow-xs">
            <div className="text-xs flex items-center justify-between font-medium uppercase tracking-wider text-fg-muted mb-2">
              <span>Объяснение</span>
              {onReport && (
                <Tooltip delay={0}>
                  <Tooltip.Trigger>
                    <Button
                      isDisabled={isReported}
                      aria-label={
                        isReported
                          ? 'Жалоба отправлена'
                          : 'Пожаловаться на вопрос'
                      }
                      onPress={() => onReport(myOutcome?.answerText?.trim() || null)}
                      className={`w-max h-max aspect-square px-3 bg-transparent rounded-lg ${isReported
                        ? 'text-status-success opacity-80'
                        : 'text-danger hover:bg-danger-soft'
                        }`}
                    >
                      {isReported ? (
                        <FaCheck className="size-3" />
                      ) : (
                        <FaFlag className="size-3" />
                      )}
                    </Button>
                  </Tooltip.Trigger>
                  <Tooltip.Content
                    placement="top right"
                    className="bg-bg-raised/50 border border-border rounded-lg"
                    offset={12}
                  >
                    {isReported
                      ? 'Жалоба отправлена'
                      : 'Пожаловаться на вопрос'}
                  </Tooltip.Content>
                </Tooltip>
              )}
            </div>
            <div className="prose prose-sm sm:prose-base dark:prose-invert max-w-none leading-relaxed exercise-markdown">
              <ReactMarkdown
                remarkPlugins={[remarkGfm, remarkMath]}
                rehypePlugins={[rehypeKatex]}
                components={{
                  table: ({ children, ...props }) => (
                    <div className="my-4 w-full overflow-x-auto rounded-xl border border-border">
                      <table {...props}>{children}</table>
                    </div>
                  ),
                }}
              >
                {review.explanation}
              </ReactMarkdown>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface GameResultsViewProps {
  finished: GameFinishedPayload;
  myUserId: number | null;
  onExit: () => void;
}

export const GameResultsView: React.FC<GameResultsViewProps> = ({
  finished,
  myUserId,
  onExit,
}) => {
  const podiumSlots = useMemo(() => {
    const first = finished.podium[0];
    const second = finished.podium[1];
    const third = finished.podium[2];
    const slots: Array<{ entry: LeaderboardEntry; rank: 1 | 2 | 3 }> = [];
    if (second) slots.push({ entry: second, rank: 2 });
    if (first) slots.push({ entry: first, rank: 1 });
    if (third) slots.push({ entry: third, rank: 3 });
    return slots;
  }, [finished.podium]);

  const myEntry = finished.leaderboard.find((e) => e.userId === myUserId);

  const awardMeta = {
    fastest: {
      icon: FaBolt,
      badge: 'bg-amber-400/20 text-amber-400',
    },
    accurate: {
      icon: FaBullseye,
      badge: 'bg-status-success-bg text-status-success',
    },
    persistent: {
      icon: FaFire,
      badge: 'bg-sky-400/20 text-sky-400',
    },
  } as const;

  return (
    <div className="min-h-screen flex items-center justify-center max-sm:items-start px-4 sm:px-6 pt-24 pb-12">
      <div className="mx-auto w-full max-w-3xl flex flex-col items-center gap-6">
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="text-center"
        >
          <span className="text-xs sm:text-sm font-code text-fg/80 drop-shadow-xs">
            Раундов сыграно: {finished.totalRounds}
          </span>
          <h1 className="text-3xl sm:text-5xl font-title font-bold tracking-wide text-fg drop-shadow-xs mt-1">
            Игра окончена
          </h1>
        </motion.div>

        {podiumSlots.length > 0 && (
          <div className="w-full max-w-2xl flex items-end justify-center gap-2 sm:gap-4 pt-6 min-h-[260px] sm:min-h-[290px]">
            {podiumSlots.map(({ entry, rank }) => {
              const isFirst = rank === 1;
              const isMe = entry.userId === myUserId;
              const displayName = entry.firstName || entry.username;

              const pedestalHeight = rank === 1 ? 156 : rank === 2 ? 120 : 96;
              const riseDelay = rank === 3 ? 0.15 : rank === 2 ? 0.45 : 0.8;
              const pointsDelay = riseDelay + 0.35;

              const theme =
                rank === 1
                  ? {
                    medal:
                      'bg-amber-400 text-neutral-950 ring-2 ring-amber-200/70',
                    avatarRing: 'ring-2 ring-amber-400/80',
                    pedestal:
                      'bg-linear-to-b from-amber-400/35 via-amber-500/20 to-bg-ascend/55 border-amber-400/45',
                    topCap: 'bg-amber-300/60',
                  }
                  : rank === 2
                    ? {
                      medal:
                        'bg-slate-200 text-neutral-900 ring-2 ring-white/70',
                      avatarRing: 'ring-2 ring-slate-300/70',
                      pedestal:
                        'bg-linear-to-b from-slate-200/30 via-slate-300/15 to-bg-ascend/55 border-fg/20',
                      topCap: 'bg-slate-200/50',
                    }
                    : {
                      medal:
                        'bg-orange-400 text-neutral-950 ring-2 ring-orange-200/70',
                      avatarRing: 'ring-2 ring-orange-400/70',
                      pedestal:
                        'bg-linear-to-b from-orange-400/30 via-orange-500/15 to-bg-ascend/55 border-orange-400/35',
                      topCap: 'bg-orange-300/50',
                    };

              return (
                <div
                  key={entry.userId}
                  className={`flex flex-col items-center min-w-0 ${isFirst
                      ? 'flex-[1.2] max-w-[230px]'
                      : 'flex-1 max-w-[190px]'
                    }`}
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.75, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{
                      duration: 0.45,
                      delay: riseDelay,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="flex flex-col items-center mb-2.5"
                  >

                    <span
                      className={`rounded-full bg-bg-ascend/90 backdrop-blur-md overflow-hidden flex items-center justify-center shadow-md ${isFirst
                          ? 'size-16 sm:size-20'
                          : 'size-12 sm:size-15'
                        } ${theme.avatarRing}`}
                    >
                      {entry.avatarUrl ? (
                        <img
                          src={entry.avatarUrl}
                          alt={displayName}
                          className="size-full object-cover rounded-full"
                        />
                      ) : (
                        <span
                          className={`font-title font-bold text-fg select-none ${isFirst
                              ? 'text-xl sm:text-2xl'
                              : 'text-sm sm:text-lg'
                            }`}
                        >
                          {getInitials(
                            entry.firstName,
                            entry.lastName,
                            entry.username,
                          )}
                        </span>
                      )}
                    </span>
                  </motion.div>

                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: pedestalHeight, opacity: 1 }}
                    transition={{
                      duration: 0.6,
                      delay: riseDelay,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className={`w-full overflow-hidden rounded-t-2xl rounded-b-xl backdrop-blur-xl shadow-sm flex flex-col items-center justify-start relative ${theme.pedestal}`}
                  >
                    <div className={`w-full h-2 shrink-0 ${theme.topCap}`} />

                    <div className="w-full px-2 sm:px-3 pt-2.5 pb-2 flex flex-col items-center text-center gap-1.5 min-w-0">
                      <span
                        className={`w-full font-semibold text-fg truncate ${isFirst ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
                          }`}
                      >
                        {displayName}
                        {isMe ? ' (Вы)' : ''}
                      </span>

                      <span
                        className={`inline-flex items-center font-title font-bold ${isFirst ? 'text-lg sm:text-xl' : 'text-xs sm:text-sm'
                          }`}
                      >
                        <AnimatedPoints
                          value={entry.score}
                          prefix=""
                          delay={pointsDelay}
                          duration={0.8}
                        />
                      </span>

                      <span className="text-[11px] font-code text-fg/75">
                        {entry.correctCount}/{finished.totalRounds} верно
                      </span>
                    </div>
                  </motion.div>
                </div>
              );
            })}
          </div>
        )}

        {finished.awards.length > 0 && (
          <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
            {finished.awards.map((award, idx) => {
              const meta = awardMeta[award.key];
              const Icon = meta.icon;
              return (
                <motion.div
                  key={award.key}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.4,
                    delay: 1.05 + idx * 0.1,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="bg-bg-ascend/50 backdrop-blur-xl border border-fg/10 rounded-2xl px-4 py-3 flex items-start gap-3 text-left shadow-xs"
                >
                  <span
                    className={`size-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${meta.badge}`}
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold text-fg">
                        {award.title}
                      </span>
                      <span className="text-xs font-code font-semibold text-fg-muted">
                        · {award.value}
                      </span>
                    </div>
                    <span className="text-sm font-medium text-fg truncate mt-0.5">
                      {award.firstName || award.username}
                    </span>
                    <span className="text-[11px] text-fg-muted leading-snug">
                      {award.description}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {myEntry && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.4,
              delay: 0.35,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="w-full max-w-lg bg-bg-ascend/65 backdrop-blur-xl border border-fg/15 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="size-10 rounded-xl bg-bg-raised font-code font-bold text-base text-fg flex items-center justify-center shrink-0">
                #{myEntry.place}
              </span>
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] text-fg-muted leading-tight">
                  Ваш результат
                </span>
                <span className="text-sm sm:text-base font-medium text-fg truncate">
                  {myEntry.firstName || myEntry.username}
                </span>
                <span className="text-xs text-fg-muted font-code">
                  Верно: {myEntry.correctCount} из {finished.totalRounds}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-end shrink-0">
              <span className="text-[11px] text-fg-muted">Очки</span>
              <span className="font-code text-xl sm:text-2xl font-bold text-fg">
                <AnimatedPoints
                  value={myEntry.score}
                  prefix=""
                  delay={0.45}
                  duration={0.85}
                />
              </span>
            </div>
          </motion.div>
        )}

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35, delay: 1.2 }}
        >
          <Button
            onPress={onExit}
            className="rounded-xl px-6 py-2.5 h-max bg-accent text-accent-foreground hover:bg-accent-hover gap-2"
          >
            <FaHouse className="size-3.5" />
            <span>На главную</span>
          </Button>
        </motion.div>
      </div>
    </div>
  );
};
