'use client';

import React from 'react';
import { Drawer } from '@heroui/react';
import { FaComments, FaUsers } from 'react-icons/fa6';
import type { AuthMeUser } from '@/app/lib/games';
import type {
  ChatMessagePayload,
  GameFinishedPayload,
  GamePhase,
  RoomState,
  RoundReviewPayload,
} from '@/app/lib/socket';
import { DrawerChatFooter, DrawerChatMessages } from './drawer-chat-tab';
import { DrawerPlayersTab } from './drawer-players-tab';

export type DrawerTab = 'players' | 'chat';

export interface GameDrawerProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  activeTab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
  unreadCount: number;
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

export const GameDrawer: React.FC<GameDrawerProps> = ({
  isOpen,
  onOpenChange,
  activeTab,
  onTabChange,
  unreadCount,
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
  const isChatLockedForQuestion = phase === 'QUESTION';

  return (
    <Drawer isOpen={isOpen} onOpenChange={onOpenChange}>
      <Drawer.Backdrop
        variant="transparent"
        className="opacity-100! will-change-auto! transition-[background-color]! duration-250 bg-black/25 data-[entering=true]:bg-black/0 data-[exiting=true]:bg-black/0"
      >
        <Drawer.Content placement="right">
          <Drawer.Dialog className="bg-bg-ascend/78 backdrop-blur-2xl backdrop-saturate-150 border-l border-fg/12 text-fg w-full max-sm:max-w-[88vw] max-w-sm h-full flex flex-col p-0 overflow-hidden shadow-2xl">
            <Drawer.CloseTrigger />

            <Drawer.Header className="px-5 pt-5 pb-3 border-b border-fg/10 flex flex-col gap-3">
              <div className="flex items-center gap-2 pr-8">
                <Drawer.Heading className="text-lg font-semibold text-fg">
                  Комната{' '}
                  <span className="font-code tracking-wider">{room.code}</span>
                </Drawer.Heading>
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-fg/6 p-1">
                <button
                  type="button"
                  onClick={() => onTabChange('players')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                    activeTab === 'players'
                      ? 'bg-bg-ascend/90 text-fg shadow-xs'
                      : 'text-fg-muted hover:text-fg'
                  }`}
                >
                  <FaUsers className="size-3.5" />
                  <span>Игроки</span>
                  <span className="text-xs font-code text-fg-muted">
                    {room.players.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onTabChange('chat')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                    activeTab === 'chat'
                      ? 'bg-bg-ascend/90 text-fg shadow-xs'
                      : 'text-fg-muted hover:text-fg'
                  }`}
                >
                  <FaComments className="size-3.5" />
                  <span>Чат</span>
                  {unreadCount > 0 && activeTab !== 'chat' && (
                    <span className="min-w-5 h-5 px-1.5 rounded-full bg-status-danger text-white text-[11px] font-code font-semibold inline-flex items-center justify-center">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>
              </div>
            </Drawer.Header>

            <Drawer.Body className="flex-1 min-h-0 m-0 mt-0 p-0 flex flex-col overflow-hidden">
              {activeTab === 'players' ? (
                <DrawerPlayersTab
                  room={room}
                  me={me}
                  phase={phase}
                  answeredUserIds={answeredUserIds}
                  review={review}
                  finished={finished}
                  isHost={isHost}
                  onCloseDrawer={() => onOpenChange(false)}
                  onKickPlayer={onKickPlayer}
                />
              ) : (
                <DrawerChatMessages
                  enableChat={room.enableChat}
                  messages={chatMessages}
                  myUserId={me?.id ?? null}
                  isOpen={isOpen}
                  isActive={activeTab === 'chat'}
                />
              )}
            </Drawer.Body>

            {activeTab === 'chat' && room.enableChat && (
              <DrawerChatFooter
                isChatLocked={isChatLockedForQuestion}
                onSendChatMessage={onSendChatMessage}
              />
            )}
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    </Drawer>
  );
};
