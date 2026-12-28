'use client';

import React, { useMemo } from 'react';
import { useTransitionRouter } from 'next-transition-router';
import { Dropdown, Label, ScrollShadow } from '@heroui/react';
import { FaCheck, FaCrown, FaUser } from 'react-icons/fa';
import { FaRightFromBracket } from 'react-icons/fa6';
import { UserAvatar } from '@/app/components/user-avatar';
import type { AuthMeUser } from '@/app/lib/games';
import type {
  GameFinishedPayload,
  GamePhase,
  RoomState,
  RoundReviewPayload,
} from '@/app/lib/socket';

export interface DrawerPlayersTabProps {
  room: RoomState;
  me: AuthMeUser | null;
  phase: GamePhase;
  answeredUserIds: number[];
  review: RoundReviewPayload | null;
  finished: GameFinishedPayload | null;
  isHost: boolean;
  onCloseDrawer: () => void;
  onKickPlayer: (userId: number) => void;
}

export const DrawerPlayersTab: React.FC<DrawerPlayersTabProps> = ({
  room,
  me,
  phase,
  answeredUserIds,
  review,
  finished,
  isHost,
  onCloseDrawer,
  onKickPlayer,
}) => {
  const router = useTransitionRouter();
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

  return (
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

                  <UserAvatar
                    avatarUrl={player.avatarUrl}
                    firstName={player.firstName}
                    lastName={player.lastName}
                    username={player.username}
                    alt={displayName}
                    sizePx={32}
                    className="size-8"
                    fallbackClassName="text-xs"
                  />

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
                          answered ? 'text-status-success' : 'text-fg-muted'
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
                      if (phase === 'WAITING' || phase === 'FINISHED') {
                        onCloseDrawer();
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
  );
};
