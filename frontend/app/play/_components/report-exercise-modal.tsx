'use client';

import React, { useEffect, useState } from 'react';
import { Button, Modal, TextArea } from '@heroui/react';
import { FaArrowLeft, FaFlag } from 'react-icons/fa6';
import {
  submitExerciseReport,
  type ReportReason,
} from '@/app/lib/reports';
import { cn } from '@/app/lib/utils/cn';

export interface ReportTarget {
  exerciseId: number;
  userAnswer?: string | null;
  defaultReason?: ReportReason;
}

export interface ReportExerciseModalProps {
  target: ReportTarget | null;
  onClose: () => void;
  onReported: (exerciseId: number) => void;
}

const QUESTION_REPORT_REASONS: ReadonlyArray<{
  id: ReportReason;
  name: string;
  description: string;
}> = [
  {
    id: 'WRONG_ANSWER',
    name: 'Неправильный ответ',
    description: 'Ответ на задание не принят, хотя он верный',
  },
  {
    id: 'BROKEN_FORMAT',
    name: 'Вид вопроса неверный',
    description: 'Сломанные таблицы/формулы/разметка',
  },
  {
    id: 'MISSING_MEDIA',
    name: 'Отсутствуют прикреплённые файлы',
    description: 'В задании отсутствует файл/картинка',
  },
  {
    id: 'BAD_EXPLANATION',
    name: 'Неверное объяснение',
    description: 'Объяснение решения сформулировано неверно',
  },
  {
    id: 'OTHER',
    name: 'Другая причина',
    description: 'Укажите причину в описании жалобы',
  },
];

const MAX_DESCRIPTION_LENGTH = 500;

export const ReportExerciseModal: React.FC<ReportExerciseModalProps> = ({
  target,
  onClose,
  onReported,
}) => {
  const [selectedReason, setSelectedReason] = useState<ReportReason>('OTHER');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setSelectedReason(target.defaultReason ?? 'OTHER');
    setDescription('');
    setIsSubmitting(false);
    setError(null);
  }, [target]);

  async function handleSubmit() {
    if (!target || isSubmitting) return;

    const trimmedDescription = description.trim();
    if (selectedReason === 'OTHER' && !trimmedDescription) {
      setError('Пожалуйста, опишите проблему в поле ниже.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const result = await submitExerciseReport({
        exerciseId: target.exerciseId,
        reason: selectedReason,
        description: trimmedDescription || undefined,
        userAnswer: target.userAnswer ?? undefined,
      });

      if (result.ok) {
        onReported(target.exerciseId);
        onClose();
        return;
      }

      if (result.alreadyReported) {
        onReported(target.exerciseId);
      }

      setError(result.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={target !== null}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) {
          onClose();
        }
      }}
    >
      <Modal.Backdrop variant="blur">
        <Modal.Container placement="center">
          <Modal.Dialog className="p-0 overflow-hidden bg-bg-ascend border border-border rounded-3xl">
            <Modal.CloseTrigger />
            <Modal.Header className="pt-4 px-6">
              <div className="flex gap-4 items-center">
                <FaFlag />
                <span className="text-lg font-medium">Жалоба на вопрос</span>
              </div>
            </Modal.Header>

            <Modal.Body className="px-6 pb-5 flex flex-col gap-2">
              <span className="text-fg text-base">Причина жалобы</span>
              <div className="flex flex-col gap-2.5">
                {QUESTION_REPORT_REASONS.map((r) => {
                  const selected = r.id === selectedReason;

                  return (
                    <Button
                      key={r.id}
                      variant="outline"
                      isDisabled={isSubmitting}
                      onPress={() => {
                        setSelectedReason(r.id);
                        setError(null);
                      }}
                      className={cn(
                        'w-full rounded-xl flex flex-col font-normal ring-2 ring-transparent h-max py-2 items-start text-left transition-all duration-150 ease-in-out',
                        selected ? 'ring-fg' : '',
                      )}
                    >
                      <span className="text-sm leading-none">{r.name}</span>
                      <span className="text-xs text-muted leading-none">
                        {r.description}
                      </span>
                    </Button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between mt-1">
                <span className="text-fg text-base">Описание жалобы</span>
                <span className="text-xs text-fg-muted font-code">
                  {description.length}/{MAX_DESCRIPTION_LENGTH}
                </span>
              </div>
              <TextArea
                value={description}
                maxLength={MAX_DESCRIPTION_LENGTH}
                disabled={isSubmitting}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Опишите, что не так?"
                className="bg-bg-root border border-border resize-none h-24"
              />

              {error && (
                <p className="text-xs text-status-danger pt-0.5">{error}</p>
              )}
            </Modal.Body>

            <Modal.Footer className="mt-0 px-4 py-5 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Button
                isDisabled={isSubmitting}
                onPress={onClose}
                className="w-full h-11 rounded-xl text-sm font-medium gap-2 bg-bg-raised border border-border text-fg hover:bg-bg-subtle"
              >
                <FaArrowLeft className="size-3.5" />
                <span>Назад</span>
              </Button>
              <Button
                isDisabled={isSubmitting}
                onPress={() => void handleSubmit()}
                className="w-full h-11 rounded-xl text-sm font-medium gap-2 bg-status-danger-bg border border-status-danger/20 text-status-danger hover:bg-status-danger-bg-hover hover:border-status-danger/35"
              >
                <FaFlag className="size-3.5" />
                <span>{isSubmitting ? 'Отправка…' : 'Отправить жалобу'}</span>
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
};
