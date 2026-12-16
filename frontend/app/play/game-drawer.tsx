'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTransitionRouter } from 'next-transition-router';
import {
  Button,
  Drawer,
  Dropdown,
  Input,
  Kbd,
  Label,
  ScrollShadow,
} from '@heroui/react';
import { FaCheck, FaCrown, FaUser } from 'react-icons/fa';
import {
  FaComments,
  FaPaperPlane,
  FaRightFromBracket,
  FaUsers,
} from 'react-icons/fa6';
import type { AuthMeUser } from '../lib/games';
import type {
  ChatMessagePayload,
  GameFinishedPayload,
  GamePhase,
  RoomState,
  RoundReviewPayload,
} from '../lib/socket';
import { getInitials } from '../lib/utils/getInitials';

const CHAT_MAX_LENGTH = 200;

export interface GameDrawerProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  room: RoomState;
  me: AuthMeUser | null;
  phase: GamePhase;
  answeredUserIds: number[];
  review: RoundReviewPayload | null;
  finished: GameFinishedPayload | null;
  chatMessages: ChatMessagePayload[];
  isHost: boolean;
  onKickPlayer: (userId: number) => void;
  onSendChatMessage: (text: string) => void;
}

type DrawerTab = 'players' | 'chat';

function formatTime(ts: number): string {
  const date = new Date(ts);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

const GameDrawer: React.FC<GameDrawerProps> = ({
  isOpen,
  onOpenChange,
  room,
  me,
  phase,
  answeredUserIds,
  review,
  finished,
  chatMessages,
  isHost,
  onKickPlayer,
  onSendChatMessage,
}) => {
  const router = useTransitionRouter();
  const [activeTab, setActiveTab] = useState<DrawerTab>('players');
  const [draft, setDraft] = useState('');
  const [lastSeenCount, setLastSeenCount] = useState(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const answeredSet = useMemo(() => new Set(answeredUserIds), [answeredUserIds]);

  const playersList = useMemo(() => {
    const scoreMap = new Map<
      number,
      { score: number; correctCount: number; place: number }
    >();

    const sourceLeaderboard = finished?.leaderboard ?? review?.leaderboard;
    if (sourceLeaderboard) {
      for (const entry of sourceLeaderboard) {
        scoreMap.set(entry.userId, {
          score: entry.score,
          correctCount: entry.correctCount,
          place: entry.place,
        });
      }
    }

    const merged = room.players.map((p) => {
      const live = scoreMap.get(p.userId);
      return {
        ...p,
        score: live?.score ?? p.score,
        correctCount: live?.correctCount ?? p.correctCount,
        place: live?.place ?? p.place,
      };
    });

    if (phase === 'WAITING') return merged;

    return [...merged].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.correctCount !== a.correctCount) {
        return b.correctCount - a.correctCount;
      }
      return a.userId - b.userId;
    });
  }, [room.players, review, finished, phase]);

  useEffect(() => {
    if (isOpen && activeTab === 'chat') {
      setLastSeenCount(chatMessages.length);
    }
  }, [isOpen, activeTab, chatMessages.length]);

  useEffect(() => {
    if (isOpen && activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, activeTab, chatMessages.length]);

  const unreadCount = Math.max(0, chatMessages.length - lastSeenCount);
  const isChatLockedForQuestion = phase === 'QUESTION';
  const canSendChat = room.enableChat && !isChatLockedForQuestion;

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !canSendChat) return;
    onSendChatMessage(text);
    setDraft('');
  }

  return (
    <Drawer isOpen={isOpen} onOpenChange={onOpenChange}>
      <Drawer.Backdrop variant='transparent' className={'opacity-100! will-change-auto! transition-[background-color]! duration-250 bg-black/25 data-[entering=true]:bg-black/0 data-[exiting=true]:bg-black/0'}>
        <Drawer.Content placement="left">
          <Drawer.Dialog className="bg-bg-ascend/50 backdrop-brightness-75 backdrop-blur-lg border-l border-border text-fg w-full max-sm:max-w-[85vw] max-w-sm h-full flex flex-col p-0 overflow-hidden">
            <Drawer.CloseTrigger />

            <Drawer.Header className="px-5 pt-5 pb-3 border-b border-border/75 flex flex-col gap-3">
              <div className="flex items-center gap-2 pr-8">
                <Drawer.Heading className="text-lg font-semibold text-fg">
                  Комната {room.code}
                </Drawer.Heading>
                <Kbd className="text-[11px] font-code px-1.5 py-0.5 rounded-md bg-bg-raised border border-border text-fg-muted">
                  Tab
                </Kbd>
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setActiveTab('players')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    activeTab === 'players'
                      ? 'bg-bg-ascend text-fg shadow-xs'
                      : 'text-fg-muted hover:text-fg'
                  }`}
                >
                  <FaUsers className="size-3.5" />
                  <span>Игроки</span>
                  <span className="text-xs font-code text-fg-muted">
                    {playersList.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    activeTab === 'chat'
                      ? 'bg-bg-ascend text-fg shadow-xs'
                      : 'text-fg-muted hover:text-fg'
                  }`}
                >
                  <FaComments className="size-3.5" />
                  <span>Чат</span>
                  {unreadCount > 0 && activeTab !== 'chat' && (
                    <span className="min-w-5 h-5 px-1.5 rounded-full bg-accent text-accent-foreground text-[11px] font-code font-semibold inline-flex items-center justify-center">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>
              </div>
            </Drawer.Header>

            <Drawer.Body className="flex-1 min-h-0 m-0 mt-0 p-0 flex flex-col overflow-hidden">
              {activeTab === 'players' ? (
                <ScrollShadow className="flex-1 px-4 py-3">
                  <div className="flex flex-col gap-2">
                    {playersList.map((player, index) => {
                      const isMe = player.userId === me?.id;
                      const displayName = player.firstName || player.username;
                      const answered = answeredSet.has(player.userId);

                      return (
                        <Dropdown key={player.userId}>
                          <Dropdown.Trigger
                            className={`w-full transition-all duration-300 ease-in-out text-left flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-2xl cursor-pointer outline-none ${
                              isMe
                                ? 'bg-bg-ascend/85 hover:bg-bg-ascend'
                                : 'bg-bg-ascend/60 hover:bg-bg-ascend/80'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {phase !== 'WAITING' && (
                                <span className="w-5 text-center text-xs font-code font-semibold text-fg-muted shrink-0">
                                  #{player.place ?? index + 1}
                                </span>
                              )}

                              <span className="size-8 rounded-full bg-bg-raised overflow-hidden flex items-center justify-center shrink-0">
                                {player.avatarUrl ? (
                                  <img
                                    src={player.avatarUrl}
                                    alt={displayName}
                                    width={32}
                                    height={32}
                                    className="size-8 object-cover rounded-full"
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

                              <div className="flex flex-col min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-sm font-medium text-fg truncate">
                                    {displayName}
                                    {isMe ? ' (Вы)' : ''}
                                  </span>
                                  {player.isHost && (
                                    <FaCrown
                                      className="size-3 text-amber-400 shrink-0"
                                      title="Хост"
                                    />
                                  )}
                                </div>

                                {phase === 'QUESTION' && (
                                  <span
                                    className={`text-[11px] inline-flex items-center gap-1 ${
                                      answered
                                        ? 'text-status-success'
                                        : 'text-fg-muted'
                                    }`}
                                  >
                                    {answered ? (
                                      <>
                                        <FaCheck className="size-2.5" />
                                        <span>Ответил</span>
                                      </>
                                    ) : (
                                      <span>Думает…</span>
                                    )}
                                  </span>
                                )}
                              </div>
                            </div>

                            {phase !== 'WAITING' && (
                              <span className="font-code text-sm font-semibold text-fg shrink-0">
                                {player.score}
                              </span>
                            )}
                          </Dropdown.Trigger>

                          <Dropdown.Popover
                            placement="bottom"
                            className="bg-bg-ascend/90 backdrop-blur-2xl border border-border rounded-2xl"
                          >
                            <Dropdown.Menu
                              onAction={(key) => {
                                if (key === 'profile') {
                                  if (
                                    phase === 'WAITING' ||
                                    phase === 'FINISHED'
                                  ) {
                                    onOpenChange(false);
                                    router.push(`/u/${player.username}`);
                                  } else {
                                    window.open(
                                      `/u/${player.username}`,
                                      '_blank',
                                      'noopener,noreferrer',
                                    );
                                  }
                                } else if (key === 'kick') {
                                  onKickPlayer(player.userId);
                                }
                              }}
                            >
                              <Dropdown.Item
                                id="profile"
                                textValue="Профиль"
                                className="hover:bg-fg-muted/15 rounded-lg"
                              >
                                <FaUser />
                                <Label>Профиль</Label>
                              </Dropdown.Item>
                              {isHost && !isMe && phase !== 'FINISHED' && (
                                <Dropdown.Item
                                  id="kick"
                                  textValue="Выгнать"
                                  variant="danger"
                                  className="text-danger hover:bg-danger/20 rounded-lg"
                                >
                                  <FaRightFromBracket />
                                  <Label>Выгнать</Label>
                                </Dropdown.Item>
                              )}
                            </Dropdown.Menu>
                          </Dropdown.Popover>
                        </Dropdown>
                      );
                    })}
                  </div>
                </ScrollShadow>
              ) : (
                <div className="flex-1 min-h-0 flex flex-col">
                  {!room.enableChat ? (
                    <div className="flex-1 flex items-center justify-center px-6 text-center text-sm text-fg-muted">
                      Чат отключён в настройках комнаты.
                    </div>
                  ) : (
                    <>
                      <ScrollShadow className="flex-1 px-4 py-3">
                        {chatMessages.length === 0 ? (
                          <div className="h-full min-h-40 flex items-center justify-center text-center text-sm text-fg-muted px-4">
                            Пока нет сообщений. Напишите что-нибудь!
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2.5">
                            {chatMessages.map((msg) => {
                              const isMine = msg.userId === me?.id;
                              const sender = msg.firstName || msg.username;

                              return (
                                <div
                                  key={msg.id}
                                  className={`flex flex-col max-w-[85%] ${
                                    isMine
                                      ? 'self-end items-end'
                                      : 'self-start items-start'
                                  }`}
                                >
                                  <div className="flex items-center gap-1.5 px-1 mb-0.5 text-[11px] text-fg-muted">
                                    {!isMine && (
                                      <span className="font-medium text-fg/80">
                                        {sender}
                                      </span>
                                    )}
                                    <span className="font-code">
                                      {formatTime(msg.createdAt)}
                                    </span>
                                  </div>
                                  <div
                                    className={`px-3.5 py-2 rounded-2xl text-sm break-words ${
                                      isMine
                                        ? 'bg-accent text-accent-foreground rounded-br-md'
                                        : 'bg-bg-raised text-fg rounded-bl-md'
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
                    </>
                  )}
                </div>
              )}
            </Drawer.Body>

            {activeTab === 'chat' && room.enableChat && (
              <Drawer.Footer className="mt-0 p-3 border-t border-border bg-bg-ascend block">
                {isChatLockedForQuestion ? (
                  <p className="text-xs text-center text-fg-muted py-1.5">
                    Чат временно закрыт во время вопроса, чтобы не подсказывать ответы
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
                        className="flex-1 min-w-0 rounded-xl bg-bg-root border border-border px-3 py-2 text-sm"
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
            )}
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    </Drawer>
  );
};

export default GameDrawer;
