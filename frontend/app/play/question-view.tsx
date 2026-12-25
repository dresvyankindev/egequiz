'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Button, Input, Tooltip } from '@heroui/react';
import { FaCheck, FaClock, FaFlag, FaPaperclip, FaPaperPlane, FaUsers } from 'react-icons/fa6';
import { MarkdownContent } from '../components/markdown';
import type {
  MyAnswerState,
  QuestionPhasePayload,
  SubmitAnswerAck,
} from '../lib/socket';

interface QuestionViewProps {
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

const QuestionView: React.FC<QuestionViewProps> = ({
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
  const [isSubmitting, setIsSubmitting] = useState(false);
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
    setIsSubmitting(false);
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
  const isLocked =
    Boolean(myAnswer?.finished) ||
    isSubmitting ||
    remainingMs <= 0 ||
    cooldownLeftMs > 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = answerInput.trim();
    if (!trimmed || isLocked) return;

    setIsSubmitting(true);
    try {
      const res = await onSubmitAnswer(trimmed);
      if (res.ok && !res.accepted) {
        setAnswerInput('');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const { question } = data;
  const questionImages =
    question.imageUrls && question.imageUrls.length > 0
      ? question.imageUrls
      : question.imageUrl
        ? [question.imageUrl]
        : [];

  return (
    <div className="min-h-screen relative text-fg flex flex-col">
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
          className={`h-full transition-[width,background-color] duration-100 ease-linear ${remainingSec <= 10 ? 'bg-status-danger' : 'bg-accent'
            }`}
          style={{ width: `${progressPct}%` }}
        />
      </motion.div>

      <div
        style={{ paddingTop: headerHeight + 24 }}
        className="relative z-10 flex-1 flex flex-col justify-center max-sm:justify-start pb-10 px-4 sm:px-6 overflow-x-clip"
      >
        <motion.div
          variants={{
            initial: { opacity: 0, scale: 1.05, filter: 'blur(4px)' },
            animate: {
              opacity: 1,
              scale: 1,
              filter: 'blur(0px)',
              transition: { duration: 0.5, delay: 0.35, ease: [0.22, 1, 0.36, 1] },
            },
            exit: {
              opacity: 0,
              scale: 0.95,
              filter: 'blur(4px)',
              transition: { duration: 0.4, delay: 0, ease: [0.4, 0, 1, 1] },
            },
          }}
          className="mx-auto max-sm:mt-8 w-full max-w-xl flex flex-col gap-4 origin-center will-change-[transform,opacity,filter]"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 text-sm font-code">
            <div className="flex gap-2">
              <span className="inline-flex items-center gap-1.5 text-fg-muted bg-bg-raised/50 px-2 py-1 rounded-lg border border-border">
                <FaUsers className="size-3.5" />
                <span>
                  {answeredCount}/{totalPlayers}
                </span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 font-semibold tabular-nums bg-bg-raised/50 px-2 py-1 rounded-lg border border-border ${remainingSec <= 10 ? 'text-status-danger' : 'text-fg'
                  }`}
              >
                <FaClock className="size-3.5" />
                <span>{remainingSec}с</span>
              </span>
            </div>
            <div className="flex gap-2 items-center">
              <span className="font-semibold text-fg bg-bg-raised/50 px-2 py-1 rounded-lg border border-border">
                Раунд {data.roundNumber} / {data.totalRounds}
              </span>
              <span className="hidden sm:flex font-semibold text-fg bg-bg-raised/50 py-1 px-2 rounded-lg border border-border">
                №{data.question.categoryNumber}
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
          </div>

          <div className="bg-bg-ascend border border-border rounded-3xl p-5 sm:p-7 flex flex-col gap-5 shadow-xs">
            <MarkdownContent className="prose-sm sm:prose-base leading-relaxed">
              {question.content}
            </MarkdownContent>

            {questionImages.length > 0 && (
              <div className="flex flex-col items-center gap-3">
                {questionImages.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setZoomedImageUrl(imgUrl)}
                    className="group relative flex justify-center w-full cursor-zoom-in focus:outline-none"
                    aria-label={`Открыть иллюстрацию ${idx + 1} в полном размере`}
                  >
                    <img
                      src={imgUrl}
                      alt={
                        questionImages.length > 1
                          ? `Иллюстрация ${idx + 1} к заданию`
                          : 'Иллюстрация к заданию'
                      }
                      className="max-h-80 max-w-full w-auto rounded-2xl border border-border bg-white p-2 object-contain transition-transform group-hover:scale-[1.01]"
                    />
                  </button>
                ))}
              </div>
            )}

            {question.attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                {question.attachments.map((file) => (
                  <a
                    key={file.url}
                    href={file.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 text-xs sm:text-sm px-3 py-1.5 rounded-xl bg-bg-raised border border-border hover:bg-bg-subtle transition-colors"
                  >
                    <FaPaperclip className="size-3.5 text-fg-muted" />
                    <span>{file.fileName}</span>
                  </a>
                ))}
              </div>
            )}
          </div>

          {myAnswer?.finished ? (
            <div className="flex items-center justify-center gap-2.5 py-2 text-sm sm:text-base font-medium">
              <FaCheck className="text-status-success" />
              <span>
                {allowRetry && myAnswer.isCorrect
                  ? `Верно! +${myAnswer.points ?? 0} очков — ждём остальных…`
                  : 'Ответ принят — ждём остальных игроков…'}
              </span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-2 w-full min-w-0">
              <div className="flex gap-2 w-full min-w-0">
                <Input
                  value={answerInput}
                  onChange={(e) => setAnswerInput(e.target.value)}
                  placeholder="Введите краткий ответ (как в бланке ЕГЭ)…"
                  disabled={isLocked}
                  autoFocus
                  className="flex-1 min-w-0 w-full rounded-xl bg-bg-ascend border border-border px-3.5 py-2.5 text-base"
                />
                <Button
                  type="submit"
                  isDisabled={isLocked || answerInput.trim().length === 0}
                  aria-label="Ответить"
                  className="rounded-xl px-4 sm:px-5 h-auto shrink-0 bg-accent text-accent-foreground hover:bg-accent-hover gap-2"
                >
                  <FaPaperPlane className="size-3.5" />
                  <span className="hidden sm:inline">Ответить</span>
                </Button>
              </div>

              {allowRetry && myAnswer && myAnswer.wrongTries > 0 && (
                <p className="text-xs text-status-danger text-center">
                  Неверно (попыток: {myAnswer.wrongTries}).
                  {cooldownLeftMs > 0
                    ? ` Следующая попытка через ${(cooldownLeftMs / 1000).toFixed(1)}с…`
                    : ' Попробуйте ещё раз!'}
                </p>
              )}

              {error && (
                <p className="text-xs text-status-danger text-center">
                  {error}
                </p>
              )}
            </form>
          )}
        </motion.div>
      </div>
      {zoomedImageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomedImageUrl(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 cursor-zoom-out"
        >
          <img
            src={zoomedImageUrl}
            alt="Иллюстрация к заданию в полном размере"
            className="max-h-[90vh] max-w-[95vw] w-auto rounded-2xl bg-white p-2 object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};

export default QuestionView;
