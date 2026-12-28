'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Button, Input } from '@heroui/react';
import { FaCheck, FaPaperPlane } from 'react-icons/fa6';
import type { MyAnswerState, SubmitAnswerAck } from '@/app/lib/socket';

export interface QuestionAnswerFormProps {
  roundIndex: number;
  allowRetry: boolean;
  myAnswer: MyAnswerState | null;
  answerInput: string;
  onAnswerInputChange: (value: string) => void;
  remainingMs: number;
  cooldownLeftMs: number;
  error: string | null;
  onSubmitAnswer: (answer: string) => Promise<SubmitAnswerAck>;
}

export const QuestionAnswerForm: React.FC<QuestionAnswerFormProps> = ({
  roundIndex,
  allowRetry,
  myAnswer,
  answerInput,
  onAnswerInputChange,
  remainingMs,
  cooldownLeftMs,
  error,
  onSubmitAnswer,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setIsSubmitting(false);
  }, [roundIndex]);

  useEffect(() => {
    if (myAnswer?.finished) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;
    const id = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [roundIndex, myAnswer?.finished]);

  const isInputDisabled = Boolean(myAnswer?.finished) || remainingMs <= 0;
  const isSubmitDisabled =
    isInputDisabled ||
    isSubmitting ||
    cooldownLeftMs > 0 ||
    answerInput.trim().length === 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = answerInput.trim();
    if (!trimmed || isSubmitDisabled) return;

    setIsSubmitting(true);
    try {
      await onSubmitAnswer(trimmed);
    } finally {
      setIsSubmitting(false);
    }
  }

  const submittedAnswerText =
    myAnswer?.answerText?.trim() || answerInput.trim() || null;

  if (myAnswer?.finished) {
    return (
      <div className="mx-auto w-full max-w-md flex flex-col items-center gap-1.5 rounded-2xl bg-bg-ascend/70 backdrop-blur-2xl backdrop-saturate-150 border border-fg/12 px-4 py-3 text-center shadow-xs">
        <div className="flex items-center justify-center gap-2 text-sm sm:text-base font-medium text-fg">
          <FaCheck className="text-status-success shrink-0" />
          <span>
            {allowRetry && myAnswer.isCorrect
              ? `Верно! +${myAnswer.points ?? 0} очков — ждём остальных…`
              : 'Ответ принят — ждём остальных…'}
          </span>
        </div>
        {submittedAnswerText && (
          <div className="inline-flex items-center gap-1.5 text-xs text-fg-muted">
            <span>Ваш ответ:</span>
            <span className="font-code font-semibold text-fg bg-bg-raised/75 border border-fg/10 px-2 py-0.5 rounded-lg">
              {submittedAnswerText}
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 w-full min-w-0">
      <div className="flex gap-2 w-full min-w-0">
        <Input
          ref={inputRef}
          value={answerInput}
          onChange={(e) => onAnswerInputChange(e.target.value)}
          placeholder="Введите краткий ответ (как в бланке ЕГЭ)…"
          disabled={isInputDisabled}
          className="flex-1 min-w-0 w-full rounded-xl bg-bg-ascend/85 backdrop-blur-xl border border-fg/12 px-3.5 py-2.5 text-base"
        />
        <Button
          type="submit"
          isDisabled={isSubmitDisabled}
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
        <p className="text-xs text-status-danger text-center">{error}</p>
      )}
    </form>
  );
};
