'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Button, Tooltip } from '@heroui/react';
import { FaCheck, FaFlag, FaXmark } from 'react-icons/fa6';
import { AnimatedPoints } from '@/app/components/animated-points';
import { MarkdownContent } from '@/app/components/markdown';
import type { LeaderboardEntry, RoundReviewPayload } from '@/app/lib/socket';
import { FitAnswerText } from './fit-answer-text';
import {
  RoundPodium,
  formatAnswerTime,
  type CorrectRoundPlayer,
} from './round-podium';

export interface RoundReviewViewProps {
  review: RoundReviewPayload;
  myUserId: number | null;
  isReported?: boolean;
  onReport?: (userAnswer?: string | null) => void;
}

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
  const myAnswerTime = myOutcome?.answered
    ? formatAnswerTime(myOutcome.answerTimeMs)
    : null;
  const primaryAnswer = review.correctAnswers[0] ?? '—';
  const extraCorrectAnswers = review.correctAnswers.slice(1);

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

  return (
    <div className="min-h-dvh flex items-center justify-center max-sm:items-start px-4 sm:px-6 pt-24 pb-24">
      <div className="mx-auto w-full max-w-3xl flex flex-col items-center gap-4">
        <div className="w-full flex flex-col items-center text-center px-1 sm:px-2">
          <div className="inline-flex items-center gap-2">
            <span className="text-xs sm:text-sm text-fg/80 font-title drop-shadow-xs">
              Правильный ответ
            </span>
          </div>
          <FitAnswerText text={primaryAnswer} />

          {extraCorrectAnswers.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {extraCorrectAnswers.map((ans, idx) => (
                <span
                  key={`${ans}-${idx}`}
                  className="bg-bg-ascend/60 backdrop-blur-xl border border-fg/10 rounded-lg px-2 py-0.5 text-xs font-code text-fg/90"
                >
                  {ans}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm font-title text-fg/90">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-bg-ascend/60 backdrop-blur-xl border border-fg/10 px-3 py-1 tabular-nums">
            Раунд {review.roundNumber} / {review.totalRounds}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-bg-ascend/60 backdrop-blur-xl border border-fg/10 px-3 py-1 tabular-nums">
            {review.isLastRound ? 'Финал' : 'Следующий'} через {secondsLeft} с
          </span>
          {onReport && (
            <Tooltip delay={0}>
              <Tooltip.Trigger>
                <Button
                  isDisabled={isReported}
                  aria-label={
                    isReported ? 'Жалоба отправлена' : 'Пожаловаться на вопрос'
                  }
                  onPress={() => onReport(myOutcome?.answerText?.trim() || null)}
                  className={`size-7 min-w-7 p-0 rounded-full bg-bg-ascend/60 backdrop-blur-xl border border-fg/10 ${
                    isReported
                      ? 'text-status-success opacity-80'
                      : 'text-status-danger hover:bg-status-danger-bg'
                  }`}
                >
                  {isReported ? (
                    <FaCheck className="size-3" />
                  ) : (
                    <FaFlag className="size-2.5" />
                  )}
                </Button>
              </Tooltip.Trigger>
              <Tooltip.Content
                placement="top"
                className="bg-bg-ascend/90 backdrop-blur-xl border border-fg/12 rounded-xl px-2.5 py-1 text-xs text-fg shadow-lg"
                offset={8}
              >
                {isReported ? 'Жалоба отправлена' : 'Пожаловаться на вопрос'}
              </Tooltip.Content>
            </Tooltip>
          )}
        </div>

        {myOutcome && (
          <div
            className={`w-full max-w-md flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-bg-ascend/72 backdrop-blur-2xl backdrop-saturate-150 border shadow-xs ${
              myOutcome.isCorrect
                ? 'border-status-success/35'
                : 'border-status-danger/35'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`size-8 rounded-xl flex items-center justify-center shrink-0 ${
                  myOutcome.isCorrect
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
                <span className="text-[11px] text-fg-muted leading-tight flex items-center gap-1.5">
                  <span>Ваш ответ</span>
                  {myAnswerTime && (
                    <>
                      <span>·</span>
                      <span className="font-code tabular-nums">
                        {myAnswerTime}
                      </span>
                    </>
                  )}
                </span>
                <span className="text-sm font-medium text-fg truncate">
                  {myOutcome.answered
                    ? (myOutcome.answerText ?? '—')
                    : 'Не отправлен'}
                </span>
              </div>
            </div>

            <span
              className={`font-code text-sm sm:text-base font-bold px-2.5 py-1 rounded-xl shrink-0 tabular-nums ${
                myOutcome.isCorrect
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

        <RoundPodium
          roundIndex={review.roundIndex}
          correctPlayers={correctPlayers}
          myUserId={myUserId}
        />

        {review.explanation && (
          <div className="w-full bg-bg-ascend/65 backdrop-blur-2xl backdrop-saturate-150 border border-fg/12 rounded-3xl px-5 sm:px-6 py-4 sm:py-5 shadow-xs">
            <div className="text-xs font-medium uppercase tracking-wider text-fg-muted mb-2">
              Объяснение
            </div>
            <MarkdownContent className="prose-sm sm:prose-base leading-relaxed">
              {review.explanation}
            </MarkdownContent>
          </div>
        )}
      </div>
    </div>
  );
};
