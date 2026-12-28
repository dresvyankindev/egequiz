'use client'

import { memo } from 'react'
import { Dropdown, Label, ScrollShadow } from '@heroui/react'
import { FaCrown, FaUser } from 'react-icons/fa'
import { FaRightFromBracket } from 'react-icons/fa6'
import { UserAvatar } from '@/app/components/user-avatar'
import type { RoomState } from '@/app/lib/socket'

interface LobbyPlayersProps {
  players: RoomState['players']
  maxPlayers: number
  myUserId?: number
  isHost: boolean
  onKickPlayer: (userId: number) => void
}

export const LobbyPlayers = memo(function LobbyPlayers({
  players,
  maxPlayers,
  myUserId,
  isHost,
  onKickPlayer,
}: LobbyPlayersProps) {
  return (
    <div className="w-full max-w-xl mt-6 flex flex-col items-center">
      <div className="flex items-center gap-2 text-sm text-fg/85 mb-2.5">
        <span>Участники</span>
        <span className="font-code font-semibold px-2.5 py-0.5 rounded-full bg-bg-ascend/65 backdrop-blur-xl text-xs">
          {players.length} из {maxPlayers}
        </span>
      </div>

      <ScrollShadow className="max-h-56 w-full py-1 px-1">
        <div className="flex justify-center gap-2 flex-wrap w-full">
          {players.map((p) => {
            const isMe = p.userId === myUserId
            const displayName = p.firstName || p.username

            return (
              <Dropdown key={p.userId}>
                <Dropdown.Trigger
                  className={`p-1.5 pe-3.5 h-max flex items-center transition-all duration-150 ease-in-out text-fg font-normal text-sm gap-2 rounded-full backdrop-blur-md ${isMe
                    ? 'bg-bg-ascend/80 ring-1 ring-fg/25'
                    : 'bg-bg-ascend/55 hover:bg-bg-ascend/75'
                    }`}
                >
                  <UserAvatar
                    avatarUrl={p.avatarUrl}
                    firstName={p.firstName}
                    lastName={p.lastName}
                    username={p.username}
                    alt={displayName}
                    sizePx={24}
                    className="size-6 relative"
                    fallbackClassName="text-xs"
                  />
                  <span className="max-w-32 truncate">
                    {displayName}
                    {isMe ? ' (Вы)' : ''}
                  </span>
                  {p.isHost && (
                    <FaCrown
                      className="size-3.5 text-amber-400 shrink-0"
                      title="Хост комнаты"
                    />
                  )}
                </Dropdown.Trigger>
                <Dropdown.Popover
                  placement="bottom"
                  className="bg-bg-ascend/90 backdrop-blur-2xl border border-border rounded-2xl"
                >
                  <Dropdown.Menu
                    onAction={(key) => {
                      if (key === 'profile') {
                        window.open(
                          `/u/${p.username}`,
                          '_blank',
                          'noopener,noreferrer',
                        )
                      } else if (key === 'kick') {
                        onKickPlayer(p.userId)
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
                    {isHost && !isMe && (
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
            )
          })}
        </div>
      </ScrollShadow>
    </div>
  )
})
