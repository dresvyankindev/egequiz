'use client';

import React, { useEffect } from 'react';
import { FaXmark } from 'react-icons/fa6';

export interface QuestionImageModalProps {
  imageUrl: string | null;
  onClose: () => void;
}

export const QuestionImageModal: React.FC<QuestionImageModalProps> = ({
  imageUrl,
  onClose,
}) => {
  useEffect(() => {
    if (!imageUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [imageUrl, onClose]);

  if (!imageUrl) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 cursor-zoom-out"
    >
      <button
        type="button"
        aria-label="Закрыть иллюстрацию"
        onClick={onClose}
        className="fixed top-4 right-4 z-50 size-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-xl border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
      >
        <FaXmark className="size-4" />
      </button>
      <img
        src={imageUrl}
        alt="Иллюстрация к заданию в полном размере"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] max-w-[95vw] w-auto rounded-2xl bg-white p-2 object-contain shadow-2xl cursor-default"
      />
    </div>
  );
};
