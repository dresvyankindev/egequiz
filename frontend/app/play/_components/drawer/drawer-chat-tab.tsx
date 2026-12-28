'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Button, Drawer, Input, ScrollShadow } from '@heroui/react';
import { FaPaperPlane } from 'react-icons/fa6';
import type { ChatMessagePayload } from '@/app/lib/socket';

const CHAT_MAX_LENGTH = 200;

function formatTime(ts: number): string {
  const date = new Date(ts);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export interface DrawerChatMessagesProps {
  enableChat: boolean;
  messages: ChatMessagePayload[];
  myUserId: number | null;
  isOpen: boolean;
  isActive: boolean;
}

export const DrawerChatMessages: React.FC<DrawerChatMessagesProps> = ({
  enableChat,
  messages,
  myUserId,
  isOpen,
  isActive,
}) => {
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen && isActive) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, isActive, messages.length]);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {!enableChat ? (
        <div className="flex-1 flex items-center justify-center px-6 text-center text-sm text-fg-muted">
          Чат отключён в настройках комнаты.
        </div>
      ) : (
        <ScrollShadow className="flex-1 px-4 py-3">
          {messages.length === 0 ? (
            <div className="h-full min-h-40 flex items-center justify-center text-center text-sm text-fg-muted px-4">
              Пока нет сообщений. Напишите что-нибудь!
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {messages.map((msg) => {
                const isMine = msg.userId === myUserId;
                const sender = msg.firstName || msg.username;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col max-w-[85%] ${
                      isMine ? 'self-end items-end' : 'self-start items-start'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 px-1 mb-0.5 text-[11px] text-fg-muted">
                      {!isMine && (
                        <span className="font-medium text-fg/80">{sender}</span>
                      )}
                      <span className="font-code">
                        {formatTime(msg.createdAt)}
                      </span>
                    </div>
                    <div
                      className={`px-3.5 py-2 rounded-2xl text-sm break-words ${
                        isMine
                          ? 'bg-accent text-accent-foreground rounded-br-md shadow-xs'
                          : 'bg-bg-ascend/75 border border-fg/10 text-fg rounded-bl-md'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              })}
              <div ref={chatEndRef} />
            </div>
          )}
        </ScrollShadow>
      )}
    </div>
  );
};

export interface DrawerChatFooterProps {
  isChatLocked: boolean;
  onSendChatMessage: (text: string) => void;
}

export const DrawerChatFooter: React.FC<DrawerChatFooterProps> = ({
  isChatLocked,
  onSendChatMessage,
}) => {
  const [draft, setDraft] = useState('');

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || isChatLocked) return;
    onSendChatMessage(text);
    setDraft('');
  }

  return (
    <Drawer.Footer className="mt-0 p-3 border-t border-fg/10 bg-bg-ascend/70 backdrop-blur-xl block">
      {isChatLocked ? (
        <p className="text-xs text-center text-fg-muted py-1.5">
          Чат временно закрыт во время вопроса
        </p>
      ) : (
        <form onSubmit={handleSend} className="flex flex-col gap-1.5">
          <div className="flex gap-2">
            <Input
              value={draft}
              onChange={(e) =>
                setDraft(e.target.value.slice(0, CHAT_MAX_LENGTH))
              }
              placeholder="Сообщение…"
              maxLength={CHAT_MAX_LENGTH}
              className="flex-1 min-w-0 rounded-xl bg-bg-ascend/70 border border-fg/12 px-3 py-2 text-sm"
            />
            <Button
              type="submit"
              isDisabled={draft.trim().length === 0}
              aria-label="Отправить сообщение"
              className="rounded-xl px-3.5 h-auto shrink-0 bg-accent text-accent-foreground hover:bg-accent-hover"
            >
              <FaPaperPlane className="size-3.5" />
            </Button>
          </div>
          {draft.length > 0 && (
            <span className="text-[11px] font-code text-fg-muted text-right pr-1">
              {draft.length}/{CHAT_MAX_LENGTH}
            </span>
          )}
        </form>
      )}
    </Drawer.Footer>
  );
};
