'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Button, Tooltip } from '@heroui/react';
import { FaCheck, FaClock, FaFlag } from 'react-icons/fa6';
import type {
  MyAnswerState,
  QuestionPhasePayload,
  SubmitAnswerAck,
} from '@/app/lib/socket';
import { QuestionAnswerForm } from './question-answer-form';
import { QuestionCard } from './question-card';
import { QuestionImageModal } from './question-image-modal';

export interface QuestionViewProps {
  data: QuestionPhasePayload;
  allowRetry: boolean;
  answeredCount: number;
  totalPlayers: number;
  myAnswer: MyAnswerState | null;
  error: string | null;
  isReported?: boolean;
  onSubmitAnswer: (answer: string) => Promise<SubmitAnswerAck>;
  onReport?: (userAnswer?: string | null) => void;
}

export const QuestionView: React.FC<QuestionViewProps> = ({
  data,
  allowRetry,
  answeredCount,
  totalPlayers,
  myAnswer,
  error,
  isReported = false,
  onSubmitAnswer,
  onReport,
}) => {
  const [answerInput, setAnswerInput] = useState('');
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [headerHeight, setHeaderHeight] = useState(72);

  useEffect(() => {
    const header = document.querySelector('header');
    if (!header) return;
    const update = () => setHeaderHeight(header.getBoundingClientRect().height);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setAnswerInput('');
    setZoomedImageUrl(null);
  }, [data.roundIndex]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);

  const totalMs = Math.max(1, data.phaseEndsAt - data.phaseStartedAt);
  const remainingMs = Math.max(0, data.phaseEndsAt - now);
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));

  const cooldownLeftMs = myAnswer
    ? Math.max(0, myAnswer.cooldownUntil - now)
    : 0;

  const { question } = data;
  const questionImages =
    question.imageUrls && question.imageUrls.length > 0
      ? question.imageUrls
      : question.imageUrl
        ? [question.imageUrl]
        : [];

  return (
    <div className="min-h-dvh relative text-fg flex flex-col">
      <motion.div
        aria-hidden="true"
        variants={{
          initial: { y: '100%' },
          animate: {
            y: 0,
            transition: { duration: 0.5, delay: 0, ease: [0.22, 1, 0.36, 1] },
          },
          exit: {
            y: '100%',
            transition: {
              duration: 0.5,
              delay: 0.4,
              ease: [0.4, 0, 0.2, 1],
            },
          },
        }}
        className="fixed inset-0 bg-bg-root overflow-hidden pointer-events-none z-0"
      >
        <span className="pointer-events-none absolute inset-0 size-full auth-grid-bg text-fg/5" />
      </motion.div>

      <motion.div
        variants={{
          initial: { opacity: 0 },
          animate: {
            opacity: 1,
            transition: { duration: 0.5, delay: 0.35, ease: [0.22, 1, 0.36, 1] },
          },
          exit: {
            opacity: 0,
            transition: { duration: 0.35, delay: 0, ease: [0.4, 0, 1, 1] },
          },
        }}
        style={{ top: headerHeight }}
        className="fixed inset-x-0 z-20 h-1.5 bg-bg-raised/80 overflow-hidden"
      >
        <div
          className={`h-full transition-[width,background-color] duration-100 ease-linear ${
            remainingSec <= 10 ? 'bg-status-danger' : 'bg-accent'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </motion.div>

      <div
        style={{ paddingTop: headerHeight + 24 }}
        className="relative z-10 flex-1 flex flex-col justify-center max-sm:justify-start pb-24 px-4 sm:px-6 overflow-x-clip"
      >
        <motion.div
          variants={{
            initial: { opacity: 0, scale: 1.05, filter: 'blur(4px)' },
            animate: {
              opacity: 1,
              scale: 1,
              filter: 'blur(0px)',
              transition: {
                duration: 0.5,
                delay: 0.35,
                ease: [0.22, 1, 0.36, 1],
              },
            },
            exit: {
              opacity: 0,
              scale: 0.95,
              filter: 'blur(4px)',
              transition: { duration: 0.4, delay: 0, ease: [0.4, 0, 1, 1] },
            },
          }}
          className="mx-auto max-sm:mt-6 w-full max-w-2xl flex flex-col gap-4 origin-center will-change-[transform,opacity,filter]"
        >
          <div className="flex flex-wrap text-shadow-sm gap-2 justify-center text-muted font-code">
            <span>{question.subjectName}</span>
            <span>{question.categoryName}</span>
            <span>(#{question.categoryNumber})</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm font-title">
            <div className="flex gap-2">
              <span className="inline-flex items-center gap-1.5 bg-bg-ascend/70 backdrop-blur-xl px-2.5 py-1 rounded-xl border border-fg/10">
                <FaCheck className="size-3 text-status-success" />
                <span>
                  {answeredCount}/{totalPlayers}
                </span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 font-semibold tabular-nums bg-bg-ascend/70 backdrop-blur-xl px-2.5 py-1 rounded-xl border border-fg/10 ${
                  remainingSec <= 10 ? 'text-status-danger' : 'text-fg'
                }`}
              >
                <FaClock className="size-3.5" />
                <span>{remainingSec}</span>
              </span>
            </div>
            <div className="flex gap-2 items-center">
              <span className="font-semibold text-fg bg-bg-ascend/70 backdrop-blur-xl px-2.5 py-1 rounded-xl border border-fg/10">
                {data.roundNumber} / {data.totalRounds}
              </span>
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
                      onPress={() => onReport(answerInput.trim() || null)}
                      className={`w-max aspect-square px-2.5 h-full bg-bg-ascend/60 border border-fg/10 rounded-xl ${
                        isReported
                          ? 'text-status-success opacity-80'
                          : 'text-status-danger hover:bg-status-danger-bg'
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
                    className="bg-bg-ascend/90 backdrop-blur-xl border border-fg/12 rounded-xl px-2.5 py-1 text-xs text-fg shadow-lg"
                    offset={10}
                  >
                    {isReported
                      ? 'Жалоба отправлена'
                      : 'Пожаловаться на вопрос'}
                  </Tooltip.Content>
                </Tooltip>
              )}
            </div>
          </div>

          <QuestionCard
            content={question.content}
            imageUrls={questionImages}
            attachments={question.attachments}
            onZoomImage={setZoomedImageUrl}
          />

          <QuestionAnswerForm
            roundIndex={data.roundIndex}
            allowRetry={allowRetry}
            myAnswer={myAnswer}
            answerInput={answerInput}
            onAnswerInputChange={setAnswerInput}
            remainingMs={remainingMs}
            cooldownLeftMs={cooldownLeftMs}
            error={error}
            onSubmitAnswer={onSubmitAnswer}
          />
        </motion.div>
      </div>

      <QuestionImageModal
        imageUrl={zoomedImageUrl}
        onClose={() => setZoomedImageUrl(null)}
      />
    </div>
  );
};
