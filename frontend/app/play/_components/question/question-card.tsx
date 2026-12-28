'use client';

import React from 'react';
import { FaPaperclip } from 'react-icons/fa6';
import { MarkdownContent } from '@/app/components/markdown';
import type { QuestionPhasePayload } from '@/app/lib/socket';

export interface QuestionCardProps {
  content: string;
  imageUrls: string[];
  attachments: QuestionPhasePayload['question']['attachments'];
  onZoomImage: (url: string) => void;
}

export const QuestionCard: React.FC<QuestionCardProps> = ({
  content,
  imageUrls,
  attachments,
  onZoomImage,
}) => {
  return (
    <div className="bg-bg-ascend/85 backdrop-blur-2xl backdrop-saturate-150 border border-fg/10 rounded-3xl p-5 sm:p-7 flex flex-col gap-5 shadow-xs">
      <MarkdownContent className="prose-sm sm:prose-base leading-relaxed">
        {content}
      </MarkdownContent>

      {imageUrls.length > 0 && (
        <div className="flex flex-col items-center gap-3">
          {imageUrls.map((imgUrl, idx) => (
            <button
              key={`${imgUrl}-${idx}`}
              type="button"
              onClick={() => onZoomImage(imgUrl)}
              className="group relative flex justify-center w-full cursor-zoom-in focus:outline-none"
              aria-label={`Открыть иллюстрацию ${idx + 1} в полном размере`}
            >
              <img
                src={imgUrl}
                alt={
                  imageUrls.length > 1
                    ? `Иллюстрация ${idx + 1} к заданию`
                    : 'Иллюстрация к заданию'
                }
                className="max-h-80 max-w-full w-auto rounded-2xl border border-border bg-white p-2 object-contain transition-transform group-hover:scale-[1.01]"
              />
            </button>
          ))}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-col gap-2 pt-2 border-t border-border">
          <span className="text-muted">Файлы к заданию:</span>
          <div className="flex flex-wrap flex-col gap-2">
            {attachments.map((file) => (
              <a
                key={file.url}
                href={file.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex w-max items-center gap-2 text-xs sm:text-sm px-3 py-1.5 rounded-xl bg-bg-raised/80 border border-border hover:bg-bg-subtle transition-colors"
              >
                <FaPaperclip className="size-3.5 text-fg-muted" />
                <span>{file.fileName}</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
